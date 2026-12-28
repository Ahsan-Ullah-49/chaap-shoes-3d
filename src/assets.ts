import * as THREE from 'three'
import { SHOES } from './data'

const A = import.meta.env.BASE_URL + 'a/'
const img = async (f: string) => {
  const i = new Image()
  i.src = A + f
  await i.decode()
  return i
}
function pixels(i: HTMLImageElement) {
  const c = document.createElement('canvas')
  c.width = i.naturalWidth
  c.height = i.naturalHeight
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(i, 0, 0)
  return x.getImageData(0, 0, c.width, c.height).data
}
// The file holds four grey pictures in a 2 x 2 sheet. On the card they become one RGBA texture.
function pack(i: HTMLImageElement) {
  const d = pixels(i),
    W = i.naturalWidth,
    w = W / 2,
    h = i.naturalHeight / 2,
    o = new Uint8Array(w * h * 4)
  for (let k = 0; k < 4; k++) {
    const ox = (k % 2) * w,
      oy = (k >> 1) * h
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) o[(y * w + x) * 4 + k] = d[((oy + y) * W + ox + x) * 4]
  }
  const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat)
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}
async function shoe(id: string) {
  const [buf, i] = await Promise.all([
    fetch(`${A}${id}.bin`).then(r => {
      if (!r.ok) throw Error(id)
      return r.arrayBuffer()
    }),
    img(`${id}.webp`),
  ])
  const [n, m] = new Uint32Array(buf, 0, 2),
    g = new THREE.BufferGeometry()
  let o = 8
  g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(buf, o, n * 4), 4, true))
  o += n * 8
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, o, n * 4), 4, true))
  o += n * 4
  g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, o, n * 2), 2, true))
  o += n * 4
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, m), 1))
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.25, 0), 0.6)
  const t = new THREE.Texture(i)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  t.needsUpdate = true
  return { g, t }
}
export type Assets = Awaited<ReturnType<typeof loadAssets>>
export async function loadAssets() {
  const solesImg = img('soles.webp')
  const [sole, rim, hgt, grounds, shoes] = await Promise.all([
    solesImg,
    img('rims.webp'),
    img('heights.webp'),
    Promise.all([0, 1, 2, 3].map(i => img(`g${i}.webp`))),
    Promise.all(SHOES.map(s => shoe(s.id))),
  ])
  const N = 1024,
    data = new Uint8Array(N * N * 16)
  grounds.forEach((g, i) => data.set(pixels(g), i * N * N * 4))
  const alb = new THREE.DataArrayTexture(data, N, N, 4)
  alb.format = THREE.RGBAFormat
  alb.colorSpace = THREE.SRGBColorSpace
  alb.wrapS = alb.wrapT = THREE.RepeatWrapping
  alb.generateMipmaps = true
  alb.minFilter = THREE.LinearMipmapLinearFilter
  alb.magFilter = THREE.LinearFilter
  alb.anisotropy = 4
  alb.needsUpdate = true
  const h = pack(hgt)
  h.wrapS = h.wrapT = THREE.RepeatWrapping
  h.anisotropy = 2
  return {
    alb,
    hgt: h,
    sole: pack(sole),
    rim: pack(rim),
    shoes,
    inks: SHOES.map((_, i) => ink(sole, rim, i)),
  }
}
// The print as an ink stamp, used on the box lid and across the page.
function ink(i: HTMLImageElement, m: HTMLImageElement, k: number) {
  const w = 256,
    h = 512,
    c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(i, (k % 2) * 512, (k >> 1) * 1024, 512, 1024, 0, 0, w, h)
  const d = x.getImageData(0, 0, w, h)
  // Compare each point with its neighbourhood, so lugs take ink and the gaps between them stay clean.
  const s = document.createElement('canvas')
  s.width = 20
  s.height = 40
  s.getContext('2d')!.drawImage(c, 0, 0, 20, 40)
  x.imageSmoothingQuality = 'high'
  x.drawImage(s, 0, 0, w, h)
  const near = x.getImageData(0, 0, w, h).data
  x.drawImage(m, (k % 2) * 128, (k >> 1) * 256, 128, 256, 0, 0, w, h)
  const e = x.getImageData(0, 0, w, h).data
  for (let q = 0; q < d.data.length; q += 4) {
    const v = d.data[q] / 255,
      n = near[q] / 255
    const a =
      (1 - Math.min(1, Math.max(0, (v - n - 0.015) / 0.04))) *
      (1 - Math.min(1, Math.max(0, (v - 0.34) / 0.14)))
    d.data[q] = d.data[q + 1] = d.data[q + 2] = 255
    d.data[q + 3] = a * 255 * Math.min(1, Math.max(0, (e[q] / 255 - 0.46) * 12))
  }
  x.putImageData(d, 0, 0)
  return c
}
// Letters for the sand, softened so their walls slope like loose grain.
export function word(lines: string[]) {
  const W = 1024,
    H = lines.length > 1 ? 1024 : 400,
    c = document.createElement('canvas')
  c.width = W
  c.height = H
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.fillStyle = '#000'
  x.fillRect(0, 0, W, H)
  x.fillStyle = '#fff'
  x.textAlign = 'center'
  x.textBaseline = 'alphabetic'
  const rows = H / lines.length
  lines.forEach((l, i) => {
    x.font = "900 200px 'Anybody Variable'"
    ;(x as any).fontStretch = 'ultra-expanded'
    const m = x.measureText(l),
      hgt = m.actualBoundingBoxAscent,
      sx = (W * 0.94) / m.width,
      sy = (rows * 0.78) / hgt
    x.save()
    x.translate(W / 2, rows * i + rows * 0.89)
    x.scale(sx, sy)
    x.fillText(l, 0, 0)
    x.restore()
  })
  const d = x.getImageData(0, 0, W, H).data
  let a = new Float32Array(W * H)
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4]
  const R = 4
  for (let k = 0; k < 2; k++)
    for (const [s, n, l, ls] of [
      [1, W, H, W],
      [W, H, W, 1],
    ] as const) {
      const o = new Float32Array(a.length)
      for (let j = 0; j < l; j++) {
        const at = (i: number) => a[j * ls + Math.min(n - 1, Math.max(0, i)) * s]
        let sum = 0
        for (let i = -R; i <= R; i++) sum += at(i)
        for (let i = 0; i < n; i++) {
          o[j * ls + i * s] = sum / (2 * R + 1)
          sum += at(i + R + 1) - at(i - R)
        }
      }
      a = o
    }
  const t = new THREE.DataTexture(Uint8Array.from(a), W, H, THREE.RedFormat)
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
