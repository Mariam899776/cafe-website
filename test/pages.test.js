// Loads the real pages in a simulated browser with a stubbed API, so a broken script or
// a missing element is caught here rather than on the live site.
import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM, VirtualConsole } from 'jsdom'
import { readFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const ROOMS = { rooms: [
  { slug: 'desk', name: { en: 'Shared-space desk', ar: 'ترابيزة' }, desc: { en: 'Single seat', ar: 'مكان فردي' }, priceHour: 40, priceDay: null, maxPeople: 4, imageKey: 'workspace' },
  { slug: 'day', name: { en: 'Desk, full day', ar: 'يوم كامل' }, desc: { en: '200 EGP', ar: '200 ج' }, priceHour: null, priceDay: 200, maxPeople: 4, imageKey: 'workspace' },
  { slug: 'room', name: { en: 'Private room', ar: 'روم' }, desc: { en: 'Screen', ar: 'شاشة' }, priceHour: 150, priceDay: null, maxPeople: 8, imageKey: 'room' }
] }

const SETTINGS = { cafeName: 'Coffee Corner', openHour: 8, closeHour: 24, address: { en: '10th of Ramadan', ar: 'العاشر من رمضان' }, whatsapp: '201021314935', currency: 'EGP' }

const MENU = { currency: 'EGP', items: [
  { id: 1, name: { en: 'Espresso', ar: 'إسبريسو' }, category: 'hot', price: 45, imageKey: 'espresso' },
  { id: 2, name: { en: 'Chocolate Cake', ar: 'كيكة' }, category: 'sweet', price: 80, imageKey: 'cake' }
] }

const AVAILABILITY = { date: '2026-12-19', open: 8, close: 24, slots: [
  { time: '08:00', available: true }, { time: '09:00', available: true }, { time: '10:00', available: false }
] }

function stubFetch(overrides = {}) {
  return async (url, options = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '')
    if (overrides[path]) return overrides[path](options)
    const body = path.startsWith('/api/rooms') ? ROOMS
      : path.startsWith('/api/settings') ? SETTINGS
      : path.startsWith('/api/menu') ? MENU
      : path.startsWith('/api/availability') ? AVAILABILITY
      : { ok: true }
    return { ok: true, status: 200, json: async () => body, headers: { get: () => '' } }
  }
}

async function load(page, overrides) {
  const virtualConsole = new VirtualConsole()
  const errors = []
  virtualConsole.on('jsdomError', (err) => errors.push(err.message))
  virtualConsole.on('error', (msg) => errors.push(String(msg)))
  const dom = await JSDOM.fromFile(join(root, page), {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.fetch = stubFetch(overrides)
      window.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} }
    }
  })
  await new Promise((resolve) => setTimeout(resolve, 600))
  return { dom, errors, window: dom.window }
}

test('the booking page builds its cards, slots and confirmation from the API', async () => {
  let posted = null
  const { dom, errors } = await load('book.html', {
    '/api/bookings': async (options) => {
      posted = JSON.parse(options.body)
      return {
        ok: true, status: 201, headers: { get: () => '' },
        json: async () => ({ booking: { ref: 'CC-ABC123', name: 'Mariam', date: '2026-12-19', start: '09:00', hours: 2, people: 2, total: 300, status: 'pending', room: { slug: 'room', name: { en: 'Private room', ar: 'روم' } }, whatsapp: '201021314935' } })
      }
    }
  })
  const doc = dom.window.document
  assert.equal(errors.length, 0, errors.join('\n'))
  assert.equal(doc.querySelectorAll('#rooms .opt').length, 3)
  assert.equal(doc.querySelectorAll('#slots .slot').length, 3)
  assert.equal(doc.querySelectorAll('#slots .slot')[2].disabled, true)
  assert.equal(doc.getElementById('totalv').textContent.length > 0, true)

  doc.getElementById('name').value = 'Mariam'
  doc.getElementById('phone').value = '01021314935'
  doc.getElementById('people').value = '2'
  doc.querySelectorAll('#slots .slot')[1].click()
  doc.getElementById('bookForm').dispatchEvent(new dom.window.Event('submit', { cancelable: true, bubbles: true }))
  await new Promise((resolve) => setTimeout(resolve, 200))

  assert.equal(posted.room, 'room')
  assert.equal(posted.start, '09:00')
  assert.equal(doc.getElementById('ticket').hidden, false)
  assert.equal(doc.getElementById('tRef').textContent, 'CC-ABC123')
  assert.match(doc.getElementById('tWa').href, /wa\.me\/201021314935/)
})

