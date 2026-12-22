import { canEdit, canTransition, contentSchema, isProblem, metadataSchema, statusLabels, submissionSchema } from '@cockpit/shared'
import type { Content, Media, Metadata, Role, Status, Thumbnail, TimeZone } from '@cockpit/shared'
import { createDemo } from './demo'

export interface Activity {
  id: string
  contentId: string
  title: string
  actor: string
  action: string
  detail?: string
  at: string
}

export interface Snapshot {
  content: Content[]
  activity: Activity[]
  lastAgentAt: string | null
  lastSyncAt: string | null
  preferences?: Preferences
  workspaceSettings?: WorkspaceSettings
}

export type SaveInput = { id?: string; expectedUpdatedAt?: string; expectedRevision?: number; metadata: Metadata; media?: Media; thumbnail?: Thumbnail | null; submit: boolean }
export type AdminAction =
  | { kind: 'status'; status: Status; detail?: string }
  | { kind: 'schedule'; at: string | null }
  | { kind: 'approve' }
  | { kind: 'delete' }

export interface Preferences {
  theme: 'light' | 'dark'
  timeZone: TimeZone | null
}

export interface WorkspaceSettings {
  defaultTimeZone: TimeZone
  revision: number
}

export interface ContentRepository {
  readonly mode: 'demo' | 'firebase'
  subscribe(next: (snapshot: Snapshot) => void, error: (error: unknown) => void): () => void
  save(role: Role, input: SaveInput): Content | Promise<Content>
  manage(role: Role, id: string, action: AdminAction, expectedRevision?: number): void | Promise<void>
  savePreferences?(changes: Partial<Preferences>): Promise<void>
  saveWorkspaceSettings?(settings: WorkspaceSettings): Promise<void>
}

export const snapshotKey = 'publishing-cockpit:v1'
export const actorNames: Record<Role, string> = { ADMIN: 'Administrator', CONTENT_MANAGER: 'Content Manager' }

export class LocalRepository implements ContentRepository {
  readonly mode = 'demo' as const

  subscribe(next: (snapshot: Snapshot) => void, error: (error: unknown) => void) {
    const read = () => {
      try { next(this.read()) } catch (issue) { error(issue) }
    }
    const updated = (event: StorageEvent) => { if (event.key === snapshotKey) read() }
    read()
    window.addEventListener('storage', updated)
    return () => window.removeEventListener('storage', updated)
  }

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {}

  read(): Snapshot {
    const raw = this.storage.getItem(snapshotKey)
    if (!raw) return createDemo()
    const snapshot: Snapshot = JSON.parse(raw)
    if (!Array.isArray(snapshot.activity) || !Array.isArray(snapshot.content)) throw new Error('Stored workspace data could not be read.')
    return { ...snapshot, content: snapshot.content.map(item => contentSchema.parse(item)) }
  }

  private commit(snapshot: Snapshot, item: Content, role: Role, action: string, detail?: string) {
    snapshot.activity.unshift({
      id: crypto.randomUUID(), contentId: item.id, title: item.title || 'Untitled draft',
      actor: actorNames[role], action, detail, at: new Date().toISOString(),
    })
    this.storage.setItem(snapshotKey, JSON.stringify(snapshot))
  }

  save(role: Role, input: SaveInput): Content {
    const snapshot = this.read()
    const previous = snapshot.content.find(item => item.id === input.id)
    if (input.media && snapshot.content.some(item => item.id !== input.id && item.media?.fingerprint === input.media?.fingerprint)) {
      throw new Error('This exact video already exists in the library.')
    }
    const { item, label } = planSave(role, input, previous)
    snapshot.content = [item, ...snapshot.content.filter(entry => entry.id !== item.id)]
    this.commit(snapshot, item, role, label)
    return item
  }

  manage(role: Role, id: string, action: AdminAction) {
    if (role !== 'ADMIN') throw new Error('This action requires an administrator.')
    const snapshot = this.read()
    const item = snapshot.content.find(entry => entry.id === id)
    if (!item) throw new Error('This submission no longer exists.')
    const { label, detail } = planManagement(role, item, action)
    if (action.kind === 'delete') snapshot.content = snapshot.content.filter(entry => entry.id !== id)
    this.commit(snapshot, item, role, label, detail)
  }
}

