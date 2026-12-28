// Turns the raw scans and ground photos into the small files the site loads.
// Run from the workspace root: node chaap-shoes/tools/prep.mjs <folder with gso/ and ph/> <path to sharp>
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { MeshoptSimplifier } from 'meshoptimizer'
const [SRC, SHARP] = process.argv.slice(2)
const sharp = createRequire(import.meta.url)(SHARP)
const OUT = 'chaap-shoes/public/a/'
const T = 2048

// Boxes are in site units (1 unit = 10 cm): x across, y up, z along the shoe with the toe at -z.
// `from` clones colour from that offset, `flat` also smooths the geometry.
const SHOES = [
  {
    id: 'thal',
    dir: 'Timberland_Womens_Waterproof_Nellie_Chukka_Double',
    fix: [
      { c: [0.45, 0.53, 0.87], r: [0.5, 0.26, 0.26], fill: [1, 0, 0], flat: 1 },
      { c: [0, 0.05, 0.3], r: [0.34, 0.22, 0.3], flat: 1 },
    ],
  },
  {
    id: 'potohar',
    dir: 'Mens_Striper_Sneaker_in_White_rnp8HUli59Y',
    fix: [
      { c: [0, 0.2, 1.42], r: [0.6, 0.2, 0.26], fill: [0, 0, 1] },
      { c: [0, 0.05, 0.27], r: [0.36, 0.15, 0.24], from: [0, 0, -0.5], flat: 1 },
    ],
  },
  {
    id: 'skardu',
    dir: 'MARTIN_WEDGE_LACE_BOOT',
    fix: [{ c: [0, 0.05, 0.22], r: [0.3, 0.2, 0.26], flat: 1 }],
  },
  {
    id: 'lahore',
    dir: 'Timberland_Mens_Earthkeepers_Newmarket_6Inch_Cupsole_Boot',
    fix: [
      { c: [0, 0.05, 0.35], r: [0.32, 0.15, 0.38], from: [0, 0, 0.6], flat: 1 },
      { c: [0, 0.17, 1.47], r: [0.75, 0.2, 0.34], fill: [0, 0, 1], q: 0.9 },
    ],
  },
]
await MeshoptSimplifier.ready

function parse(txt) {
  const v = [],
    vt = [],
    idx = [],
    map = new Map(),
    pos = [],
    uv = [],
    src = []
  for (const l of txt.split('\n')) {
    if (l.startsWith('v ')) {
      const p = l.split(/\s+/)
      v.push([-p[1] * 10, p[3] * 10, p[2] * 10])
    } else if (l.startsWith('vt ')) {
      const p = l.split(/\s+/)
      vt.push([+p[1], +p[2]])
    } else if (l.startsWith('f ')) {
      for (const c of l.trim().split(/\s+/).slice(1, 4)) {
        const [a, b] = c.split('/')
        const key = a + '/' + b
        if (!map.has(key)) {
          map.set(key, src.length)
          src.push(a - 1)
          uv.push(...vt[b - 1])
        }
        idx.push(map.get(key))
      }
    }
  }
  // The scans repeat points along texture seams. Join them, or smoothing tears the shell open.
  const seen = new Map(),
    to = v.map((p, i) => {
      const k = p.map(x => Math.round(x * 2e4)).join()
      if (!seen.has(k)) seen.set(k, i)
      return seen.get(k)
    })
  for (let i = 0; i < src.length; i++) src[i] = to[src[i]]
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9]
  for (const p of v)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p[i])
      hi[i] = Math.max(hi[i], p[i])
    }
  const o = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]
  for (const p of v) for (let i = 0; i < 3; i++) p[i] -= o[i]
  return { v, uv, idx, src }
}
const inside = (p, f) =>
  1 - Math.hypot((p[0] - f.c[0]) / f.r[0], (p[1] - f.c[1]) / f.r[1], (p[2] - f.c[2]) / f.r[2])