test('the booking page still explains itself when the API is down', async () => {
  const { dom, errors } = await load('book.html', {
    '/api/rooms': async () => ({ ok: false, status: 503, headers: { get: () => '' }, json: async () => ({ error: 'down' }) }),
    '/api/settings': async () => ({ ok: false, status: 503, headers: { get: () => '' }, json: async () => ({ error: 'down' }) })
  })
  const doc = dom.window.document
  assert.equal(errors.length, 0, errors.join('\n'))
  assert.equal(doc.getElementById('offline').hidden, false)
  assert.equal(doc.getElementById('bookForm').hidden, true)
})

test('the menu page renders the items the API returns', async () => {
  const { dom, errors } = await load('menu.html')
  const doc = dom.window.document
  assert.equal(errors.length, 0, errors.join('\n'))
  assert.equal(doc.querySelectorAll('#grid .card').length, 2)
  assert.match(doc.querySelector('#grid .card .price').textContent, /45/)
})

test('the admin page asks for the password and then shows the overview', async () => {
  const { dom, errors } = await load('admin.html', {
    '/api/admin/session': async () => ({ ok: true, status: 200, headers: { get: () => '' }, json: async () => ({ ok: true, username: 'owner' }) }),
    '/api/admin/stats': async () => ({
      ok: true, status: 200, headers: { get: () => '' },
      json: async () => ({
        totals: { today: 2, pending: 1, upcoming: 4, week: 5, confirmed: 3, bookedValue: 900, confirmedValue: 600 },
        byRoom: [{ name: 'Private room', slug: 'room', bookings: 3, value: 600 }],
        today: [{ ref: 'CC-ABC123', name: 'Mariam', start: '09:00', hours: 2, people: 2, status: 'pending', room: 'Private room' }]
      })
    })
  })
  const doc = dom.window.document
  assert.equal(errors.length, 0, errors.join('\n'))
  assert.equal(doc.getElementById('app').hidden, false)
  assert.equal(doc.querySelectorAll('#statCards .stat').length, 6)
  assert.match(doc.getElementById('todayList').textContent, /Mariam/)
})

test('the admin page stays on the sign-in card without a session', async () => {
  const { dom, errors } = await load('admin.html', {
    '/api/admin/session': async () => ({ ok: false, status: 401, headers: { get: () => '' }, json: async () => ({ ok: false }) })
  })
  const doc = dom.window.document
  assert.equal(errors.length, 0, errors.join('\n'))
  assert.equal(doc.getElementById('gate').hidden, false)
  assert.equal(doc.getElementById('app').hidden, true)
})

test('the public pages point at the API and the admin page keeps its secrets on the server', async () => {
  for (const page of ['index.html', 'menu.html', 'book.html']) {
    const html = await readFile(join(root, page), 'utf8')
    assert.equal(html.includes('data-api='), true, page + ' needs the API origin')
    assert.equal(/data-api="https:\/\/[a-z0-9.-]+\.vercel\.app"/.test(html), true, page + ' needs the deployed API origin')
    assert.equal(html.includes('__API_ORIGIN__'), false, page + ' still has the deploy placeholder')
  }
  const admin = await readFile(join(root, 'admin.html'), 'utf8')
  assert.equal(/password\s*=\s*['"][^'"]+['"]/.test(admin), false)
  assert.equal(admin.includes('__API_ORIGIN__'), false)
})
