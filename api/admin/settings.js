import { json, methodGuard, fail, readJson, handleError } from '../../server/http.js'
import { requireAdmin } from '../../server/auth.js'
import { getSettings, saveSettings } from '../../server/queries.js'
import * as v from '../../server/validate.js'

export default async function handler(req, res) {
  if (!methodGuard(req, res, ['GET', 'PATCH'])) return
  try {
    await requireAdmin(req)

    if (req.method === 'GET') {
      return json(res, 200, { settings: await getSettings() })
    }

    const body = await readJson(req, 8 * 1024)
    const patch = {}
    if (body.open_hour !== undefined) {
      const open = v.int(body.open_hour, { min: 0, max: 23 })
      if (open == null) return fail(res, 400, 'bad_hours', 'Opening hour must be between 0 and 23.')
      patch.open_hour = open
    }
    if (body.close_hour !== undefined) {
      const close = v.int(body.close_hour, { min: 1, max: 24 })
      if (close == null) return fail(res, 400, 'bad_hours', 'Closing hour must be between 1 and 24.')
      patch.close_hour = close
    }
    if (body.address_en !== undefined) {
      const address = v.text(body.address_en, { min: 1, max: 120 })
      if (!address) return fail(res, 400, 'bad_address', 'Enter the address.')
      patch.address_en = address
    }
    if (body.address_ar !== undefined) {
      const address = v.text(body.address_ar, { min: 1, max: 120 })
      if (!address) return fail(res, 400, 'bad_address', 'Enter the address in Arabic.')
      patch.address_ar = address
    }
    if (body.whatsapp !== undefined) {
      const digits = String(body.whatsapp).replace(/[^\d]/g, '')
      if (!/^20\d{10}$/.test(digits)) return fail(res, 400, 'bad_whatsapp', 'Use the number in international form, such as 201021314935.')
      patch.whatsapp = digits
    }
    if (body.cafe_name !== undefined) {
      const name = v.text(body.cafe_name, { min: 1, max: 60 })
      if (!name) return fail(res, 400, 'bad_name', 'Enter the cafe name.')
      patch.cafe_name = name
    }
    if (!Object.keys(patch).length) return fail(res, 400, 'nothing', 'Nothing to save.')

    const before = await getSettings()
    const open = patch.open_hour ?? before.open_hour
    const close = patch.close_hour ?? before.close_hour
    if (open >= close) return fail(res, 400, 'bad_hours', 'Opening hour must be before closing hour.')

    const next = await saveSettings(patch)
    json(res, 200, { settings: next })
  } catch (err) {
    handleError(res, err)
  }
}