function smooth(m, f) {
  const nb = new Map()
  const link = (a, b) => {
    if (!nb.has(a)) nb.set(a, new Set())
    nb.get(a).add(b)
  }
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [0, 1, 2].map(k => m.src[m.idx[i + k]])
    if (t.some(a => inside(m.v[a], f) > -0.3))
      for (let k = 0; k < 3; k++) {
        link(t[k], t[(k + 1) % 3])
        link(t[(k + 1) % 3], t[k])
      }
  }
  for (let it = 0; it < 14; it++) {
    const next = []
    for (const [a, s] of nb) {
      const w = Math.min(1, Math.max(0, inside(m.v[a], f) * 5))
      if (!w) continue
      const q = [0, 0, 0]
      for (const b of s) for (let i = 0; i < 3; i++) q[i] += m.v[b][i] / s.size
      next.push([a, m.v[a].map((x, i) => x + (q[i] - x) * w * 0.8)])
    }
    for (const [a, p] of next) m.v[a] = p
  }
}

// Visit every texel a triangle covers in the texture.
function texels(m, W, test, cb, face) {
  for (let i = 0; i < m.idx.length; i += 3) {
    const t = [m.idx[i], m.idx[i + 1], m.idx[i + 2]],
      P = t.map(a => m.v[m.src[a]])
    if (!P.some(test)) continue
    if (face) {
      const u = P[1].map((x, k) => x - P[0][k]),
        w = P[2].map((x, k) => x - P[0][k]),
        q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
      if ((q[0] * face[0] + q[1] * face[1] + q[2] * face[2]) / (Math.hypot(...q) || 1) < 0.25) continue
    }
    const U = t.map(a => [m.uv[a * 2] * W, (1 - m.uv[a * 2 + 1]) * W])
    raster(U, W, W, (x, y, a, b, c) =>
      cb(
        x,
        y,
        [0, 1, 2].map(k => P[0][k] * a + P[1][k] * b + P[2][k] * c),
      ),
    )
  }
}
function raster(U, W, H, cb) {
  const [A, B, C] = U,
    d = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1])
  if (!d) return
  const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]) - 1)),
    x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0]) + 1))
  const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]) - 1)),
    y1 = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1]) + 1))
  const e = -0.02
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5 - C[0],
        py = y + 0.5 - C[1]
      const a = ((B[1] - C[1]) * px + (C[0] - B[0]) * py) / d,
        b = ((C[1] - A[1]) * px + (A[0] - C[0]) * py) / d,
        c = 1 - a - b
      if (a >= e && b >= e && c >= e) cb(x, y, a, b, c)
    }
}
const blur = (a, W, H, r) => {
  const pass = (s, stride, n, lines, ls) => {
    const o = new Float32Array(s.length)
    for (let l = 0; l < lines; l++) {
      let sum = 0
      const at = i => s[l * ls + Math.min(n - 1, Math.max(0, i)) * stride]
      for (let i = -r; i <= r; i++) sum += at(i)
      for (let i = 0; i < n; i++) {
        o[l * ls + i * stride] = sum / (2 * r + 1)
        sum += at(i + r + 1) - at(i - r)
      }
    }
    return o
  }
  for (let k = 0; k < 3; k++) a = pass(pass(a, 1, W, H, W), W, H, W, 1)
  return a
}

const SW = 512,
  SH = 1024,
  BX = 1.5,
  BZ = 3.3
const sole = Buffer.alloc(SW * 2 * SH * 2, 255),
  rimA = Buffer.alloc(256 * 512)
