import { useLayoutEffect, useRef, useState } from 'react'

// Décor du style « HUD » (voir assets/hud.css) : quadrillage, balayage et cadre de lignes en SVG.
// Purement décoratif (aucun clic). Le cadre est collé aux vrais bords de la fenêtre (step 573, maquette validée) :
// - .hud-band (bande du haut) : ligne néon sous l'en-tête ; .hud-cell : traits penchés du haut de la fenêtre à la ligne ;
// - .hud-tabrow > .hud-tab (onglets) : posés sous la ligne, dans une case fermée par un biais à droite et une ligne
//   jusqu'au bord gauche ; au-dessus des onglets, la ligne de l'en-tête s'arrête sous le début du titre (.hud-title-text) ;
// - .hud-foot (bande du bas) : ligne néon d'un bord à l'autre ; traits penchés après le 1er enfant et avant le dernier
//   (.hud-ear-l / .hud-ear-r : boutons-cases collés aux coins, traits le long de leur côté penché).
// Sans bande ni pied (écrans d'accueil), équerres épaisses dans les coins.
// Positions lues sur l'écran (vrais pixels) et relues quand la fenêtre ou le contenu change.

const c = (alpha: number, soft = false): string => `rgb(var(${soft ? '--hud-soft-rgb' : '--hud-rgb'}) / ${alpha})`
const E = 1.5 // cadre sur le bord réel (demi-trait)
const SLANT = 14 // pente des traits entre les cases du haut (haut décalé à droite)
const TS = 16 // pente des onglets et des boutons du bas (hud.css .hud-tab, .hud-ear-*)
const G = 8 // écart entre un bouton du bas ordinaire et son trait

interface Box { l: number; t: number; r: number; b: number }
interface Layout {
  w: number; h: number; band: Box | null; cells: Box[]; title: Box | null
  tabs: Box[]; pressed: number; foot: Box | null; feet: Box[]; ears: boolean; mids: Box[]
}

