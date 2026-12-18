// Small helpers shared by every endpoint: JSON responses, body reading, CORS and the
// caller's address for rate limiting.

const DEFAULT_ORIGINS = [
  'https://mariam899776.github.io',
  'http://localhost:8000',
  'http://127.0.0.1:8000'
]

function allowedOrigins() {
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return DEFAULT_ORIGINS.concat(extra)
}

export function json(res, status, body, headers = {}) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value)
  res.end(JSON.stringify(body))
}

export function fail(res, status, code, message) {
  json(res, status, { error: code, message })
}

export function methodGuard(req, res, methods) {
  if (methods.includes(req.method)) return true
  res.setHeader('Allow', methods.join(', '))
  fail(res, 405, 'method_not_allowed', 'That method is not allowed on this endpoint.')
  return false
}

// Public endpoints answer the browser's preflight and allow the GitHub Pages copy of
// the site to call them. Admin endpoints deliberately do not: the admin page only ever
// talks to its own origin.
export function publicCors(req, res) {
  const origin = req.headers.origin
  if (origin && allowedOrigins().includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Max-Age', '600')
  }
}

export function preflight(req, res) {
  publicCors(req, res)
  res.statusCode = 204
  res.end()
}

export async function readJson(req, limit = 16 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) {
      const err = new Error('payload_too_large')
      err.status = 413
      throw err
    }
    chunks.push(chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  try {
    const body = JSON.parse(raw)
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      const err = new Error('bad_json')
      err.status = 400
      throw err
    }
    return body
  } catch (err) {
    if (err.status) throw err
    const bad = new Error('bad_json')
    bad.status = 400
    throw bad
  }
}

export function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for']
  if (typeof forwarded === 'string' && forwarded.length) return forwarded.split(',')[0].trim()
  if (Array.isArray(forwarded) && forwarded.length) return String(forwarded[0]).split(',')[0].trim()
  return req.socket?.remoteAddress || 'unknown'
}

export function handleError(res, err) {
  const status = err?.status && Number.isInteger(err.status) ? err.status : 500
  if (status >= 500) console.error(err)
  const messages = {
    database_not_configured: 'The booking database is not reachable right now.',
    payload_too_large: 'That request was too large.',
    bad_json: 'That request body is not valid JSON.'
  }
  fail(res, status, err?.message || 'server_error', messages[err?.message] || 'Something went wrong. Please try again.')
}
