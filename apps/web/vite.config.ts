import type { PluginOption } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
// Las declaraciones de tipos de este paquete no coinciden con su export real
// bajo resolución "nodenext" (bug upstream) — se castea el import en vez de
// perseguirlo.
import wasmPlugin from 'vite-plugin-wasm'
import { VitePWA } from 'vite-plugin-pwa'

const wasm = wasmPlugin as unknown as () => PluginOption

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // PowerSync corre SQLite compilado a WASM (wa-sqlite) dentro de un web
    // worker para no bloquear el hilo principal.
    wasm(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: false,
      // Se declara explícito: la app debe seguir funcionando sin conexión,
      // sirviendo el shell desde caché cuando no hay red.
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: '/offline.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.destination === 'document',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'html-pages',
              networkTimeoutSeconds: 3,
            },
          },
          {
            urlPattern: ({ request }) =>
              request.destination === 'style' ||
              request.destination === 'script' ||
              request.destination === 'worker',
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'static-assets',
            },
          },
          {
            urlPattern: ({ request }) => request.destination === 'image',
            handler: 'CacheFirst',
            options: {
              cacheName: 'images',
            },
          },
        ],
      },
    }),
  ],
  worker: { format: 'es' },
  optimizeDeps: {
    // No pre-empaquetar estos: traen web workers y archivos WASM.
    // https://github.com/vitejs/vite/issues/11672#issuecomment-1415820673
    exclude: ['@journeyapps/wa-sqlite', '@powersync/web'],
  },
  test: {
    // Los tests de dominio (maquinaEstados, saldos) no necesitan DOM, pero
    // los de componentes sí — jsdom para todos es más simple que separar
    // por entorno y el costo extra es insignificante para este volumen.
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
  },
})
