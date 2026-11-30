// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import node from '@astrojs/node';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';

// Vercel sets VERCEL=1 during its builds. Everywhere else (local runs, CI, Playwright)
// the app builds as a standalone Node server: `node dist/server/entry.mjs`.
const onVercel = !!process.env.VERCEL;

export default defineConfig({
  output: 'server',
  adapter: onVercel ? vercel() : node({ mode: 'standalone' }),
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // PGlite ships WebAssembly and must be loaded by Node as-is, not bundled.
    optimizeDeps: { exclude: ['@electric-sql/pglite'] },
    ssr: { external: ['@electric-sql/pglite'] },
  },
});
