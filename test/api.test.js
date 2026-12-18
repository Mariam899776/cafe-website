// Runs the real handlers against a real Postgres database. Set DATABASE_URL (a database
// that can be wiped) and TEST_ADMIN_PASSWORD to the password that database was seeded with.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Pool } from '@neondatabase/serverless'
import { start } from './harness.mjs'

const url = process.env.DATABASE_URL
const password = process.env.TEST_ADMIN_PASSWORD || ''
const skip = url ? false : 'DATABASE_URL is not set'

let base
let sql
let running
let cookie = ''
const PHONE = '01000000001'

function tomorrow(offset = 1) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d.toISOString().slice(0, 10)
}

async function call(path, options = {}) {
  const res = await fetch(base + path, Object.assign({
    headers: Object.assign({ 'Content-Type': 'application/json' }, options.headers || {})
  }, options))
  let body = null
  try { body = await res.json() } catch (e) { body = null }
  return { status: res.status, body, headers: res.headers }
}

test.before(async () => {
  if (skip) return
  sql = new Pool({ connectionString: url, max: 2 })
  running = await start(0)
  base = running.base
  await sql.query(`DELETE FROM rate_limits`)
  await sql.query(`DELETE FROM bookings WHERE phone LIKE '010000000%'`)
})

test.after(async () => {
  if (skip) return
  await sql.query(`DELETE FROM bookings WHERE phone LIKE '010000000%'`)
  await new Promise((resolve) => running.server.close(resolve))
  if (typeof sql.end === 'function') await sql.end()
})

test('the public list of spaces comes from the database', { skip }, async () => {
  const { status, body } = await call('/api/rooms')
  assert.equal(status, 200)
  assert.equal(body.rooms.length >= 3, true)
  assert.equal(body.rooms[0].priceHour !== undefined, true)
})

test('the menu is public and priced', { skip }, async () => {
  const { status, body } = await call('/api/menu')
  assert.equal(status, 200)
  assert.equal(body.items.length > 0, true)
  assert.equal(typeof body.items[0].price, 'number')
})

test('availability only offers slots that fit the opening hours', { skip }, async () => {
  const { status, body } = await call('/api/availability?room=room&date=' + tomorrow() + '&hours=2')
  assert.equal(status, 200)
  assert.equal(body.open, 8)
  assert.equal(body.close, 24)
  assert.equal(body.slots[0].time, '08:00')
  assert.equal(body.slots[body.slots.length - 1].time, '23:00')
  assert.equal(body.slots[body.slots.length - 1].available, false)
})

test('a booking is stored with a price the server worked out', { skip }, async () => {
  const { status, body } = await call('/api/bookings', {
    method: 'POST',
    body: JSON.stringify({
      room: 'room', name: 'Test Guest', phone: PHONE, date: tomorrow(),
      start: '10:00', hours: 2, people: 4, total: 1
    })
  })
  assert.equal(status, 201)
  assert.match(body.booking.ref, /^CC-[A-Z0-9]{6}$/)
  assert.equal(body.booking.total, 300) // 150 an hour, from the database, not from the request
  assert.equal(body.booking.status, 'pending')
})

test('the same slot cannot be booked twice', { skip }, async () => {
  const { status, body } = await call('/api/bookings', {
    method: 'POST',
    body: JSON.stringify({
      room: 'room', name: 'Second Guest', phone: PHONE, date: tomorrow(),
      start: '11:00', hours: 1, people: 2
    })
  })
  assert.equal(status, 409)
  assert.equal(body.error, 'slot_taken')
})

test('the request is refused when the details are wrong', { skip }, async () => {
  // Each run starts with a clean counter so the per-connection limit does not fire here.
  await sql.query(`DELETE FROM rate_limits`)
  const bad = [
    [{ phone: '123' }, 'bad_phone'],
    [{ name: 'A' }, 'bad_name'],
    [{ date: '2020-01-01' }, 'past_date'],
    [{ date: '2999-01-01' }, 'too_far'],
    [{ start: '07:00' }, 'closed'],
    [{ people: 9 }, 'too_many_people'],
    [{ people: 99 }, 'bad_people'],
    [{ hours: 20 }, 'bad_hours']
  ]
  for (const [patch, expected] of bad) {
    const { status, body } = await call('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(Object.assign({
        room: 'room', name: 'Test Guest', phone: PHONE, date: tomorrow(),
        start: '15:00', hours: 1, people: 2
      }, patch))
    })
    assert.equal(status, 400, 'expected 400 for ' + expected)
    assert.equal(body.error, expected)
  }
})

