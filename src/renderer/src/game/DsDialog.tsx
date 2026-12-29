import { useMemo, useState } from 'react'
import { dialog, menuBox } from '@shared/dsBoxes'
import { blit, canvas, textW, wrapDs, write } from '@shared/dsImg'
import { useSignBoard } from './signStore'
import { useUnysBox, useUnysTail } from './unysBox'
import { unysDialog, unysTail, UNYS_TAIL } from '@shared/unysWindow'
import { dockFit } from '@shared/dsDock'
import { DS_DIALOG, DS_MENU } from '@shared/dsUi'
import { nearFit, snapTo } from '@shared/pixelFit'
import DsCanvas, { useArrowFrame } from './DsCanvas'
import { usePixelBox, type PixelBox } from './usePixelBox'
import type { DsSkin } from './dsSkin'

const { w: W, h: H } = DS_DIALOG.box

// Place de la boîte DS dans la largeur prévue : pixels tous égaux, centrée.
function useFit(el: HTMLElement | null): PixelBox | null {
  return usePixelBox(
    el,
    (r, dpr) => {
      const k = nearFit(r.width, window.innerWidth, dpr, W)
      const x = (r.width - (W * k) / dpr) / 2
      return { k, x: x + snapTo(r.left + x, dpr), y: snapTo(r.top, dpr) }
    },
    'ds'
  )
}

// Boîte de dialogue de la ROM DS : 2 lignes de 16 pixels dans sa police.
export function DsDialogFrame({ skin, text, waiting }: { skin: DsSkin; text: string; waiting: boolean }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const fit = useFit(slot)
  const arrow = useArrowFrame(waiting)
  const sign = useSignBoard()
  const unysSkin = 'unys' in skin // cadres empruntés : les bulles de Blanc 2 restent les siennes
  const bubbleAt = useUnysBox()
  const bubble = unysSkin ? bubbleAt : 0 // Unys : cri, pensée ou message système ; 0 ailleurs
  const tailPos = useUnysTail() // Unys : queue de la bulle ; null ailleurs
  const tailAt = unysSkin ? tailPos : null
  const img = useMemo(() => {
    const out = canvas(W, H)
    if (sign) {
      // panneau de Sinnoh : cadre de la ROM, texte à sa place, sans flèche
      blit(out, sign, 0, 0)
      const ink = { ink: sign.ink, shadow: sign.shadow, paper: '' }
      const font = (sign.ancient && skin.fonts.ancient) || skin.fonts.message
      wrapDs(font, text.replace(/\v/g, '\n'), sign.textWidth)
        .slice(-2)
        .forEach((l, i) => write(out, font, l, sign.x, sign.y + i * DS_DIALOG.lineHeight, ink))
      return out
    }
    const lines = wrapDs(skin.fonts.message, text.replace(/\v/g, ' '), (skin.dialogAt ?? DS_DIALOG).textWidth).slice(-2)
    if (bubble) return unysDialog(skin, out, lines, bubble, arrow)
    dialog(skin, out, lines, 0, 0, arrow)
    return out
  }, [skin, text, arrow, sign, bubble])
  const tail = tailAt === null || sign || bubble === 3 ? null : unysTail(img, tailAt)
  return (
    <div ref={setSlot} style={{ containerType: 'inline-size' }}>
      <div style={{ height: fit ? (H * fit.k) / fit.dpr : `${(H * 100) / W}cqw` }}>
        {fit && (
          <div style={{ position: 'relative', left: fit.x, top: fit.y, width: (W * fit.k) / fit.dpr }}>
            <DsCanvas img={img} k={fit.k} dpr={fit.dpr} />
            {tail && tailAt !== null && (
              <div style={{ position: 'absolute', left: ((tailAt - UNYS_TAIL.w / 2) * fit.k) / fit.dpr, top: ((tail.top + UNYS_TAIL.join - UNYS_TAIL.h) * fit.k) / fit.dpr }}>
                <DsCanvas img={tail.img} k={fit.k} dpr={fit.dpr} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

interface ChoiceProps {
  skin: DsSkin
  options: string[]
  cursor: number
  onHover: (i: number) => void
  onPick: (i: number) => void
  unit: string // longueur CSS d'un pixel de la boîte GBA (240 de large) : on en tire l'échelle de la boîte DS
  inBattle: boolean
}

const CURSOR_X = 10
const TEXT_X = 20
const TOP = 8

// Fenêtre de choix : cadre des menus DS, curseur et police système, un choix toutes les 16 lignes.
export function DsChoice({ skin, options, cursor, onHover, onPick, unit, inBattle }: ChoiceProps) {
  const font = skin.fonts.system
  const w = Math.max(64, Math.ceil((TEXT_X + Math.max(...options.map((o) => textW(font, o))) + 12) / DS_MENU.frame) * DS_MENU.frame)
  const h = options.length * DS_MENU.lineHeight + 2 * TOP
  const [ruler, setRuler] = useState<HTMLDivElement | null>(null)
  const fit = usePixelBox(
    ruler,
    (r, dpr) => {
      const exact = (r.width / 100) * (240 / W) * dpr
      // même agrandissement que la boîte à côté : bande du combat, ou boîte de la carte
      const k = inBattle ? dockFit(r.width * 2.4, r.width * 0.48, dpr).k : Math.round(exact)
      const most = Math.floor((window.innerHeight * 0.75 * dpr) / h) // longue liste : elle reste entière
      return { k: Math.max(1, Math.min(k, most)), x: 0, y: 0 }
    },
    `${unit} ${h}`
  )
  const [place, setPlace] = useState<HTMLDivElement | null>(null)
  const at = usePixelBox(place, (r, dpr) => ({ k: 1, x: snapTo(r.left, dpr), y: snapTo(r.top, dpr) }), String(fit?.k))
  const img = useMemo(() => {
    const out = menuBox(skin, w, h)
    options.forEach((o, i) => write(out, font, o, TEXT_X, TOP + i * DS_MENU.lineHeight, skin.fonts.dialog))
    return blit(out, skin.frames.cursor, CURSOR_X, TOP + cursor * DS_MENU.lineHeight)
  }, [skin, font, options, cursor, w, h])
  const u = fit ? fit.k / fit.dpr : 0
  return (
    <div ref={setPlace} style={{ position: 'relative', width: 'max-content' }}>
      <div ref={setRuler} style={{ position: 'absolute', visibility: 'hidden', width: `calc(${unit} * 100)`, height: 0 }} />
      {fit && (
        <div style={{ position: 'relative', left: at?.x, top: at?.y, width: w * u, height: h * u }}>
          <DsCanvas img={img} k={fit.k} dpr={fit.dpr} />
          {options.map((o, i) => (
            <button
              key={o + i}
              type="button"
              tabIndex={-1}
              aria-label={o}
              onMouseEnter={() => onHover(i)}
              onClick={() => onPick(i)}
              style={{
                position: 'absolute',
                left: TOP * u,
                right: TOP * u,
                top: (TOP + i * DS_MENU.lineHeight) * u,
                height: DS_MENU.lineHeight * u,
                background: 'transparent',
                cursor: 'pointer'
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
