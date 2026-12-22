import { Activity, ArrowRight, CalendarDays, CircleAlert, CircleCheck, Clock3, Layers3, Send, Video } from 'lucide-react'
import { isProcessing, submissionSchema } from '@cockpit/shared'
import type { TimeZone } from '@cockpit/shared'
import type { Snapshot } from '../repository'
import { dateLabel } from '../time'
import { Button } from './ui/button'
import { ContentTable } from './ContentTable'
import { Empty } from './common'

export function Dashboard({ data, zone }: { data: Snapshot; zone: TimeZone }) {
  const { content } = data
  const count = (status: string) => content.filter(item => item.status === status).length
  const missing = content.filter(item => !submissionSchema.safeParse(item).success).length
  const upcoming = content.filter(item => item.status === 'SCHEDULED' && item.scheduledAt && Date.parse(item.scheduledAt) >= Date.now())
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? '')).slice(0, 3)
  const metrics = [
    { label: 'Total content', value: content.length, hint: `${count('DRAFT')} drafts`, icon: Layers3, tone: 'purple', href: '#/library' },
    { label: 'Ready to publish', value: count('READY'), hint: `${content.filter(item => isProcessing(item.status)).length} processing`, icon: Send, tone: 'blue', href: '#/library?status=READY' },
    { label: 'Scheduled', value: count('SCHEDULED'), hint: `${count('PUBLISHED')} published`, icon: CalendarDays, tone: 'violet', href: '#/calendar' },
    { label: 'Failed', value: count('FAILED'), hint: `${missing} missing information`, icon: CircleAlert, tone: 'orange', href: '#/problems' },
  ]
  return <>
    <section className="hero">
      <div className="hero-content">
        <h1>Publishing overview</h1>
        <p>Manage your YouTube content from draft to published.</p>
        <Button asChild className="hero-button"><a href="#/upload"><Video size={17} /> Upload content <ArrowRight size={16} /></a></Button>
      </div>
      <div className="hero-art" aria-hidden="true"><div className="hero-orbit"><div className="hero-video"><Video size={49} strokeWidth={1.5} /></div></div></div>
    </section>
    <div className="metrics">{metrics.map(({ label, value, hint, icon: Icon, tone, href }) =>
      <a href={href} className="metric card" key={label}>
        <div className="metric-top"><span className={`tile-icon ${tone}`}><Icon size={19} /></span><ArrowRight className="metric-arrow" size={16} /></div>
        <div className="metric-value">{value}</div><div className="metric-label">{label}</div><div className="metric-hint">{hint}</div>
      </a>)}</div>
    <div className="dashboard-grid">
      <section className="card recent-card">
        <div className="card-heading"><div><h2>Recent content</h2><p>Latest updates across your library</p></div><a className="text-link" href="#/library">View library <ArrowRight size={15} /></a></div>
        <ContentTable items={content} zone={zone} recent />
      </section>
      <aside className="dashboard-side">
        <section className="card">
          <div className="card-heading"><div><h2>Upcoming</h2><p>Confirmed publishing schedule</p></div><CalendarDays className="muted shrink-0" size={19} /></div>
          {upcoming.length ? <div className="upcoming-list">{upcoming.map(item => {
            const date = new Date(item.scheduledAt!)
            const [month, day] = new Intl.DateTimeFormat('en-US', { timeZone: zone, month: 'short', day: 'numeric' }).format(date).split(' ')
            return <a className="upcoming-row" href={`#/content/${item.id}`} key={item.id}>
              <span className="day-tile"><small>{month}</small><strong>{day}</strong></span>
              <span><strong>{item.title}</strong><small>{dateLabel(item.scheduledAt!, zone, true)}</small></span>
            </a>
          })}</div> : <Empty text="No upcoming releases." />}
          <div className="side-footer"><a className="text-link" href="#/calendar">View calendar <ArrowRight size={15} /></a></div>
        </section>
        <section className="card">
          <div className="card-heading"><div><h2>Publisher activity</h2><p>Demo execution and sync history</p></div><Activity className="muted shrink-0" size={19} /></div>
          <div className="publisher-rows">
            <div><span className="tile-icon green"><CircleCheck size={17} /></span><span><strong>Last agent execution</strong><small>{data.lastAgentAt ? dateLabel(data.lastAgentAt, zone, true) : 'No executions'}</small></span></div>
            <div><span className="tile-icon purple"><Clock3 size={17} /></span><span><strong>Last YouTube sync</strong><small>{data.lastSyncAt ? dateLabel(data.lastSyncAt, zone, true) : 'No synchronizations'}</small></span></div>
          </div>
        </section>
      </aside>
    </div>
  </>
}
