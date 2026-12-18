// Fills a fresh database with the cafe's rooms, menu and settings, and creates the
// owner account. Run it once against a new database:
//
//   DATABASE_URL=postgres://... ADMIN_PASSWORD=... npm run seed
//
// It is safe to run again: rooms, menu and settings are only inserted when missing.
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { Pool } from '@neondatabase/serverless'
import { randomBytes, scrypt as scryptCb } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb)
const here = dirname(fileURLToPath(import.meta.url))

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL is not set.')
  process.exit(1)
}

const pool = new Pool({ connectionString: url, max: 2 })
const sql = { query: async (text, params) => (await pool.query(text, params)).rows }

const ROOMS = [
  {
    slug: 'desk', name_en: 'Shared-space desk', name_ar: 'ترابيزة في المساحة المشتركة',
    desc_en: 'Single seat, quiet, power and Wi-Fi · 40 EGP/h', desc_ar: 'مكان فردي، هدوء، شاحن وواي فاي · 40 ج/ساعة',
    price_hour: 40, price_day: null, max_people: 4, image_key: 'workspace', sort: 1
  },
  {
    slug: 'day', name_en: 'Desk, full day', name_ar: 'ترابيزة يوم كامل',
    desc_en: '200 EGP for the whole day', desc_ar: '200 ج لليوم كله',
    price_hour: null, price_day: 200, max_people: 4, image_key: 'workspace', sort: 2
  },
  {
    slug: 'room', name_en: 'Private room (up to 8)', name_ar: 'روم خاص (حتى 8)',
    desc_en: 'Screen, whiteboard, A/C · 150 EGP/h', desc_ar: 'شاشة، سبورة، تكييف · 150 ج/ساعة',
    price_hour: 150, price_day: null, max_people: 8, image_key: 'room', sort: 3
  }
]

const MENU = [
  ['Espresso', 'إسبريسو', 'hot', 45, 'espresso'],
  ['Cappuccino', 'كابتشينو', 'hot', 65, 'cappuccino'],
  ['Latte', 'لاتيه', 'hot', 70, 'latte'],
  ['Mint Tea', 'شاي بالنعناع', 'hot', 35, 'tea'],
  ['Iced Coffee', 'آيس كوفي', 'cold', 75, 'icedcoffee'],
  ['Fresh Orange Juice', 'عصير برتقال فريش', 'cold', 55, 'juice'],
  ['Strawberry Smoothie', 'سموذي فراولة', 'cold', 70, 'juice'],
  ['Chocolate Cake', 'كيكة شوكولاتة', 'sweet', 80, 'cake'],
  ['Strawberry Cheesecake', 'تشيز كيك فراولة', 'sweet', 90, 'cheesecake'],
  ['Butter Croissant', 'كرواسون زبدة', 'sweet', 50, 'croissant'],
  ['Chocolate Chip Cookies', 'كوكيز شوكولاتة', 'sweet', 40, 'cookies']
]

const SETTINGS = {
  cafe_name: 'Coffee Corner',
  open_hour: '8',
  close_hour: '24',
  address_en: '10th of Ramadan, Sharqia',
  address_ar: 'العاشر من رمضان، الشرقية',
  whatsapp: '201021314935',
  currency: 'EGP'
}

async function hashPassword(password) {
  const salt = randomBytes(16)
  const derived = await scrypt(password, salt, 64)
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`
}

const schema = await readFile(join(here, 'schema.sql'), 'utf8')
for (const statement of schema.split(';').map((s) => s.trim()).filter(Boolean)) {
  await sql.query(statement)
}
console.log('schema ready')

for (const room of ROOMS) {
  await sql.query(
    `INSERT INTO rooms (slug, name_en, name_ar, desc_en, desc_ar, price_hour, price_day, max_people, image_key, sort)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (slug) DO NOTHING`,
    [room.slug, room.name_en, room.name_ar, room.desc_en, room.desc_ar, room.price_hour, room.price_day, room.max_people, room.image_key, room.sort]
  )
}
console.log('rooms ready')

const [{ count }] = await sql.query(`SELECT count(*)::int AS count FROM menu_items`)
if (count === 0) {
  let sort = 1
  for (const [nameEn, nameAr, category, price, imageKey] of MENU) {
    await sql.query(
      `INSERT INTO menu_items (name_en, name_ar, category, price, image_key, sort)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [nameEn, nameAr, category, price, imageKey, sort]
    )
    sort += 1
  }
  console.log('menu ready')
} else {
  console.log('menu already has items, left alone')
}

for (const [key, value] of Object.entries(SETTINGS)) {
  await sql.query(
    `INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO NOTHING`,
    [key, value]
  )
}
console.log('settings ready')

const [{ admins }] = await sql.query(`SELECT count(*)::int AS admins FROM admin_users`)
if (admins === 0) {
  const password = process.env.ADMIN_PASSWORD
  if (!password || password.length < 10) {
    console.error('ADMIN_PASSWORD is not set (needs at least 10 characters).')
    process.exit(1)
  }
  await sql.query(
    `INSERT INTO admin_users (username, password_hash) VALUES ($1, $2)`,
    ['owner', await hashPassword(password)]
  )
  console.log('owner account created')
} else {
  console.log('owner account already exists, left alone')
}
console.log('done')
