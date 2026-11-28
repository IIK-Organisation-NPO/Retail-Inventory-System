
// vite.config.js
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiBaseUrl = env.VITE_API_BASE_URL || process.env.VITE_API_BASE_URL ||
    (mode === 'development' ? 'http://localhost:5000' : '')

  if (command === 'build' && mode === 'production' && !apiBaseUrl) {
    throw new Error('Set VITE_API_BASE_URL to the deployed Express API URL before building for production.')
  }

  return {
    plugins: [
      react(),

      VitePWA({
        registerType: 'prompt',

        manifest: {
          name: 'SpazaNet',
          short_name: 'SpazaNet',
          description: 'Stock, sales and group buying for rural stores.',
          theme_color: '#000000',
          background_color: '#ffffff',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png'
            }
          ]
        },

        workbox: {
          globPatterns: [
            '**/*.{js,css,html,ico,png,svg,jpg,jpeg,webp,gif,woff,woff2,ttf}'
          ],

          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/\.auth\//
          ],

          runtimeCaching: [
            {
              urlPattern: ({ request }) => request.destination === 'image',
              handler: 'CacheFirst',
              options: {
                cacheName: 'offline-images',
                expiration: {
                  maxEntries: 200,
                  maxAgeSeconds: 30 * 24 * 60 * 60
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            }
          ]
        }
      })
    ]
  }
})
