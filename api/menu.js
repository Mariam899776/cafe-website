import { json, methodGuard, publicCors, preflight, handleError } from '../server/http.js'
import { getMenu, getSettings } from '../server/queries.js'

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return preflight(req, res)
  publicCors(req, res)
  if (!methodGuard(req, res, ['GET'])) return
  try {
    const [items, settings] = await Promise.all([getMenu(), getSettings()])
    json(res, 200, {
      currency: settings.currency,
      items: items.map((i) => ({
        id: i.id,
        name: { en: i.name_en, ar: i.name_ar },
        category: i.category,
        price: Number(i.price),
        imageKey: i.image_key
      }))
    })
  } catch (err) {
    handleError(res, err)
  }
}
