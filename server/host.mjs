import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const port = Number(process.env.PORT || 8000)
const token = process.env.AI_BUILDER_TOKEN || ''
const root = join(process.cwd(), 'dist')
const upstream = 'https://space.ai-builders.com'
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
}

function filePath(url) {
  const raw = decodeURIComponent((url || '/').split('?')[0])
  const path = raw === '/' ? '/behavior.html' : raw
  const full = normalize(join(root, path))
  if (!full.startsWith(root)) return ''
  return full
}

createServer(async (req, res) => {
  try {
    if (req.url?.startsWith('/backend/')) {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const headers = { 'Content-Type': req.headers['content-type'] || 'application/json' }
      if (token) headers.Authorization = `Bearer ${token}`
      const up = await fetch(upstream + req.url, {
        method: req.method,
        headers,
        body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
      })
      const body = Buffer.from(await up.arrayBuffer())
      res.writeHead(up.status, { 'Content-Type': up.headers.get('content-type') || 'application/json' })
      res.end(body)
      return
    }
    const full = filePath(req.url)
    if (!full) {
      res.writeHead(404)
      res.end('找不到')
      return
    }
    const data = await readFile(full)
    res.writeHead(200, { 'Content-Type': types[extname(full)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end('找不到')
  }
}).listen(port, '0.0.0.0')
