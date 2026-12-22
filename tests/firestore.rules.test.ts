import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import type { RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore'
import type { Firestore } from 'firebase/firestore'
import { FirestoreRepository } from '../apps/web/src/firestore-repository'
import { emptyMetadata } from '../apps/web/src/demo'
import type { Snapshot } from '../apps/web/src/repository'

let env: RulesTestEnvironment
const projectId = 'demo-cockpit'
const email = (uid: string) => `${uid}@example.test`
const identity = (uid: string, provider: 'google.com' | 'password' = 'google.com', verified = true, address = email(uid)) =>
  env.authenticatedContext(uid, { email: address, email_verified: verified, firebase: { sign_in_provider: provider } }).firestore() as unknown as Firestore
const admin = () => identity('admin')
const manager = () => identity('manager')
const title = 'Prepared title'
const metadata = { ...emptyMetadata, title, description: 'Prepared description\nSecond line', madeForKids: false }
const sample = { originalFilename: 'clip.mp4', driveFileId: 'drive-file', size: 1024, resolution: '1920×1080', duration: 45, fingerprint: 'test-fingerprint' }

const draft = (id: string, createdBy = 'manager') => ({
  ...metadata, id, revision: 1, createdBy, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  status: 'DRAFT', media: null, thumbnail: null, thumbnailApprovedAt: null, youtubeVideoId: null,
  youtubeUrl: null, scheduledAt: null, publishedAt: null, error: null, retryCount: 0,
})

async function trustedContent(id: string, values = {}) {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore() as unknown as Firestore
    await setDoc(doc(db, 'content', id), { ...draft(id), createdAt: Timestamp.now(), updatedAt: Timestamp.now(), ...values })
  })
}

function mutation(db: Firestore, options: {
  id: string; uid: string; role?: string; revision: number; action: string; fields?: Record<string, unknown>; detail?: string;
  operation?: 'create' | 'update' | 'delete'; eventUid?: string; eventTitle?: string
}) {
  const { id, uid, role = 'CONTENT_MANAGER', revision, action, fields, detail, operation = 'update', eventUid = uid, eventTitle = title } = options
  const batch = writeBatch(db)
  const ref = doc(db, 'content', id)
  if (operation === 'create') batch.set(ref, { ...draft(id, uid), ...fields })
  else if (operation === 'update') batch.update(ref, { updatedAt: serverTimestamp(), revision, ...fields })
  else batch.delete(ref)
  batch.set(doc(db, 'activity', `${id}_${revision}`), {
    actorUid: eventUid, actorRole: role, contentId: id, revision, title: eventTitle,
    action, detail: detail ?? null, status: action === 'Status changed' ? fields?.status : null, at: serverTimestamp(),
  })
  return batch.commit()
}

function waitForSnapshot(repository: FirestoreRepository, condition: (data: Snapshot) => boolean) {
  return new Promise<Snapshot>((resolve, reject) => {
    const timer = setTimeout(() => { stop(); reject(new Error('Timed out waiting for a synchronized snapshot')) }, 6000)
    const stop = repository.subscribe(data => {
      if (!condition(data)) return
      clearTimeout(timer)
      stop()
      resolve(data)
    }, error => { clearTimeout(timer); stop(); reject(error) })
  })
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId, firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => { await env?.cleanup() })
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore() as unknown as Firestore
    await Promise.all([
      setDoc(doc(db, 'members', 'admin'), { email: email('admin'), role: 'ADMIN' }),
      setDoc(doc(db, 'members', 'manager'), { email: email('manager'), role: 'CONTENT_MANAGER' }),
    ])
  })
})

