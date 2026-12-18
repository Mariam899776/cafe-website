// Signing in, signing out and checking the session. They share one file because Vercel's
// free plan counts every function in a deployment, and three tiny functions is a waste.
import { json, methodGuard, fail, readJson, clientIp, handleError } from '../../server/http.js'
import { adminByUsername } from '../../server/queries.js'
import { verifyPassword, startSession, endSession, currentAdmin } from '../../server/auth.js'
import { hit } from '../../server/rate-limit.js'

export default async function handler(req, res) {
  if (!methodGuard(req, res, ['GET', 'POST', 'DELETE'])) return
  try {
    if (req.method === 'GET') {
      const admin = await currentAdmin(req)
      if (!admin) return json(res, 401, { ok: false })
      return json(res, 200, { ok: true, username: admin.username, expiresAt: admin.expires_at })
    }

    if (req.method === 'DELETE') {
      await endSession(req, res)
      return json(res, 200, { ok: true })
    }

    const ip = clientIp(req)
    // Six attempts every quarter of an hour, counted per connection.
    const limit = await hit(`login:ip:${ip}`, 6, 900)
    if (!limit.allowed) return fail(res, 429, 'rate_limited', 'Too many sign-in attempts. Try again in a few minutes.')

    const body = await readJson(req, 4 * 1024)
    const password = typeof body.password === 'string' ? body.password : ''
    const username = typeof body.username === 'string' && body.username.trim() ? body.username.trim() : 'owner'
    if (!password || password.length > 200) return fail(res, 400, 'bad_password', 'Enter the admin password.')

    const admin = await adminByUsername(username)
    const ok = admin ? await verifyPassword(password, admin.password_hash) : false
    if (!ok) return fail(res, 401, 'invalid_credentials', 'That password is not right.')

    await startSession(req, res, admin.id)
    json(res, 200, { ok: true, username: admin.username })
  } catch (err) {
    handleError(res, err)
  }
}
