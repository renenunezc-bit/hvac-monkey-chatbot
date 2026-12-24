import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(), tailwindcss(),
    VitePWA({
      strategies: 'injectManifest', srcDir: 'src', filename: 'sw.ts', registerType: 'autoUpdate', injectRegister: false,
      injectManifest: { maximumFileSizeToCacheInBytes: 4_000_000, globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
      manifest: {
        name: 'TurfIQ - Smart Irrigation & Turf Management', short_name: 'TurfIQ', description: 'Daily watering, seeding and fertilizer decisions for every field you manage.',
        theme_color: '#12382a', background_color: '#f2f5ef', display: 'standalone', start_url: './', scope: './', categories: ['productivity', 'utilities'],
        icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'] },
} as any)
