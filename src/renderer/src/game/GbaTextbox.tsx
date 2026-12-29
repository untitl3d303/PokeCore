import { useEffect, useRef, useState } from 'react'
import type { BattleUi } from '@shared/battleUi'
import { hudInk, ppState, romHud, type Ink, type MenuGrid } from '@shared/romHud'
import { fillFit, snapTo } from '@shared/pixelFit'
import { drawGameText, loadImage } from './gameText'
import { useUserTextbox } from './userFrames'
import type { Region } from '@shared/game'
import { usePixelBox } from './usePixelBox'
import { textWidth } from '@shared/battleUi'

// Boîte de texte du combat dessinée comme sur la console, à partir des images de la ROM ; places et couleurs : romHud.
// layout : 0 = message, 1 = « Que doit faire ? » + menu, 2 = attaques + PP/type.
export interface GbaMenuItem {
  label: string
  disabled?: boolean
  onPick: () => void
}

interface Props {
  ui: BattleUi
  layout: 0 | 1 | 2
  lines: string[] // texte de la partie bleue (ou blanche en disposition 2 : rien)
  items?: GbaMenuItem[] // 4 cases au plus, en grille 2x2
  cursor?: number
  onHover?: (i: number) => void
  info?: { pp: number; maxPp: number; type: string } // disposition 2 : PP et type de l'attaque visée
  region?: Region // jeu du cadre choisi quand la boîte vient d'un autre jeu
}

// Colonne unie de chaque disposition, répétée quand la bande est plus large que la console (message, question, attaques).
const CUT_X = [120, 60, 120]
const CUT_Y = 24

// Image de w x h rallongée à cols x rows : la colonne cx et la rangée du milieu sont répétées, rien n'est étiré.
// step : largeur du morceau répété (8 avec un cadre choisi, pour garder le motif de ses bords).
function drawLonger(g: CanvasRenderingContext2D, img: HTMLImageElement, sy: number, w: number, h: number, cx: number, cols: number, rows: number, s: number, step: number): void {
  const spans = (cut: number, size: number, total: number): number[][] => {
    const out = [[0, 0, cut, cut], [cut, cut + total - size, size - cut, size - cut]] // début source, début écran, tailles
    if (step === 1) out.push([cut, cut, 1, total - size])
    else
      for (let at = 0; at < total - size; at += step) {
        const n = Math.min(step, total - size - at)
        out.push([cut, cut + at, n, n])
      }
    return out
  }
  for (const [y, dy, sh, dh] of spans(CUT_Y, h, rows))
    for (const [x, dx, sw, dw] of spans(cx, w, cols)) if (dw > 0 && dh > 0) g.drawImage(img, x, sy + y, sw, sh, dx * s, dy * s, dw * s, dh * s)
}

