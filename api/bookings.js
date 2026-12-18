// The public booking endpoint. Everything it stores is checked here: the room, the
// date, the time, the number of people, the price and the availability. The browser
// sends a request, never a total.
import { json, methodGuard, publicCors, preflight, fail, readJson, clientIp, handleError } from '../server/http.js'
import { getRoomBySlug, getSettings, bookingsForDate, isSlotFree, priceFor, createBooking, getBooking, countBookingsFromPhone } from '../server/queries.js'
import { hit, sweep } from '../server/rate-limit.js'
import * as v from '../server/validate.js'

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') return preflight(req, res)
  publicCors(req, res)
  if (!methodGuard(req, res, ['POST'])) return
  try {
    const ip = clientIp(req)
    const limit = await hit(`book:ip:${ip}`, 8, 3600)
    if (!limit.allowed) return fail(res, 429, 'rate_limited', 'Too many booking attempts from this connection. Please try again later or call the cafe.')
    await sweep()

    const body = await readJson(req, 8 * 1024)

    const slug = v.slug(String(body.room || ''))
    const name = v.text(body.name, { min: 2, max: 60 })
    const phone = v.phone(String(body.phone || ''))
    const day = v.date(String(body.date || ''))
    const start = v.hour(String(body.start || ''))
    const people = v.int(body.people, { min: 1, max: 20 })
    const rawHours = body.hours == null ? null : v.int(body.hours, { min: 1, max: 16 })

    if (!slug) return fail(res, 400, 'bad_room', 'Choose a booking type.')
    if (!name) return fail(res, 400, 'bad_name', 'Enter your name.')
    if (!phone) return fail(res, 400, 'bad_phone', 'Enter a valid Egyptian mobile number.')
    if (!day) return fail(res, 400, 'bad_date', 'Choose a date.')
    if (!start) return fail(res, 400, 'bad_time', 'Choose a start time on the hour.')
    if (people == null) return fail(res, 400, 'bad_people', 'Choose how many people are coming.')

    const range = v.dateWithinRange(day)
    if (range === 'past') return fail(res, 400, 'past_date', 'That date has already passed.')
    if (range === 'too_far') return fail(res, 400, 'too_far', 'Bookings open 90 days ahead.')
    if (day === v.todayInCairo() && Number(start.slice(0, 2)) <= v.nowHourInCairo()) {
      return fail(res, 400, 'time_passed', 'That time has already passed today.')
    }

    const [room, settings] = await Promise.all([getRoomBySlug(slug), getSettings()])
    if (!room || !room.active) return fail(res, 404, 'unknown_room', 'That booking type is not available.')
    if (people > room.max_people) return fail(res, 400, 'too_many_people', `That space holds up to ${room.max_people} people.`)

    const startHour = Number(start.slice(0, 2))
    if (startHour < settings.open_hour || startHour >= settings.close_hour) {
      return fail(res, 400, 'closed', `The cafe takes bookings between ${settings.open_hour}:00 and ${settings.close_hour}:00.`)
    }

    // A room with a day price is booked for the rest of the day; everything else is
    // charged by the hour. The browser cannot send its own price.
    const hours = room.price_day != null && rawHours == null ? settings.close_hour - startHour : rawHours
    if (hours == null) return fail(res, 400, 'bad_hours', 'Choose how long you need.')
    if (startHour + hours > settings.close_hour) {
      return fail(res, 400, 'past_closing', 'That booking would run past closing time.')
    }
    const total = priceFor(room, room.price_day != null && rawHours == null ? 0 : hours)
    if (total == null) return fail(res, 400, 'no_price', 'That booking type cannot be booked for that length.')

    // One phone number cannot fill the cafe's day with requests.
    if ((await countBookingsFromPhone(phone, 24)) >= 5) {
      return fail(res, 429, 'too_many_for_phone', 'There are already several requests from this number today. Please call the cafe.')
    }

    const taken = await bookingsForDate(room.id, day)
    if (!isSlotFree(start, hours, taken, settings.close_hour)) {
      return fail(res, 409, 'slot_taken', 'That time was just taken. Please pick another slot.')
    }

    const ref = await createBooking({ room, name, phone, date: day, start, hours, people, total })
    if (!ref) return fail(res, 409, 'slot_taken', 'That time was just taken. Please pick another slot.')

    const booking = await getBooking(ref)
    json(res, 201, {
      booking: {
        ref: booking.ref,
        name: booking.customer_name,
        date: booking.date,
        start: String(booking.start_time).slice(0, 5),
        hours: booking.hours,
        people: booking.people,
        total: Number(booking.total),
        status: booking.status,
        room: { slug: booking.room_slug, name: { en: booking.room_name_en, ar: booking.room_name_ar } },
        whatsapp: settings.whatsapp
      }
    })
  } catch (err) {
    handleError(res, err)
  }
}
