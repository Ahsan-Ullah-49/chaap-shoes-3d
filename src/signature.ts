// The maker's loading screen: the same one on every site by this studio. The sign draws itself, the counter runs with
// what is really loading, then six sheets of colour pass over the page.
import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
gsap.registerPlugin(CustomEase)
CustomEase.create('travel', '0.65,0,0.18,1')
const SHEETS = ['#ff6b2c', '#4ba6ff', '#35c46a', '#f6b73c', '#f0524a', '#1c2750'],
  part = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / (b - a)))
/** Runs until `ready` settles (or `limit` milliseconds pass). Resolves when the page starts to show, so the first scene can begin. */
export function signature(ready: Promise<unknown>, limit = 6000): Promise<void> {
  const box = document.getElementById('sig'),
    root = document.documentElement
  if (!box) return Promise.resolve()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    box.remove()
    return Promise.resolve()
  }
  const num = box.querySelector('b')!,
    ink = box.querySelector<SVGPathElement>('.sig-a')!,
    leaf = box.querySelector<SVGPathElement>('.sig-l')!,
    logo = box.querySelector('svg')!
  root.classList.add('sig-on')
  return new Promise(done => {
    let aim = 14,
      now = 0
    const bump = (v: number) => {
      aim = Math.max(aim, v)
    }
    void document.fonts.ready.then(() => bump(46))
    if (document.readyState === 'complete') bump(70)
    else addEventListener('load', () => bump(70), { once: true })
    const all = () => bump(100),
      late = setTimeout(all, limit)
    ready.then(all, all)
    const tick = (_: number, ms: number) => {
      if (aim >= 70 && aim < 94) aim += ((94 - aim) * Math.min(ms, 60)) / 5000 // keeps moving while a big scene is still being built
      now += Math.min(aim - now, Math.max(0.2, (aim - now) * 0.075) * Math.min(3, ms / 16.7))
      num.textContent = String(Math.round(now)).padStart(2, '0')
      ink.style.strokeDashoffset = String(1 - part(now, 0, 62))
      ink.style.fillOpacity = String(part(now, 46, 70))
      leaf.style.clipPath = `inset(-20% ${((1 - part(now, 68, 99)) * 104 - 4).toFixed(2)}% -20% -4%)`
      if (now < 99.6) return
      gsap.ticker.remove(tick)
      clearTimeout(late)
      num.textContent = '100'
      leaf.style.clipPath = 'none'
      const veil = document.createElement('div')
      veil.className = 'sig-veil'
      veil.setAttribute('aria-hidden', 'true')
      veil.innerHTML = SHEETS.map(c => `<i style="background:${c}"></i>`).join('')
      document.body.append(veil)
      const s = [...veil.children]
      gsap
        .timeline()
        .to(logo, { scale: 1.07, duration: 0.24, ease: 'power2.out' })
        .to(logo, { scale: 1, duration: 0.4, ease: 'back.out(2.6)' })
        .fromTo(s, { y: '106vh' }, { y: '-25vh', duration: 0.72, stagger: 0.09, ease: 'travel' }, 0.62)
        .call(() => {
          box.remove()
          root.classList.remove('sig-on')
          s.slice(0, -1).forEach(x => x.remove())
          done()
        })
        .to(s[s.length - 1], { y: '-160vh', duration: 0.8, ease: 'travel', onComplete: () => veil.remove() })
    }
    gsap.ticker.add(tick)
  })
}
