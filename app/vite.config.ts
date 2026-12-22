/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Served from GitHub Pages at https://<user>.github.io/dart-scoring/
  base: '/dart-scoring/',
  plugins: [
    react(),
    VitePWA({
      // A new version installs itself and reloads the app. Safe during a match:
      // every dart is already saved and the address keeps your place.
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Darts',
        short_name: 'Darts',
        description: 'Score 501 and 301, dart by dart.',
        lang: 'en',
        start_url: '/dart-scoring/',
        scope: '/dart-scoring/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#2b2233',
        theme_color: '#2b2233',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
        navigateFallback: '/dart-scoring/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts'],
  },
});
