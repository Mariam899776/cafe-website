// A small limiter kept in Postgres so it works across serverless instances, which do
// not share memory. One row per key, reset when the window expires.
import { q } from './db.js'

export async function hit(key, limit, windowSeconds) {
  const rows = await q(
    `INSERT INTO rate_limits (key, window_start, count)
     VALUES ($1, now(), 1)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE
         WHEN rate_limits.window_start < now() - ($2 || ' seconds')::interval THEN 1
         ELSE rate_limits.count + 1
       END,
       window_start = CASE
         WHEN rate_limits.window_start < now() - ($2 || ' seconds')::interval THEN now()
         ELSE rate_limits.window_start
       END
     RETURNING count`,
    [key, String(windowSeconds)]
  )
  const count = rows[0]?.count ?? 1
  return { allowed: count <= limit, count, limit }
}

// Old windows are only clutter; clearing them now and then keeps the table small.
export async function sweep() {
  if (Math.random() > 0.02) return
  await q(`DELETE FROM rate_limits WHERE window_start < now() - interval '2 days'`)
}
