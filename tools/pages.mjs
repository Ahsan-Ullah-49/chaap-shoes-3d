// Writes the plain reading pages from one template: node tools/pages.mjs
import { writeFileSync } from 'node:fs'
const pages = {
  contact: [
    'Contact',
    `<p>This is a hobby project by Ahsan Ullah. For a question, an idea or a mistake you found, open an issue on <a href="https://github.com/Ahsan-Ullah-49/chaap-shoes-3d/issues">GitHub</a>.</p><h2>The shop</h2><p>There is no shop to visit. CHAAP exists on this page only.</p>`,
  ],
  privacy: [
    'Privacy',
    `<p>CHAAP is a concept store. It has no server behind it.</p><h2>What we collect</h2><p>Nothing. The order form checks what you type in your own browser and forgets it when you leave. There are no tracking tools and no advertising cookies.</p><h2>Hosting</h2><p>The company that hosts this page may keep ordinary access logs. The host is Vercel.</p><h2>Questions</h2><p>This is a hobby project by Ahsan Ullah. For a question, an idea or a mistake you found, open an issue on <a href="https://github.com/Ahsan-Ullah-49/chaap-shoes-3d/issues">GitHub</a>.</p>`,
  ],
  terms: [
    'Terms',
    `<p>This site is a design and engineering sample. The shoes shown are not for sale here and no order can be placed.</p><h2>The brand</h2><p>CHAAP is an invented name. It has no link to the makers of the shoes that were scanned.</p><h2>The code</h2><p>It is open source under the MIT licence. Take it from <a href="https://github.com/Ahsan-Ullah-49/chaap-shoes-3d">GitHub</a>. A real store built from it needs terms of its own.</p>`,
  ],
  refund: [
    'Refunds',
    `<p>Nothing is sold on this site, so there is nothing to refund.</p><p>A real store built from this code needs a return policy of its own.</p>`,
  ],
  credits: [
    'Credits',
    `<h2>Shoes</h2><p>The four shoes are 3D scans from <a href="https://research.google/blog/scanned-objects-by-google-research-a-dataset-of-3d-scanned-common-household-items/">Google Scanned Objects</a> by Google Research, used under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. We changed them: fewer triangles, smaller textures, maker's marks removed, and print maps made from their soles.</p><p>The original makers have no connection with this site.</p><h2>Ground</h2><p>Sand, clay, snow and cement start from photo textures by <a href="https://polyhaven.com">Poly Haven</a>, released under CC0.</p><h2>Type</h2><p>Anybody, by Tyler Finck, under the SIL Open Font License.</p><h2>Code</h2><p>Three.js, GSAP and Lenis.</p>`,
  ],
}
for (const [f, [t, b]] of Object.entries(pages))
  writeFileSync(
    new URL(`../${f}.html`, import.meta.url),
    `<!doctype html>
<html lang="en" class="doc"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${t} | CHAAP</title><meta name="description" content="${t} for CHAAP, a concept shoe store."><link rel="icon" href="/icon.png"><script type="module" src="/src/doc.ts"></script></head>
<body><header><a class="logo" href="/">CHAAP</a><nav aria-label="Main"><a href="/">Back to the walk</a></nav></header>
<main><h1>${t}</h1>${b}</main>
<footer><nav aria-label="Footer"><a href="/contact.html">Contact</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="/refund.html">Refunds</a><a href="/credits.html">Credits</a></nav></footer></body></html>
`,
  )
