// Every field that comes from the browser is checked here, on the server. The browser
// checks too, but only so the visitor gets a quick answer; this is the check that counts.

const CAIRO = 'Africa/Cairo'

export function todayInCairo() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CAIRO, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date())
  return parts // en-CA formats as YYYY-MM-DD
}

export function nowHourInCairo() {
  return Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: CAIRO, hour: '2-digit', hour12: false
  }).format(new Date()))
}

export function text(value, { min = 1, max = 200 } = {}) {
  if (typeof value !== 'string') return null
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  if (clean.length < min || clean.length > max) return null
  return clean
}

// Egyptian mobile numbers, written the ways people actually write them.
export function phone(value) {
  if (typeof value !== 'string') return null
  const digits = value.replace(/[\s\-().]/g, '')
  if (!/^(?:\+20|0020|0)?1[0125]\d{8}$/.test(digits)) return null
  return '0' + digits.replace(/^(?:\+20|0020|0)/, '')
}

export function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [y, m, d] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(y, m - 1, d))
  if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d) return null
  return value
}

export function hour(value) {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null
  if (!value.endsWith(':00')) return null
  return value
}

export function int(value, { min = 0, max = 100 } = {}) {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isInteger(n) || n < min || n > max) return null
  return n
}

export function oneOf(value, allowed) {
  return allowed.includes(value) ? value : null
}

export function slug(value) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9-]{0,30}$/.test(value)) return null
  return value
}

// How far ahead a booking may be made.
export const MAX_DAYS_AHEAD = 90

export function dateWithinRange(value) {
  const today = todayInCairo()
  if (value < today) return 'past'
  const limit = new Date(today + 'T00:00:00Z')
  limit.setUTCDate(limit.getUTCDate() + MAX_DAYS_AHEAD)
  if (value > limit.toISOString().slice(0, 10)) return 'too_far'
  return null
}
