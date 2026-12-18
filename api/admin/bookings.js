// Reading and changing bookings. Every method here starts with requireAdmin, so the
// browser cannot get at it by hiding or showing anything on the page.
import { json, methodGuard, fail, readJson, handleError } from '../../server/http.js'
import { requireAdmin } from '../../server/auth.js'
import { listBookings, setBookingStatus, deleteBooking, getBooking } from '../../server/queries.js'
import * as v from '../../server/validate.js'

export default async function handler(req, res) {
  if (!methodGuard(req, res, ['GET', 'PATCH', 'DELETE'])) return
  try {
    await requireAdmin(req)
    const params = req.query || {}

    if (req.method === 'GET') {
      const status = params.status ? v.oneOf(String(params.status), ['pending', 'confirmed', 'cancelled']) : null
      if (params.status && !status) return fail(res, 400, 'bad_status', 'Unknown status filter.')
      const from = params.from ? v.date(String(params.from)) : null
      const to = params.to ? v.date(String(params.to)) : null
      const search = params.q ? v.text(String(params.q), { min: 1, max: 60 }) : null
      const rows = await listBookings({ status, from, to, q: search })
      return json(res, 200, {
        bookings: rows.map((b) => ({
          ref: b.ref,
          name: b.customer_name,
          phone: b.phone,
          date: b.date,
          start: String(b.start_time).slice(0, 5),
          hours: b.hours,
          people: b.people,
          total: Number(b.total),
          status: b.status,
          note: b.note,
          createdAt: b.created_at,
          room: { slug: b.room_slug, name: { en: b.room_name_en, ar: b.room_name_ar } }
        }))
      })
    }

    const ref = typeof params.ref === 'string' ? params.ref.toUpperCase() : ''
    if (!/^CC-[A-Z0-9]{6}$/.test(ref)) return fail(res, 400, 'bad_ref', 'That booking reference is not valid.')

    if (req.method === 'PATCH') {
      const body = await readJson(req, 4 * 1024)
      const status = v.oneOf(body.status, ['pending', 'confirmed', 'cancelled'])
      if (!status) return fail(res, 400, 'bad_status', 'Choose pending, confirmed or cancelled.')
      const updated = await setBookingStatus(ref, status)
      if (!updated) return fail(res, 404, 'not_found', 'No booking with that reference.')
      const booking = await getBooking(ref)
      return json(res, 200, { booking: { ref: booking.ref, status: booking.status } })
    }

    const removed = await deleteBooking(ref)
    if (!removed) return fail(res, 404, 'not_found', 'No booking with that reference.')
    json(res, 200, { deleted: removed.ref })
  } catch (err) {
    handleError(res, err)
  }
}
