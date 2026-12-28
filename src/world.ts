import * as THREE from 'three'
import { SHOES } from './data'
import { makeGround } from './ground'
import { word, type Assets } from './assets'

const STEP = 5.2,
  BAND = 26,
  C = -91
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const range = (x: number, a: number, b: number) => clamp((x - a) / (b - a))
const ss = (x: number, a = 0, b = 1) => {
  const t = range(x, a, b)
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

type Foot = { x: number; y: number; z: number; rx: number; ry: number; rz: number; press: number }
type Shot = { t: number; p: number[]; g: number[]; s: number[]; f?: number; b?: number }

// How one step moves: heel peels, the shoe swings, the heel lands, the sole rolls flat.
function stepPose(z0: number, ph: number, side: number): Foot {
  const go = ss(ph, 0.2, 0.84),
    lift = Math.sin(Math.PI * range(ph, 0.2, 0.88)) ** 1.3 * 1.15
  const k = [
    [0, 0],
    [0.24, -0.78],
    [0.5, -0.42],
    [0.8, 0.3],
    [0.86, 0.26],
    [0.95, 0],
    [1, 0],
  ]
  let i = 0
  while (i < k.length - 2 && ph > k[i + 1][0]) i++
  const rx = mix(k[i][1], k[i + 1][1], ss(ph, k[i][0], k[i + 1][0]))
  const pz = mix(-0.9, 1.2, ss(ph, 0.4, 0.62)),
    z = z0 - go * STEP * 2
  return {
    x: side * 0.85,
    y: lift + pz * Math.sin(rx),
    z: z + pz - pz * Math.cos(rx),
    rx,
    ry: 0,
    rz: side * -0.05 * lift,
    press: 0,
  }
}

const LOOK = [
  // sun colour, strength, ambient, fog, sky top, sun direction
  { sun: '#ffe0b4', k: 3.1, amb: '#a5a2b4', a: 1.15, fog: '#dfbf92', top: '#a99c92', d: [-0.72, 0.4, -0.52] },
  { sun: '#ffdcb4', k: 3.5, amb: '#a8929a', a: 1.2, fog: '#b07a5c', top: '#76605a', d: [-0.58, 0.42, 0.62] },
  { sun: '#ffe9cc', k: 2.25, amb: '#a3b6cf', a: 1.2, fog: '#c3cfd8', top: '#7f97ad', d: [-0.8, 0.36, -0.4] },
  {
    sun: '#ffeed8',
    k: 2.9,
    amb: '#a6abb2',
    a: 1.15,
    fog: '#b3aea4',
    top: '#8a8984',
    d: [-0.62, 0.46, -0.55],
  },
  { sun: '#ffc79c', k: 3, amb: '#94909f', a: 1.1, fog: '#d39c78', top: '#6d5f68', d: [-0.34, 0.21, -0.92] },
].map(l => ({
  sun: new THREE.Color(l.sun).multiplyScalar(l.k),
  amb: new THREE.Color(l.amb).multiplyScalar(l.a),
  fog: new THREE.Color(l.fog),
  top: new THREE.Color(l.top),
  d: new THREE.Vector3(...(l.d as [number, number, number])).normalize(),
}))

const WARM = new THREE.Color('#fff1dd')
// Unbleached card: long fibres, small specks and the faint lines of the fluting under the paper.
function board() {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#e9e2d8'
  g.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 64; i++) {
    g.fillStyle = `rgba(90,60,30,${i % 2 ? 0.05 : 0})`
    g.fillRect(0, i * 8, 512, 5)
  }
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * 512,
      y = Math.random() * 512,
      a = Math.random() * 0.9 - 0.45,
      l = 4 + Math.random() * 16
    g.strokeStyle = Math.random() > 0.5 ? 'rgba(90,55,25,.13)' : 'rgba(255,250,240,.2)'
    g.lineWidth = 0.8
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = 'rgba(60,35,15,.3)'
    g.fillRect(Math.random() * 512, Math.random() * 512, 1.4, 1.4)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  return t
}

