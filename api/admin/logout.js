import { json, methodGuard, handleError } from '../../server/http.js'
import { endSession } from '../../server/auth.js'

export default async function handler(req, res) {
  if (!methodGuard(req, res, ['POST'])) return
  try {
    await endSession(req, res)
    json(res, 200, { ok: true })
  } catch (err) {
    handleError(res, err)
  }
}
