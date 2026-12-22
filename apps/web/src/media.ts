import type { Media, Thumbnail } from '@cockpit/shared'

const database = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('publishing-cockpit-media', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('files')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(new Error('Browser media storage is unavailable.'))
})

export async function writeMedia(files: { id: string; file: File }[], remove = false) {
  if (!files.length) return
  const db = await database()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('files', 'readwrite')
      const store = transaction.objectStore('files')
      for (const { id, file } of files) {
        if (remove) store.delete(id)
        else store.put(file, id)
      }
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(new Error('Media could not be saved to browser storage. Check available space.'))
    })
  } finally { db.close() }
}

export async function readMedia(id: string) {
  const db = await database()
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const request = db.transaction('files').objectStore('files').get(id)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  } finally { db.close() }
}

export async function inspectVideo(file: File): Promise<Media> {
  if (!file.type.startsWith('video/') && !/\.(mp4|mov|webm|m4v|ogv)$/i.test(file.name)) throw new Error('Choose a video file.')
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.preload = 'metadata'
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('Video metadata could not be read in time.')), 12000)
      video.onloadedmetadata = () => { window.clearTimeout(timeout); resolve() }
      video.onerror = () => { window.clearTimeout(timeout); reject(new Error('Your browser could not read this video. Try MP4 or WebM.')) }
      video.src = url
    })
    if (!Number.isFinite(video.duration) || !video.videoWidth || !video.videoHeight || video.duration <= 0) {
      throw new Error('This file has no readable video duration or resolution.')
    }
    // Hash fixed-size chunks to avoid loading a long source video into memory at once.
    const hashes: Uint8Array[] = []
    const chunkSize = 8 * 1024 * 1024
    for (let offset = 0; offset < file.size; offset += chunkSize) {
      const data = await file.slice(offset, offset + chunkSize).arrayBuffer()
      hashes.push(new Uint8Array(await crypto.subtle.digest('SHA-256', data)))
    }
    const combined = new Uint8Array(hashes.length * 32)
    hashes.forEach((hash, index) => combined.set(hash, index * 32))
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', combined))
    const fingerprint = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('')
    return {
      originalFilename: file.name, driveFileId: `local-${crypto.randomUUID()}`, size: file.size,
      duration: video.duration, resolution: `${video.videoWidth}×${video.videoHeight}`, fingerprint: `sha256-chunks-v1:${fingerprint}`,
    }
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

export function inspectThumbnail(file: File): Promise<Thumbnail> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return Promise.reject(new Error('Choose a JPEG, PNG, or WebP thumbnail.'))
  const url = URL.createObjectURL(file)
  const image = new Image()
  return new Promise<Thumbnail>((resolve, reject) => {
    image.onload = () => resolve({ filename: file.name, driveFileId: `local-${crypto.randomUUID()}` })
    image.onerror = () => reject(new Error('This thumbnail could not be opened.'))
    image.src = url
  }).finally(() => URL.revokeObjectURL(url))
}
