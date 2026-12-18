-- Coffee Corner: the whole database. Safe to run more than once.

CREATE TABLE IF NOT EXISTS rooms (
  id          serial PRIMARY KEY,
  slug        text UNIQUE NOT NULL,
  name_en     text NOT NULL,
  name_ar     text NOT NULL,
  desc_en     text NOT NULL DEFAULT '',
  desc_ar     text NOT NULL DEFAULT '',
  price_hour  integer CHECK (price_hour IS NULL OR price_hour >= 0),
  price_day   integer CHECK (price_day IS NULL OR price_day >= 0),
  max_people  integer NOT NULL DEFAULT 4 CHECK (max_people BETWEEN 1 AND 50),
  image_key   text NOT NULL DEFAULT 'workspace',
  active      boolean NOT NULL DEFAULT true,
  sort        integer NOT NULL DEFAULT 0,
  CHECK (price_hour IS NOT NULL OR price_day IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS menu_items (
  id        serial PRIMARY KEY,
  name_en   text NOT NULL,
  name_ar   text NOT NULL,
  category  text NOT NULL CHECK (category IN ('hot', 'cold', 'sweet')),
  price     integer NOT NULL CHECK (price >= 0),
  image_key text NOT NULL DEFAULT 'espresso',
  available boolean NOT NULL DEFAULT true,
  sort      integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS bookings (
  id            serial PRIMARY KEY,
  ref           text UNIQUE NOT NULL,
  room_id       integer NOT NULL REFERENCES rooms(id),
  customer_name text NOT NULL,
  phone         text NOT NULL,
  date          date NOT NULL,
  start_time    time NOT NULL,
  hours         integer NOT NULL CHECK (hours BETWEEN 1 AND 16),
  people        integer NOT NULL CHECK (people BETWEEN 1 AND 50),
  total         integer NOT NULL CHECK (total >= 0),
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  note          text,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bookings_date_idx ON bookings (date);
CREATE INDEX IF NOT EXISTS bookings_phone_idx ON bookings (phone, created_at);
-- Two live bookings can never share the same room, day and start time. The overlap
-- check in the API covers the rest of the range.
CREATE UNIQUE INDEX IF NOT EXISTS bookings_slot_uniq
  ON bookings (room_id, date, start_time) WHERE status <> 'cancelled';

CREATE TABLE IF NOT EXISTS admin_users (
  id            serial PRIMARY KEY,
  username      text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  admin_id   integer NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS rate_limits (
  key          text PRIMARY KEY,
  window_start timestamptz NOT NULL,
  count        integer NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   text PRIMARY KEY,
  value text NOT NULL
);
