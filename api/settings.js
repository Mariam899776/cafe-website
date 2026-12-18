import { json, methodGuard, publicCors, preflight, handleError } from '../server/http.js'
import { getSettings } from '../server/queries.js'

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return preflight(req, res)
  publicCors(req, res)
  if (!methodGuard(req, res, ['GET'])) return
  try {
    const s = await getSettings()
    json(res, 200, {
      cafeName: s.cafe_name,
      openHour: s.open_hour,
      closeHour: s.close_hour,
      address: { en: s.address_en, ar: s.address_ar },
      whatsapp: s.whatsapp,
      currency: s.currency
    })
  } catch (err) {
    handleError(res, err)
  }
}
