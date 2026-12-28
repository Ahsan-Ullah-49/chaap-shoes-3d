import './style.css'
import gsap from 'gsap'
import { SplitText } from 'gsap/SplitText'
import { CustomEase } from 'gsap/CustomEase'
import Lenis from 'lenis'
import { SHOES, SIZES, footLength, rupees } from './data'
import { loadAssets } from './assets'
import { makeWorld, type World } from './world'
import { signature } from './signature'

gsap.registerPlugin(SplitText, CustomEase)
CustomEase.create('press', '.16,.9,.2,1') // lands hard, settles slowly: everything that arrives
CustomEase.create('peel', '.6,.02,.3,1') // heel first, then away: everything that leaves or travels
const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s)!
const $$ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => [
  ...r.querySelectorAll<T>(s),
]
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const root = document.documentElement
const sections = $$('[data-sec]')
let world: World | null = null,
  T = 0,
  goal = 0,
  tops: number[] = [],
  hs: number[] = []
let sel = 0,
  size: number | null = null,
  want = -1
const tone = SHOES.map(() => 0)

const lenis = still ? null : new Lenis({ lerp: 0.105, autoRaf: false })
lenis?.stop()
const measure = () => {
  tops = sections.map(s => s.offsetTop)
  hs = sections.map(s => s.offsetHeight)
  world?.size()
  dirty = true
}
let dirty = true
function where(y: number) {
  let i = sections.length - 1
  while (i > 0 && y < tops[i] - 1) i--
  const lastOne = i === sections.length - 1
  return i + Math.min(1, Math.max(0, (y - tops[i]) / Math.max(1, hs[i] - (lastOne ? innerHeight : 0))))
}
const yOf = (t: number) => {
  const i = Math.min(sections.length - 1, Math.floor(t))
  return tops[i] + (t - i) * (hs[i] - (i === sections.length - 1 ? innerHeight : 0))
}
const go = (t: number) => {
  const y = yOf(t)
  lenis
    ? lenis.scrollTo(y, {
        duration: Math.min(3.2, 1 + Math.abs(y - scrollY) / 5200),
        easing: gsap.parseEase('peel') as (n: number) => number,
      })
    : scrollTo(0, y)
}

// Sound: a short burst of shaped noise per ground. Off until asked for.
let ac: AudioContext | null = null,
  loud = false
function crunch(k: number) {
  if (!loud || !ac) return
  const t = ac.currentTime,
    len = [0.28, 0.22, 0.34, 0.18][k],
    n = ac.sampleRate * len,
    b = ac.createBuffer(1, n, ac.sampleRate),
    d = b.getChannelData(0)
  let g = 1
  for (let i = 0; i < n; i++) {
    if (k === 2 && i % 420 === 0) g = Math.random() ** 2 * 1.8
    d[i] = (Math.random() * 2 - 1) * g * (1 - i / n) ** 2.4
  }
  const s = ac.createBufferSource(),
    f = ac.createBiquadFilter(),
    v = ac.createGain()
  s.buffer = b
  f.type = k === 2 ? 'bandpass' : 'lowpass'
  f.frequency.value = [1300, 520, 2300, 760][k]
  f.Q.value = 0.8
  v.gain.value = [0.35, 0.7, 0.5, 0.6][k]
  s.connect(f).connect(v).connect(ac.destination)
  s.start(t)
}
$('#sound').addEventListener('click', e => {
  loud = !loud
  ac ??= new AudioContext()
  void ac.resume()
  const b = e.currentTarget as HTMLElement
  b.setAttribute('aria-pressed', String(loud))
  $('span', b).textContent = loud ? 'on' : 'off'
  crunch(sel)
})

