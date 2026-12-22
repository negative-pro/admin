import { ArrowLeft, ChevronLeft, ChevronRight, CircleAlert, History, Pencil, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { canEdit, canTransition, isProblem, timeZones } from '@cockpit/shared'
import type { Content, Role, TimeZone } from '@cockpit/shared'
import type { ContentRepository, Snapshot } from '../repository'
import { dateInput, dateKey, dateLabel, inputISOString } from '../time'
import { Badge, Empty, Heading, lengthLabel, useMediaUrl } from './common'
import { Button } from './ui/button'
import { Confirm } from './ui/confirm'
import { errorMessage } from './Editor'

export function Calendar({ items, zone }: { items: Content[]; zone: TimeZone }) {
  const today = dateKey(new Date().toISOString(), zone)
  const [month, setMonth] = useState(() => new Date(`${today.slice(0, 7)}-01T00:00:00Z`))
  const move = (offset: number) => setMonth(new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + offset, 1)))
  const offset = (month.getUTCDay() + 6) % 7
  const days = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate()
  const dates = Array.from({ length: Math.ceil((days + offset) / 7) * 7 }, (_, index) =>
    new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), index - offset + 1)).toISOString().slice(0, 10))
  const entries = items.flatMap(item => {
    if (item.publishedAt) return [{ item, date: item.publishedAt, label: 'Published' }]
    if (item.scheduledAt) return [{ item, date: item.scheduledAt, label: 'Scheduled' }]
    if (item.requestedAt) return [{ item, date: item.requestedAt, label: 'Requested' }]
    return []
  }).map(entry => ({ ...entry, day: dateKey(entry.date, zone) }))
    .sort((a, b) => a.date.localeCompare(b.date))
  const monthEntries = entries.filter(entry => entry.day.startsWith(month.toISOString().slice(0, 7)))
  return <>
    <div className="page-heading"><Heading title="Publishing calendar" description="Review requested, scheduled and published releases." /></div>
    <section className="card">
      <div className="card-heading"><div><h2>{new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(month)}</h2><p>{zone}</p></div>
        <div className="flex gap-2"><Button variant="outline" className="icon-button" aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={18} /></Button>
        <Button variant="outline" onClick={() => setMonth(new Date(`${today.slice(0, 7)}-01T00:00:00Z`))}>Today</Button>
        <Button variant="outline" className="icon-button" aria-label="Next month" onClick={() => move(1)}><ChevronRight size={18} /></Button></div>
      </div>
      <div className="calendar-scroll"><div className="calendar-grid">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <div className="weekday" key={day}>{day}</div>)}
        {dates.map(day => <div className={`calendar-day ${day.slice(0, 7) !== month.toISOString().slice(0, 7) ? 'outside-month' : ''}`} key={day}>
          <span className={day === today ? 'today' : ''}>{Number(day.slice(-2))}</span>
          {entries.filter(entry => entry.day === day).map(({ item, label, date }) =>
            <a className={`calendar-entry calendar-${label.toLowerCase()}`} key={item.id} href={`#/content/${item.id}`}><strong>{item.title || 'Untitled draft'}</strong><small>{label} · {dateLabel(date, zone, true)}</small></a>)}
        </div>)}
      </div></div>
      <div className="calendar-agenda">
        {monthEntries.length ? monthEntries.map(({ item, label, date }) =>
          <a className="list-row" href={`#/content/${item.id}`} key={item.id}>
            <span className="list-copy"><strong>{item.title || 'Untitled draft'}</strong><p>{label} · {dateLabel(date, zone, true)}</p></span>
            <ChevronRight className="muted" size={17} />
          </a>) : <Empty text="No releases this month." />}
      </div>
    </section>
  </>
}

export function Problems({ items }: { items: Content[] }) {
  const problems = items.filter(item => isProblem(item.status))
  return <>
    <div className="page-heading"><Heading title="Problems" description="Review failed uploads, blocked items and submissions returned for correction." /></div>
    <section className="card">
      {problems.length ? problems.map(item => <article className="list-row" key={item.id}>
        <span className="tile-icon orange"><CircleAlert size={19} /></span>
        <div className="list-copy"><a className="strong-link" href={`#/content/${item.id}`}>{item.title || 'Untitled draft'}</a><p>{item.error || 'Open the submission to review its status.'}</p><small>Retries: {item.retryCount}</small></div>
        <Badge status={item.status} />
      </article>) : <Empty text="No problems to review." />}
    </section>
  </>
}

