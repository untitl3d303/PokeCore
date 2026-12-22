import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { BattleMon } from '@shared/battle'
import { drawGameText, gbaUpper, loadImage as load } from './gameText'
import { tr } from '@shared/lang/tr'
import {
  filledPixels,
  hpColorRow,
  nameLine,
  textWidth,
  tileFill,
  UI,
  type BattleUi,
} from '@shared/battleUi'

interface Props {
  mon: BattleMon
  side: 'player' | 'foe'
  ui: BattleUi
  caught?: boolean // adversaire sauvage dont l'espèce est déjà capturée : petite Ball de la ROM
}

const STATUS_ICON: Record<string, number> = { psn: 0, tox: 0, par: 1, slp: 2, frz: 3, brn: 4 }

const W = 128

// Découpe une icône de statut (24x8) et rend transparent le blanc pur relié aux bords (les lettres blanches restent).
function cleanStatusIcon(sheet: HTMLImageElement, index: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 24
  c.height = 8
  const g = c.getContext('2d', { willReadFrequently: true })
  if (!g) return c
  g.drawImage(sheet, index * 24, 0, 24, 8, 0, 0, 24, 8)
  const img = g.getImageData(0, 0, 24, 8)
  const d = img.data
  const isWhite = (x: number, y: number): boolean => {
    const i = (y * 24 + x) * 4
    return d[i + 3] > 0 && d[i] >= 248 && d[i + 1] >= 248 && d[i + 2] >= 248
  }
  const stack: [number, number][] = []
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 24; x++) if ((x === 0 || x === 23 || y === 0 || y === 7) && isWhite(x, y)) stack.push([x, y])
  while (stack.length) {
    const [x, y] = stack.pop() as [number, number]
    if (x < 0 || y < 0 || x > 23 || y > 7 || !isWhite(x, y)) continue
    d[(y * 24 + x) * 4 + 3] = 0
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1])
  }
  g.putImageData(img, 0, 0)
  return c
}

// Cadre de PV d'origine : image de la ROM + barres (PV, expérience) recomposées tuile par tuile.
export function healthBoxHeight(side: 'player' | 'foe'): number {
  return side === 'player' ? 40 : 32
}