// Text: each block opens and closes at its own point on the walk.
type Block = { el: HTMLElement; a: number; b: number; tl?: gsap.core.Timeline; on: boolean }
let blocks: Block[] = []
function setupText() {
  blocks = $$('[data-at]').map(el => {
    const [a, b] = el.dataset.at!.split(',').map(Number)
    return { el, a, b, on: false }
  })
  for (const b of blocks) {
    if (still) continue
    const tl = gsap.timeline({ paused: true }),
      big = b.el.querySelector<HTMLElement>('.big'),
      rest = $$(':scope > p, :scope > .act', b.el)
    if (big)
      tl.fromTo(
        $('span', big),
        { yPercent: 108, fontStretch: '50%' },
        { yPercent: 0, fontStretch: '150%', duration: 1.15, ease: 'press' },
        0,
      )
    rest.forEach((p, i) => {
      if (p.classList.contains('act'))
        tl.fromTo(
          p,
          { clipPath: 'inset(0 100% 0 0)' },
          { clipPath: 'inset(0 -2% -10% 0)', duration: 0.8, ease: 'press' },
          0.35 + i * 0.09,
        )
      else {
        const s = new SplitText(p, { type: 'lines', mask: 'lines' })
        tl.fromTo(
          s.lines,
          { yPercent: 105 },
          { yPercent: 0, duration: 0.85, stagger: 0.07, ease: 'press' },
          0.18 + i * 0.1,
        )
      }
    })
    b.tl = tl
  }
}
function text(t: number) {
  for (const b of blocks) {
    const on = t >= b.a && t <= b.b
    if (on === b.on) continue
    b.on = on
    b.el.classList.toggle('on', on)
    if (b.tl) on ? b.tl.timeScale(1).play() : b.tl.timeScale(2.2).reverse()
  }
}

// Choosing a pair.
const strips = $('#strips'),
  panel = $('#panel'),
  sizesBox = $('#sizes'),
  sizeSel = $<HTMLSelectElement>('#f-size'),
  shoeSel = $<HTMLSelectElement>('#f-shoe'),
  toneSel = $<HTMLSelectElement>('#f-tone'),
  tonesBox = $('#tones'),
  walkers = $('#walkers')
SHOES.forEach((s, i) => {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = 'strip s' + i
  b.innerHTML = `<span class="nm">${s.name}</span><span class="gr">${s.kind}</span><span class="gr cost" data-k="${i}"></span>`
  b.setAttribute('aria-label', `${s.name}, ${s.kind} for ${s.ground.toLowerCase()}. Open`)
  b.addEventListener('pointerenter', e => {
    if (e.pointerType === 'mouse' && world && !world.st.picked) world.st.hover = i
  })
  b.addEventListener('pointerleave', () => {
    if (world) world.st.hover = -1
  })
  b.addEventListener('focus', () => {
    if (world && !world.st.picked && b.matches(':focus-visible')) world.st.hover = i
  })
  b.addEventListener('blur', () => {
    if (world) world.st.hover = -1
  })
  b.addEventListener('click', () => choose(i))
  strips.append(b)
  shoeSel.add(new Option(s.name, String(i)))
  const g = document.createElement('button')
  g.type = 'button'
  g.textContent = s.name
  g.addEventListener('click', () => walk(i))
  walkers.append(g)
})
SIZES.forEach(n => {
  const l = document.createElement('label')
  l.innerHTML = `<input type="radio" name="size" value="${n}"><span>${n}</span>`
  sizesBox.append(l)
  sizeSel.add(new Option(`EU ${n}`, String(n)))
})
function choose(i: number, open = true) {
  sel = i
  const s = SHOES[i]
  if (world) {
    world.st.sel = i
    world.st.picked = open
    world.st.hover = -1
    world.st.spin = 0
  }
  $('#p-name').textContent = s.name
  $('#p-line').textContent = s.line
  colours()
  shoeSel.value = String(i)
  root.dataset.pick = String(i)
  panel.hidden = !open
  root.classList.toggle('picked', open)
  $('#p-err').textContent = ''
  $$('.strip').forEach((b, n) => b.setAttribute('aria-expanded', String(open && n === i)))
  dirty = true
  if (open && !still)
    gsap.fromTo(
      panel.children,
      { yPercent: 40, opacity: 0 },
      { yPercent: 0, opacity: 1, duration: 0.7, stagger: 0.05, delay: 0.16, ease: 'press' },
    )
  if (open) crunch(i)
}
// Every pair comes in three colours. The choice follows the shoe through the whole walk and into the box.
const CHIP = ['#d4511f', '#dcddd2', '#3a3b36', '#b3172b']
function colours() {
  const s = SHOES[sel],
    t = tone[sel]
  tonesBox.innerHTML = s.tones
    .map(
      (c, n) =>
        `<label style="--c:${c.hex ?? CHIP[sel]}"><input type="radio" name="tone" value="${n}"${n === t ? ' checked' : ''} aria-label="${c.name}"><i></i></label>`,
    )
    .join('')
  toneSel.length = 0
  s.tones.forEach((c, n) => toneSel.add(new Option(c.name, String(n))))
  named()
}
function named() {
  const s = SHOES[sel],
    t = tone[sel]
  toneSel.value = String(t)
  $('#p-tone').textContent = s.tones[t].name
  $$<HTMLInputElement>('input', tonesBox).forEach((r, n) => {
    r.checked = n === t
  })
  $('#w-buy').textContent = `Choose ${s.name}`
  $('#sum').textContent = `${s.name}, ${s.tones[t].name.toLowerCase()}${size ? `, EU ${size}` : ''}.`
  $$('button', walkers).forEach((b, n) => b.setAttribute('aria-pressed', String(n === sel)))
  $$('.cost').forEach(e => {
    const p = SHOES[e.dataset.k ? +e.dataset.k : sel].price
    e.textContent = p ? rupees(p) : ''
    e.hidden = !p
  })
  $('#f-go').textContent = s.price ? `Close the box, ${rupees(s.price)}` : 'Close the box'
}
function dyeTo(n: number) {
  tone[sel] = n
  world?.tint(sel, SHOES[sel].tones[n].hex, still)
  dirty = true
  named()
}
tonesBox.addEventListener('change', e => dyeTo(+(e.target as HTMLInputElement).value))
toneSel.addEventListener('change', () => dyeTo(+toneSel.value))
// The last screen: send another pair out. It drops in and brings its own ground with it.
function walk(i: number) {
  if (i === sel) return
  if (!world || root.classList.contains('flat')) return choose(i, false)
  if (world.change(i, () => choose(i, false)))
    $$('button', walkers).forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)))
  dirty = true
}
$$('[data-buy]').forEach(a =>
  a.addEventListener('click', e => {
    e.preventDefault()
    want = a.dataset.buy === 'now' ? sel : +a.dataset.buy!
    go(6.5)
  }),
)
function setSize(n: number | null) {
  size = n
  named()
  $('#p-fit').textContent = n ? `for a foot about ${footLength(n)} cm long` : ''
  size = n
  sizeSel.value = n ? String(n) : ''
  $$<HTMLInputElement>('input', sizesBox).forEach(r => {
    r.checked = +r.value === n
  })
  if (n) $('#p-err').textContent = ''
}
sizesBox.addEventListener('change', e => setSize(+(e.target as HTMLInputElement).value))
sizeSel.addEventListener('change', () => setSize(sizeSel.value ? +sizeSel.value : null))
shoeSel.addEventListener('change', () => choose(+shoeSel.value, false))
$('#p-close').addEventListener('click', () => {
  const i = sel
  choose(sel, false)
  $$('.strip')[i].focus({ preventScroll: true })
})
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !panel.hidden) $('#p-close').click()
})
$('#p-add').addEventListener('click', () => {
  if (!size) {
    $('#p-err').textContent = 'Pick a size first.'
    $<HTMLInputElement>('input', sizesBox).focus({ preventScroll: true })
    return
  }
  $('#bag').textContent = '1'
  $('#bag').parentElement!.setAttribute('aria-label', 'Your box, 1 pair')
  go(7.93)
})

