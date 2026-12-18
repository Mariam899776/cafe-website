// A tiny local server that runs the same handlers Vercel runs, so the API can be tested
// against a real database before it is deployed.
import http from 'node:http'
import { pathToFileURL } from 'node:url'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

function moduleFor(pathname) {
  const clean = pathname.replace(/^\/api\//, '').replace(/\/$/, '')
  if (!/^[a-z0-9/_-]+$/i.test(clean)) return null
  return pathToFileURL(join(root, 'api', clean + '.js')).href
}

export async function start(port = 0) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    if (!url.pathname.startsWith('/api/')) {
      res.statusCode = 404
      res.end('not found')
      return
    }
    const href = moduleFor(url.pathname)
    if (!href) {
      res.statusCode = 404
      res.end('not found')
      return
    }
    req.query = Object.fromEntries(url.searchParams.entries())
    try {
      const mod = await import(href)
      await mod.default(req, res)
    } catch (err) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: 'test_harness_error', message: String(err && err.message) }))
    }
  })
  await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve))
  const address = server.address()
  return { server, base: 'http://127.0.0.1:' + address.port }
}
