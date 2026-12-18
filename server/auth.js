// Admin authentication: a scrypt password hash in the database, and an opaque session
// token whose SHA-256 is stored server-side. Nothing about the password or the token
// ever reaches the browser beyond the token itself in an HttpOnly cookie.
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { q } from './db.js'

const scrypt = promisify(scryptCb)
const KEYLEN = 64
const COOKIE = 'cc_admin'
const SESSION_HOURS = 12

export async function hashPassword(password) {
  const salt = randomBytes(16)
  const derived = await scrypt(password, salt, KEYLEN)
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`
}

export async function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$')
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false
  const salt = Buffer.from(parts[1], 'hex')
  const expected = Buffer.from(parts[2], 'hex')
  const derived = await scrypt(password, salt, KEYLEN)
  if (derived.length !== expected.length) return false
  return timingSafeEqual(derived, expected)
}

function tokenHash(token) {
  return createHash('sha256').update(token).digest('hex')
}

export function parseCookies(header) {
  const out = {}
  if (!header) return out
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim())
  }
  return out
}

function isHttps(req) {
  const proto = req.headers['x-forwarded-proto']
  return proto === 'https' || Boolean(req.socket?.encrypted)
}

export async function startSession(req, res, adminId) {
  const token = randomBytes(32).toString('hex')
  await q(
    `INSERT INTO sessions (token_hash, admin_id, expires_at)
     VALUES ($1, $2, now() + ($3 || ' hours')::interval)`,
    [tokenHash(token), adminId, String(SESSION_HOURS)]
  )
  const parts = [
    `${COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_HOURS * 3600}`
  ]
  if (isHttps(req)) parts.push('Secure')
  res.setHeader('Set-Cookie', parts.join('; '))
  return token
}

export async function endSession(req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE]
  if (token) await q(`DELETE FROM sessions WHERE token_hash = $1`, [tokenHash(token)])
  const parts = [`${COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0']
  if (isHttps(req)) parts.push('Secure')
  res.setHeader('Set-Cookie', parts.join('; '))
}

export async function currentAdmin(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE]
  if (!token) return null
  const rows = await q(
    `SELECT a.id, a.username, s.expires_at
     FROM sessions s JOIN admin_users a ON a.id = s.admin_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash(token)]
  )
  return rows[0] || null
}

export async function requireAdmin(req) {
  const admin = await currentAdmin(req)
  if (!admin) {
    const err = new Error('unauthorized')
    err.status = 401
    throw err
  }
  return admin
}