// Drag to turn the shoe, on the sole and on the open strip.
let drag: { x: number; y: number; s: number; t: number } | null = null
const stage = $('#gl')
addEventListener('pointerdown', e => {
  if (!world || (e.target as HTMLElement).closest('a,button,input,select,label,#panel')) return
  if ((T > 4.1 && T < 4.9) || (world.st.picked && T > 6 && T < 7)) {
    drag = { x: e.clientX, y: e.clientY, s: world.st.spin, t: world.st.tilt }
    root.classList.add('grab')
  }
})
addEventListener('pointermove', e => {
  if (!world) return
  if (e.pointerType === 'mouse') {
    world.st.mx = (e.clientX / innerWidth) * 2 - 1
    world.st.my = (e.clientY / innerHeight) * 2 - 1
  }
  if (drag) {
    world.st.spin = drag.s + (e.clientX - drag.x) * 0.009
    if (e.pointerType === 'mouse')
      world.st.tilt = Math.max(-0.7, Math.min(0.7, drag.t + (e.clientY - drag.y) * 0.005))
    dirty = true
  }
})
const drop = () => {
  drag = null
  root.classList.remove('grab')
}
addEventListener('pointerup', drop)
addEventListener('pointercancel', drop)

// Links that move along the walk.
$$('[data-go]').forEach(a =>
  a.addEventListener('click', e => {
    e.preventDefault()
    go(+a.dataset.go!)
  }),
)

// The order form. Nothing leaves the browser: this is a concept store and it says so.
const form = $<HTMLFormElement>('#order'),
  out = $('#f-out')
