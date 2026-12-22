import { ArrowLeft, FileVideo, ImagePlus, Send, UploadCloud, X } from 'lucide-react'
import { canEdit, canTransition, thumbnailModes } from '@cockpit/shared'
import type { Content, Media, Metadata, Role, Thumbnail, TimeZone } from '@cockpit/shared'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { emptyMetadata } from '../demo'
import { inspectThumbnail, inspectVideo, writeMedia } from '../media'
import type { ContentRepository } from '../repository'
import { dateInput, inputISOString } from '../time'
import { Badge, Heading, lengthLabel, useMediaUrl } from './common'
import { Button } from './ui/button'

const modeLabels: Record<Metadata['thumbnailMode'], string> = {
  PROVIDED: 'Use uploaded thumbnail', AI_ALLOWED: 'Allow future AI generation',
  AI_REQUIRES_APPROVAL: 'Allow future AI generation with approval', EXTRACT_FRAME: 'Extract a video frame',
  DEFAULT: 'Use YouTube default', NO_AI: 'Do not use AI',
}

export function errorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'issues' in error && Array.isArray(error.issues)) {
    return error.issues.map(issue => issue.message).join(' ')
  }
  return error instanceof Error ? error.message : 'Something went wrong. Try again.'
}

function Dropzone({ accept, label, icon, disabled, choose }: {
  accept: string; label: string; icon: ReactNode; disabled: boolean; choose: (file: File) => void
}) {
  const [dragging, setDragging] = useState(false)
  return <label className={`dropzone ${dragging ? 'dragging' : ''}`}
    onDragOver={event => { event.preventDefault(); if (!disabled) setDragging(true) }}
    onDragLeave={() => setDragging(false)}
    onDrop={event => { event.preventDefault(); setDragging(false); if (!disabled && event.dataTransfer.files[0]) choose(event.dataTransfer.files[0]) }}>
    <input type="file" accept={accept} aria-label={label} disabled={disabled}
      onChange={event => { if (event.target.files?.[0]) choose(event.target.files[0]); event.target.value = '' }} />
    <span className="tile-icon purple">{icon}</span><strong>{label}</strong><small>Drag and drop or browse files</small>
  </label>
}