let meta = {}
for (const [n, s] of SHOES.entries()) {
  const m = parse(readFileSync(`${SRC}/gso/${s.dir}/model.obj`, 'utf8'))
  const { data, info } = await sharp(`${SRC}/gso/${s.dir}/texture.png`)
    .resize(T, T)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  for (const f of s.fix) {
    if (f.from || f.fill) {
      const dst = [],
        pool = [],
        ring = []
      const off = f.from || [0, 0, 0],
        g = { c: f.c.map((x, i) => x + off[i]), r: f.r.map(x => x * 1.25) }
      texels(
        m,
        T,
        p =>
          inside(p, { c: f.c, r: f.r.map(x => x * 3) }) > 0 ||
          inside(p, { c: g.c, r: g.r.map(x => x * 2) }) > 0,
        (x, y, p) => {
          const w = inside(p, f),
            i = (y * T + x) * 3
          if (w > 0) dst.push([i, p, Math.min(1, w * 5)])
          else if (w > -0.35) ring.push([data[i], data[i + 1], data[i + 2]])
          if (f.from && inside(p, g) > 0 && (x + y) % 2 === 0 && w <= 0)
            pool.push([data[i], data[i + 1], data[i + 2], ...p])
        },
        f.fill,
      )
      let med
      if (f.fill) {
        ring.sort((a, b) => a[1] - b[1])
        med = ring[Math.floor(ring.length * (f.q || 0.6))]
      }
      const pick = f.from && pool.filter((_, i) => i % Math.ceil(pool.length / 5000) === 0)
      for (const [i, p, w] of dst) {
        let c = med
        if (pick?.length) {
          let best = 1e9
          for (const q of pick) {
            const d = (q[3] - p[0] - off[0]) ** 2 + (q[4] - p[1] - off[1]) ** 2 + (q[5] - p[2] - off[2]) ** 2
            if (d < best) {
              best = d
              c = q
            }
          }
        }
        if (c) for (let k = 0; k < 3; k++) data[i + k] += (c[k] - data[i + k]) * w
      }
      console.log(s.id, 'cleaned', dst.length, 'texels from', pick ? pick.length : ring.length)
    }
    if (f.flat) smooth(m, f)
  }
  await sharp(data, { raw: info }).resize(1536, 1536).webp({ quality: 82 }).toFile(`${OUT}${s.id}.webp`)

  // Sole height, seen from below, with the toe spring rolled flat the way a step does it.
  const h = new Float32Array(SW * SH).fill(9)
  for (let i = 0; i < m.idx.length; i += 3) {
    const P = [0, 1, 2].map(k => m.v[m.src[m.idx[i + k]]])
    if (P[0][1] > 0.7) continue
    raster(
      P.map(p => [(p[0] / BX + 0.5) * SW, (p[2] / BZ + 0.5) * SH]),
      SW,
      SH,
      (x, y, a, b, c) => {
        const v = P[0][1] * a + P[1][1] * b + P[2][1] * c,
          j = y * SW + x
        if (v < h[j]) h[j] = v
      },
    )
  }
  let prof = new Float32Array(SH)
  for (let y = 0; y < SH; y++) {
    const r = Array.from(h.subarray(y * SW, y * SW + SW))
      .filter(v => v < 0.7)
      .sort((a, b) => a - b)
    prof[y] = r.length ? r[Math.floor(r.length * 0.12)] : y ? prof[y - 1] : 0.4
  }
  prof = blur(prof, SH, 1, 14)
  const row = z => Math.round((z / BZ + 0.5) * SH),
    ball = row(-0.45),
    wst = row(0.35)
  const flat = new Float32Array(SW * SH),
    mask = new Float32Array(SW * SH)
  for (let y = 0; y < SH; y++) {
    const o = y < ball ? prof[y] : prof[ball] * Math.max(0, 1 - (y - ball) / (wst - ball))
    for (let x = 0; x < SW; x++) {
      const j = y * SW + x,
        v = h[j] - o
      const ok = v < 0.24
      mask[j] = ok ? 1 : 0
      flat[j] = ok ? Math.max(0, v) / 0.3 : 0
    }
  }
  // Carry the edge height outwards, so the wall of a print is drawn by the soft mask alone.
  const fa = blur(flat, SW, SH, 7),
    fb = blur(mask, SW, SH, 7)
  for (let j = 0; j < flat.length; j++) if (!mask[j]) flat[j] = fb[j] > 0.002 ? fa[j] / fb[j] : 0.5
  const soft = blur(flat, SW, SH, 1),
    rim = blur(mask, SW, SH, 11)
  const ox = n % 2,
    oy = n >> 1
  for (let y = 0; y < SH; y++)
    for (let x = 0; x < SW; x++)
      sole[(oy * SH + y) * SW * 2 + ox * SW + x] = Math.round(Math.min(1, soft[y * SW + x]) * 255)
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 128; x++)
      rimA[(oy * 256 + y) * 256 + ox * 128 + x] = Math.round(rim[y * 4 * SW + x * 4] * 255)

  // Mesh: weld, simplify, quantise.
  const nv = m.src.length,
    pos = new Float32Array(nv * 3),
    uv = new Float32Array(m.uv),
    idx = new Uint32Array(m.idx)
  for (let i = 0; i < nv; i++) pos.set(m.v[m.src[i]], i * 3)
  const vn = m.v.map(() => [0, 0, 0])
  for (let i = 0; i < idx.length; i += 3) {
    const t = [0, 1, 2].map(k => m.src[idx[i + k]]),
      [a, b, c] = t.map(q => m.v[q])
    const u = b.map((x, k) => x - a[k]),
      w = c.map((x, k) => x - a[k]),
      nn = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    for (const q of t) for (let k = 0; k < 3; k++) vn[q][k] += nn[k]
  }
  const nor = new Float32Array(nv * 3)
  for (let i = 0; i < nv; i++) {
    const q = vn[m.src[i]],
      l = Math.hypot(...q) || 1
    nor.set(
      q.map(x => x / l),
      i * 3,
    )
  }
  const attr = new Float32Array(nv * 5)
  for (let i = 0; i < nv; i++) {
    attr.set(nor.subarray(i * 3, i * 3 + 3), i * 5)
    attr.set(uv.subarray(i * 2, i * 2 + 2), i * 5 + 3)
  }
  const [si, err] = MeshoptSimplifier.simplifyWithAttributes(
    idx,
    pos,
    3,
    attr,
    5,
    [0.4, 0.4, 0.4, 0.6, 0.6],
    null,
    15000 * 3,
    0.02,
    [],
  )
  const [remap, unique] = MeshoptSimplifier.compactMesh(si)
  const P = new Int16Array(unique * 4),
    N = new Int8Array(unique * 4),
    U = new Uint16Array(unique * 2)
  for (let i = 0; i < nv; i++) {
    const r = remap[i]
    if (r === 0xffffffff) continue
    for (let k = 0; k < 3; k++) {
      P[r * 4 + k] = Math.round((pos[i * 3 + k] / 4) * 32767)
      N[r * 4 + k] = Math.round(nor[i * 3 + k] * 127)
    }
    U[r * 2] = Math.round(uv[i * 2] * 65535)
    U[r * 2 + 1] = Math.round(uv[i * 2 + 1] * 65535)
  }
  const I = new Uint16Array(si)
  if (unique > 65535) throw Error('too many vertices')
  writeFileSync(
    `${OUT}${s.id}.bin`,
    Buffer.concat([
      Buffer.from(new Uint32Array([unique, I.length]).buffer),
      ...[P, N, U, I].map(a => Buffer.from(a.buffer)),
    ]),
  )
  let top = 0
  for (const p of m.v) top = Math.max(top, p[1])
  meta[s.id] = { tris: I.length / 3, err: +err.toFixed(4), top: +top.toFixed(2) }
}
await sharp(sole, { raw: { width: SW * 2, height: SH * 2, channels: 1 } })
  .webp({ lossless: true })
  .toFile(OUT + 'soles.webp')
await sharp(rimA, { raw: { width: 256, height: 512, channels: 1 } })
  .webp({ quality: 90 })
  .toFile(OUT + 'rims.webp')

const G = ['dense_sand', 'red_dirt_mud_01', 'snow_02', 'clean_asphalt'],
  N = 512
const hs = await Promise.all(
  G.map(g => sharp(`${SRC}/ph/${g}_disp_1k.jpg`).resize(N, N).blur(0.9).greyscale().normalise().toBuffer()),
)
await sharp({ create: { width: N * 2, height: N * 2, channels: 3, background: '#000' } })
  .composite(hs.map((input, i) => ({ input, left: (i % 2) * N, top: (i >> 1) * N })))
  .greyscale()
  .webp({ lossless: true })
  .toFile(OUT + 'heights.webp')
for (const [i, g] of G.entries())
  await sharp(`${SRC}/ph/${g}_diff_1k.jpg`).webp({ quality: 78 }).toFile(`${OUT}g${i}.webp`)
console.log(meta)
