import { ArrowDownUp, ChevronRight, Film, Search, SlidersHorizontal, Zap } from 'lucide-react'
import { useState } from 'react'
import { statuses, statusLabels } from '@cockpit/shared'
import type { Content, TimeZone } from '@cockpit/shared'
import { dateLabel } from '../time'
import { Badge, Empty, Thumbnail } from './common'

export function ContentTable({ items, zone, recent = false, initialSearch = '', initialStatus = '' }: {
  items: Content[]; zone: TimeZone; recent?: boolean; initialSearch?: string; initialStatus?: string
}) {
  const [search, setSearch] = useState(initialSearch)
  const [status, setStatus] = useState(initialStatus)
  const [type, setType] = useState('')
  const [sort, setSort] = useState('newest')
  const query = search.trim().toLocaleLowerCase()
  const filtered = items.filter(item =>
    (!status || item.status === status) && (!type || item.type === type) &&
    (!query || [item.title, item.description, item.media?.originalFilename, item.playlist].some(value => value?.toLocaleLowerCase().includes(query))),
  ).sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) :
    sort === 'oldest' ? a.updatedAt.localeCompare(b.updatedAt) : b.updatedAt.localeCompare(a.updatedAt))
  const visible = recent ? filtered.slice(0, 5) : filtered
  return <>
    <div className="table-controls">
      <label className="search-field"><Search size={16} /><input placeholder="Search content..." aria-label="Search content" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <label className="select-field"><SlidersHorizontal size={15} /><select aria-label="Filter by status" value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option>{statuses.map(value => <option key={value} value={value}>{statusLabels[value]}</option>)}</select></label>
      {!recent && <label className="select-field"><select aria-label="Filter by type" value={type} onChange={event => setType(event.target.value)}><option value="">All types</option><option value="VIDEO">Video</option><option value="SHORT">Short</option></select></label>}
      <label className="select-field sort-field"><ArrowDownUp size={15} /><select aria-label="Sort content" value={sort} onChange={event => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="title">Title A–Z</option></select></label>
    </div>
    {visible.length ? <div className="table-scroll"><table>
      <thead><tr><th>Content</th><th>Type</th><th>Status</th><th>Updated</th><th aria-label="Open submission" /></tr></thead>
      <tbody>{visible.map(item => <tr key={item.id}>
        <td><a className="content-link" href={`#/content/${item.id}`}><Thumbnail item={item} /><span><strong>{item.title || 'Untitled draft'}</strong><small>{item.playlist || 'No playlist'}</small></span></a></td>
        <td><span className="type-label">{item.type === 'SHORT' ? <Zap size={14} /> : <Film size={14} />}{item.type === 'SHORT' ? 'Short' : 'Video'}</span></td>
        <td><Badge status={item.status} /></td>
        <td className="table-date">{dateLabel(item.updatedAt, zone)}</td>
        <td><a className="row-arrow" href={`#/content/${item.id}`} aria-label={`Open ${item.title || 'draft'}`}><ChevronRight size={17} /></a></td>
      </tr>)}</tbody>
    </table></div> : <Empty text="No content matches these filters." />}
    <div className="table-footer">Showing {visible.length} of {filtered.length} {filtered.length === 1 ? 'item' : 'items'}</div>
  </>
}