export function ActivityList({ entries, zone }: { entries: Snapshot['activity']; zone: TimeZone }) {
  return entries.length ? <div>{entries.map(entry => <article className="list-row" key={entry.id}>
    <span className="tile-icon purple"><History size={17} /></span>
    <div className="list-copy"><strong>{entry.action}</strong><p>{entry.title} · {entry.actor}</p>{entry.detail && <small>{entry.detail}</small>}</div>
    <time className="muted text-sm" dateTime={entry.at}>{dateLabel(entry.at, zone, true)}</time>
  </article>)}</div> : <Empty text="No activity recorded yet." />
}

export function Settings({ zone, onZone, theme, onTheme, role, onRole, settings, preferences, repository, busy }: {
  zone: TimeZone; onZone: (zone: TimeZone | null) => void; theme: 'light' | 'dark'; onTheme: (theme: 'light' | 'dark') => void;
  role: Role; onRole?: (role: Role) => void; settings?: Snapshot['workspaceSettings']; preferences?: Snapshot['preferences'];
  repository: ContentRepository; busy: boolean
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const demo = repository.mode === 'demo'
  async function changeDefault(defaultTimeZone: TimeZone) {
    if (!settings) return
    setSaving(true)
    setError('')
    try { await repository.saveWorkspaceSettings?.({ ...settings, defaultTimeZone }) }
    catch (issue) { setError(errorMessage(issue)) }
    finally { setSaving(false) }
  }
  return <>
    <div className="page-heading"><Heading title="Settings" description={demo ? 'Manage local workspace preferences.' : 'Manage your preferences and the workspace time zone.'} /></div>
    {error && <div className="notice error" role="alert">{error}</div>}
    <section className="card padded form-card settings-card">
      <h2 className="flex items-center gap-2"><Settings2 size={19} /> Preferences</h2>
      <label>Time zone<select aria-label="Time zone" disabled={busy} value={demo ? zone : preferences?.timeZone ?? ''} onChange={event => onZone((event.target.value || null) as TimeZone | null)}>
        {!demo && <option value="">Workspace default</option>}{timeZones.map(value => <option key={value}>{value}</option>)}
      </select></label>
      <label>Appearance<select aria-label="Appearance" disabled={busy} value={theme} onChange={event => onTheme(event.target.value as 'light' | 'dark')}><option value="light">Light</option><option value="dark">Dark</option></select></label>
      {onRole && <><label>Demo role<select aria-label="Demo role" value={role} onChange={event => onRole(event.target.value as Role)}><option value="ADMIN">Administrator</option><option value="CONTENT_MANAGER">Content Manager</option></select></label>
        <p className="muted text-sm">Demo preferences and submissions are stored in this browser.</p></>}
    </section>
    {settings && <section className="card padded form-card settings-card mt-4">
      <h2>Workspace settings</h2>
      {role === 'ADMIN' ? <label>Default time zone<select aria-label="Default time zone" value={settings.defaultTimeZone} disabled={saving} onChange={event => void changeDefault(event.target.value as TimeZone)}>{timeZones.map(value => <option key={value}>{value}</option>)}</select></label>
        : <p className="muted text-sm">Default time zone · {settings.defaultTimeZone}</p>}
    </section>}
  </>
}

export function Details({ item, entries, role, zone, repository, onChange }: {
  item: Content; entries: Snapshot['activity']; role: Role; zone: TimeZone; repository: ContentRepository; onChange: () => void
}) {
  const [error, setError] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const demo = repository.mode === 'demo'
  const [schedule, setSchedule] = useState(dateInput(item.scheduledAt ?? item.requestedAt, zone))
  const thumbnail = useMediaUrl(item.thumbnail?.driveFileId)
  const video = useMediaUrl(item.media?.driveFileId)
  const history = entries.filter(entry => entry.contentId === item.id)
  const creator = demo ? item.createdBy : history.find(entry => entry.action === 'Created draft')?.actor
  const manage = async (action: Parameters<ContentRepository['manage']>[2]) => {
    setSaving(true)
    setError('')
    try {
      await repository.manage(role, item.id, action, item.revision)
      if (action.kind === 'delete') location.hash = '#/library'
      onChange()
    } catch (issue) { setError(errorMessage(issue)) }
    finally { setSaving(false) }
  }
  const time = (value: string | null) => value ? dateLabel(value, zone, true) : '—'
  const scheduleAllowed = demo && !!item.youtubeVideoId && (item.status === 'UPLOADED' || item.status === 'SCHEDULED')
  const operationalActions = !item.youtubeVideoId && (['READY', 'NEEDS_CORRECTION', 'ON_HOLD'] as const)
    .filter(status => canTransition(role, item.status, status) && (status !== 'READY' || demo || !!item.media))
  return <>
    <a className="text-link back-link" href="#/library"><ArrowLeft size={16} /> Back to library</a>
    <div className="page-heading"><Heading title={item.title || 'Untitled draft'} description={`${item.type === 'SHORT' ? 'Short' : 'Video'}${creator ? ` · Created by ${creator}` : ''}`} />
      <div className="flex items-center gap-2 flex-wrap"><Badge status={item.status} />{canEdit(role, item.status) && <Button asChild variant="outline"><a href={`#/content/${item.id}/edit`}><Pencil size={15} /> Edit content</a></Button>}</div>
    </div>
    {error && <div className="notice error" role="alert">{error}</div>}
    {item.error && <div className="notice error" role="status">{item.error}</div>}
    <div className="editor-grid">
      <section className="card padded details-card">
        <h2>Submission details</h2>
        <p className="prewrap">{item.description || 'No description'}</p>
        <dl>
          <div><dt>Source file</dt><dd>{item.media?.originalFilename ?? '—'}</dd></div>
          <div><dt>Video properties</dt><dd>{item.media ? `${lengthLabel(item.media.duration)} · ${item.media.resolution} · ${(item.media.size / 1e6).toFixed(1)} MB` : '—'}</dd></div>
          <div><dt>Language</dt><dd>{({ en: 'English', ar: 'Arabic', de: 'German', other: 'Other' })[item.language] ?? (item.language || '—')}</dd></div>
          <div><dt>Playlist</dt><dd>{item.playlist || '—'}</dd></div>
          <div><dt>Priority</dt><dd className="capitalize">{item.priority.toLowerCase()}</dd></div>
          <div><dt>Made for kids</dt><dd>{item.madeForKids === null ? '—' : item.madeForKids ? 'Yes' : 'No'}</dd></div>
          <div><dt>Requested</dt><dd>{time(item.requestedAt)}</dd></div>
          <div><dt>Confirmed schedule</dt><dd>{time(item.scheduledAt)}</dd></div>
          <div><dt>Published</dt><dd>{time(item.publishedAt)}</dd></div>
          <div><dt>YouTube video ID</dt><dd>{item.youtubeVideoId ?? '—'}</dd></div>
          <div><dt>Thumbnail preference</dt><dd className="capitalize">{item.thumbnailMode.toLowerCase().replaceAll('_', ' ')}</dd></div>
          <div><dt>Thumbnail approved</dt><dd>{time(item.thumbnailApprovedAt)}</dd></div>
          <div><dt>Retries</dt><dd>{item.retryCount}</dd></div>
          <div><dt>Time zone</dt><dd>{zone}</dd></div>
        </dl>
        {item.notes && <><h3>Internal notes</h3><p className="prewrap">{item.notes}</p></>}
      </section>
      <div className="editor-side">
        {(video || thumbnail) && <section className="card padded form-card"><h2>Media preview</h2>{video && <video className="preview-media" src={video} controls preload="metadata" aria-label="Source video preview" />}{thumbnail && <img className="preview-media" src={thumbnail} alt="Submission thumbnail" />}</section>}
        {role === 'ADMIN' && <fieldset disabled={saving} className="card padded form-card">
          <h2>Publishing controls</h2>
          {item.thumbnail && !item.thumbnailApprovedAt && <Button variant="outline" onClick={() => manage({ kind: 'approve' })}>Approve thumbnail</Button>}
          {scheduleAllowed && <>
            <label>Confirmed demo schedule <small>{zone}</small><input type="datetime-local" value={schedule} onChange={event => setSchedule(event.target.value)} /></label>
            <div className="flex gap-2 flex-wrap"><Button onClick={() => {
              try {
                const at = inputISOString(schedule, zone)
                if (!at) throw new Error('Choose a publishing time.')
                manage({ kind: 'schedule', at })
              } catch (issue) { setError(errorMessage(issue)) }
            }}>Confirm schedule</Button>{item.scheduledAt && <Button variant="outline" onClick={() => manage({ kind: 'schedule', at: null })}>Clear schedule</Button>}</div>
          </>}
          {operationalActions && operationalActions.includes('NEEDS_CORRECTION') &&
            <label>Correction reason<textarea rows={2} maxLength={1000} value={reason} onChange={event => setReason(event.target.value)} /></label>}
          <div className="flex gap-2 flex-wrap">{operationalActions && operationalActions.map(status =>
            <Button key={status} variant="outline" onClick={() => manage({ kind: 'status', status, detail: status === 'NEEDS_CORRECTION' ? reason : undefined })}>
              {status === 'READY' ? (isProblem(item.status) ? 'Queue retry' : 'Mark ready') : status === 'ON_HOLD' ? 'Put on hold' : 'Return for correction'}
            </Button>)}</div>
          <Confirm title="Delete this submission?" description="This removes the record from the workspace. Its activity history and original media are retained." onConfirm={() => void manage({ kind: 'delete' })} />
        </fieldset>}
      </div>
    </div>
    <section className="card mt-5"><div className="card-heading"><h2>Submission history</h2></div><ActivityList entries={history} zone={zone} /></section>
  </>
}
