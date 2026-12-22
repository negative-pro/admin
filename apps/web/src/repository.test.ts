import { describe, expect, it } from 'vitest'
import { canTransition, submissionSchema } from '@cockpit/shared'
import { emptyMetadata } from './demo'
import { LocalRepository } from './repository'
import { dateInput, inputISOString } from './time'

function setup() {
  const values = new Map<string, string>()
  return new LocalRepository({
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, value) },
  })
}
const metadata = { ...emptyMetadata, title: 'Prepared title', description: 'Prepared description', madeForKids: false }
const media = { driveFileId: 'local-original', originalFilename: 'clip.mp4', resolution: '1920×1080', size: 1000, duration: 50, fingerprint: 'original' }

describe('content workflow', () => {
  it('saves incomplete drafts and validates submissions', () => {
    const repository = setup()
    const draft = repository.save('CONTENT_MANAGER', { metadata: emptyMetadata, submit: false })
    expect(draft.status).toBe('DRAFT')
    expect(() => repository.save('CONTENT_MANAGER', { id: draft.id, metadata, submit: true })).toThrow('Choose a video')
    expect(repository.read().content[0]).toEqual(draft)
    const ready = repository.save('CONTENT_MANAGER', { id: draft.id, metadata, media, submit: true })
    expect(ready.status).toBe('READY')
    expect(repository.read().activity[0].action).toBe('Submitted for publishing')
  })

  it('blocks manager-only restrictions at the repository boundary', () => {
    const repository = setup()
    expect(() => repository.save('CONTENT_MANAGER', { id: 'demo-1', metadata, submit: false })).toThrow('read-only')
    expect(() => repository.manage('CONTENT_MANAGER', 'demo-2', { kind: 'schedule', at: null })).toThrow('administrator')
    expect(() => repository.manage('CONTENT_MANAGER', 'demo-1', { kind: 'delete' })).toThrow('administrator')
    expect(canTransition('CONTENT_MANAGER', 'READY', 'PROCESSING')).toBe(false)
  })

  it('detects duplicates and preserves metadata during correction', () => {
    const repository = setup()
    const original = repository.save('CONTENT_MANAGER', { metadata, media, submit: true })
    expect(() => repository.save('ADMIN', { metadata, media, submit: false })).toThrow('already exists')
    repository.manage('ADMIN', original.id, { kind: 'status', status: 'NEEDS_CORRECTION', detail: 'Replace the file.' })
    const repaired = repository.save('CONTENT_MANAGER', {
      id: original.id, metadata, submit: true,
      media: { ...media, driveFileId: 'local-replacement', fingerprint: 'replacement' },
    })
    expect(repaired.title).toBe(original.title)
    expect(repaired.media?.fingerprint).toBe('replacement')
    expect(repaired.error).toBeNull()
    expect(repository.read().activity.find(entry => entry.detail === 'Replace the file.')).toBeDefined()
  })

  it('keeps schedule, upload and actual publication separate', () => {
    const repository = setup()
    const at = new Date(Date.now() + 86400000).toISOString()
    expect(() => repository.manage('ADMIN', 'demo-1', { kind: 'schedule', at })).toThrow('confirmed YouTube upload')
    repository.manage('ADMIN', 'demo-2', { kind: 'schedule', at })
    expect(repository.read().content.find(item => item.id === 'demo-2')).toMatchObject({ status: 'SCHEDULED', scheduledAt: at, publishedAt: null })
    repository.manage('ADMIN', 'demo-2', { kind: 'schedule', at: null })
    expect(repository.read().content.find(item => item.id === 'demo-2')).toMatchObject({ status: 'UPLOADED', scheduledAt: null, publishedAt: null })
    expect(canTransition('ADMIN', 'UPLOADING_TO_YOUTUBE', 'PUBLISHED')).toBe(false)
  })

  it('requires provided thumbnails and limits Short duration', () => {
    const repository = setup()
    const draft = repository.save('ADMIN', { metadata: { ...metadata, type: 'SHORT', thumbnailMode: 'PROVIDED' }, media: { ...media, duration: 61 }, submit: false })
    const result = submissionSchema.safeParse(draft)
    expect(result.error?.issues.map(issue => issue.path[0])).toEqual(['media', 'thumbnail'])
  })
})

describe('publishing time zones', () => {
  it('converts displayed dates to UTC and back', () => {
    const iso = inputISOString('2027-01-03T18:00', 'Europe/Berlin')
    expect(iso).toBe('2027-01-03T17:00:00.000Z')
    expect(dateInput(iso, 'Asia/Beirut')).toBe('2027-01-03T19:00')
  })
  it('rejects skipped or repeated wall times', () => {
    expect(() => inputISOString('2027-03-28T02:30', 'Europe/Berlin')).toThrow('unambiguous')
    expect(() => inputISOString('2027-10-31T02:30', 'Europe/Berlin')).toThrow('unambiguous')
  })
})
