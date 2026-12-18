// One place that knows how to reach Postgres. The Neon serverless driver talks to the
// database over HTTPS, so a serverless function never has to hold a connection open.
import { neon } from '@neondatabase/serverless'

let cached = null

export function db() {
  const url = process.env.DATABASE_URL
  if (!url) {
    const err = new Error('database_not_configured')
    err.status = 503
    throw err
  }
  if (!cached) cached = neon(url)
  return cached
}

// Every query in this project goes through here with $1-style placeholders, never by
// pasting a value into the SQL string.
export async function q(text, params = []) {
  const sql = db()
  return sql.query(text, params)
}