test('the admin API answers nobody without a session', { skip }, async () => {
  for (const path of ['/api/admin/bookings', '/api/admin/menu', '/api/admin/rooms', '/api/admin/settings', '/api/admin/stats', '/api/admin/auth']) {
    const { status } = await call(path)
    assert.equal(status, 401, path)
  }
  const write = await call('/api/admin/bookings?ref=CC-AAAAAA', { method: 'PATCH', body: JSON.stringify({ status: 'confirmed' }) })
  assert.equal(write.status, 401)
})

test('a wrong password does not sign anyone in', { skip }, async () => {
  const { status } = await call('/api/admin/auth', { method: 'POST', body: JSON.stringify({ password: 'not the password' }) })
  assert.equal(status, 401)
})

test('the right password gives a session cookie that the admin API accepts', { skip }, async () => {
  const login = await call('/api/admin/auth', { method: 'POST', body: JSON.stringify({ password }) })
  assert.equal(login.status, 200)
  const setCookie = login.headers.get('set-cookie') || ''
  assert.match(setCookie, /cc_admin=/)
  assert.match(setCookie, /HttpOnly/)
  cookie = setCookie.split(';')[0]

  const list = await call('/api/admin/bookings?q=' + PHONE, { headers: { cookie } })
  assert.equal(list.status, 200)
  assert.equal(list.body.bookings.length > 0, true)
})

test('the owner can confirm, edit the menu and delete', { skip }, async () => {
  const list = await call('/api/admin/bookings?q=' + PHONE, { headers: { cookie } })
  const ref = list.body.bookings[0].ref

  const confirmed = await call('/api/admin/bookings?ref=' + ref, {
    method: 'PATCH', headers: { cookie }, body: JSON.stringify({ status: 'confirmed' })
  })
  assert.equal(confirmed.status, 200)
  assert.equal(confirmed.body.booking.status, 'confirmed')

  const menu = await call('/api/admin/menu', { headers: { cookie } })
  const item = menu.body.items[0]
  const edited = await call('/api/admin/menu?id=' + item.id, {
    method: 'PATCH', headers: { cookie }, body: JSON.stringify({ price: item.price + 5 })
  })
  assert.equal(edited.status, 200)
  const publicMenu = await call('/api/menu')
  const shown = publicMenu.body.items.find((i) => i.id === item.id)
  assert.equal(shown.price, item.price + 5)

  const settings = await call('/api/admin/settings', { headers: { cookie } })
  const saved = await call('/api/admin/settings', {
    method: 'PATCH', headers: { cookie }, body: JSON.stringify({ open_hour: 9 })
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.body.settings.open_hour, 9)
  await call('/api/admin/settings', { method: 'PATCH', headers: { cookie }, body: JSON.stringify({ open_hour: settings.body.settings.open_hour }) })

  const removed = await call('/api/admin/bookings?ref=' + ref, { method: 'DELETE', headers: { cookie } })
  assert.equal(removed.status, 200)

  await call('/api/admin/menu?id=' + item.id, { method: 'PATCH', headers: { cookie }, body: JSON.stringify({ price: item.price }) })
})

test('a signed-out session cannot read bookings', { skip }, async () => {
  await call('/api/admin/auth', { method: 'DELETE', headers: { cookie } })
  const { status } = await call('/api/admin/bookings', { headers: { cookie } })
  assert.equal(status, 401)
})

test('public writes are rate limited', { skip }, async () => {
  await sql.query(`DELETE FROM rate_limits`)
  let sawLimit = false
  for (let i = 0; i < 12; i += 1) {
    const { status } = await call('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        room: 'desk', name: 'Rate Test', phone: PHONE, date: tomorrow(2),
        start: String(9 + i).padStart(2, '0') + ':00', hours: 1, people: 1
      })
    })
    if (status === 429) { sawLimit = true; break }
  }
  assert.equal(sawLimit, true)
})