export function Editor({ item, role, zone, repository, onSaved }: {
  item?: Content; role: Role; zone: TimeZone; repository: ContentRepository; onSaved: (item: Content) => void
}) {
  const [form, setForm] = useState<Metadata>(item ?? emptyMetadata)
  const [expectedUpdatedAt] = useState(item?.updatedAt)
  const [expectedRevision] = useState(item?.revision)
  const [saving, setSaving] = useState(false)
  const demo = repository.mode === 'demo'
  const [editingZone] = useState(zone)
  const [requested, setRequested] = useState(dateInput(item?.requestedAt ?? null, editingZone))
  const [video, setVideo] = useState<{ file: File; media: Media }>()
  const [image, setImage] = useState<{ file: File; thumbnail: Thumbnail } | null>()
  const [progress, setProgress] = useState<number>()
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const videoUrl = useMediaUrl(item?.media?.driveFileId, video?.file)
  const imageUrl = useMediaUrl(image === null ? undefined : item?.thumbnail?.driveFileId, image?.file)
  const editable = !item || canEdit(role, item.status)
  const busy = saving || reading
  const canSubmit = canTransition(role, item?.status ?? 'DRAFT', 'READY') && !item?.youtubeVideoId && (demo || !!item?.media)
  const media = video?.media ?? item?.media
  const change = <K extends keyof Metadata>(key: K, value: Metadata[K]) => setForm(previous => ({ ...previous, [key]: value }))

  async function pick(file: File, kind: 'video' | 'image') {
    setError('')
    setReading(true)
    try {
      if (kind === 'video') setVideo({ file, media: await inspectVideo(file) })
      else {
        setImage({ file, thumbnail: await inspectThumbnail(file) })
        if (form.thumbnailMode === 'DEFAULT') change('thumbnailMode', 'PROVIDED')
      }
    } catch (issue) { setError(errorMessage(issue)) }
    finally { setReading(false) }
  }

  async function save(submit: boolean) {
    if (busy) return
    setError('')
    setSaving(true)
    const files = []
    if (video) files.push({ id: video.media.driveFileId, file: video.file })
    if (image) files.push({ id: image.thumbnail.driveFileId, file: image.file })
    let stored = false
    let saved: Content
    try {
      const metadata = { ...form, requestedAt: inputISOString(requested, editingZone) }
      if (files.length) {
        for (const step of [10, 25, 45, 70, 90]) {
          setProgress(step)
          await new Promise(resolve => setTimeout(resolve, 125))
        }
        await writeMedia(files)
        stored = true
        setProgress(100)
      }
      saved = await repository.save(role, { id: item?.id, expectedUpdatedAt, expectedRevision, metadata, media: video?.media, thumbnail: image === null ? null : image?.thumbnail, submit })
    } catch (issue) {
      if (stored) await writeMedia(files, true).catch(() => undefined)
      setError(errorMessage(issue))
      return
    } finally { setProgress(undefined); setSaving(false) }
    onSaved(saved)
  }

  return <>
    <a className="text-link back-link" href={item ? `#/content/${item.id}` : '#/library'}><ArrowLeft size={16} /> {item ? 'Back to details' : 'Back to library'}</a>
    <div className="page-heading"><Heading title={item ? 'Edit submission' : 'Upload content'} description={demo ? (item ? 'Update your source files and publishing metadata.' : 'Add a video or Short and prepare it for review.') : 'Save publishing metadata for your team.'} />{item && <Badge status={item.status} />}</div>
    {!editable ? <div className="notice" role="status">This submission is read-only for your role.</div> :
      <form onSubmit={event => { event.preventDefault(); void save(false) }}>
        {error && <div className="notice error" role="alert">{error}</div>}
        {!demo && !item?.media && <div className="notice">You can save a metadata draft. File uploads and submission require Google Drive.</div>}
        {saving && progress === undefined && <div className="notice" role="status">Saving submission…</div>}
        {reading && <div className="notice" role="status">Reading file metadata…</div>}
        {progress !== undefined && <div className="notice" role="status">Simulated upload · {progress}%<progress max={100} value={progress} aria-label="Simulated upload progress" /></div>}
        <fieldset disabled={busy} className="editor-grid">
          <section className="card padded form-card">
            <h2>Video details</h2>
            <label>Content type<select aria-label="Content type" value={form.type} onChange={event => change('type', event.target.value as Metadata['type'])}><option value="VIDEO">Video</option><option value="SHORT">Short</option></select></label>
            <label>Title<input maxLength={100} value={form.title} onChange={event => change('title', event.target.value)} placeholder="Enter your prepared title" /></label>
            <label>Description<textarea maxLength={5000} rows={5} value={form.description} onChange={event => change('description', event.target.value)} placeholder="Enter your prepared description" /></label>
            <div className="field-pair">
              <label>Language<select aria-label="Language" value={form.language} onChange={event => change('language', event.target.value)}><option value="">Select language</option><option value="en">English</option><option value="ar">Arabic</option><option value="de">German</option><option value="other">Other</option></select></label>
              <label>Playlist<input maxLength={100} value={form.playlist} onChange={event => change('playlist', event.target.value)} placeholder="Optional" /></label>
              <label>Priority<select aria-label="Priority" value={form.priority} onChange={event => change('priority', event.target.value as Metadata['priority'])}><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option></select></label>
              <label>Made for kids<select aria-label="Made for kids" value={form.madeForKids === null ? '' : String(form.madeForKids)} onChange={event => change('madeForKids', event.target.value ? event.target.value === 'true' : null)}><option value="">Select audience</option><option value="false">No</option><option value="true">Yes</option></select></label>
            </div>
            <label>Requested publishing time <small>{editingZone}</small><input type="datetime-local" value={requested} onChange={event => setRequested(event.target.value)} /></label>
            <label>Internal notes<textarea rows={3} maxLength={3000} value={form.notes} onChange={event => change('notes', event.target.value)} placeholder="Optional notes for your team" /></label>
          </section>
          <div className="editor-side">
            <section className="card padded form-card">
              <h2>Source video</h2>
              {videoUrl && <video className="preview-media" src={videoUrl} controls preload="metadata" aria-label="Source video preview" />}
              {media && <div className="file-summary"><FileVideo size={18} /><span><strong>{media.originalFilename}</strong><small>{lengthLabel(media.duration)} · {media.resolution} · {(media.size / 1e6).toFixed(1)} MB</small></span>{video && <Button className="icon-button" variant="ghost" aria-label="Discard replacement" onClick={() => setVideo(undefined)}><X size={17} /></Button>}</div>}
              {!demo ? <p className="muted text-sm">Source uploads will be available when Google Drive is connected.</p> : item?.youtubeVideoId ? <p className="muted text-sm">Source replacement is locked after a YouTube upload.</p> :
                <Dropzone accept="video/*,.mov,.mp4,.webm" label={media ? 'Replace source video' : 'Choose a video'} disabled={busy} icon={<UploadCloud size={21} />} choose={file => void pick(file, 'video')} />}
            </section>
            <section className="card padded form-card">
              <h2>Thumbnail</h2>
              {imageUrl && <img className="preview-media" src={imageUrl} alt="Thumbnail preview" />}
              {demo && <Dropzone accept="image/jpeg,image/png,image/webp" label={imageUrl ? 'Replace thumbnail' : 'Choose a thumbnail'} disabled={busy} icon={<ImagePlus size={21} />} choose={file => void pick(file, 'image')} />}
              {demo && imageUrl && <Button variant="outline" onClick={() => setImage(null)}>Remove thumbnail</Button>}
              <label>Thumbnail preference<select aria-label="Thumbnail preference" value={form.thumbnailMode} onChange={event => change('thumbnailMode', event.target.value as Metadata['thumbnailMode'])}>{thumbnailModes.map(mode => <option value={mode} key={mode}>{modeLabels[mode]}</option>)}</select></label>
              <small>Thumbnail preferences are recorded for the publishing workflow.</small>
            </section>
          </div>
        </fieldset>
        <div className="form-actions"><Button type="submit" variant="outline" disabled={busy}>{item && item.status !== 'DRAFT' ? 'Save changes' : 'Save draft'}</Button>{canSubmit && <Button disabled={busy} onClick={() => void save(true)}><Send size={16} /> Submit for publishing</Button>}</div>
      </form>}
  </>
}
