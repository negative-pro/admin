import { Film, Inbox } from 'lucide-react'
import { statusLabels } from '@cockpit/shared'
import type { Content, Status } from '@cockpit/shared'
import { useEffect, useState } from 'react'
import { readMedia } from '../media'

export function Badge({ status }: { status: Status }) {
  return <span className={`badge badge-${status.toLowerCase()}`}><i />{statusLabels[status]}</span>
}
export function Empty({ text }: { text: string }) {
  return <div className="empty"><Inbox size={25} /><p>{text}</p></div>
}
export function useMediaUrl(id?: string, file?: File) {
  const [loaded, setLoaded] = useState<{ id?: string; file?: File; url: string }>()
  useEffect(() => {
    let current = true
    let url: string | undefined
    const load = async () => {
      const blob = file ?? (id?.startsWith('local-') ? await readMedia(id) : undefined)
      if (!current || !blob) return
      url = URL.createObjectURL(blob)
      setLoaded({ id, file, url })
    }
    void load().catch(() => undefined)
    return () => { current = false; if (url) URL.revokeObjectURL(url) }
  }, [id, file])
  if (!file && id?.startsWith('demo-image-')) return `${import.meta.env.BASE_URL}demo/${id.slice(11)}.jpg`
  return loaded && loaded.id === id && loaded.file === file ? loaded.url : undefined
}
export function lengthLabel(seconds: number) {
  const total = Math.floor(seconds)
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
export function Thumbnail({ item }: { item: Content }) {
  const url = useMediaUrl(item.thumbnail?.driveFileId)
  return <span className="thumbnail">
    {url ? <img src={url} alt="" /> : <Film size={18} />}
    {item.media && <span className="duration">{lengthLabel(item.media.duration)}</span>}
  </span>
}
export function Heading({ title, description }: { title: string; description: string }) {
  return <div><h1>{title}</h1><p className="page-description">{description}</p></div>
}
