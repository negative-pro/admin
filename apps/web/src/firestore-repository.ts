import { collection, doc, onSnapshot, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore'
import type { DocumentData, Firestore, Transaction } from 'firebase/firestore'
import { contentSchema, statusLabels, timeZones } from '@cockpit/shared'
import type { Content, Role } from '@cockpit/shared'
import { actorNames, planManagement, planSave } from './repository'
import type { Activity, AdminAction, ContentRepository, Preferences, SaveInput, Snapshot, WorkspaceSettings } from './repository'

function readContent(data: DocumentData) {
  return contentSchema.parse({
    ...data,
    createdAt: data.createdAt.toDate().toISOString(),
    updatedAt: data.updatedAt.toDate().toISOString(),
    requestedAt: data.requestedAt?.toDate().toISOString() ?? null,
    scheduledAt: data.scheduledAt?.toDate().toISOString() ?? null,
    publishedAt: data.publishedAt?.toDate().toISOString() ?? null,
    thumbnailApprovedAt: data.thumbnailApprovedAt?.toDate().toISOString() ?? null,
  })
}

export class FirestoreRepository implements ContentRepository {
  readonly mode = 'firebase' as const

  constructor(private readonly db: Firestore, private readonly uid: string) {}

  subscribe(next: (snapshot: Snapshot) => void, error: (error: unknown) => void) {
    const state: Snapshot = { content: [], activity: [], lastAgentAt: null, lastSyncAt: null }
    const ready = new Set<string>()
    const options = { includeMetadataChanges: true }
    let stopped = false
    const accept = (part: string, snapshot: { metadata: { fromCache: boolean; hasPendingWrites: boolean } }, apply: () => void) => {
      if (stopped || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return
      try {
        apply()
        ready.add(part)
        if (ready.size === 4) next({ ...state })
      } catch (issue) { error(issue) }
    }
    const listeners = [
      onSnapshot(collection(this.db, 'content'), options, snapshot => accept('content', snapshot, () => {
        state.content = snapshot.docs.map(record => readContent(record.data()))
      }), error),
      onSnapshot(collection(this.db, 'activity'), options, snapshot => accept('activity', snapshot, () => {
        state.activity = snapshot.docs.map((record): Activity => {
          const data = record.data()
          return { id: record.id, contentId: data.contentId, title: data.title,
            actor: actorNames[data.actorRole as Role], action: data.action === 'Status changed' ?
              `Changed status to ${statusLabels[data.status as Content['status']]}` : data.action, detail: data.detail ?? undefined,
            at: data.at.toDate().toISOString() }
        }).sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id))
      }), error),
      onSnapshot(doc(this.db, 'preferences', this.uid), options, snapshot => accept('preferences', snapshot, () => {
        state.preferences = snapshot.exists() ? snapshot.data() as Preferences : { theme: 'light', timeZone: null }
      }), error),
      onSnapshot(doc(this.db, 'workspace', 'settings'), options, snapshot => accept('settings', snapshot, () => {
        const settings = snapshot.data()
        state.workspaceSettings = settings ? {
          defaultTimeZone: settings.defaultTimeZone, revision: settings.revision,
        } : { defaultTimeZone: timeZones[0], revision: 0 }
      }), error),
    ]
    return () => { stopped = true; listeners.forEach(unsubscribe => unsubscribe()) }
  }

  private activity(transaction: Transaction, item: Content, role: Role, revision: number, action: string, detail?: string) {
    transaction.set(doc(this.db, 'activity', `${item.id}_${revision}`), {
      contentId: item.id, revision, title: item.title, actorUid: this.uid, actorRole: role,
      action, detail: detail ?? null, status: action === 'Status changed' ? item.status : null, at: serverTimestamp(),
    })
  }

  async save(role: Role, input: SaveInput) {
    if (input.media || input.thumbnail !== undefined) throw new Error('File uploads are unavailable until Google Drive is connected.')
    const reference = doc(this.db, 'content', input.id ?? crypto.randomUUID())
    return runTransaction(this.db, async transaction => {
      const current = await transaction.get(reference)
      const previous = current.exists() ? readContent(current.data()) : undefined
      if (previous && input.expectedRevision === undefined) throw new Error('Reopen this submission before editing it.')
      const { item, label } = planSave(role, input, previous)
      const revision = (previous?.revision ?? 0) + 1
      const record = { ...item, id: reference.id, revision, createdBy: previous?.createdBy ?? this.uid }
      transaction.set(reference, {
        ...record, createdAt: previous ? current.data()!.createdAt : serverTimestamp(), updatedAt: serverTimestamp(),
        requestedAt: record.requestedAt ? Timestamp.fromDate(new Date(record.requestedAt)) : null,
        scheduledAt: current.data()?.scheduledAt ?? null, publishedAt: current.data()?.publishedAt ?? null,
        thumbnailApprovedAt: record.thumbnailApprovedAt ? current.data()?.thumbnailApprovedAt ?? null : null,
      })
      this.activity(transaction, record, role, revision, label)
      return record
    })
  }

  async manage(role: Role, id: string, action: AdminAction, expectedRevision?: number) {
    if (action.kind === 'schedule') throw new Error('Confirmed scheduling requires the publishing agent.')
    const reference = doc(this.db, 'content', id)
    await runTransaction(this.db, async transaction => {
      const current = await transaction.get(reference)
      if (!current.exists()) throw new Error('This submission no longer exists.')
      const item = readContent(current.data())
      if (item.revision === undefined || item.revision !== expectedRevision) {
        throw new Error('This submission changed. Review its latest details and try again.')
      }
      const submitting = action.kind === 'status' && action.status === 'READY' &&
        (item.status === 'DRAFT' || item.status === 'NEEDS_CORRECTION')
      const { label, detail } = planManagement(role, item, action)
      const revision = item.revision + 1
      if (action.kind === 'delete') transaction.delete(reference)
      else transaction.update(reference, {
        status: item.status, error: item.error, retryCount: item.retryCount, revision,
        updatedAt: serverTimestamp(),
        ...(action.kind === 'approve' ? { thumbnailApprovedAt: serverTimestamp() } : {}),
      })
      const event = submitting ? 'Submitted for publishing' : action.kind === 'status' ? 'Status changed' : label
      this.activity(transaction, item, role, revision, event, detail)
    })
  }

  async savePreferences(changes: Partial<Preferences>) {
    const reference = doc(this.db, 'preferences', this.uid)
    await runTransaction(this.db, async transaction => {
      const snapshot = await transaction.get(reference)
      transaction.set(reference, { theme: 'light', timeZone: null, ...snapshot.data(), ...changes, updatedAt: serverTimestamp() })
    })
  }

  async saveWorkspaceSettings(settings: WorkspaceSettings) {
    const reference = doc(this.db, 'workspace', 'settings')
    await runTransaction(this.db, async transaction => {
      const snapshot = await transaction.get(reference)
      if ((snapshot.data()?.revision ?? 0) !== settings.revision) {
        throw new Error('Workspace settings changed. Review the current value and try again.')
      }
      transaction.set(reference, {
        defaultTimeZone: settings.defaultTimeZone, revision: settings.revision + 1, updatedAt: serverTimestamp(),
      })
    })
  }
}