const rules: [string, (v: string) => string][] = [
  ['f-size', v => (v ? '' : 'Pick a size.')],
  ['f-name', v => (v.trim().length > 1 ? '' : 'Write your name.')],
  [
    'f-phone',
    v =>
      /^\+?[\d\s-]{10,16}$/.test(v.trim()) && v.replace(/\D/g, '').length >= 10
        ? ''
        : 'Write a phone number with at least 10 digits.',
  ],
  ['f-city', v => (v.trim().length > 1 ? '' : 'Write your city.')],
]
const check = (id: string, fn: (v: string) => string) => {
  const el = $<HTMLInputElement>('#' + id),
    m = fn(el.value),
    note = $(`#${id}-e`)
  note.textContent = m
  el.setAttribute('aria-invalid', String(!!m))
  return !m
}
rules.forEach(([id, fn]) =>
  $('#' + id).addEventListener('blur', () => {
    if ($<HTMLInputElement>('#' + id).value) check(id, fn)
  }),
)
form.addEventListener('submit', e => {
  e.preventDefault()
  const bad = rules.filter(([id, fn]) => !check(id, fn))
  if (bad.length) {
    $('#' + bad[0][0]).focus()
    return
  }
  const s = SHOES[sel],
    c = s.tones[tone[sel]].name.toLowerCase()
  form.hidden = true
  out.hidden = false
  $('#f-done').textContent = `${s.name} in ${c}, EU ${size}, is packed and stamped.`
  for (const f of ['f-name', 'f-phone', 'f-city']) $<HTMLInputElement>('#' + f).value = ''
  out.focus()
  crunch(sel)
})
$('#again').addEventListener('click', () => {
  form.reset()
  shoeSel.value = String(sel)
  named()
  form.hidden = false
  out.hidden = true
  setSize(null)
  $('#bag').textContent = '0'
  go(6.5)
})

const INK = ['d', 'd', 'l', 'd', 'd', 'd', 'd', 'd', 'd']
let ink = '',
  laid = ''
function page(t: number) {
  const i = Math.min(8, Math.floor(t + 0.08))
  let k = INK[i]
  if (i === 7) k = sel === 1 ? 'l' : 'd'
  if (k !== ink) {
    ink = k
    root.dataset.ink = k
  }
  text(t)
  const live = t > 6.12 && t < 7
  strips.classList.toggle('live', live)
  if (want >= 0 && t > 6.38 && t < 6.8) {
    const i = want
    want = -1
    choose(i)
    $('#p-name').focus({ preventScroll: true })
  }
  labels(t)
  if (t < 5.9 || t > 7.05) {
    if (!panel.hidden) choose(sel, false)
  }
  if (world && t > 5.9 && t < 7.1) {
    const e = world.strips(),
      sig = e.map(v => v.toFixed(3)).join()
    if (sig !== laid) {
      laid = sig
      const ft = world.foot()
      $$('.strip').forEach((b, n) => {
        const a = Math.max(0, e[n]) * 100,
          c = Math.max(0, Math.min(1, e[n + 1]) - Math.max(0, e[n])) * 100
        const lx = n && !world!.tall ? Math.max(0, ft[n - 1] - e[n]) * innerWidth : 0
        b.style.cssText =
          `--lx:${lx.toFixed(1)}px;` +
          (world!.tall
            ? `top:${a}%;height:${c}%;left:0;width:100%`
            : `left:${a}%;width:${c}%;top:0;height:100%`)
        if (n === sel && !world!.tall) {
          panel.style.left = a + '%'
          panel.style.width = c + '%'
          panel.style.setProperty('--lx', lx + 'px')
        } else if (world!.tall) {
          panel.style.left = ''
          panel.style.width = ''
        }
      })
    }
  }
}

// Labels that hang on the shoe while it walks: a dot, a thin line and two or three words.
const SEEN = [
    [1.06, 1.8],
    [2.16, 2.82],
    [3.16, 3.84],
    [5.14, 5.7],
  ],
  notesBox = $('#notes')
