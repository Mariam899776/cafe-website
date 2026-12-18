import { json, methodGuard, fail, readJson, handleError } from '../../server/http.js'
import { requireAdmin } from '../../server/auth.js'
import { q } from '../../server/db.js'
import { getRooms } from '../../server/queries.js'
import * as v from '../../server/validate.js'

export default async function handler(req, res) {
  if (!methodGuard(req, res, ['GET', 'PATCH'])) return
  try {
    await requireAdmin(req)

    if (req.method === 'GET') {
      const rooms = await getRooms({ activeOnly: false })
      return json(res, 200, { rooms })
    }

    const slug = v.slug(String((req.query || {}).slug || ''))
    if (!slug) return fail(res, 400, 'bad_room', 'Unknown booking type.')
    const body = await readJson(req, 8 * 1024)
    const current = (await q(`SELECT * FROM rooms WHERE slug = $1`, [slug]))[0]
    if (!current) return fail(res, 404, 'not_found', 'No such booking type.')

    const next = {
      name_en: body.name_en === undefined ? current.name_en : v.text(body.name_en, { min: 1, max: 60 }),
      name_ar: body.name_ar === undefined ? current.name_ar : v.text(body.name_ar, { min: 1, max: 60 }),
      desc_en: body.desc_en === undefined ? current.desc_en : v.text(body.desc_en, { min: 0, max: 160 }),
      desc_ar: body.desc_ar === undefined ? current.desc_ar : v.text(body.desc_ar, { min: 0, max: 160 }),
      price_hour: body.price_hour === undefined ? current.price_hour : v.int(body.price_hour, { min: 0, max: 100000 }),
      price_day: body.price_day === undefined ? current.price_day : body.price_day === null ? null : v.int(body.price_day, { min: 0, max: 100000 }),
      max_people: body.max_people === undefined ? current.max_people : v.int(body.max_people, { min: 1, max: 50 }),
      active: body.active === undefined ? current.active : Boolean(body.active)
    }
    if (!next.name_en || !next.name_ar || next.max_people == null) {
      return fail(res, 400, 'bad_room', 'That change is not valid.')
    }
    if (next.price_hour == null && next.price_day == null) {
      return fail(res, 400, 'no_price', 'Set an hourly price or a day price.')
    }

    const [row] = await q(
      `UPDATE rooms SET name_en = $2, name_ar = $3, desc_en = $4, desc_ar = $5,
              price_hour = $6, price_day = $7, max_people = $8, active = $9
       WHERE slug = $1 RETURNING *`,
      [slug, next.name_en, next.name_ar, next.desc_en || '', next.desc_ar || '', next.price_hour, next.price_day, next.max_people, next.active]
    )
    json(res, 200, { room: row })
  } catch (err) {
    handleError(res, err)
  }
}
