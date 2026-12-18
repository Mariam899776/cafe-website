import { json, methodGuard, handleError } from '../../server/http.js'
import { currentAdmin } from '../../server/auth.js'

export default async function handler(req, res) {
  if (!methodGuard(req, res, ['GET'])) return
  try {
    const admin = await currentAdmin(req)
    if (!admin) return json(res, 401, { ok: false })
    json(res, 200, { ok: true, username: admin.username, expiresAt: admin.expires_at })
  } catch (err) {
    handleError(res, err)
  }
}