describe('Firebase access and policy', () => {
  it('requires an enrolled, verified Google identity for workspace reads and writes', async () => {
    await trustedContent('clip')
    const unauthorized = [env.unauthenticatedContext().firestore() as unknown as Firestore,
      identity('other'), identity('manager', 'password'), identity('manager', 'google.com', false),
      identity('manager', 'google.com', true, 'changed@example.test')]
    for (const db of unauthorized) {
      await assertFails(getDoc(doc(db, 'content', 'clip')))
      await assertFails(getDocs(collection(db, 'activity')))
      await assertFails(setDoc(doc(db, 'content', 'new'), draft('new')))
    }
    await assertSucceeds(getDoc(doc(admin(), 'content', 'clip')))
    await assertSucceeds(getDocs(collection(manager(), 'content')))
    await assertSucceeds(getDoc(doc(identity('other'), 'members', 'other')))
    await assertFails(getDoc(doc(manager(), 'members', 'admin')))
    await assertFails(getDoc(doc(identity('manager', 'google.com', true, 'changed@example.test'), 'members', 'manager')))
    await assertFails(getDocs(collection(admin(), 'members')))
  })

  it('keeps role assignments outside browser authority for both roles', async () => {
    await assertFails(setDoc(doc(identity('other'), 'members', 'other'), { email: email('other'), role: 'ADMIN' }))
    await assertFails(updateDoc(doc(manager(), 'members', 'manager'), { role: 'ADMIN' }))
    await assertFails(updateDoc(doc(admin(), 'members', 'manager'), { role: 'ADMIN' }))
    await assertFails(deleteDoc(doc(admin(), 'members', 'admin')))
  })

  it('allows audited draft creation and editing and rejects standalone or forged logs', async () => {
    const db = manager()
    await assertFails(setDoc(doc(db, 'content', 'clip'), draft('clip')))
    await assertFails(mutation(db, { id: 'clip', uid: 'manager', revision: 1, action: 'Created draft', operation: 'create', eventUid: 'admin' }))
    await assertFails(mutation(db, { id: 'clip', uid: 'manager', revision: 1, action: 'Created draft', operation: 'create', fields: { createdAt: Timestamp.fromMillis(0) } }))
    await assertSucceeds(mutation(db, { id: 'clip', uid: 'manager', revision: 1, action: 'Created draft', operation: 'create' }))
    await assertSucceeds(mutation(db, { id: 'clip', uid: 'manager', revision: 2, action: 'Updated content', fields: { playlist: 'News' } }))
    await assertFails(mutation(db, { id: 'clip', uid: 'manager', revision: 2, action: 'Updated content', fields: { playlist: 'Stale' } }))
    await assertFails(updateDoc(doc(db, 'activity', 'clip_1'), { title: 'Rewritten' }))
    await assertFails(deleteDoc(doc(admin(), 'activity', 'clip_1')))
    await assertFails(setDoc(doc(db, 'activity', 'clip_3'), {
      actorUid: 'manager', actorRole: 'CONTENT_MANAGER', contentId: 'clip', revision: 3, title, action: 'Updated content', detail: null, status: null, at: serverTimestamp(),
    }))
  })

  it('blocks forged uploads and protected fields and requires linked media for submission', async () => {
    for (const [db, uid, role] of [[manager(), 'manager', 'CONTENT_MANAGER'], [admin(), 'admin', 'ADMIN']] as const) {
      await assertFails(mutation(db, { id: 'clip', uid, role, revision: 1, action: 'Created draft', operation: 'create', fields: { media: sample } }))
      await trustedContent('clip')
      for (const fields of [{ media: sample }, { thumbnail: { filename: 'thumb.jpg', driveFileId: 'fake' } },
        { youtubeVideoId: 'fake' }, { youtubeUrl: 'https://www.youtube.com/' }, { scheduledAt: Timestamp.now() },
        { publishedAt: Timestamp.now() }, { createdBy: 'other' }, { retryCount: 2 }, { status: 'PUBLISHED' }]) {
        await assertFails(mutation(db, { id: 'clip', uid, role, revision: 2, action: 'Updated content', fields }))
      }
      await assertFails(mutation(db, { id: 'clip', uid, role, revision: 2, action: 'Submitted for publishing', fields: { status: 'READY' } }))
    }
  })

  it('enforces workflow transitions, correction history, approval and deletion', async () => {
    await trustedContent('clip', { media: sample, thumbnail: { filename: 'thumb.jpg', driveFileId: 'linked' } })
    const editor = manager()
    const owner = admin()
    await assertFails(mutation(editor, { id: 'clip', uid: 'manager', revision: 2, action: 'Approved thumbnail', fields: { thumbnailApprovedAt: serverTimestamp() } }))
    await assertSucceeds(mutation(editor, { id: 'clip', uid: 'manager', revision: 2, action: 'Submitted for publishing', fields: { status: 'READY' } }))
    await assertFails(mutation(editor, { id: 'clip', uid: 'manager', revision: 3, action: 'Updated content', fields: { notes: 'Locked' } }))
    await assertFails(mutation(editor, { id: 'clip', uid: 'manager', revision: 3, action: 'Deleted submission', operation: 'delete' }))
    await assertSucceeds(mutation(owner, { id: 'clip', uid: 'admin', role: 'ADMIN', revision: 3, action: 'Approved thumbnail', fields: { thumbnailApprovedAt: serverTimestamp() } }))
    const detail = 'Try a different title.'
    await assertSucceeds(mutation(owner, { id: 'clip', uid: 'admin', role: 'ADMIN', revision: 4, action: 'Status changed', detail, fields: { status: 'NEEDS_CORRECTION', error: detail } }))
    await assertSucceeds(mutation(editor, { id: 'clip', uid: 'manager', revision: 5, action: 'Submitted for publishing', fields: { status: 'READY', error: null } }))
    await assertSucceeds(mutation(owner, { id: 'clip', uid: 'admin', role: 'ADMIN', revision: 6, action: 'Deleted submission', operation: 'delete' }))
    expect((await getDoc(doc(editor, 'content', 'clip'))).exists()).toBe(false)
    expect((await getDoc(doc(editor, 'activity', 'clip_6'))).exists()).toBe(true)
  })

  it('requires both roles to reset approval when changing thumbnail mode', async () => {
    const approvedAt = Timestamp.fromMillis(1000)
    for (const [db, uid, role] of [[manager(), 'manager', 'CONTENT_MANAGER'], [admin(), 'admin', 'ADMIN']] as const) {
      const id = `approved-${uid}`
      await trustedContent(id, {
        thumbnail: { filename: 'thumb.jpg', driveFileId: 'linked' },
        thumbnailMode: 'PROVIDED',
        thumbnailApprovedAt: approvedAt,
      })
      const edit = { id, uid, role, action: 'Updated content' }
      await assertSucceeds(mutation(db, { ...edit, revision: 2, fields: { notes: 'Keep approval for an unrelated edit' } }))
      expect((await getDoc(doc(db, 'content', id))).data()?.thumbnailApprovedAt).toEqual(approvedAt)
      await assertFails(mutation(db, { ...edit, revision: 3, fields: { thumbnailMode: 'NO_AI' } }))
      await assertFails(mutation(db, { ...edit, revision: 3, fields: { thumbnailApprovedAt: null } }))
      await assertSucceeds(mutation(db, { ...edit, revision: 3, fields: { thumbnailMode: 'NO_AI', thumbnailApprovedAt: null } }))
      await assertSucceeds(mutation(db, { ...edit, revision: 4, fields: { thumbnailMode: 'EXTRACT_FRAME' } }))
    }
  })

  it('limits preferences to the owner and shared settings writes to admins', async () => {
    const db = manager()
    const prefs = { theme: 'dark', timeZone: 'Asia/Beirut', updatedAt: serverTimestamp() }
    const settings = { defaultTimeZone: 'Asia/Beirut', revision: 1, updatedAt: serverTimestamp() }
    await assertSucceeds(setDoc(doc(db, 'preferences', 'manager'), prefs))
    await assertFails(getDoc(doc(admin(), 'preferences', 'manager')))
    await assertFails(setDoc(doc(db, 'preferences', 'admin'), prefs))
    await assertFails(setDoc(doc(db, 'workspace', 'settings'), settings))
    await assertSucceeds(setDoc(doc(admin(), 'workspace', 'settings'), settings))
    await assertSucceeds(getDoc(doc(db, 'workspace', 'settings')))
    await assertFails(updateDoc(doc(admin(), 'workspace', 'settings'), settings))
  })
})

