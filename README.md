# Coffee Corner

A cafe website with a real booking system: a menu page, table and room booking that
writes to a database, and a password-protected owner page where bookings, prices, the
menu and the opening hours are managed.

Live: https://cafe-website-murex.vercel.app
Owner page: https://cafe-website-murex.vercel.app/admin.html

The GitHub Pages copy of the same files keeps working: it reads the same API.

![The live site](docs/screenshot.jpg)

## The problem

A cafe takes table and room bookings by phone message, and the menu and prices live only
in a photo. This site gives it a menu page that the owner can edit, a booking form that
knows which slots are still free, and a place where the owner sees the day's bookings
instead of scrolling a chat.

## Pages

- `index.html` the home page: what the cafe is, a short menu teaser and how to find it.
- `menu.html` the full menu of drinks and desserts, read from the database.
- `book.html` the room and desk booking form.
- `admin.html` the owner's page. Not linked from the public pages.

## How booking works

1. The page asks the server for the spaces and their prices, then for the free hours on
   the chosen date.
2. The visitor fills in a name, an Egyptian mobile number, the date, a start time and how
   many people are coming.
3. `POST /api/bookings` checks everything again on the server: the space exists and is
   active, the date is between today and 90 days ahead, the start time is on the hour and
   inside opening hours, the party fits the space, the slot does not overlap a live
   booking, and the price is looked up in the database. The browser never sends a price.
4. The booking is stored with a reference like `CC-7KQ2M9` and the page shows it. The
   guest can send the details to the cafe on WhatsApp with one tap, but the booking is
   already saved either way.

Two people booking the same slot at the same moment cannot both succeed: the overlap
check and the insert run in one transaction behind a Postgres advisory lock, and a unique
index backs it up.

## The owner page

Sign in with the owner password. The password is stored as a scrypt hash, and a session
is a random token in an HttpOnly cookie whose SHA-256 is kept in the database, so it can
be ended server-side. Every admin request checks the session on the server; nothing is
protected only by hiding a button.

What the owner can do:

- **Overview** today's bookings, how many are waiting, this week, the value of live and
  confirmed bookings, and a breakdown by space.
- **Bookings** filter by status, date range or search by name, phone or reference;
  confirm, cancel or delete a booking.
- **Menu** change a name, category, price or photo, hide an item, add or delete items.
- **Spaces** change the hourly or day price, how many people a space holds, and whether
  it appears on the booking page.
- **Settings** opening and closing hour, the address in both languages, the cafe name and
  the WhatsApp number.

## Stack

- Plain HTML, CSS and JavaScript on the front end. No build step.
- Node.js serverless functions in `api/` for the API.
- Postgres for bookings, menu, spaces, settings, sessions and rate limits.
- Deployed on Vercel, database on Neon. Both free tiers, no card.

```
index.html  menu.html  book.html  admin.html   pages
style.css  admin.css                            styles
common.js  home.js  menu.js  book.js  admin.js  page scripts
img.js                                          the room and menu photos
api/                                            public and admin endpoints
server/                                         database, auth, validation, queries
scripts/schema.sql  scripts/seed.mjs            database setup
test/                                           unit, page and API tests
```

## API

Public:

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/rooms` | spaces, prices and how many people they hold |
| GET | `/api/menu` | the menu the page shows |
| GET | `/api/settings` | opening hours, address, WhatsApp number |
| GET | `/api/availability?room=room&date=2026-12-20&hours=2` | free hours for that day |
| POST | `/api/bookings` | create a booking, returns the reference and the total |

Owner (all need the session cookie):

| Method | Path | What it does |
| --- | --- | --- |
| POST | `/api/admin/auth` | sign in |
| DELETE | `/api/admin/auth` | sign out and end the session |
| GET | `/api/admin/auth` | is this session still valid |
| GET | `/api/admin/bookings` | list and filter bookings |
| PATCH | `/api/admin/bookings?ref=CC-XXXXXX` | set a booking to pending, confirmed or cancelled |
| DELETE | `/api/admin/bookings?ref=CC-XXXXXX` | remove a booking |
| GET, POST, PATCH, DELETE | `/api/admin/menu` | read and edit the menu |
| GET, PATCH | `/api/admin/rooms` | read and edit the spaces |
| GET, PATCH | `/api/admin/settings` | read and edit the settings |
| GET | `/api/admin/stats` | the numbers on the overview |

## Security notes

- Every value from the browser is validated on the server, and every query uses
  parameters rather than string building.
- The price of a booking and the availability of a slot are decided by the server.
- The admin password is a scrypt hash; sessions are opaque tokens, HttpOnly, SameSite=Lax,
  and Secure over HTTPS.
- Public writes are rate limited per connection and per phone number, in the database so
  the limit holds across serverless instances.
- No secret is in the front end. The only configuration the browser sees is the API's own
  address.

## Run it locally

```bash
npm install
DATABASE_URL=postgres://... ADMIN_PASSWORD='at least ten characters' npm run seed
python3 -m http.server 8000   # the pages
node test/harness.mjs         # optional: the API on another port
```

The pages work without the API: the menu falls back to a saved copy and the booking form
explains that online booking is unavailable.

## Tests

```bash
npm test                                   # unit and page tests
DATABASE_URL=postgres://... TEST_ADMIN_PASSWORD=... node --test test/api.test.js
```

The page tests load the real HTML in a simulated browser with a stubbed API, so a broken
script or a missing element fails the build. The API tests run the real handlers against a
real Postgres database: a booking, a double booking, a tampered price, a wrong password, an
unsigned request to every admin endpoint, and the rate limit.

## How this was built

The front end is deliberately plain: three public pages and one admin page, no framework
and no build step, so the whole site can be read in an afternoon and hosted anywhere.

The parts that had to be right were moved to the server. A booking is created by a single
SQL statement that only inserts when no live booking overlaps it, wrapped in a transaction
with an advisory lock so simultaneous requests queue instead of racing. Prices are read
from the `rooms` table at that moment, so a stale page cannot book a room at last year's
price.

The admin page reuses the same API the public pages use, with a session cookie instead of
no session. There is no second copy of the rules: the availability check that paints the
time slots is the same function that decides whether a booking may be stored.

Sessions are rows, not signed cookies, so signing out or changing the password can end
every session at once. Rate limits are rows too, keyed by connection and by phone number,
because serverless functions do not share memory.

The database schema is in `scripts/schema.sql` and the seed data in `scripts/seed.mjs`, so
a new environment is two commands away.