export type World = ReturnType<typeof makeWorld>
export function makeWorld(canvas: HTMLCanvasElement, a: Assets, onLand: (k: number) => void) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  r.toneMapping = THREE.NeutralToneMapping
  r.shadowMap.enabled = true
  r.shadowMap.type = THREE.PCFShadowMap
  const scene = new THREE.Scene(),
    cam = new THREE.PerspectiveCamera(32, 1, 0.3, 260)
  const words = { wide: word(['CHAAP']), tall: word(['CHA', 'AP']) }
  const { mesh: ground, u } = makeGround({ ...a, word: words.wide })
  scene.add(ground)

  const sun = new THREE.DirectionalLight('#fff', 1),
    hemi = new THREE.HemisphereLight('#fff', '#a8835c', 1)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.0015
  sun.shadow.normalBias = 0.02
  sun.shadow.radius = 2.5
  const sc = sun.shadow.camera
  sc.near = 1
  sc.far = 90
  // A soft light from the camera side keeps the dark leather readable against a low sun.
  const fill = new THREE.DirectionalLight('#fff', 0.7)
  scene.add(sun, sun.target, hemi, fill, fill.target)

  const skyU = { a: { value: new THREE.Color() }, b: { value: new THREE.Color() } }
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(200, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyU,
      vertexShader:
        'varying float y;void main(){y=normalize(position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying float y;uniform vec3 a,b;void main(){gl_FragColor=vec4(mix(a,b,smoothstep(0.,.45,y)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = 2
  scene.add(sky)

  // Leather and canvas take a new colour, soles, stitching and metal keep their own. The scan's light and shade stay.
  const dye = SHOES.map(() => ({
    c: { value: new THREE.Color('#fff') },
    a: { value: 0 },
    want: new THREE.Color('#fff'),
    on: 0,
  }))
  const skins = SHOES.map((_, k) => {
    const m = new THREE.MeshStandardMaterial({ map: a.shoes[k].t, roughness: k === 1 ? 0.92 : 0.7 })
    if (k === 2) m.color.setScalar(2.6)
    const mask = [
        'smoothstep(.74, .87, sa)',
        '(1. - smoothstep(.05, .15, (t0.b - t0.r) / mx)) * smoothstep(.06, .2, mx)',
        '(1. - smoothstep(.3, .5, sa)) * smoothstep(SOLE, SOLE + .06, vUp)',
        'smoothstep(.74, .87, sa)',
      ][k].replaceAll('SOLE', '.34'),
      ref = [0.3, 0.72, 0.115, 0.18][k]
    m.onBeforeCompile = s => {
      s.uniforms.uDye = dye[k].c
      s.uniforms.uDyed = dye[k].a
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vUp;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = position.y * 4.;')
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying float vUp;uniform vec3 uDye;uniform float uDyed;',
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
        { vec3 t0 = diffuseColor.rgb; float mx = max(t0.r, max(t0.g, t0.b)) + 1e-4, sa = 1. - min(t0.r, min(t0.g, t0.b)) / mx, lu = dot(t0, vec3(.3, .55, .15));
          diffuseColor.rgb = mix(t0, uDye * min(2.4, lu / ${ref.toFixed(3)}), uDyed * ${mask}); }`,
        )
    }
    m.customProgramCacheKey = () => 'dye' + k
    return m
  })
  const tint = (k: number, hex: string | null, now = false) => {
    const d = dye[k]
    d.on = hex ? 1 : 0
    if (hex) {
      d.want.set(hex)
      if (d.a.value < 0.02) d.c.value.copy(d.want)
    }
    if (now) {
      d.a.value = d.on
      d.c.value.copy(d.want)
    }
  }
  const feet = SHOES.map((_, k) =>
    [1, -1].map(side => {
      const g = new THREE.Group(),
        m = new THREE.Mesh(a.shoes[k].g, skins[k])
      m.scale.set(4 * side, 4, 4)
      m.castShadow = true
      m.receiveShadow = true
      g.add(m)
      g.rotation.order = 'YXZ'
      scene.add(g)
      return g
    }),
  )

  // Shoe box: printed card, five walls, a lid and tissue paper that folds back when the lid comes off.
  const L = 3.9,
    W = 3,
    HB = 2.35,
    kraft = board(),
    card = new THREE.MeshStandardMaterial({
      color: '#d9ae82',
      roughness: 0.92,
      map: kraft,
      bumpMap: kraft,
      bumpScale: 1.6,
    }),
    inner = new THREE.MeshStandardMaterial({ color: '#6b4a30', roughness: 1 })
  const box = new THREE.Group(),
    lid = new THREE.Group()
  box.add(lid)
  scene.add(box)
  const wall = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    m: THREE.Material | THREE.Material[] = card,
    to: THREE.Object3D = box,
  ) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    b.position.set(x, y, z)
    b.castShadow = b.receiveShadow = true
    to.add(b)
    return b
  }
  const TH = 0.07
  wall(W, TH, L, 0, TH / 2, 0, inner)
  wall(TH, HB, L, W / 2, HB / 2, 0)
  wall(TH, HB, L, -W / 2, HB / 2, 0)
  wall(W, HB, TH, 0, HB / 2, L / 2)
  wall(W, HB, TH, 0, HB / 2, -L / 2)
  // Two sheets of tissue. Shape one is folded in over the shoes, shape two hangs over the edge of the box.
  const sheet = (len: number, deep: number, out: number) => {
    const nu = 26,
      nv = 14,
      g = new THREE.PlaneGeometry(1, 1, nu, nv),
      p = g.attributes.position as THREE.BufferAttribute,
      o = new Float32Array(p.count * 3),
      rnd = (i: number, k: number) => {
        const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453
        return x - Math.floor(x) - 0.5
      }
    for (let i = 0; i < p.count; i++) {
      const s = p.getX(i) * len,
        t = (p.getY(i) + 0.5) * deep,
        a = Math.max(0, t - HB * 0.62),
        c = 0.1,
        crumple = 0.09 * Math.min(1, t * 2)
      const wave = Math.sin(s * 5.1 + out) * 0.05,
        edge = t > deep * 0.97 ? rnd(i, 7) * 0.12 : 0,
        j = [rnd(i, 1) * crumple, rnd(i, 2) * crumple, rnd(i, 3) * crumple]
      const up = Math.min(t, HB * 0.62) + 0.72
      p.setXYZ(i, a > 0 ? -a * 0.96 + j[0] : j[0] * 0.4, up + (a > 0 ? 0.04 + j[1] * 0.7 : 0), s + j[2])
      const q = Math.min(1, a / 0.55) * Math.PI * 0.86,
        r = 0.24
      o.set(
        [
          a > 0 ? c + r * (1 - Math.cos(q)) + wave + j[0] : j[0] * 0.4,
          up + (a > 0 ? r * Math.sin(q) - Math.max(0, a - 0.55) * 0.9 + edge : 0) + j[1] * 0.4,
          s + j[2],
        ],
        i * 3,
      )
    }
    g.morphAttributes.position = [new THREE.BufferAttribute(o, 3)]
    return g
  }
  const tissueM = new THREE.MeshStandardMaterial({
    color: '#f3e6cf',
    roughness: 0.96,
    side: THREE.DoubleSide,
    flatShading: true,
  })
  const tissue = [
    [L - 0.3, W / 2 - 0.12, 0, 0],
    [L - 0.3, W / 2 - 0.12, Math.PI, 0],
  ].map(([len, off, ry], n) => {
    const m = new THREE.Mesh(sheet(len, 2.5, n * 2), tissueM)
    m.position.set(n ? -off : off, 0, 0)
    m.rotation.y = ry
    m.castShadow = m.receiveShadow = true
    m.frustumCulled = false
    box.add(m)
    return m
  })
  const lw = W + 0.16,
    ll = L + 0.16
  wall(lw, TH, ll, 0, 0, 0, card, lid)
  wall(TH, 0.5, ll, lw / 2, -0.25, 0, card, lid)
  wall(TH, 0.5, ll, -lw / 2, -0.25, 0, card, lid)
  wall(lw, 0.5, TH, 0, -0.25, ll / 2, card, lid)
  wall(lw, 0.5, TH, 0, -0.25, -ll / 2, card, lid)
  const label = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }
  const lc = document.createElement('canvas')
  lc.width = 1024
  lc.height = 200
  const lx = lc.getContext('2d')!
  lx.font = "900 150px 'Anybody Variable'"
  ;(lx as any).fontStretch = 'ultra-expanded'
  lx.fillStyle = '#2a1a10'
  lx.textAlign = 'center'
  lx.textBaseline = 'middle'
  {
    const m = lx.measureText('CHAAP')
    lx.translate(512, 100)
    lx.scale(980 / m.width, 1.15)
    lx.fillText('CHAAP', 0, 8)
  }
  const decal = (w: number, h: number, map: THREE.Texture) =>
    new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        roughness: 1,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    )
  const side = decal(3.1, 0.62, label(lc))
  side.position.set(W / 2 + TH / 2 + 0.006, 0.85, 0)
  side.rotation.y = Math.PI / 2
  box.add(side)
  const inks = a.inks.map(label)
  const print = decal(1.5, 3.3, inks[0])
  print.rotation.x = -Math.PI / 2
  print.position.y = TH / 2 + 0.006
  lid.add(print)
  const inkCol = ['#c4471c', '#7c2f1a', '#1e1c1b', '#a11f26']

  // Dust: three pools so quick steps can overlap.
  const N = 110,
    seeds = new Float32Array(N * 4)
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random()
  const dg = new THREE.BufferGeometry()
  dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
  dg.setAttribute('s', new THREE.BufferAttribute(seeds, 4))
  const pools = [0, 1, 2].map(() => {
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        o: { value: new THREE.Vector3() },
        t: { value: 9 },
        c: { value: new THREE.Color() },
        h: { value: 1 },
        vh: { value: 900 },
      },
      vertexShader: `attribute vec4 s;uniform vec3 o;uniform float t,h,vh;varying float a;void main(){
        float an=s.x*6.2832,g=step(.4,s.w);vec2 d=vec2(cos(an),sin(an));vec3 p=o+vec3(d.x*.5,0.,d.y*1.5);
        float v=mix(.7,2.4,s.y);float dr=1.-exp(-t*3.);
        p.xz+=d*v*dr*.55;p.y+=max(0.,mix(.35*dr*s.z*h,(1.3+s.z*2.2)*t-5.5*t*t,g));
        a=mix(.16,.95,g)*smoothstep(1.,.25,t/mix(1.5,.9,g))*smoothstep(0.,.04,t);
        vec4 q=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;gl_PointSize=mix(1.5*(.5+t),.075*(.5+s.x),g)*vh*projectionMatrix[1][1]*.5/-q.z;}`,
      fragmentShader:
        'uniform vec3 c;varying float a;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c,a*smoothstep(1.,.1,d));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    })
    const p = new THREE.Points(dg, m)
    p.frustumCulled = false
    p.visible = false
    scene.add(p)
    return m
  })
  const pts = scene.children.filter(c => (c as any).isPoints)
  const DUST = ['#e2b27a', '#a8593a', '#eef3f7', '#8f8b83'].map(c => new THREE.Color(c))
  let pi = 0
  const burst = (x: number, z: number, k: number, h = 1) => {
    const i = pi++ % 3,
      m = pools[i]
    m.uniforms.o.value.set(x, 0.02, z)
    m.uniforms.t.value = 0
    m.uniforms.c.value.copy(DUST[k])
    m.uniforms.h.value = h
    pts[i].visible = true
  }

  let w = 1,
    h = 1,
    tall = false,
    dpr = 1,
    maxDpr = 1
  const size = () => {
    w = window.innerWidth
    h = window.innerHeight
    tall = w / h < 0.85
    maxDpr = Math.min(window.devicePixelRatio || 1, tall ? 1.75 : 1.5)
    dpr = Math.min(dpr === 1 ? maxDpr : dpr, maxDpr)
    r.setPixelRatio(dpr)
    r.setSize(w, h, false)
    cam.aspect = w / h
    pools.forEach(m => {
      m.uniforms.vh.value = h * dpr
    })
    u.uWord.value = tall ? words.tall : words.wide
    if (tall) u.uWordBox.value.set(0, -13, 8.9, 9.6)
    else u.uWordBox.value.set(0, -13.4, 19, 7.4)
  }

  // Public state, driven from the page.
  const st = {
    T: 0,
    drop: 0,
    hover: -1,
    sel: 0,
    picked: false,
    spin: 0,
    tilt: 0,
    mx: 0,
    my: 0,
    still: false,
    pose: -2.3,
    big: 0.62,
    shot: null as Shot | null,
  }
  // The last walk: steps taken, the ground under it, and a change of pair in the air.
  let steps = 0,
    ground0 = 0,
    swapT = -1,
    swapTo = 0,
    swapped = () => {},
    first = 0,
    printOf = 0,
    ring = -1,
    follow = C - 16
  const change = (to: number, done: () => void) => {
    if (swapT >= 0 || ring >= 0 || to === st.sel) return false
    if (st.still) {
      done()
      ground0 = printOf = to
      return true
    }
    swapTo = to
    swapped = done
    swapT = 0
    return true
  }
  const width = [1, 1, 1, 1],
    lift = [0, 0, 0, 0],
    last = new Array(12).fill(0)
  let tick = 0,
    time = 0,
    spinS = 0,
    tiltS = 0,
    mx = 0,
    my = 0
  const F: Foot[][] = SHOES.map(() => [0, 1].map(() => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, press: 0 })))
  const WALK = [
    [0.35, 1.9],
    [2.02, 2.92],
    [3.02, 3.86],
    [4.98, 5.72],
  ]
  const pos = new THREE.Vector3(),
    tgt = new THREE.Vector3(),
    p2 = new THREE.Vector3(),
    g2 = new THREE.Vector3(),
    tmp = new THREE.Color()
  const shift = [0, 0]

  function shots(mid: number[], zc: number): Shot[] {
    const at = (k: number, p: number[]) => [p[0], p[1], p[2] + mid[k]],
      a2 = -2 * BAND - 2.6 - 4 * STEP
    return tall
      ? [
          { t: 0, p: [0, 21, 8.5], g: [0, 0, -7.6], s: [0, -0.06], f: 46 },
          { t: 0.4, p: [0, 20, 7], g: [0, 0, -8], s: [0, -0.06], f: 46 },
          { t: 1, p: at(0, [4, 10, 12.5]), g: at(0, [0, 0.4, -0.5]), s: [0, 0], f: 46 },
          { t: 1.75, p: at(0, [-4.5, 7, 13]), g: at(0, [0, 0.4, 0]), s: [0, 0], f: 44 },
          { t: 2.35, p: at(1, [-3, 21, -3.5]), g: at(1, [0, 0.4, 0]), s: [0, 0], f: 40 },
          { t: 2.85, p: at(1, [5, 15, -8]), g: at(1, [0, 0.4, 0.6]), s: [0, 0], f: 44 },
          { t: 3.35, p: at(2, [2, 20, 3]), g: at(2, [0, 0, -0.5]), s: [0, -0.03], f: 50 },
          { t: 3.85, p: at(2, [7, 7.5, -13]), g: at(2, [0, 0.8, 0]), s: [0.06, -0.02], f: 50 },
          { t: 4.28, p: [13, 6.6, a2 + 1], g: [0, 2.2, a2], s: [0, -0.06], f: 38 },
          { t: 4.78, p: [13, 6.2, a2 - 1], g: [0, 2.2, a2], s: [0, -0.06], f: 38 },
          { t: 5.25, p: at(3, [6, 6.5, 14]), g: at(3, [0, 0.8, 0]), s: [0, 0.02], f: 42 },
          { t: 5.7, p: at(3, [4, 9.5, 13]), g: at(3, [0, 0.8, 0]), s: [0, 0.02], f: 42 },
          { t: 6.22, p: [0, 24, C - 9], g: [0, 0, C], s: [0.13, 0.07], f: 41 },
          { t: 6.95, p: [0, 24, C - 9], g: [0, 0, C], s: [0.13, 0.07], f: 41 },
          { t: 7.25, p: [15, 12, C + 8], g: [0, 1, C - 2.6], s: [0, 0], f: 54 },
          { t: 7.6, p: [14, 11, C + 5], g: [0, 1.4, C - 2.8], s: [0, 0], f: 54 },
          { t: 7.82, p: [3.5, 13, C - 1], g: [0, 1.8, C - 5.1], s: [0, -0.27], f: 44 },
          { t: 8.0, p: [3.5, 13, C - 1], g: [0, 1.8, C - 5.1], s: [0, -0.27], f: 44 },
          { t: 8.45, p: [-7, 3.6, zc - 10.5], g: [0, 0.9, zc - 0.4], s: [0, -0.14], f: 46 },
          { t: 9, p: [-5.4, 2.6, zc - 11], g: [0, 0.9, zc - 0.4], s: [0, -0.14], f: 46 },
        ]
      : [
          { t: 0, p: [-4.4, 7, 2.9], g: [0.3, 0, -7.6], s: [0.03, 0.03], f: 40 },
          { t: 0.35, p: [-3, 6.4, 3.2], g: [0.2, 0, -7.8], s: [0.03, 0.03], f: 40 },
          { t: 1, p: at(0, [11.5, 3.4, 4.6]), g: at(0, [0, 0.7, -0.6]), s: [0.17, 0.07] },
          { t: 1.75, p: at(0, [8.5, 3.2, -8.4]), g: at(0, [0, 0.7, 0]), s: [0.17, 0.08] },
          { t: 2.35, p: at(1, [-6.5, 12.5, -5]), g: at(1, [0, 0.4, 0]), s: [-0.18, 0.06] },
          { t: 2.85, p: at(1, [-10, 3, 3.6]), g: at(1, [0, 0.4, 0]), s: [-0.16, 0.08] },
          { t: 3.35, p: at(2, [1.5, 17.5, 2.4]), g: at(2, [0, 0, -0.6]), s: [0.2, 0.08] },
          { t: 3.85, p: at(2, [9.8, 4.2, -8.6]), g: at(2, [0, 0.9, 0]), s: [0.2, 0.13] },
          { t: 4.28, p: [8.2, 4.6, a2 - 2.2], g: [0, 2, a2 - 0.1], s: [0.17, 0.02] },
          { t: 4.78, p: [8, 4.2, a2 - 3], g: [0, 2, a2 - 0.1], s: [0.17, 0.02] },
          { t: 5.25, p: at(3, [6, 3.6, 12]), g: at(3, [0, 0.9, 0]), s: [-0.17, 0.06] },
          { t: 5.7, p: at(3, [11.5, 5, 2]), g: at(3, [0, 0.9, 0]), s: [-0.16, 0.05] },
          { t: 6.22, p: [20, 15.4, C], g: [0, 0.8, C], s: [0, 0], f: 28 },
          { t: 6.95, p: [20, 15.4, C], g: [0, 0.8, C], s: [0, 0], f: 28 },
          { t: 7.25, p: [13.5, 7, C + 3], g: [0, 1, C - 2.5], s: [0.13, 0.05] },
          { t: 7.6, p: [12.4, 6.8, C - 0.4], g: [0, 1.5, C - 2.9], s: [0.14, 0.07] },
          { t: 7.82, p: [4.6, 10.4, C - 3.6], g: [0, 2, C - 5.1], s: [-0.21, 0.01] },
          { t: 8.0, p: [4.6, 10.4, C - 3.6], g: [0, 2, C - 5.1], s: [-0.21, 0.01] },
          { t: 8.45, p: [-8, 3, zc - 7.4], g: [0, 1, zc], s: [0.2, 0.04], f: 32 },
          { t: 9, p: [-6.6, 1.9, zc - 8.2], g: [0, 1, zc], s: [0.2, 0.04], f: 32 },
        ]
  }

  function frame(dt: number) {
    dt = Math.min(dt, 0.05)
    if (!st.still) time += dt
    const T = st.T,
      k6 = 1 - Math.exp(-dt * 6)
    mx += (st.mx - mx) * k6
    my += (st.my - my) * k6
    spinS += (st.spin - spinS) * (1 - Math.exp(-dt * 8))
    tiltS += (st.tilt - tiltS) * (1 - Math.exp(-dt * 8))
    const sq = ss(T, 5.76, 6.2),
      ex = ss(T, 6.98, 7.2),
      press = u.uPress.value

    // Bands: far apart while walking, side by side while choosing, one ground again for the box.
    const act = st.picked ? st.sel : st.hover
    let tot = 0
    for (let i = 0; i < 4; i++) {
      const want = act < 0 || sq < 1 ? 1 : i === act ? (st.picked ? 1.9 : 1.25) : 1
      width[i] += (want - width[i]) * k6
      tot += width[i]
    }
    const span = tall ? 16.5 : 21,
      edges = [0, 0, 0],
      ctr = [0, 0, 0, 0]
    let z = C + span / 2
    for (let i = 0; i < 4; i++) {
      const wd = (width[i] / tot) * span
      ctr[i] = z - wd / 2
      z -= wd
      if (i < 3) edges[i] = z
    }
    for (let i = 0; i < 4; i++) {
      ctr[i] += (i < st.sel ? 70 : i > st.sel ? -70 : C - ctr[i]) * ex
      if (i < 3) edges[i] += (i < st.sel ? 70 : -70) * ex
    }
    u.uEdge.value.set(mix(-BAND, edges[0], sq), mix(-2 * BAND, edges[1], sq), mix(-3 * BAND, edges[2], sq))
    u.uOrg.value.set(0, -BAND, -2 * BAND, -3 * BAND)

    const mid = [0, 0, 0, 0],
      fade = 1 - ss(T, 5.7, 5.86)
    for (let k = 0; k < 4; k++) {
      const wk = range(T, WALK[k][0], WALK[k][1]) * 3,
        O = -k * BAND - 2.6
      for (let s = 0; s < 5; s++) press[k * 5 + s] = s < 2 ? fade : 0
      for (let i = 0; i < 2; i++) {
        const f = F[k][i],
          sd = i ? -1 : 1
        Object.assign(f, { x: sd * 0.85, y: 0, z: O - i * STEP, rx: 0, ry: 0, rz: 0, press: 1 })
        for (let j = i; j < 3; j += 2) {
          const ph = range(wk, j, j + 1)
          if (ph <= 0) break
          Object.assign(f, stepPose(O - j * STEP, ph, sd))
          f.press = ph < 0.02 ? 1 : ss(ph, 0.86, 0.96)
          press[k * 5 + j + 2] = ss(ph, 0.86, 0.96) * fade
          const id = k * 3 + j
          if (ph > 0.88 && last[id] <= 0.88 && sq === 0) {
            burst(sd * 0.85, O - (j + 2) * STEP, k)
            onLand(k)
          }
          last[id] = ph
        }
      }
      mid[k] = (F[k][0].z + F[k][1].z) / 2
    }
    // Arrival: the first pair drops onto the sand.
    if (st.drop < 1)
      for (let i = 0; i < 2; i++) {
        const q = range(st.drop, i * 0.3, 0.62 + i * 0.3),
          f = F[0][i]
        f.y = (1 - q * q) * 15
        f.rx = -(1 - q) * 0.9
        press[i] = q >= 1 ? 1 : 0
        f.press = press[i]
        if (q >= 1 && last[i + 100] !== 1) {
          last[i + 100] = 1
          burst(f.x, f.z, 0, 1.6)
          onLand(0)
        }
      }
    else if (T < 0.3 && !st.still) {
      const b = Math.max(0, Math.sin(time * 1.1)) ** 12 * 0.2
      F[0][0].rx = b
      F[0][0].y = 1.2 * Math.sin(b)
    }

    // Sole on show: the boot rises and turns its tread to the camera.
    const up = ss(T, 3.96, 4.24) * (1 - ss(T, 4.84, 5.0))
    if (up > 0) {
      const f = F[2][0]
      f.y += up * 2.5
      f.x = mix(f.x, 0, up)
      f.rz = up * 1.3
      f.press = 0
      f.ry = up * 0.06
    }

    // Choosing: every pair hops onto its own strip.
    for (let k = 0; k < 4; k++) {
      lift[k] += ((sq === 1 && act === k && ex === 0 ? 1 : 0) - lift[k]) * k6
      for (let i = 0; i < 2; i++) {
        const f = F[k][i],
          sd = i ? -1 : 1,
          yaw = (tall ? 1.35 : st.pose) + (st.picked && st.sel === k ? spinS : 0) * (1 - ex)
        const c = Math.cos(yaw),
          s = Math.sin(yaw),
          ox = sd * 0.74 * (tall ? 1.2 : 1 + st.big * 0.95),
          oz = i ? -0.5 : 0.35
        if (sq > 0) {
          const hop = Math.sin(Math.PI * sq) * 2.2
          f.x = mix(f.x, ox * c + oz * s, sq)
          f.z = mix(f.z, ctr[k] - ox * s + oz * c, sq)
          f.ry = mix(f.ry, yaw, sq)
          f.rx *= 1 - sq
          f.rz *= 1 - sq
          f.y = f.y * (1 - sq) + hop + lift[k] * (i ? 0.25 : 0.85) * (1 - ex)
          f.press = ss(sq, 0.92, 1) * (1 - ss(lift[k], 0.02, 0.3) * 0)
          if (lift[k] > 0.01) f.rx = -lift[k] * (i ? 0.1 : 0.22)
        }
      }
    }

    // The box: lands, gets stamped by one shoe, opens, takes the pair, closes.
    const bx = T - 7,
      S = st.sel,
      bz = C - 5.2
    box.visible = bx > 0.1
    if (box.visible) {
      const fall = range(bx, 0.12, 0.24)
      box.position.set(0, (1 - fall * fall) * 13 - 0.03, bz)
      if (fall >= 1 && last[50] === 0) {
        last[50] = 1
        burst(0, bz, S, 2)
        onLand(S)
      } else if (fall < 1) last[50] = 0
      const topY = HB + TH / 2,
        o = ss(bx, 0.48, 0.56) * (1 - ss(bx, 0.7, 0.79))
      lid.position.set(-o * 3.1, topY + Math.sin(Math.PI * Math.min(1, o)) * 0.6 - o * 0.35, 0)
      lid.rotation.z = o * 0.95
      const fold = ss(o, 0.25, 0.95)
      tissue.forEach((t, n) => {
        t.morphTargetInfluences![0] = n ? fold * 0.86 : fold
        t.visible = bx > 0.4
      })
      const stamped = bx > 0.375
      print.visible = stamped
      ;(print.material as THREE.MeshStandardMaterial).map = inks[S]
      ;(print.material as THREE.MeshStandardMaterial).color.set(inkCol[S])
      for (let i = 0; i < 2; i++) {
        const f = F[S][i],
          sd = i ? -1 : 1,
          st0 = { x: f.x, z: f.z, ry: f.ry }
        const hop = (a0: number, b0: number, from: number[], to: number[], hi: number) => {
          const q = ss(bx, a0, b0)
          if (q <= 0) return
          f.x = mix(from[0], to[0], q)
          f.z = mix(from[2], to[2], q)
          f.y = mix(from[1], to[1], q) + Math.sin(Math.PI * q) * hi
          f.ry = mix(from[3], to[3], q)
          f.rx = -Math.sin(Math.PI * q) * 0.35
          f.press = q < 0.02 ? 1 : 0
        }
        const home = [st0.x, 0, st0.z, st0.ry],
          onLid = [0, topY + 0.04, bz, 0],
          inBox = [sd * 0.66, 0.1, bz + (i ? 0.02 : -0.02), 0]
        if (i === 0) {
          hop(0.27, 0.375, home, onLid, 1.6)
          hop(0.41, 0.49, onLid, home, 1.2)
        }
        const d = i * 0.035
        hop(0.55 + d, 0.65 + d, home, inBox, 2.9)
        if (bx > 0.65 + d) {
          f.rx = 0
          f.press = 0
        }
        if (bx > 0.8) f.y = -50
      }
      // Footsteps that walk on after the box is shut.
    }
    // The last walk never ends: the pair keeps stepping towards the camera and the prints stay behind it.
    const O2 = C - 16,
      end = T > 8.02
    if (!end) {
      steps = 0
      first = 0
      ground0 = printOf = S
      swapT = ring = -1
      follow = O2 - STEP / 2
      u.uTrail.value.w = -1
    } else {
      let air = 0
      if (swapT >= 0) {
        const was = swapT
        swapT += dt
        if (swapT < 0.42) air = (swapT / 0.42) ** 2 * 14
        else {
          if (was < 0.42) {
            swapped()
            steps = Math.ceil(steps)
          }
          const q = Math.min(1, (swapT - 0.42) / 0.44)
          air = (1 - q * q) * 14
          if (q >= 1) {
            swapT = -1
            first = Math.floor(steps)
            printOf = st.sel
            ring = 0
            const z = O2 - (steps + 0.5) * STEP
            u.uNew.value.set(0, z, 0.01, st.sel)
            burst(0.85, z, st.sel, 1.8)
            burst(-0.85, z, st.sel, 1.8)
            onLand(st.sel)
          }
        }
      } else if (st.still) steps = 3.52
      else if (T > 8.2) {
        const was = Math.floor(steps + 0.12)
        steps += dt * 0.95
        const now = Math.floor(steps + 0.12)
        if (now > was) {
          burst(now % 2 ? 0.85 : -0.85, O2 - (now + 1) * STEP, st.sel)
          onLand(st.sel)
        }
      }
      if (ring >= 0) {
        ring += dt / 1.25
        u.uNew.value.z = 0.4 + ring ** 1.7 * 95
        if (ring >= 1) {
          ring = -1
          ground0 = st.sel
          u.uNew.value.z = 0
        }
      }
      const j = Math.floor(steps),
        ph = steps - j,
        K = st.sel
      for (let k = 0; k < 4; k++)
        for (let i = 0; i < 2; i++) {
          const f = F[k][i],
            sd = i ? -1 : 1
          if (k !== K) {
            f.y = -50
            continue
          }
          if (j % 2 === i)
            Object.assign(f, stepPose(O2 - j * STEP, ph, sd), { press: ph < 0.02 ? 1 : ss(ph, 0.86, 0.96) })
          else Object.assign(f, { x: sd * 0.85, y: 0, z: O2 - (j + 1) * STEP, rx: 0, ry: 0, rz: 0, press: 1 })
          f.y += air
          if (air > 0.05) {
            f.press = 0
            f.rx = -0.25 * Math.min(1, air)
          }
        }
      u.uTrail.value.set(O2, printOf, first, j + 2 + ss(ph, 0.86, 0.96))
      const aim = O2 - (steps + 0.5) * STEP
      follow = st.still
        ? aim
        : follow + (aim - follow) * (1 - Math.exp(-dt * 9)) - (swapT < 0 && T > 8.2 ? 0 : 0)
      u.uEdge.value.set(ground0 > 0 ? 1e6 : -1e6, ground0 > 1 ? 1e6 : -1e6, ground0 > 2 ? 1e6 : -1e6)
    }
    dye.forEach(d => {
      d.a.value += (d.on - d.a.value) * k6
      d.c.value.lerp(d.want, k6)
    })

    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 2; i++) {
        const f = F[k][i],
          g = feet[k][i]
        g.position.set(f.x, f.y - f.press * SHOES[k].sink * 0.92, f.z)
        g.rotation.set(f.rx, f.ry, f.rz)
        g.scale.setScalar(1 + (tall ? 0.24 : st.big) * sq * (1 - ex))
        if (k === 2 && i === 0 && up > 0) {
          g.rotation.y += spinS * up
          g.rotation.x += tiltS * up
        }
        g.visible = Math.abs(f.z - tgt.z) < (T < 5.7 ? 15 : 34) && f.y > -9
        u.uFeet.value[k * 2 + i].set(f.x, f.z, f.ry, sq > 0 ? f.press : 0)
      }

    // Camera.
    const list = st.shot ? [st.shot, { ...st.shot, t: 99 }] : shots(mid, follow)
    let i = 0
    while (i < list.length - 2 && T > list[i + 1].t) i++
    const A = list[i],
      B = list[i + 1],
      q0 = range(T, A.t, B.t),
      q = mix(q0, q0 * q0 * (3 - 2 * q0), 0.75)
    pos.set(A.p[0], A.p[1], A.p[2]).lerp(p2.set(B.p[0], B.p[1], B.p[2]), q)
    tgt.set(A.g[0], A.g[1], A.g[2]).lerp(g2.set(B.g[0], B.g[1], B.g[2]), q)
    const pic = st.picked ? sq * (1 - ex) : 0
    pos.x += mx * 0.7
    pos.y += my * 0.45
    if (pic) {
      pos.lerp(p2.set(pos.x * 0.86, pos.y * 0.86, pos.z), pic * ss(width[st.sel], 1, 1.9))
    }
    cam.position.copy(pos)
    cam.lookAt(tgt)
    cam.fov = mix(A.f ?? 32, B.f ?? 32, q)
    shift[0] = mix(A.s[0], B.s[0], q)
    shift[1] = mix(A.s[1], B.s[1], q)
    if (tall && pic)
      shift[1] += (0.27 - (C + span / 2 - ctr[st.sel]) / span) * pic * ss(width[st.sel], 1, 1.9)
    if (!tall && pic) shift[1] -= (h < 760 ? 0.09 : 0.13) * pic * ss(width[st.sel], 1, 1.9)
    cam.setViewOffset(w, h, -shift[0] * w, -shift[1] * h, w, h)
    sky.position.copy(pos)

    // Light follows the ground, then drops low for the last walk.
    const b =
      T < 5.8
        ? [
            [1.92, 2.08],
            [2.92, 3.08],
            [4.92, 5.08],
          ].reduce((v, e) => v + ss(T, e[0], e[1]), 0)
        : 3
    const li = Math.min(3, Math.floor(b)),
      lj = Math.min(3, li + 1),
      lt = b - li,
      dusk = ss(T, 8, 8.5)
    const mixc = (o: THREE.Color, key: 'sun' | 'amb' | 'fog' | 'top') => {
      o.copy(LOOK[li][key]).lerp(LOOK[lj][key], lt)
      if (ex > 0) o.lerp(LOOK[S][key], ex)
      if (dusk > 0) o.lerp(LOOK[4][key], dusk)
      return o
    }
    const d = u.uSun.value.copy(LOOK[li].d).lerp(LOOK[lj].d, lt)
    if (sq > 0) d.lerp(p2.set(-0.5, 0.52, 0.55), sq * (1 - dusk))
    if (dusk > 0) d.lerp(LOOK[4].d, dusk)
    d.x += mx * 0.16
    d.z += my * 0.12
    d.y += st.still ? 0 : Math.sin(time * 0.23) * 0.012
    d.normalize()
    mixc(u.uSunCol.value, 'sun')
    mixc(u.uAmb.value, 'amb')
    mixc(u.uFog.value, 'fog')
    skyU.a.value.copy(u.uFog.value)
    mixc(skyU.b.value, 'top')
    sun.color.copy(u.uSunCol.value)
    sun.intensity = 1
    hemi.color.copy(u.uAmb.value).multiplyScalar(1.9)
    hemi.groundColor.copy(u.uFog.value).multiplyScalar(0.75)
    const wide = Math.max(sq * (1 - ex), T < 0.4 ? 0.35 : 0),
      ext = mix(8, 19, wide)
    p2.set(0, 0, tgt.z + (T < 0.4 ? 2 : 0))
    if (T > 7) p2.z = mix(C - 4, follow, ss(T, 8.02, 8.3))
    sun.target.position.copy(p2)
    sun.position.copy(p2).addScaledVector(d, 45)
    if (Math.abs(sc.right - ext) > 0.01) {
      sc.left = -ext
      sc.right = ext
      sc.top = ext
      sc.bottom = -ext
      sc.updateProjectionMatrix()
    }
    fill.position.copy(pos)
    fill.target.position.copy(tgt)
    fill.color.copy(tmp.copy(u.uFog.value))
    if (up > 0) fill.color.lerp(WARM, up)
    fill.intensity = 1.7 + up * 1.9

    u.uWordOn.value = 1 - ss(T, 5, 5.5)
    u.uTime.value = time
    u.uWind.value = 1 - sq * 0.6
    const far = ss(T, 8, 8.5)
    u.uFogR.value.set(mix(26, 20, far), mix(88, 74, far))
    pools.forEach((m, n) => {
      m.uniforms.t.value += dt
      if (m.uniforms.t.value > 1.6) pts[n].visible = false
    })
    r.shadowMap.autoUpdate = st.still || (tick++ & 1) === 0
    r.render(scene, cam)
  }

  // Screen position of each strip, so the page can lay its buttons exactly on top.
  const v = new THREE.Vector3()
  const strips = () => {
    const e = u.uEdge.value
    const pr = (z: number) => {
      v.set(0, 0, z).project(cam)
      return tall ? (1 - v.y) / 2 : (v.x + 1) / 2
    }
    const a0 = [tall ? 0 : 0, pr(e.x), pr(e.y), pr(e.z), 1]
    return a0
  }
  const foot = () => {
    const e = u.uEdge.value
    return [e.x, e.y, e.z].map(z => {
      v.set(tall ? 0 : 5.5, 0, z).project(cam)
      return (v.x + 1) / 2
    })
  }
  const setDpr = (x: number) => {
    dpr = clamp(x, 1, maxDpr)
    r.setPixelRatio(dpr)
    r.setSize(w, h, false)
  }
  // Where a point on a shoe is on the screen, for the labels that hang on it.
  const point = (k: number, i: number, q: number[]) => {
    v.set(q[0] * (i ? -1 : 1), q[1], q[2])
      .applyMatrix4(feet[k][i].matrixWorld)
      .project(cam)
    return [(v.x + 1) / 2, (1 - v.y) / 2]
  }
  size()
  return {
    tint,
    change,
    point,
    st,
    frame,
    size,
    strips,
    foot,
    setDpr,
    get dpr() {
      return dpr
    },
    get tall() {
      return tall
    },
    r,
    scene,
    cam,
    burst,
  }
}
