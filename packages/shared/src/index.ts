import { z } from 'zod'

export const statuses = ['DRAFT', 'UPLOADING_TO_DRIVE', 'READY', 'PROCESSING', 'WAITING_FOR_APPROVAL', 'UPLOADING_TO_YOUTUBE', 'YOUTUBE_PROCESSING', 'UPLOADED', 'SCHEDULED', 'PUBLISHED', 'NEEDS_CORRECTION', 'FAILED', 'BLOCKED', 'ON_HOLD'] as const
export const thumbnailModes = ['PROVIDED', 'AI_ALLOWED', 'AI_REQUIRES_APPROVAL', 'EXTRACT_FRAME', 'DEFAULT', 'NO_AI'] as const
export const timeZones = ['Europe/Berlin', 'Asia/Beirut'] as const
export type TimeZone = typeof timeZones[number]
export type Status = typeof statuses[number]
export type Role = 'ADMIN' | 'CONTENT_MANAGER'

export const statusLabels: Record<Status, string> = {
  DRAFT: 'Draft', UPLOADING_TO_DRIVE: 'Uploading to Drive', READY: 'Ready to publish',
  PROCESSING: 'Processing', WAITING_FOR_APPROVAL: 'Waiting for approval',
  UPLOADING_TO_YOUTUBE: 'Uploading to YouTube', YOUTUBE_PROCESSING: 'YouTube processing',
  UPLOADED: 'Uploaded', SCHEDULED: 'Scheduled', PUBLISHED: 'Published',
  NEEDS_CORRECTION: 'Needs correction', FAILED: 'Failed', BLOCKED: 'Blocked', ON_HOLD: 'On hold',
}

const transitions: Record<Status, readonly Status[]> = {
  DRAFT: ['UPLOADING_TO_DRIVE', 'READY'],
  UPLOADING_TO_DRIVE: ['DRAFT', 'READY', 'NEEDS_CORRECTION', 'FAILED'],
  READY: ['PROCESSING', 'WAITING_FOR_APPROVAL', 'NEEDS_CORRECTION', 'BLOCKED', 'ON_HOLD'],
  PROCESSING: ['WAITING_FOR_APPROVAL', 'UPLOADING_TO_YOUTUBE', 'NEEDS_CORRECTION', 'FAILED', 'BLOCKED', 'ON_HOLD'],
  WAITING_FOR_APPROVAL: ['READY', 'NEEDS_CORRECTION', 'ON_HOLD'],
  UPLOADING_TO_YOUTUBE: ['YOUTUBE_PROCESSING', 'FAILED', 'BLOCKED'],
  YOUTUBE_PROCESSING: ['UPLOADED', 'FAILED', 'BLOCKED'],
  UPLOADED: ['SCHEDULED', 'PUBLISHED', 'FAILED'],
  SCHEDULED: ['UPLOADED', 'PUBLISHED', 'FAILED'],
  PUBLISHED: [],
  NEEDS_CORRECTION: ['UPLOADING_TO_DRIVE', 'READY', 'ON_HOLD'],
  FAILED: ['READY', 'NEEDS_CORRECTION', 'BLOCKED', 'ON_HOLD'],
  BLOCKED: ['READY', 'NEEDS_CORRECTION', 'ON_HOLD'],
  ON_HOLD: ['READY', 'NEEDS_CORRECTION'],
}
export const canEdit = (role: Role, status: Status) =>
  role === 'ADMIN' || status === 'DRAFT' || status === 'NEEDS_CORRECTION'
export const canTransition = (role: Role, from: Status, to: Status) =>
  transitions[from].includes(to) && (role === 'ADMIN' ||
    ((from === 'DRAFT' || from === 'NEEDS_CORRECTION' || from === 'UPLOADING_TO_DRIVE') &&
    (to === 'READY' || to === 'UPLOADING_TO_DRIVE' || to === 'DRAFT' || to === 'FAILED' || to === 'NEEDS_CORRECTION')))

const date = z.iso.datetime().nullable()
export const metadataSchema = z.object({
  type: z.enum(['VIDEO', 'SHORT']),
  title: z.string().max(100, 'Use 100 characters or fewer.'),
  description: z.string().max(5000, 'Use 5,000 characters or fewer.'),
  language: z.string().max(32),
  playlist: z.string().max(100),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH']),
  notes: z.string().max(3000),
  thumbnailMode: z.enum(thumbnailModes),
  madeForKids: z.boolean().nullable(),
  requestedAt: date,
})
export type Metadata = z.infer<typeof metadataSchema>
export const mediaSchema = z.object({
  originalFilename: z.string().min(1), driveFileId: z.string().min(1),
  duration: z.number().positive(), size: z.number().int().positive(),
  resolution: z.string().regex(/^\d+×\d+$/), fingerprint: z.string().min(1),
})
export type Media = z.infer<typeof mediaSchema>
export const thumbnailSchema = z.object({ driveFileId: z.string().min(1), filename: z.string().min(1) })
export type Thumbnail = z.infer<typeof thumbnailSchema>
export const contentSchema = metadataSchema.extend({
  id: z.string(), revision: z.number().int().positive().optional(), media: mediaSchema.nullable(), thumbnail: thumbnailSchema.nullable(),
  thumbnailApprovedAt: date, status: z.enum(statuses),
  youtubeVideoId: z.string().nullable(), youtubeUrl: z.url().nullable(),
  scheduledAt: date, publishedAt: date, error: z.string().nullable(),
  retryCount: z.number().int().nonnegative(), createdBy: z.string(),
  createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
})
export type Content = z.infer<typeof contentSchema>

export const submissionSchema = contentSchema.superRefine((item, ctx) => {
  const issue = (path: keyof Content, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
  if (!item.title.trim()) issue('title', 'Enter a title.')
  if (!item.description.trim()) issue('description', 'Enter a description.')
  if (!item.language.trim()) issue('language', 'Select a language.')
  if (item.madeForKids === null) issue('madeForKids', 'Select the audience setting.')
  if (!item.media) issue('media', 'Choose a video file.')
  if (item.media && item.type === 'SHORT' && item.media.duration > 60) issue('media', 'Shorts must be 60 seconds or less.')
  if (item.thumbnailMode === 'PROVIDED' && !item.thumbnail) issue('thumbnail', 'Choose a thumbnail image.')
})

export const isProblem = (status: Status) => ['FAILED', 'NEEDS_CORRECTION', 'BLOCKED'].includes(status)
export const isProcessing = (status: Status) => ['UPLOADING_TO_DRIVE', 'PROCESSING', 'UPLOADING_TO_YOUTUBE', 'YOUTUBE_PROCESSING'].includes(status)
