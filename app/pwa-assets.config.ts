import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Makes the app icons in public/ from public/icon.svg:
//   npx pwa-assets-generator
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background: '#2b2233' } },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: '#2b2233' } },
  },
  images: ['public/icon.svg'],
});