function measure(root: HTMLElement): Layout {
  const o = root.getBoundingClientRect()
  const box = (el: Element): Box => {
    const r = el.getBoundingClientRect()
    return { l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top }
  }
  const shown = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).offsetWidth > 0
  const bandEl = root.querySelector('.hud-band')
  const titleEl = root.querySelector('.hud-band .hud-title-text')
  const tabEls = [...root.querySelectorAll('.hud-tabrow > .hud-tab')].filter(shown)
  const footEl = root.querySelector('.hud-foot')
  const earL = footEl?.querySelector('.hud-ear-l') ?? null
  const earR = footEl?.querySelector('.hud-ear-r') ?? null
  const ears = shown(earL) || shown(earR)
  const kids = footEl ? [...footEl.children].filter(shown) : []
  const feet = ears
    ? [shown(earL) ? box(earL) : null, shown(earR) ? box(earR) : null].filter((b): b is Box => !!b)
    : kids.length === 0 ? [] : kids.length === 1 ? [box(kids[0])] : [box(kids[0]), box(kids[kids.length - 1])]
  return {
    w: Math.round(o.width),
    h: Math.round(o.height),
    band: bandEl ? box(bandEl) : null,
    cells: [...root.querySelectorAll('.hud-cell')].map(box),
    title: shown(titleEl) ? box(titleEl) : null,
    tabs: tabEls.map(box),
    pressed: tabEls.findIndex((e) => e.getAttribute('aria-pressed') === 'true'),
    foot: shown(footEl) ? box(footEl) : null,
    feet,
    ears,
    mids: footEl ? [...footEl.querySelectorAll('.hud-ear-m')].filter(shown).map(box) : [],
  }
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
    mo.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-pressed'] })
    root.addEventListener('scroll', read, true)
    return () => {
      root.removeEventListener('scroll', read, true)
      cancelAnimationFrame(raf)
      ro.disconnect()
      mo.disconnect()
    }
  }, [])

  const dim: { d: string; s: string; w: number }[] = []
  const bright: { d: string; w: number }[] = []
  if (lay) {
    const { w, h, band, cells, title, tabs, pressed, foot, feet, ears, mids } = lay
    const R = w - E
    const B = h - E
    dim.push({ d: `M${E} ${E} H${R} V${B} H${E} Z`, s: c(0.45), w: 1.5 })
    // bande du haut, cases et onglets
    const hb = band ? band.b : E
    let below = hb // bas de la zone d'en-tête (ligne sous les onglets s'il y en a)
    if (band) {
      const top = Math.max(E, band.t)
      if (cells.length) {
        const sl = (x: number, y0: number, y1: number): string => `M${x + (SLANT * (hb - y0)) / (hb - top) - SLANT / 2} ${y0} L${x + (SLANT * (hb - y1)) / (hb - top) - SLANT / 2} ${y1}`
        bright.push({ d: `${sl(cells[0].l, top, hb)} ${sl(cells[cells.length - 1].r, top, hb)}`, w: 2 })
        for (const x of cells.slice(1).map((r) => r.l)) dim.push({ d: sl(x, top + 6, hb - 6), s: c(0.6, true), w: 1 })
      }
      if (tabs.length) {
        const tb = Math.max(...tabs.map((t) => t.b))
        const x0 = tabs[0].l
        const xn = tabs[tabs.length - 1].r
        below = tb
        // ligne : bord droit -> au-dessus des onglets -> biais -> sous les onglets -> bord gauche
        bright.push({ d: `M${R} ${hb} H${xn + TS / 2} L${xn - TS / 2} ${tb} H${E}`, w: 2 })
        // trait entre le titre et les onglets : au-dessus de tous les onglets, jusque sous le début du titre ;
        // biais à gauche du 1er onglet
        bright.push({ d: `M${xn + TS / 2} ${hb} H${title ? title.l : E} M${x0 + TS / 2} ${hb} L${x0 - TS / 2} ${tb}`, w: 2 })
        tabs.slice(1).forEach((t, i) => {
          const x = t.l
          if (pressed === i || pressed === i + 1) bright.push({ d: `M${x + TS / 2} ${hb} L${x - TS / 2} ${tb}`, w: 1.5 })
          else dim.push({ d: `M${x + TS / 2 - 2} ${hb + 6} L${x - TS / 2 + 2} ${tb - 6}`, s: c(0.6, true), w: 1 })
        })
      } else {
        bright.push({ d: `M${E} ${hb} H${R}`, w: 2 })
      }
    }
    // pied : ligne d'un bord à l'autre, traits penchés autour des boutons
    const ft = foot ? foot.t : B
    if (foot) {
      bright.push({ d: `M${E} ${ft} H${R}`, w: 2 })
      const g = ears ? 0 : G
      if (feet.length) {
        const left = feet[0]
        bright.push({ d: `M${left.r + g} ${ft} L${left.r + g - TS} ${B}`, w: 2 })
        if (feet.length > 1) {
          const right = feet[1]
          bright.push({ d: `M${right.l - g + TS} ${ft} L${right.l - g} ${B}`, w: 2 })
        }
      }
      // case du milieu (Prêt du salon) : même trait penché à sa gauche
      for (const m of mids) bright.push({ d: `M${m.l + TS} ${ft} L${m.l} ${B}`, w: 2 })
    }
    // équerres aux coins réels (écrans sans bande ni pied)
    if (!band && !foot) {
      const arm = Math.min(150, w * 0.12)
      const leg = Math.min(90, h * 0.12)
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const x0 = sx > 0 ? E : R
        const y0 = sy > 0 ? E : B
        bright.push({ d: `M${x0} ${y0 + sy * leg} V${y0} H${x0 + sx * arm}`, w: 3.5 })
      }
    }
    // repères au milieu des côtés, contre le bord
    const mid = (below + ft) / 2
    const half = Math.min(120, Math.max(0, (ft - below) / 2 - 40))
    if (half > 20) {
      const y0 = mid - half
      const y1 = mid + half
      dim.push({ d: `M${E} ${y0} L${E + 10} ${y0 + 14} V${y1 - 14} L${E} ${y1}`, s: c(0.45, true), w: 1 })
      dim.push({ d: `M${R} ${y0} L${R - 10} ${y0 + 14} V${y1 - 14} L${R} ${y1}`, s: c(0.45, true), w: 1 })
    }
  }
  return (
    <>
      <div className="hud-grid" />
      <div className="hud-scan" />
      <svg ref={ref} className="hud-frame" viewBox={`0 0 ${lay?.w || 1} ${lay?.h || 1}`} aria-hidden>
        <g fill="none" strokeLinejoin="miter">
          {dim.map((p, i) => (
            <path key={i} d={p.d} style={{ stroke: p.s }} strokeWidth={p.w} />
          ))}
        </g>
        <g fill="none" strokeLinejoin="miter" className="hud-frame-bright">
          {bright.map((p, i) => (
            <path key={i} d={p.d} strokeWidth={p.w} />
          ))}
        </g>
      </svg>
    </>
  )
}
