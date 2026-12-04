import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// Os testes rodam de propósito num fuso que NÃO é o de São Paulo,
// para provar que as datas da etiqueta não dependem do fuso do aparelho.
process.env.TZ = 'Asia/Tokyo'

// GitHub Pages publica em https://<usuario>.github.io/<repositorio>/ (o workflow passa BASE_PATH).
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // A troca de versão é controlada em src/pwa.ts (nunca no meio de uma impressão).
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: base,
        name: 'Etiquetas de Cozinha',
        short_name: 'Etiquetas',
        description: 'Etiquetas de validade para a impressora NIIMBOT B1',
        lang: 'pt-BR',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#111111',
        background_color: '#ffffff',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Tudo que o app precisa para abrir e imprimir sem internet, inclusive a fonte da etiqueta.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
})