export default function GbaTextbox({ ui, layout, lines, items, cursor = 0, onHover, info, region }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const pal = ui.textboxPalette ?? []
  const key = JSON.stringify([layout, lines, items?.map((i) => [i.label, i.disabled]), cursor, info])
  const hud = romHud(ui.game).textbox
  const { width: W, height: H } = hud
  const textbox = useUserTextbox(ui.textbox, ui.menu, region)
  const narrow = hud.narrow ? (ui.fontNarrow ?? null) : null
  // pixels tous égaux : agrandissement entier, et cadre rallongé dans ses parties unies pour remplir la bande
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const box = usePixelBox(slot, (r, dpr) => {
      const f = fillFit(r.width, r.height, dpr, W, H, window.innerWidth)
      // centré, calé en bas : ce qui dépasse va dans les marges et sur le bas du décor
      const x = (r.width - (f.cols * f.k) / dpr) / 2
      const y = r.height - (f.rows * f.k) / dpr
      return { k: f.k, x: x + snapTo(r.left + x, dpr), y: y + snapTo(r.top + y, dpr) }
    }, `${W}x${H}`)
  const S = box?.k ?? 0
  const { cols, rows } = box ? fillFit(box.width, box.height, box.dpr, W, H, window.innerWidth) : { cols: W, rows: H }
  const ex = cols - W
  const oy = Math.floor((rows - H) / 2) // textes gardés au milieu de la hauteur
  const mid = Math.floor(ex / 2)
  const base: MenuGrid | null = layout === 0 ? null : layout === 1 ? hud.actions : hud.moves
  const grid: MenuGrid | null = base && { x: base.x + (layout === 1 ? ex : 0), y: base.y + oy, dx: base.dx + (layout === 2 ? mid : 0), dy: base.dy }

  useEffect(() => {
    let alive = true
    if (!textbox || !S) return
    void loadImage(textbox).then((img) => {
      const ctx = ref.current?.getContext('2d')
      const font = ui.fontNormal
      if (!alive || !ctx) return
      ctx.imageSmoothingEnabled = false
      drawLonger(ctx, img, layout * H, W, H, CUT_X[layout], cols, rows, S, textbox !== ui.textbox && layout ? 8 : 1)
      if (!font) return
      const dark = hudInk(hud.ink, pal)
      if (layout !== 2) {
        const msg = hudInk(hud.message.ink, pal)
        const at = layout === 1 ? hud.prompt : hud.message
        lines.slice(0, 2).forEach((l, i) => drawGameText(ctx, font, l, at.x, at.y + oy + i * hud.message.lineH, msg[0], msg[1], S))
      }
      if (grid && items) {
        const g = grid
        // attaques : police étroite, sinon petite police un peu plus bas (fenêtres de 64 pixels : « LANCE-FLAMME » y tient)
        const itemFont = layout === 2 ? (narrow ?? ui.font ?? font) : font
        const dy = layout === 2 && !narrow && ui.font ? hud.moves.smallDy : 0
        items.slice(0, 4).forEach((it, i) => {
          const x = g.x + (i % 2) * g.dx
          const y = g.y + Math.floor(i / 2) * g.dy
          const c = it.disabled ? hudInk(hud.disabled, pal) : dark
          if (i === cursor) drawGameText(ctx, font, '▶', x - 8, y, dark[0], dark[1], S)
          drawGameText(ctx, itemFont, it.label, x, y + dy, c[0], c[1], S)
        })
      }
      if (layout === 2 && info) {
        const write = (f: typeof font, t: string, x: number, y: number, c: Ink, squeeze = 1): number => drawGameText(ctx, f, t, x, y, c[0], c[1], S, squeeze)
        const pp = { ...hud.pp, x: hud.pp.x + ex, y: hud.pp.y + oy, numbersX: (hud.pp.numbersX ?? 0) + ex }
        const type = { ...hud.type, x: hud.type.x + ex, y: hud.type.y + oy }
        if (pp.ppColors) {
          const c = pp.ppColors[ppState(info.pp, info.maxPp)]
          write(narrow ?? ui.font ?? font, 'PP', pp.x, pp.y + (!narrow && ui.font ? hud.moves.smallDy : 0), c)
          const digit = textWidth(font, '0')
          const slash = pp.numbersX + digit * 2
          write(font, String(info.pp), slash - textWidth(font, String(info.pp)), pp.y, c)
          const after = write(font, '/', slash, pp.y, c)
          write(font, String(info.maxPp), after + digit * 2 - textWidth(font, String(info.maxPp)), pp.y, c)
        } else write(font, `PP   ${info.pp}/${info.maxPp}`, pp.x, pp.y, dark)
        const label = narrow ?? ui.font ?? font // type : petite police aussi
        const smallDy = !narrow && ui.font ? type.smallDy : 0
        if (!type.bigName) write(label, `TYPE/${info.type}`, type.x, type.y + smallDy, dark)
        else {
          const end = write(label, 'TYPE/', type.x, type.y + smallDy, dark)
          const room = type.x + type.width - end
          const name = narrow && textWidth(font, info.type) > room ? narrow : font
          write(name, info.type, end, type.y, dark, Math.min(1, room / textWidth(name, info.type)))
        }
      }
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ui, S, cols, rows, textbox])

  const g = grid
  return (
    <div ref={setSlot} className="relative h-full w-full">
      {box && (
      <div className="absolute" style={{ left: box.x, top: box.y, width: (cols * S) / box.dpr, height: (rows * S) / box.dpr }}>
      <canvas ref={ref} width={cols * S} height={rows * S} className="block h-full w-full" style={{ imageRendering: 'pixelated' }} />
      {g &&
        items?.slice(0, 4).map((it, i) => (
          <button
            key={i}
            type="button"
            tabIndex={-1}
            aria-label={it.label}
            disabled={it.disabled}
            className="absolute cursor-pointer bg-transparent"
            style={{
              left: `${((g.x - 8 + (i % 2) * g.dx) / cols) * 100}%`,
              top: `${((g.y + Math.floor(i / 2) * g.dy) / rows) * 100}%`,
              width: `${(g.dx / cols) * 100}%`,
              height: `${(g.dy / rows) * 100}%`
            }}
            onMouseEnter={() => onHover?.(i)}
            onClick={(e) => {
              e.currentTarget.blur()
              it.onPick()
            }}
          />
        ))}
      </div>
      )}
    </div>
  )
}
