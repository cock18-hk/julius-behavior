import { cpSync, createReadStream, existsSync, mkdirSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const root = dirname(fileURLToPath(import.meta.url))
const pictureDir = resolve(root, 'models/picture')
const ortDir = resolve(root, 'node_modules/@huggingface/transformers/dist')
const ortNames = ['ort-wasm-simd-threaded.jsep.wasm', 'ort-wasm-simd-threaded.jsep.mjs']

function ortWasm() {
  return {
    name: 'ort-wasm',
    configureServer(server: { middlewares: { use: (fn: (req: { url?: string }, res: NodeJS.WritableStream & { setHeader: (name: string, value: string) => void }, next: () => void) => void) => void } }) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0] ?? ''
        if (!url.startsWith('/ort/')) return next()
        const name = url.slice('/ort/'.length)
        if (!ortNames.includes(name)) return next()
        const file = join(ortDir, name)
        res.setHeader('Content-Type', name.endsWith('.mjs') ? 'text/javascript' : 'application/wasm')
        res.setHeader('Content-Length', String(statSync(file).size))
        createReadStream(file).pipe(res)
      })
    },
    closeBundle() {
      const dest = resolve(root, 'dist/ort')
      mkdirSync(dest, { recursive: true })
      for (const name of ortNames) cpSync(join(ortDir, name), join(dest, name))
    },
  }
}

function publicCsp() {
  const content = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:",
    "media-src 'self' blob: data:",
    "connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co",
    "worker-src 'self' blob:",
    "font-src 'self'",
  ].join('; ')
  return {
    name: 'public-csp',
    transformIndexHtml(html: string, ctx: { server?: unknown; filename?: string; path?: string }) {
      if (ctx.server) return html
      const name = ctx.filename || ctx.path || ''
      if (!name.endsWith('behavior.html') && !name.endsWith('download.html') && !name.endsWith('assess.html')) return html
      return html.replace('</head>', `<meta http-equiv="Content-Security-Policy" content="${content}">\n<meta name="referrer" content="no-referrer">\n</head>`)
    },
  }
}

function picturePack() {
  return {
    name: 'julius-picture-pack',
    configureServer(server: { middlewares: { use: (fn: (req: { url?: string; headers: { range?: string } }, res: NodeJS.WritableStream & { statusCode: number; setHeader: (name: string, value: string) => void; end: () => void }, next: () => void) => void) => void } }) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0] ?? ''
        if (!url.startsWith('/models/')) return next()
        const rel = decodeURIComponent(url.slice('/models/'.length))
        if (rel.includes('..')) return next()
        const file = join(pictureDir, rel)
        if (!existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404
          res.end()
          return
        }
        const size = statSync(file).size
        const type = file.endsWith('.json') ? 'application/json' : 'application/octet-stream'
        res.setHeader('Accept-Ranges', 'bytes')
        res.setHeader('Content-Type', type)
        res.setHeader('Cache-Control', 'public, max-age=31536000')
        const range = req.headers.range
        if (range) {
          const match = /bytes=(\d+)-(\d*)/.exec(range)
          if (!match) {
            res.statusCode = 416
            res.end()
            return
          }
          const start = Number(match[1])
          const end = match[2] ? Number(match[2]) : size - 1
          res.statusCode = 206
          res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
          res.setHeader('Content-Length', String(end - start + 1))
          createReadStream(file, { start, end }).pipe(res)
          return
        }
        res.setHeader('Content-Length', String(size))
        createReadStream(file).pipe(res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, '')
  const token = env.AI_BUILDER_TOKEN || ''
  return {
  base: mode === 'production' ? '/julius-behavior/' : '/',
  server: {
    proxy: {
      '/backend': {
        target: 'https://space.ai-builders.com',
        changeOrigin: true,
        secure: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            if (token) proxyReq.setHeader('Authorization', `Bearer ${token}`)
          })
        },
      },
    },
  },
  optimizeDeps: {
    exclude: ['@huggingface/transformers'],
  },
  plugins: [
    picturePack(),
    ortWasm(),
    publicCsp(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        navigateFallback: 'behavior.html',
        navigateFallbackDenylist: [/assess\.html$/],
        globIgnores: ['**/ort/**', '**/*.wasm', '**/assess.html'],
      },
      manifest: {
        name: 'JULIUS',
        short_name: 'JULIUS',
        description: '懷疑小朋友有發展問題？觀察、評估、管教，一步一步嚟。',
        lang: 'zh-HK',
        start_url: 'behavior.html',
        display: 'standalone',
        background_color: '#f7f5f0',
        theme_color: '#2e6f5c',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      input: {
        main: resolve(root, 'index.html'),
        exam: resolve(root, 'exam.html'),
        behavior: resolve(root, 'behavior.html'),
        download: resolve(root, 'download.html'),
        assess: resolve(root, 'assess.html'),
      },
    },
  },
  }
})
