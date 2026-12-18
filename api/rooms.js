import { json, methodGuard, publicCors, preflight, handleError } from '../server/http.js'
import { getRooms } from '../server/queries.js'

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return preflight(req, res)
  publicCors(req, res)
  if (!methodGuard(req, res, ['GET'])) return
  try {
    const rooms = await getRooms({ activeOnly: true })
    json(res, 200, {
      rooms: rooms.map((r) => ({
        slug: r.slug,
        name: { en: r.name_en, ar: r.name_ar },
        desc: { en: r.desc_en, ar: r.desc_ar },
        priceHour: r.price_hour == null ? null : Number(r.price_hour),
        priceDay: r.price_day == null ? null : Number(r.price_day),
        maxPeople: r.max_people,
        imageKey: r.image_key
      }))
    })
  } catch (err) {
    handleError(res, err)
  }
}
