import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

/**
 * Code that only the Android app runs: the part that talks to the phone and the native
 * bridge it imports (see src/platform/native.ts). It gets a folder of its own in the
 * build, so that the website's service worker can leave it out of the offline cache.
 */
const NATIVE_ONLY = /\/node_modules\/@capacitor\/|\/src\/platform\/native-app\.ts$/
const NATIVE_DIR = 'assets/native'

// `base: './'` keeps every URL in the build relative, so the same output works on a
// GitHub Pages project site (/<repo>/), on a custom domain root, under `vite preview`
// and inside the Android app — no repo name is baked in. The app has a single page and
// no client-side routes, which is what makes a relative base safe.
export default defineConfig({
  base: './',
  build: {
    rollupOptions: {
      output: {
        chunkFileNames: (chunk) =>
          chunk.moduleIds.some((id) => NATIVE_ONLY.test(id))
            ? `${NATIVE_DIR}/[name]-[hash].js`
            : 'assets/[name]-[hash].js',
      },
    },
  },
  define: {
    // Shown in Settings → O aplikaci. pnpm sets npm_package_version for every script.
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev'),
  },
  plugins: [
    react(),
    VitePWA({
      // Custom service worker (src/sw.ts): Workbox precaching + notification clicks.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      // New versions take over on their own; the page reloads once the new worker controls it.
      registerType: 'autoUpdate',
      // Registration lives in src/platform/pwa.ts (virtual:pwa-register).
      injectRegister: false,
      // Everything the app needs offline is precached by the glob below; the plugin adds
      // the web manifest itself, so its own icon list would only produce duplicates.
      includeManifestIcons: false,
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        globIgnores: [`${NATIVE_DIR}/**`],
      },
      manifest: {
        name: 'Defumoxan – plán dávkování',
        short_name: 'Defumoxan',
        description:
          'Neoficiální pomůcka: dopočítá plán užívání Defumoxanu podle příbalového letáku a připomene každou tabletu.',
        lang: 'cs',
        dir: 'ltr',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f3f7f6',
        theme_color: '#0f766e',
        categories: ['health', 'medical'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
})