export function planSave(role: Role, input: SaveInput, previous?: Content) {
  if (input.id && !previous) throw new Error('This submission no longer exists.')
  if (previous && (input.expectedRevision !== undefined
    ? previous.revision !== input.expectedRevision
    : input.expectedUpdatedAt && previous.updatedAt !== input.expectedUpdatedAt)) {
    throw new Error('This submission changed while you were editing. Reopen it before saving.')
  }
  if (previous && !canEdit(role, previous.status)) throw new Error('This submission is read-only for your role.')
  if (previous?.youtubeVideoId && input.media) throw new Error('The source is locked after a YouTube upload.')
  const now = new Date().toISOString()
  const metadata = metadataSchema.parse(input.metadata)
  const startStatus = previous?.status ?? 'DRAFT'
  if (input.submit && previous?.youtubeVideoId) throw new Error('This item already has a YouTube upload.')
  if (input.submit && !canTransition(role, startStatus, 'READY')) throw new Error('This submission cannot be queued from its current status.')
  const item = contentSchema.parse({
    id: previous?.id ?? crypto.randomUUID(), createdBy: actorNames[role], createdAt: now,
    thumbnailApprovedAt: null, youtubeVideoId: null, youtubeUrl: null, scheduledAt: null, publishedAt: null,
    error: null, retryCount: 0, ...previous, ...metadata,
    media: input.media ?? previous?.media ?? null,
    thumbnail: input.thumbnail === undefined ? previous?.thumbnail ?? null : input.thumbnail,
    updatedAt: now, status: input.submit ? 'READY' : startStatus,
  })
  if (input.thumbnail !== undefined || (previous && previous.thumbnailMode !== item.thumbnailMode)) item.thumbnailApprovedAt = null
  if (input.submit || startStatus === 'READY') submissionSchema.parse(item)
  if (input.submit) item.error = null
  const label = input.submit ? 'Submitted for publishing' : input.media && previous?.media ? 'Replaced source video' : previous ? 'Updated content' : 'Created draft'
  return { item, label }
}

export function planManagement(role: Role, item: Content, action: AdminAction) {
  if (role !== 'ADMIN') throw new Error('This action requires an administrator.')
  item.updatedAt = new Date().toISOString()
  let label: string
  let detail: string | undefined
  switch (action.kind) {
    case 'delete':
      label = 'Deleted submission'
      break
    case 'approve':
      if (!item.thumbnail) throw new Error('Attach a thumbnail first.')
      item.thumbnailApprovedAt = item.updatedAt
      label = 'Approved thumbnail'
      break
    case 'schedule': {
      const next = action.at ? 'SCHEDULED' : 'UPLOADED'
      if (!item.youtubeVideoId || (item.status !== next && !canTransition(role, item.status, next))) {
        throw new Error('A confirmed YouTube upload is required to set a schedule.')
      }
      if (action.at && (!(Date.parse(action.at) > Date.now()) || !action.at.endsWith('Z'))) {
        throw new Error('Choose a future publishing time.')
      }
      item.scheduledAt = action.at
      item.status = next
      label = action.at ? 'Confirmed demo schedule' : 'Removed demo schedule'
      break
    }
    case 'status':
      if (!['NEEDS_CORRECTION', 'ON_HOLD', 'READY'].includes(action.status) || !canTransition(role, item.status, action.status)) {
        throw new Error('That status change is unavailable.')
      }
      if (action.status === 'READY') {
        if (item.youtubeVideoId) throw new Error('This item already has a YouTube upload.')
        submissionSchema.parse(item)
        if (isProblem(item.status)) item.retryCount++
        item.error = null
      }
      if (action.status === 'NEEDS_CORRECTION') {
        if (!action.detail?.trim()) throw new Error('Enter a correction reason.')
        item.error = action.detail.trim()
      }
      item.status = action.status
      label = `Changed status to ${statusLabels[action.status]}`
      detail = action.detail?.trim()
  }
  contentSchema.parse(item)
  return { label, detail }
}