const tags = SHOES.flatMap((s, k) =>
  s.notes.map(n => {
    const e = document.createElement('div')
    e.className = 'note'
    e.innerHTML = `<i></i><u></u><span>${n.text}</span>`
    notesBox.append(e)
    return {
      k,
      n,
      e,
      dot: e.children[0] as HTMLElement,
      line: e.children[1] as HTMLElement,
      text: e.children[2] as HTMLElement,
      on: false,
      w: 0,
    }
  }),
)
function labels(t: number) {
  if (!world) return
  for (const g of tags) {
    const on = t > SEEN[g.k][0] && t < SEEN[g.k][1]
    if (on !== g.on) {
      g.on = on
      g.e.classList.toggle('on', on)
      if (on) g.w = g.text.offsetWidth
    }
    if (!on) continue
    const [px, py] = world.point(g.k, g.n.foot, g.n.at),
      x = px * innerWidth,
      y = py * innerHeight,
      m = world.tall ? 0.62 : 1
    let lx = x + (g.n.to[0] * m * innerHeight) / 100,
      ly = y + (g.n.to[1] * m * innerHeight) / 100
    const left = g.n.to[0] < 0
    lx = left ? Math.max(g.w + 12, lx) : Math.min(innerWidth - g.w - 12, lx)
    g.dot.style.transform = `translate(${x}px,${y}px)`
    g.line.style.transform = `translate(${x}px,${y}px) rotate(${Math.atan2(ly - y, lx - x)}rad) scaleX(${Math.hypot(lx - x, ly - y)})`
    g.text.style.transform = `translate(${lx}px,${ly}px) translate(${left ? '-100%' : '0'},-50%)`
  }
}

// Reduced motion: the same places, seen as stills. Scrolling changes the view with a short fade.
const STOPS = [0.05, 1.55, 2.5, 3.42, 4.5, 5.4, 6.5, 7.92, 8.95]
let shown = -1
function stillLoop() {
  goal = where(scrollY)
  const i = Math.min(8, Math.floor(goal + 0.35))
  if (i !== shown) {
    shown = i
    dirty = true
    stage.animate([{ opacity: 0.25 }, { opacity: 1 }], 220)
  }
  T = STOPS[i]
  page(goal)
  if (dirty && world) {
    dirty = false
    world.st.T = T
    for (let n = 0; n < 40; n++) if (n < 1 || world.st.picked || n > 38) world.frame(0.05)
    page(goal)
  }
}

// Keep the picture sharp and the motion smooth: drop resolution only when frames are really late.
let acc = 0,
  cnt = 0,
  calm = 0
function pace(ms: number) {
  if (!world || document.hidden || ms > 200) return
  acc += ms
  if (++cnt < 45) return
  const avg = acc / cnt
  acc = cnt = 0
  if (avg > 21 && world.dpr > 1) {
    world.setDpr(world.dpr - 0.17)
    calm = 0
  } else if (avg < 17.2 && ++calm > 12) {
    calm = 0
    world.setDpr(world.dpr + 0.1)
  }
}
let slow = false,
  before = 0
function tick(time: number, delta: number) {
  if (still) return stillLoop()
  lenis!.raf(time * 1000)
  goal = where(scrollY)
  T += (goal - T) * (1 - Math.exp((-Math.min(delta, 60) / 1000) * 7.5))
  if (Math.abs(goal - T) < 0.0004) T = goal
  page(T)
  if (!world || document.hidden) return
  world.st.T = T
  world.frame(delta / 1000)
  pace(time * 1000 - before)
  before = time * 1000
}

async function start() {
  measure()
  addEventListener('resize', measure)
  document.fonts?.ready.then(measure)
  setSize(null)
  choose(0, false)
  let built = () => {}
  const shown = signature(
    new Promise<void>(r => {
      built = r
    }),
    30000,
  )
  try {
    if (new URLSearchParams(location.search).has('nogl')) throw Error('off')
    const probe = document.createElement('canvas').getContext('webgl2')
    if (!probe) throw Error('no webgl2')
    probe.getExtension('WEBGL_lose_context')?.loseContext()
    await document.fonts.load("900 40px 'Anybody Variable'")
    const a = await loadAssets()
    world = makeWorld(stage as HTMLCanvasElement, a, crunch)
    world.st.still = still
    world.st.sel = sel
    if (import.meta.env.DEV) (window as any).__world = world
    a.inks.forEach((c, i) => root.style.setProperty(`--ink${i}`, `url(${c.toDataURL()})`))
    ;(stage as HTMLCanvasElement).addEventListener('webglcontextlost', e => {
      e.preventDefault()
      root.classList.add('flat')
    })
  } catch (e) {
    console.warn('3D view is off:', (e as Error).message)
    root.classList.add('flat')
  }
  setupText()
  measure()
  T = goal = where(scrollY)
  if (world) {
    world.st.T = T
    world.st.drop = still || T > 0.3 ? 1 : 0
    world.frame(0.016)
    world.frame(0.016)
  }
  gsap.ticker.lagSmoothing(120, 33)
  before = performance.now()
  gsap.ticker.add(tick)
  built()
  await shown
  root.classList.add('ready')
  if (still) return
  lenis!.start()
  if (world) gsap.to(world.st, { drop: 1, duration: 1.15, ease: 'none' })
}
void start()
