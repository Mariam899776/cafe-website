// One place that knows how to reach Postgres. The Neon serverless driver speaks to the
// database through its pooler, so a serverless function never holds a connection open.
import { Pool } from '@neondatabase/serverless'

let pool = null

export function db() {
  const url = process.env.DATABASE_URL
  if (!url) {
    const err = new Error('database_not_configured')
    err.status = 503
    throw err
  }
  if (!pool) pool = new Pool({ connectionString: url, max: 3 })
  return pool
}

// Every query in this project goes through here with $1-style placeholders, never by
// pasting a value into the SQL string.
export async function q(text, params = []) {
  const result = await db().query(text, params)
  return result.rows
}
