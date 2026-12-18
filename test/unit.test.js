import test from 'node:test'
import assert from 'node:assert/strict'
import * as v from '../server/validate.js'
import { isSlotFree, priceFor, makeRef } from '../server/queries.js'
import { hashPassword, verifyPassword } from '../server/auth.js'

test('phone numbers are normalised to one form', () => {
  assert.equal(v.phone('01021314935'), '01021314935')
  assert.equal(v.phone('+20 102 131 4935'), '01021314935')
  assert.equal(v.phone('00201021314935'), '01021314935')
  assert.equal(v.phone('1021314935'), '01021314935')
  assert.equal(v.phone('0102131493'), null)
  assert.equal(v.phone('0202131493'), null)
  assert.equal(v.phone('not a phone'), null)
})

test('dates must be real calendar dates', () => {
  assert.equal(v.date('2026-12-18'), '2026-12-18')
  assert.equal(v.date('2026-02-30'), null)
  assert.equal(v.date('18-12-2026'), null)
  assert.equal(v.date('2026-13-01'), null)
})

test('start times are whole hours', () => {
  assert.equal(v.hour('09:00'), '09:00')
  assert.equal(v.hour('09:30'), null)
  assert.equal(v.hour('24:00'), null)
})

test('names are cleaned and bounded', () => {
  assert.equal(v.text('  Mariam   Shebl '), 'Mariam Shebl')
  assert.equal(v.text('a', { min: 2 }), null)
  assert.equal(v.text('x'.repeat(61), { max: 60 }), null)
  assert.equal(v.text('x'.repeat(201)), null)
  assert.equal(v.text(null), null)
})

test('a slot is free only when it fits the opening hours and no booking overlaps', () => {
  const taken = [{ start_time: '10:00:00', hours: 2 }]
  assert.equal(isSlotFree('09:00', 1, taken, 24), true)
  assert.equal(isSlotFree('10:00', 1, taken, 24), false)
  assert.equal(isSlotFree('11:00', 1, taken, 24), false)
  assert.equal(isSlotFree('12:00', 1, taken, 24), true)
  assert.equal(isSlotFree('23:00', 2, [], 24), false)
  assert.equal(isSlotFree('23:00', 1, [], 24), true)
})

test('the price comes from the database row', () => {
  assert.equal(priceFor({ price_hour: 40, price_day: null }, 2), 80)
  assert.equal(priceFor({ price_hour: null, price_day: 200 }, 0), 200)
  assert.equal(priceFor({ price_hour: null, price_day: null }, 2), null)
})

test('booking references look like CC-XXXXXX', () => {
  const ref = makeRef()
  assert.match(ref, /^CC-[A-HJ-NP-Z2-9]{6}$/)
  assert.notEqual(ref, makeRef())
})

test('passwords are hashed with a salt and verified in constant time', async () => {
  const hash = await hashPassword('correct horse battery staple')
  assert.match(hash, /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/)
  assert.equal(await verifyPassword('correct horse battery staple', hash), true)
  assert.equal(await verifyPassword('wrong password', hash), false)
  const other = await hashPassword('correct horse battery staple')
  assert.notEqual(hash, other)
})
