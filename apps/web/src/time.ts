import type { TimeZone } from '@cockpit/shared'

export function dateKey(iso: string, timeZone: TimeZone) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
}

export function dateLabel(iso: string, timeZone: TimeZone, includeTime = false) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone, month: 'short', day: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}),
  }).format(new Date(iso))
}

export function dateInput(iso: string | null, timeZone: TimeZone) {
  if (!iso) return ''
  const time = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
  return `${dateKey(iso, timeZone)}T${time}`
}

export function inputISOString(value: string, timeZone: TimeZone) {
  if (!value) return null
  const wallTime = new Date(`${value}Z`).getTime()
  if (!Number.isFinite(wallTime)) throw new Error('Enter a valid date and time.')
  const candidates = new Set<string>()
  for (const hours of [-24, 0, 24]) {
    const probe = new Date(wallTime + hours * 3600000).toISOString()
    const offset = new Date(`${dateInput(probe, timeZone)}Z`).getTime() - Date.parse(probe)
    const candidate = new Date(wallTime - offset).toISOString()
    if (dateInput(candidate, timeZone) === value) candidates.add(candidate)
  }
  if (candidates.size !== 1) throw new Error('Choose an unambiguous time outside the daylight saving change.')
  return [...candidates][0]
}
