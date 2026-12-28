# CHAAP

![CHAAP](public/share.jpg)

A 3D concept shoe store. Four pairs walk four grounds, and each leaves its real tread, worked out from the scanned sole.

**Live:** https://chaap-shoes-3d.vercel.app

## What is inside

- One scroll-driven walk over sand, clay, snow and cement.
- Footprints pressed into the ground on the GPU from print maps of the real soles.
- Shoe scans cleaned and shrunk for the web, with colours to choose and a box to fill.
- Works without WebGL and with reduced motion.

## Run it

Node 22 or newer.

```bash
npm install
npm run dev       # http://127.0.0.1:5101
npm run build     # final files in dist
npm run preview   # serves dist on the same address
npm run format    # Prettier
```

Add `?nogl` to the address to see the version without 3D. There is no server, no database and no secret key.

## Where things are

| File | Holds |
| --- | --- |
| `src/data.ts` | the shoes, colours, notes and prices (a price of 0 stays hidden) |
| `src/world.ts`, `src/ground.ts` | camera, light, the walk and the ground that takes prints |
| `src/assets.ts` | loading the shoes and drawing words into the ground |
| `src/main.ts` | the page, the box and the order form, which sends nothing |
| `tools/prep.mjs` | makes the shoe files from the raw scans, which are not kept here |
| `tools/pages.mjs` | writes the reading pages |

## Put it online

Import the repository in Vercel, Netlify or Cloudflare Pages. `vercel.json`, `netlify.toml` and `public/_headers` already
hold the build settings and security headers. `SITE_URL` sets the address of the share picture; Vercel and Netlify fill it in
themselves.

## Take what you like

Issues and pull requests are welcome. Keep pull requests small and run `npm run build` first.

## Licence and credits

Code: [MIT](LICENSE). The licence does not cover the files below.

- Shoes: [Google Scanned Objects](https://research.google/blog/scanned-objects-by-google-research-a-dataset-of-3d-scanned-common-household-items/)
  by Google Research, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), changed for this site. The makers of the shoes have no connection with it.
- Ground textures: [Poly Haven](https://polyhaven.com), CC0.
- Font: Anybody by Tyler Finck, SIL Open Font License.

CHAAP is an invented name. By Ahsan Ullah.
