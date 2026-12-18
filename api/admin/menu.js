// The menu the public page shows, editable from the admin page.
import { json, methodGuard, fail, readJson, handleError } from '../../server/http.js'
import { requireAdmin } from '../../server/auth.js'
import { q } from '../../server/db.js'
import { getMenu } from '../../server/queries.js'
import * as v from '../../server/validate.js'

const CATEGORIES = ['hot', 'cold', 'sweet']
const IMAGE_KEYS = ['espresso', 'cappuccino', 'latte', 'tea', 'icedcoffee', 'juice', 'cake', 'cheesecake', 'croissant', 'cookies']

export default async function handler(req, res) {
  if (!methodGuard(req, res, ['GET', 'POST', 'PATCH', 'DELETE'])) return
  try {
    await requireAdmin(req)
    const params = req.query || {}

    if (req.method === 'GET') {
      const items = await getMenu({ includeHidden: true })
      return json(res, 200, { items, imageKeys: IMAGE_KEYS })
    }

    if (req.method === 'POST') {
      const body = await readJson(req, 8 * 1024)
      const nameEn = v.text(body.name_en, { min: 1, max: 60 })
      const nameAr = v.text(body.name_ar, { min: 1, max: 60 })
      const category = v.oneOf(body.category, CATEGORIES)
      const price = v.int(body.price, { min: 0, max: 100000 })
      const imageKey = v.oneOf(body.image_key, IMAGE_KEYS) || 'espresso'
      if (!nameEn || !nameAr || !category || price == null) {
        return fail(res, 400, 'bad_item', 'Name, category and price are required.')
      }
      const [row] = await q(
        `INSERT INTO menu_items (name_en, name_ar, category, price, image_key, available, sort)
         VALUES ($1, $2, $3, $4, $5, true, coalesce((SELECT max(sort) + 1 FROM menu_items), 1))
         RETURNING *`,
        [nameEn, nameAr, category, price, imageKey]
      )
      return json(res, 201, { item: row })
    }

    const id = v.int(params.id, { min: 1, max: 1000000 })
    if (id == null) return fail(res, 400, 'bad_id', 'Unknown menu item.')

    if (req.method === 'PATCH') {
      const body = await readJson(req, 8 * 1024)
      const current = (await q(`SELECT * FROM menu_items WHERE id = $1`, [id]))[0]
      if (!current) return fail(res, 404, 'not_found', 'No such menu item.')
      const merged = {
        name_en: body.name_en === undefined ? current.name_en : v.text(body.name_en, { min: 1, max: 60 }),
        name_ar: body.name_ar === undefined ? current.name_ar : v.text(body.name_ar, { min: 1, max: 60 }),
        category: body.category === undefined ? current.category : v.oneOf(body.category, CATEGORIES),
        price: body.price === undefined ? Number(current.price) : v.int(body.price, { min: 0, max: 100000 }),
        image_key: body.image_key === undefined ? current.image_key : v.oneOf(body.image_key, IMAGE_KEYS),
        available: body.available === undefined ? current.available : Boolean(body.available)
      }
      if (!merged.name_en || !merged.name_ar || !merged.category || merged.price == null || !merged.image_key) {
        return fail(res, 400, 'bad_item', 'That change is not valid.')
      }
      const [row] = await q(
        `UPDATE menu_items SET name_en = $2, name_ar = $3, category = $4, price = $5,
                image_key = $6, available = $7
         WHERE id = $1 RETURNING *`,
        [id, merged.name_en, merged.name_ar, merged.category, merged.price, merged.image_key, merged.available]
      )
      return json(res, 200, { item: row })
    }

    const removed = await q(`DELETE FROM menu_items WHERE id = $1 RETURNING id`, [id])
    if (!removed.length) return fail(res, 404, 'not_found', 'No such menu item.')
    json(res, 200, { deleted: removed[0].id })
  } catch (err) {
    handleError(res, err)
  }
}
