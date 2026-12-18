// Which hourly slots are still free for one room on one date. The booking endpoint
// checks this again before it writes anything; this endpoint only paints the page.
import { json, methodGuard, publicCors, preflight, fail, handleError } from '../server/http.js'
import { getRoomBySlug, getSettings, bookingsForDate, isSlotFree } from '../server/queries.js'
import { date as validDate, hour as validHour, int, slug as validSlug, dateWithinRange, todayInCairo, nowHourInCairo } from '../server/validate.js'

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return preflight(req, res)
  publicCors(req, res)
  if (!methodGuard(req, res, ['GET'])) return
  try {
    const params = req.query || {}
    const slug = validSlug(String(params.room || ''))
    const day = validDate(String(params.date || ''))
    const hours = params.hours == null ? 1 : int(params.hours, { min: 1, max: 16 })
    if (!slug) return fail(res, 400, 'bad_room', 'Choose a booking type.')
    if (!day) return fail(res, 400, 'bad_date', 'Choose a date.')
    if (hours == null) return fail(res, 400, 'bad_hours', 'Choose how long you need.')

    const range = dateWithinRange(day)
    if (range === 'past') return fail(res, 400, 'past_date', 'That date has already passed.')
    if (range === 'too_far') return fail(res, 400, 'too_far', 'Bookings open 90 days ahead.')

    const [room, settings] = await Promise.all([getRoomBySlug(slug), getSettings()])
    if (!room || !room.active) return fail(res, 404, 'unknown_room', 'That booking type is not available.')

    const taken = await bookingsForDate(room.id, day)
    const today = todayInCairo()
    const currentHour = nowHourInCairo()
    const slots = []
    for (let h = settings.open_hour; h < settings.close_hour; h += 1) {
      const time = String(h).padStart(2, '0') + ':00'
      const free = isSlotFree(time, hours, taken, settings.close_hour)
      const past = day === today && h <= currentHour
      slots.push({ time, available: free && !past })
    }
    json(res, 200, {
      date: day,
      open: settings.open_hour,
      close: settings.close_hour,
      slots
    })
  } catch (err) {
    handleError(res, err)
  }
}