// Fait glisser la barre d'expérience vers sa nouvelle valeur ; à une montée de niveau, elle se remplit puis repart de 0.
export function useAnimatedExp(level: number, target: number): number {
  const [shown, setShown] = useState(target)
  const state = useRef({ level, value: target })
  useEffect(() => {
    let raf = 0
    const step = (): void => {
      const s = state.current
      if (s.level > level) {
        s.level = level // autre monstre (niveau plus bas) : pas d'animation
        s.value = target
      }
      const goal = s.level < level ? 1 : target
      const delta = goal - s.value
      if (Math.abs(delta) < 0.004) {
        s.value = goal
        if (s.level < level) {
          s.level++
          s.value = 0
        }
      } else {
        s.value += Math.sign(delta) * Math.max(0.004, Math.abs(delta) * 0.12)
      }
      setShown(s.value)
      if (s.level < level || s.value !== target) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [level, target])
  return shown
}

export default function HealthBox({ mon, side, ui, caught }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const expShown = useAnimatedExp(mon.level, mon.expPct ?? 0)
  const H = healthBoxHeight(side)
  // agrandissement entier le plus proche de la place prévue : tous les pixels du cadre ont la même taille.
  // Adversaire calé en haut à gauche, joueur en bas à droite (il ne déborde pas sur la boîte de texte).
  const slot = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ k: 4, dpr: 1, x: 0, y: 0 })
  const S = fit.k
  useLayoutEffect(() => {
    const el = slot.current
    if (!el) return
    const measure = (): void => {
      const dpr = window.devicePixelRatio || 1
      const r = el.getBoundingClientRect()
      if (!r.width) return
      const k = Math.max(1, Math.round((r.width * dpr) / W))
      const snap = (start: number, size: number, n: number): number => Math.round((side === 'player' ? start + size : start) * dpr - (side === 'player' ? n * k : 0)) / dpr - start
      setFit({ k, dpr, x: snap(r.left, r.width, W), y: snap(r.top, r.height, H) })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [side, H])
  const showCaught = Boolean(caught && side === 'foe' && ui.caught)

  useEffect(() => {
    let alive = true
    void Promise.all([
      load(side === 'player' ? ui.player : ui.foe),
      load(ui.elements),
      load(ui.status),
      showCaught && ui.caught ? load(ui.caught).catch(() => null) : Promise.resolve(null)
    ]).then(([box, el, st, ball]) => {
      const canvas = ref.current
      const ctx = canvas?.getContext('2d')
      if (!alive || !canvas || !ctx) return
      ctx.imageSmoothingEnabled = false
      ctx.clearRect(0, 0, W * S, H * S)
      ctx.drawImage(box, 0, 0, W, H, 0, 0, W * S, H * S)
      // étiquette « PV », remplacée par l'icône du statut quand le monstre en a un
      const statusIndex = mon.status ? STATUS_ICON[mon.status] : undefined
      if (statusIndex !== undefined && st) {
        // le fond blanc autour de l'icône (relié aux bords) devient transparent : on revoit le cadre dessous
        ctx.drawImage(cleanStatusIcon(st, statusIndex), 0, 0, 24, 8, UI.statusX * S, UI.barY * S, 24 * S, 8 * S)
      } else {
        ctx.drawImage(el, 0, 0, 16, 8, UI.labelX * S, UI.barY * S, 16 * S, 8 * S)
        // espèce déjà capturée : la Ball à gauche de « PV » (le jeu l'efface quand il y a un statut)
        if (ball) ctx.drawImage(ball, 0, 0, 8, 8, UI.caughtX * S, UI.barY * S, 8 * S, 8 * S)
      }
      // barre de PV : 6 tuiles, chacune choisie selon son remplissage (0 à 8 pixels)
      const hpPixels = filledPixels(mon.hpBar ?? mon.hp, mon.maxHp, UI.barTiles * 8)
      const row = hpColorRow(mon.hpBar ?? mon.hp, mon.maxHp)
      for (let t = 0; t < UI.barTiles; t++) {
        const k = tileFill(hpPixels, t)
        ctx.drawImage(el, k * 8, row * 8, 8, 8, (UI.barX + t * 8) * S, UI.barY * S, 8 * S, 8 * S)
      }
      // barre d'expérience (joueur seulement) : 8 tuiles
      if (side === 'player') {
        const expPixels = Math.floor(expShown * UI.expTiles * 8)
        for (let t = 0; t < UI.expTiles; t++) {
          const k = tileFill(expPixels, t)
          ctx.drawImage(el, k * 8, 4 * 8, 8, 8, (UI.expX + t * 8) * S, UI.expY * S, 8 * S, 8 * S)
        }
      }
      // textes, avec la police du jeu (la ligne de base des lettres est à 11 pixels du haut du glyphe)
      const font = ui.font
      if (font) {
        const ink = '#424242'
        const shade = '#ded6b5'
        const name = gbaUpper(mon.name)
        const gender = mon.gender ? (mon.gender === 'M' ? '♂' : '♀') : ''
        const prefix = tr('N.', 'Lv.')
        const { levelX, squeeze } = nameLine(font, name, gender, prefix, mon.level)
        // le cadre porte l'étiquette anglaise « Lv » : effacée avant le nom, qui peut passer dessus
        ctx.fillStyle = '#ffffde'
        ctx.fillRect(63 * S, 9 * S, 30 * S, 7 * S)
        const end = drawGameText(ctx, font, name, UI.nameX, 4, ink, shade, S, squeeze)
        // symbole du sexe, en bleu ou rose comme dans le jeu
        if (gender) drawGameText(ctx, font, gender, end, 4, mon.gender === 'M' ? '#4a9cf7' : '#f77373', shade, S)
        drawGameText(ctx, font, prefix + mon.level, levelX, 4, ink, shade, S)
        if (side === 'player') {
          drawGameText(ctx, font, String(mon.hp), 64 - textWidth(font, String(mon.hp)), 20, ink, shade, S)
          drawGameText(ctx, font, String(mon.maxHp), 73, 20, ink, shade, S)
        }
      }
    })
    return () => {
      alive = false
    }
  }, [mon.name, mon.gender, mon.level, mon.hp, mon.hpBar, mon.maxHp, mon.status, mon.shiny, expShown, side, ui, H, S, showCaught])

  return (
    <div ref={slot} className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
      <canvas
        ref={ref}
        width={W * S}
        height={H * S}
        className="absolute max-w-none"
        style={{ left: fit.x, top: fit.y, width: (W * S) / fit.dpr, height: (H * S) / fit.dpr, imageRendering: 'pixelated' }}
      />
    </div>
  )
}
