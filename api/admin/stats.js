import { json, methodGuard, handleError } from '../../server/http.js'
import { requireAdmin } from '../../server/auth.js'
import { stats, bookingsToday } from '../../server/queries.js'

export default async function handler(req, res) {
  if (!methodGuard(req, res, ['GET'])) return
  try {
    await requireAdmin(req)
    const [data, today] = await Promise.all([stats(), bookingsToday()])
    json(res, 200, {
      totals: {
        today: Number(data.totals.today_count),
        pending: Number(data.totals.pending),
        upcoming: Number(data.totals.upcoming),
        week: Number(data.totals.week_count),
        confirmed: Number(data.totals.confirmed_total),
        bookedValue: Number(data.totals.booked_value),
        confirmedValue: Number(data.totals.confirmed_value)
      },
      byRoom: data.byRoom.map((r) => ({ name: r.name_en, slug: r.slug, bookings: Number(r.bookings), value: Number(r.value) })),
      today: today.map((b) => ({
        ref: b.ref,
        name: b.customer_name,
        start: String(b.start_time).slice(0, 5),
        hours: b.hours,
        people: b.people,
        status: b.status,
        room: b.room_name_en
      }))
    })
  } catch (err) {
    handleError(res, err)
  }
}