describe('Firestore repository against the emulator', () => {
  it('synchronizes content, settings and its audit trail and rejects concurrent stale edits', async () => {
    const first = new FirestoreRepository(admin(), 'admin')
    const second = new FirestoreRepository(manager(), 'manager')
    const draft = await first.save('ADMIN', { metadata, submit: false })
    const received = await waitForSnapshot(second, data => data.content.some(item => item.id === draft.id) && data.activity.length === 1)
    expect(received.content[0]).toMatchObject({ title, revision: 1, status: 'DRAFT', createdBy: 'admin' })
    expect(received.activity[0]).toMatchObject({ actor: 'Administrator', action: 'Created draft' })
    const edit = { id: draft.id, expectedRevision: 1, metadata: { ...metadata, playlist: 'News' }, submit: false }
    const results = await Promise.allSettled([first.save('ADMIN', edit), second.save('CONTENT_MANAGER', edit)])
    expect(results.map(result => result.status).sort()).toEqual(['fulfilled', 'rejected'])
    await first.saveWorkspaceSettings({ defaultTimeZone: 'Asia/Beirut', revision: 0 })
    await second.savePreferences({ theme: 'dark' })
    const synced = await waitForSnapshot(second, data => data.activity.length === 2 &&
      data.workspaceSettings?.defaultTimeZone === 'Asia/Beirut' && data.preferences?.theme === 'dark')
    expect(synced.content[0]).toMatchObject({ revision: 2, playlist: 'News' })
    expect(synced.activity[0].action).toBe('Updated content')
  })
})
