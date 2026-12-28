import { defineConfig } from 'vite'
const pages = ['index', 'contact', 'privacy', 'terms', 'refund', 'credits']
// Share pictures need a full address. SITE_URL wins; Vercel and Netlify give theirs on their own.
const env = process.env, site = (env.SITE_URL ?? (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : env.URL ?? '')).replace(/\/$/, '')
export default defineConfig({
  plugins: [{ name: 'share-address', transformIndexHtml: html => site ? html.replace('content="/share.jpg"', `content="${site}/share.jpg"`) : html }],
  build: { target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { input: Object.fromEntries(pages.map(p => [p, `${p}.html`])) } }
})
