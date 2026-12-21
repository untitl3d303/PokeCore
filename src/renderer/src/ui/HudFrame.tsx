import { useLayoutEffect, useRef, useState } from 'react'

// Décor du style « HUD » (voir assets/hud.css) : quadrillage, balayage et cadre de lignes en SVG.
// Purement décoratif (aucun clic). Le cadre suit l'interface, en miroir gauche/droite :
// - .hud-band (bande du haut) : ligne continue sous l'en-tête, reliée aux deux côtés ;
// - .hud-cell (cases de la bande) : traits verticaux entre les cases, du haut du cadre à la ligne ;
// - .hud-foot (bande du bas) : son 1er et son dernier enfant sont entourés de deux « oreilles » de même largeur.
// Sans bande ni pied (écrans d'accueil), équerres épaisses aux coins.
// Positions lues sur l'écran (vrais pixels) et relues quand la fenêtre ou le contenu change.

const c = (alpha: number, soft = false): string => `rgb(var(${soft ? '--hud-soft-rgb' : '--hud-rgb'}) / ${alpha})`
const M = 10 // retrait du cadre extérieur
const CUT = 22 // coin coupé
const K = 10 // coin coupé des oreilles du bas
const G = 8 // marge entre un bouton du bas et son oreille
const SLANT = 14 // pente des traits entre les cases du haut (haut décalé à droite)

interface Box { l: number; t: number; r: number; b: number }
interface Layout { w: number; h: number; band: Box | null; cells: Box[]; feet: Box[] }

function measure(root: HTMLElement): Layout {
  const o = root.getBoundingClientRect()
  const box = (el: Element): Box => {
    const r = el.getBoundingClientRect()
    return { l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top }
  }
  const bandEl = root.querySelector('.hud-band')
  const foot = root.querySelector('.hud-foot')
  const kids = foot ? [...foot.children].filter((e) => (e as HTMLElement).offsetWidth > 0) : []
  const feet = kids.length === 0 ? [] : kids.length === 1 ? [box(kids[0])] : [box(kids[0]), box(kids[kids.length - 1])]
  return { w: Math.round(o.width), h: Math.round(o.height), band: bandEl ? box(bandEl) : null, cells: [...root.querySelectorAll('.hud-cell')].map(box), feet }
}

export default function HudFrame() {
  const ref = useRef<SVGSVGElement>(null)
  const [lay, setLay] = useState<Layout | null>(null)
  useLayoutEffect(() => {
    const root = ref.current?.parentElement
    if (!root) return
    let raf = 0
    const read = (): void => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setLay((old) => {
        const next = measure(root)
        return old && JSON.stringify(old) === JSON.stringify(next) ? old : next
      }))
    }
    read()
    const ro = new ResizeObserver(read)
    ro.observe(root)
    const mo = new MutationObserver(read)
    mo.observe(root, { childList: true, subtree: true, characterData: true })
    root.addEventListener('scroll', read, true)
    return () => {
      root.removeEventListener('scroll', read, true)
      cancelAnimationFrame(raf)
      ro.disconnect()
      mo.disconnect()
    }
  }, [])

  const paths: { d: string; s: string; w: number }[] = []
  if (lay) {
    const { w, h, band, cells, feet } = lay
    const bright = c(1, true)
    paths.push({ d: `M${M + CUT} ${M} H${w - M - CUT} L${w - M} ${M + CUT} V${h - M - CUT} L${w - M - CUT} ${h - M} H${M + CUT} L${M} ${h - M - CUT} V${M + CUT} Z`, s: c(0.55), w: 1.5 })
    // ligne sous l'en-tête et cases
    const hb = band ? band.b : M + CUT
    if (band) paths.push({ d: `M${M} ${hb + CUT} L${M + CUT} ${hb} H${w - M - CUT} L${w - M} ${hb + CUT}`, s: bright, w: 2 })
    if (band && cells.length) {
      // traits penchés comme les onglets (parallélogrammes)
      const sl = (x: number, y0: number, y1: number): string => `M${x + (SLANT * (hb - y0)) / (hb - M) - SLANT / 2} ${y0} L${x + (SLANT * (hb - y1)) / (hb - M) - SLANT / 2} ${y1}`
      paths.push({ d: `${sl(cells[0].l, M, hb)} ${sl(cells[cells.length - 1].r, M, hb)}`, s: bright, w: 2 })
      for (const x of cells.slice(1).map((r) => r.l)) paths.push({ d: sl(x, M + 6, hb - 6), s: c(0.6, true), w: 1 })
    }
    // oreilles du bas, de même largeur à gauche et à droite
    const bt = feet.length ? Math.min(...feet.map((f) => f.t)) - G : h - M - CUT
    if (feet.length) {
      const left = feet[0]
      const right = feet.length > 1 ? feet[1] : null
      const ew = Math.max(left.r - M, right ? w - M - right.l : 0) + G
      paths.push({ d: `M${M} ${bt - CUT} L${M + CUT} ${bt} H${M + ew - K} L${M + ew} ${bt + K} V${h - M}`, s: bright, w: 2 })
      if (right) paths.push({ d: `M${w - M} ${bt - CUT} L${w - M - CUT} ${bt} H${w - M - ew + K} L${w - M - ew} ${bt + K} V${h - M}`, s: bright, w: 2 })
    }
    // équerres aux coins (écrans sans bande ni pied)
    if (!band && !feet.length) {
      const arm = Math.min(150, w * 0.12)
      const leg = Math.min(90, h * 0.12)
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const x0 = sx > 0 ? M : w - M
        const y0 = sy > 0 ? M : h - M
        paths.push({ d: `M${x0} ${y0 + sy * (CUT + leg)} V${y0 + sy * CUT} L${x0 + sx * CUT} ${y0} H${x0 + sx * (CUT + arm)}`, s: bright, w: 3 })
      }
    }
    // traits obliques des côtés, en miroir, au milieu de la hauteur libre
    const mid = (hb + bt) / 2
    const half = Math.min(120, Math.max(0, (bt - hb) / 2 - 40))
    if (half > 20) {
      const y0 = mid - half
      const y1 = mid + half
      paths.push({ d: `M${M + 6} ${y0} L${M + 16} ${y0 + 14} V${y1 - 14} L${M + 6} ${y1}`, s: c(0.4, true), w: 1 })
      paths.push({ d: `M${w - M - 6} ${y0} L${w - M - 16} ${y0 + 14} V${y1 - 14} L${w - M - 6} ${y1}`, s: c(0.4, true), w: 1 })
    }
  }
  return (
    <>
      <div className="hud-grid" />
      <div className="hud-scan" />
      <svg ref={ref} className="hud-frame" viewBox={`0 0 ${lay?.w || 1} ${lay?.h || 1}`} aria-hidden>
        <g fill="none" strokeLinejoin="miter">
          {paths.map((p, i) => (
            <path key={i} d={p.d} style={{ stroke: p.s }} strokeWidth={p.w} />
          ))}
        </g>
      </svg>
    </>
  )
}
