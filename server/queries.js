// All the reads and writes the site and the admin need, in one place.
import { randomInt } from 'node:crypto'
import { q, db } from './db.js'

export const DEFAULT_SETTINGS = {
  cafe_name: 'Coffee Corner',
  open_hour: '8',
  close_hour: '24',
  address_en: '10th of Ramadan, Sharqia',
  address_ar: 'العاشر من رمضان، الشرقية',
  whatsapp: '201021314935',
  currency: 'EGP'
}

export async function getSettings() {
  const rows = await q(`SELECT key, value FROM settings`)
  const out = { ...DEFAULT_SETTINGS }
  for (const row of rows) out[row.key] = row.value
  out.open_hour = Number(out.open_hour)
  out.close_hour = Number(out.close_hour)
  return out
}

export async function saveSettings(patch) {
  for (const [key, value] of Object.entries(patch)) {
    await q(
      `INSERT INTO settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [key, String(value)]
    )
  }
  return getSettings()
}

export async function getRooms({ activeOnly = true } = {}) {
  const rows = await q(
    `SELECT id, slug, name_en, name_ar, desc_en, desc_ar, price_hour, price_day,
            max_people, image_key, active, sort
     FROM rooms ${activeOnly ? 'WHERE active = true' : ''}
     ORDER BY sort, id`
  )
  return rows
}

export async function getRoomBySlug(slug) {
  const rows = await q(
    `SELECT id, slug, name_en, name_ar, desc_en, desc_ar, price_hour, price_day,
            max_people, image_key, active, sort
     FROM rooms WHERE slug = $1`,
    [slug]
  )
  return rows[0] || null
}

export async function getMenu({ includeHidden = false } = {}) {
  const rows = await q(
    `SELECT id, name_en, name_ar, category, price, image_key, available, sort
     FROM menu_items ${includeHidden ? '' : 'WHERE available = true'}
     ORDER BY sort, id`
  )
  return rows
}

export async function bookingsForDate(roomId, date) {
  return q(
    `SELECT ref, start_time, hours, status
     FROM bookings
     WHERE room_id = $1 AND date = $2 AND status <> 'cancelled'
     ORDER BY start_time`,
    [roomId, date]
  )
}

function toMinutes(time) {
  const [h, m] = String(time).slice(0, 5).split(':').map(Number)
  return h * 60 + m
}

// A start time is free when the requested block does not overlap a live booking and
// finishes before closing.
export function isSlotFree(startTime, hours, taken, closeHour) {
  const start = toMinutes(startTime)
  const end = start + hours * 60
  if (end > closeHour * 60) return false
  return !taken.some((b) => {
    const bStart = toMinutes(b.start_time)
    const bEnd = bStart + Number(b.hours) * 60
    return start < bEnd && bStart < end
  })
}

// The price always comes from the database, never from the browser. A room with a
// day price can be booked for the whole day; hours 0 means exactly that.
export function priceFor(room, hours) {
  if (hours === 0) return room.price_day != null ? Number(room.price_day) : null
  if (room.price_hour == null) return null
  return Number(room.price_hour) * Number(hours)
}

const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function makeRef() {
  let out = ''
  for (let i = 0; i < 6; i += 1) out += REF_ALPHABET[randomInt(REF_ALPHABET.length)]
  return 'CC-' + out
}

// The insert and the overlap check happen in one transaction behind an advisory lock,
// so two people booking the same slot at the same moment cannot both win.
export async function createBooking({ room, name, phone, date, start, hours, people, total }) {
  const client = await db().connect()
  const ref = makeRef()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['booking:' + room.id + ':' + date])
    const result = await client.query(
      `INSERT INTO bookings (ref, room_id, customer_name, phone, date, start_time, hours, people, total, status)
       SELECT $1, $2, $3, $4, $5::date, $6::time, $7, $8, $9, 'pending'
       WHERE NOT EXISTS (
         SELECT 1 FROM bookings b
         WHERE b.room_id = $2 AND b.date = $5::date AND b.status <> 'cancelled'
           AND b.start_time < ($6::time + make_interval(hours => $7::int))
           AND (b.start_time + make_interval(hours => b.hours)) > $6::time
       )
       RETURNING ref`,
      [ref, room.id, name, phone, date, start, hours, people, total]
    )
    await client.query('COMMIT')
    return result.rows[0] ? result.rows[0].ref : null
  } catch (err) {
    try { await client.query('ROLLBACK') } catch (e) { /* the connection is already gone */ }
    throw err
  } finally {
    client.release()
  }
}

export async function getBooking(ref) {
  const rows = await q(
    `SELECT b.ref, b.customer_name, b.phone, to_char(b.date, 'YYYY-MM-DD') AS date,
            b.start_time, b.hours, b.people, b.total, b.status, b.note, b.created_at,
            r.slug AS room_slug, r.name_en AS room_name_en, r.name_ar AS room_name_ar
     FROM bookings b JOIN rooms r ON r.id = b.room_id
     WHERE b.ref = $1`,
    [ref]
  )
  return rows[0] || null
}

export async function listBookings({ status, from, to, q: search, limit = 200 }) {
  const clauses = []
  const params = []
  if (status) {
    params.push(status)
    clauses.push(`b.status = $${params.length}`)
  }
  if (from) {
    params.push(from)
    clauses.push(`b.date >= $${params.length}::date`)
  }
  if (to) {
    params.push(to)
    clauses.push(`b.date <= $${params.length}::date`)
  }
  if (search) {
    params.push('%' + search.toLowerCase() + '%')
    clauses.push(`(lower(b.customer_name) LIKE $${params.length} OR b.phone LIKE $${params.length} OR lower(b.ref) LIKE $${params.length})`)
  }
  params.push(limit)
  const where = clauses.length ? 'WHERE ' + clauses.join(' AND ') : ''
  return q(
    `SELECT b.ref, b.customer_name, b.phone, to_char(b.date, 'YYYY-MM-DD') AS date,
            b.start_time, b.hours, b.people, b.total, b.status, b.note, b.created_at,
            r.slug AS room_slug, r.name_en AS room_name_en, r.name_ar AS room_name_ar
     FROM bookings b JOIN rooms r ON r.id = b.room_id
     ${where}
     ORDER BY b.date DESC, b.start_time DESC
     LIMIT $${params.length}`,
    params
  )
}

export async function setBookingStatus(ref, status) {
  const rows = await q(
    `UPDATE bookings SET status = $2 WHERE ref = $1 RETURNING ref, status`,
    [ref, status]
  )
  return rows[0] || null
}

export async function deleteBooking(ref) {
  const rows = await q(`DELETE FROM bookings WHERE ref = $1 RETURNING ref`, [ref])
  return rows[0] || null
}

export async function stats() {
  const [totals] = await q(
    `SELECT
       count(*) FILTER (WHERE date = (now() AT TIME ZONE 'Africa/Cairo')::date AND status <> 'cancelled') AS today_count,
       count(*) FILTER (WHERE status = 'pending' AND date >= (now() AT TIME ZONE 'Africa/Cairo')::date) AS pending,
       count(*) FILTER (WHERE status = 'confirmed') AS confirmed_total,
       count(*) FILTER (WHERE date >= date_trunc('week', (now() AT TIME ZONE 'Africa/Cairo'))::date AND status <> 'cancelled') AS week_count,
       coalesce(sum(total) FILTER (WHERE status <> 'cancelled'), 0) AS booked_value,
       coalesce(sum(total) FILTER (WHERE status = 'confirmed'), 0) AS confirmed_value,
       count(*) FILTER (WHERE date >= (now() AT TIME ZONE 'Africa/Cairo')::date AND status <> 'cancelled') AS upcoming
     FROM bookings`
  )
  const byRoom = await q(
    `SELECT r.name_en, r.slug,
            count(b.id) FILTER (WHERE b.status <> 'cancelled') AS bookings,
            coalesce(sum(b.total) FILTER (WHERE b.status <> 'cancelled'), 0) AS value
     FROM rooms r LEFT JOIN bookings b ON b.room_id = r.id
     GROUP BY r.id, r.name_en, r.slug ORDER BY r.sort, r.id`
  )
  return { totals, byRoom }
}

export async function bookingsToday() {
  return q(
    `SELECT b.ref, b.customer_name, to_char(b.date, 'YYYY-MM-DD') AS date,
            b.start_time, b.hours, b.people, b.status,
            r.name_en AS room_name_en
     FROM bookings b JOIN rooms r ON r.id = b.room_id
     WHERE b.date = (now() AT TIME ZONE 'Africa/Cairo')::date AND b.status <> 'cancelled'
     ORDER BY b.start_time`
  )
}

export async function adminByUsername(username) {
  const rows = await q(
    `SELECT id, username, password_hash FROM admin_users WHERE username = $1`,
    [username]
  )
  return rows[0] || null
}

export async function setPassword(adminId, hash) {
  await q(`UPDATE admin_users SET password_hash = $2 WHERE id = $1`, [adminId, hash])
  await q(`DELETE FROM sessions WHERE admin_id = $1`, [adminId])
}

export async function countBookingsFromPhone(phone, hours = 24) {
  const [row] = await q(
    `SELECT count(*)::int AS n FROM bookings
     WHERE phone = $1 AND created_at > now() - ($2 || ' hours')::interval`,
    [phone, String(hours)]
  )
  return row?.n ?? 0
}
