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
import { romHud } from '@shared/romHud'

interface Props {
  mon: BattleMon
  side: 'player' | 'foe'
  ui: BattleUi
  caught?: boolean // adversaire sauvage dont l'espèce est déjà capturée : petite Ball de la ROM
  doubles?: boolean // combat double : certains jeux ont un cadre du joueur à part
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

// Cadre de PV d'origine : image de la ROM + barres (PV, expérience) recomposées tuile par tuile. Places : romHud.
export function healthBoxHeight(side: 'player' | 'foe', small = false): number {
  return side === 'player' && !small ? 40 : 32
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

export default function HealthBox({ mon, side, ui, caught, doubles }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const expShown = useAnimatedExp(mon.level, mon.expPct ?? 0)
  const hud = romHud(ui.game).health
  const small = side === 'player' && Boolean(doubles && hud.playerDouble && ui.playerDouble)
  const geo = small ? hud.playerDouble! : hud[side]
  const boxImage = small ? ui.playerDouble! : side === 'player' ? ui.player : ((doubles && ui.foeDouble) || ui.foe)
  const H = healthBoxHeight(side, small)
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
      load(boxImage),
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
        ctx.drawImage(cleanStatusIcon(st, statusIndex), 0, 0, 24, 8, geo.status.x * S, geo.status.y * S, 24 * S, 8 * S)
      }
      if (statusIndex === undefined || !geo.status.hidesLabel) ctx.drawImage(el, 0, 0, 16, 8, geo.labelX * S, geo.barY * S, 16 * S, 8 * S)
      // espèce déjà capturée : la Ball à gauche de « PV » (le jeu l'efface quand il y a un statut)
      if (statusIndex === undefined && ball) ctx.drawImage(ball, 0, 0, 8, 8, geo.caughtX * S, geo.barY * S, 8 * S, 8 * S)
      // barre de PV : 6 tuiles, chacune choisie selon son remplissage (0 à 8 pixels)
      const hpPixels = filledPixels(mon.hpBar ?? mon.hp, mon.maxHp, UI.barTiles * 8)
      const row = hpColorRow(mon.hpBar ?? mon.hp, mon.maxHp)
      for (let t = 0; t < UI.barTiles; t++) {
        const k = tileFill(hpPixels, t)
        ctx.drawImage(el, k * 8, row * 8, 8, 8, (geo.barX + t * 8) * S, geo.barY * S, 8 * S, 8 * S)
      }
      // barre d'expérience (joueur seulement) : 8 tuiles
      if (geo.exp) {
        const expPixels = Math.floor(expShown * UI.expTiles * 8)
        for (let t = 0; t < UI.expTiles; t++) {
          const k = tileFill(expPixels, t)
          ctx.drawImage(el, k * 8, 4 * 8, 8, 8, (geo.exp.x + t * 8) * S, geo.exp.y * S, 8 * S, 8 * S)
        }
      }
      // textes, avec la police du jeu (la ligne de base des lettres est à 11 pixels du haut du glyphe)
      const font = ui.font
      if (font) {
        const { ink, shade } = hud
        const name = gbaUpper(mon.name)
        const gender = mon.gender ? (mon.gender === 'M' ? '♂' : '♀') : ''
        const prefix = tr('N.', 'Lv.')
        const { levelX, squeeze } = nameLine(font, name, gender, prefix, mon.level, geo)
        // inscription du cadre effacée avant le nom, qui peut passer dessus
        if (hud.erase) {
          ctx.fillStyle = hud.erase.color
          ctx.fillRect(hud.erase.x * S, hud.erase.y * S, hud.erase.w * S, hud.erase.h * S)
        }
        const end = drawGameText(ctx, font, name, geo.nameX, geo.textY, ink, shade, S, squeeze)
        // symbole du sexe, en bleu ou rose comme dans le jeu
        if (gender) drawGameText(ctx, font, gender, end, geo.textY, mon.gender === 'M' ? hud.male : hud.female, shade, S)
        drawGameText(ctx, font, prefix + mon.level, levelX, geo.textY, ink, shade, S)
        if (geo.hp) {
          const { y, curEnd, slashX, maxX, maxEnd } = geo.hp
          drawGameText(ctx, font, String(mon.hp), curEnd - textWidth(font, String(mon.hp)), y, ink, shade, S)
          if (slashX !== undefined) drawGameText(ctx, font, '/', slashX, y, ink, shade, S)
          drawGameText(ctx, font, String(mon.maxHp), maxX ?? maxEnd! - textWidth(font, String(mon.maxHp)), y, ink, shade, S)
        }
      }
    })
    return () => {
      alive = false
    }
  }, [mon.name, mon.gender, mon.level, mon.hp, mon.hpBar, mon.maxHp, mon.status, mon.shiny, expShown, side, ui, H, S, showCaught, hud, geo, boxImage])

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
