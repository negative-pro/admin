import type { Content, Metadata, Status } from '@cockpit/shared'
import type { Snapshot } from './repository'

export const emptyMetadata: Metadata = {
  title: '', description: '', type: 'VIDEO', language: 'en', playlist: '', priority: 'NORMAL',
  notes: '', thumbnailMode: 'DEFAULT', madeForKids: null, requestedAt: null,
}

const titles = [
  ['A weekend in the Dolomites', 'alpine', 'Travel Films', '12:48', 'READY', 'VIDEO'],
  ['What’s in my camera bag?', 'camera', 'Behind the Scenes', '08:24', 'SCHEDULED', 'VIDEO'],
  ['Golden hour in 45 seconds', 'travel', 'Field Notes', '00:45', 'PUBLISHED', 'SHORT'],
  ['Finding quiet in the Black Forest', 'forest', 'Travel Films', '15:32', 'FAILED', 'VIDEO'],
  ['A slower morning routine', 'coffee', 'Field Notes', '00:58', 'DRAFT', 'SHORT'],
  ['Five things I learned on the trail', 'alpine', 'Field Notes', '09:42', 'PROCESSING', 'VIDEO'],
  ['The forest after the rain', 'forest', 'Travel Films', '06:12', 'SCHEDULED', 'VIDEO'],
  ['Filming handheld outdoors', 'camera', 'Behind the Scenes', '05:18', 'READY', 'VIDEO'],
  ['Backroads at sunset', 'travel', 'Travel Films', '14:20', 'SCHEDULED', 'VIDEO'],
  ['A minute of morning coffee', 'coffee', 'Field Notes', '00:54', 'PUBLISHED', 'SHORT'],
  ['The ridgeline at first light', 'alpine', 'Travel Films', '11:34', 'PUBLISHED', 'VIDEO'],
  ['A lens for the everyday', 'camera', 'Behind the Scenes', '07:25', 'DRAFT', 'VIDEO'],
] as const satisfies readonly (readonly [string, string, string, string, Status, Content['type']])[]

export function createDemo(): Snapshot {
  const relative = (days: number, hour = 17) => {
    const date = new Date()
    date.setUTCDate(date.getUTCDate() + days)
    date.setUTCHours(hour, 0, 0, 0)
    return date.toISOString()
  }
  const content = titles.map(([title, image, playlist, length, status, type], index): Content => {
    const [minutes, seconds] = length.split(':').map(Number)
    const duration = minutes * 60 + seconds
    const id = `demo-${index + 1}`
    const scheduledAt = status === 'SCHEDULED' ? relative(index + 1) : null
    return {
      ...emptyMetadata, id, type, title, description: status === 'DRAFT' ? '' : `A new episode from our ${playlist} series.`,
      playlist, madeForKids: status === 'DRAFT' ? null : false, thumbnailMode: 'PROVIDED',
      thumbnail: { filename: `${image}.jpg`, driveFileId: `demo-image-${image}` },
      thumbnailApprovedAt: ['SCHEDULED', 'PUBLISHED'].includes(status) ? relative(-3) : null,
      media: { originalFilename: `${image}-${index + 1}.mp4`, driveFileId: `demo-video-${index + 1}`,
        fingerprint: id, duration, size: duration * 760_000, resolution: type === 'SHORT' ? '1080×1920' : '3840×2160' },
      status, scheduledAt, requestedAt: status === 'READY' ? relative(3) : scheduledAt,
      publishedAt: status === 'PUBLISHED' ? relative(-index - 1) : null,
      youtubeVideoId: ['SCHEDULED', 'PUBLISHED'].includes(status) ? `demo-${index + 1}` : null,
      youtubeUrl: null, error: status === 'FAILED' ? 'Video validation failed. Export an H.264 MP4 and replace the source file.' : null,
      retryCount: 0, createdBy: 'Content Manager', createdAt: relative(-index - 2), updatedAt: relative(-index - 1),
    }
  })
  return {
    content, activity: [
      { id: 'a1', contentId: 'demo-1', title: content[0].title, actor: 'Content Manager', action: 'Submitted for publishing', at: relative(-1, 15) },
      { id: 'a2', contentId: 'demo-2', title: content[1].title, actor: 'Administrator', action: 'Confirmed publishing schedule', at: relative(-1, 12) },
      { id: 'a3', contentId: 'demo-4', title: content[3].title, actor: 'Demo publisher', action: 'Video validation failed', detail: content[3].error ?? undefined, at: relative(-2) },
    ],
    lastAgentAt: relative(-1, 14), lastSyncAt: relative(-1, 14),
  }
}
