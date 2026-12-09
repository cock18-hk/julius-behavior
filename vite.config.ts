import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const root = dirname(fileURLToPath(import.meta.url))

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
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        navigateFallback: 'behavior.html',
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
      },
    },
  },
  }
})
