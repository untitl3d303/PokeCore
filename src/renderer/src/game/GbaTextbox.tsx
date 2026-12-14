import { useEffect, useRef } from 'react'
import type { BattleUi } from '@shared/battleUi'
import { drawGameText, loadImage } from './gameText'

// Boîte de texte du combat dessinée comme sur la console (240x48), à partir des images de la ROM.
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
  info?: [string, string] // disposition 2 : « PP x/y » et « TYPE/... »
}

const S = 4
const W = 240
const H = 48
// Position (pixels console) de chaque case du menu, par disposition : [x, y] de la première case, écart en x et en y.
const GRID: Record<1 | 2, { x: number; y: number; dx: number; dy: number }> = {
  1: { x: 136, y: 8, dx: 60, dy: 16 },
  2: { x: 16, y: 8, dx: 72, dy: 16 }
}

export default function GbaTextbox({ ui, layout, lines, items, cursor = 0, onHover, info }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const pal = ui.textboxPalette ?? []
  const key = JSON.stringify([layout, lines, items?.map((i) => [i.label, i.disabled]), cursor, info])

  useEffect(() => {
    let alive = true
    if (!ui.textbox) return
    void loadImage(ui.textbox).then((img) => {
      const ctx = ref.current?.getContext('2d')
      const font = ui.fontNormal
      if (!alive || !ctx) return
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(img, 0, layout * H, W, H, 0, 0, W * S, H * S)
      if (!font) return
      // couleurs de la palette de la boîte : blanc ombré de violet sur le bleu, gris foncé ombré de clair sur le blanc
      const light: [string, string] = [pal[1] ?? '#f8f8f8', pal[6] ?? '#685870']
      const dark: [string, string] = [pal[24] ?? '#585050', pal[23] ?? '#d8d0d8']
      const msg = layout === 2 ? dark : light
      if (layout !== 2) lines.slice(0, 2).forEach((l, i) => drawGameText(ctx, font, l, 16, 8 + i * 16, msg[0], msg[1], S))
      if (layout !== 0 && items) {
        const g = GRID[layout]
        // attaques : petite police du jeu, 1 pixel plus bas (fenêtres de 64 pixels de large : « LANCE-FLAMME » y tient)
        const itemFont = layout === 2 ? (ui.font ?? font) : font
        const dy = layout === 2 && ui.font ? 1 : 0
        items.slice(0, 4).forEach((it, i) => {
          const x = g.x + (i % 2) * g.dx
          const y = g.y + Math.floor(i / 2) * g.dy
          const c = it.disabled ? [pal[23] ?? '#b0b0b0', pal[16 + 9] ?? '#e0e0e0'] : dark
          if (i === cursor) drawGameText(ctx, font, '▶', x - 8, y, dark[0], dark[1], S)
          drawGameText(ctx, itemFont, it.label, x, y + dy, c[0], c[1], S)
        })
      }
      if (layout === 2 && info) {
        drawGameText(ctx, font, info[0], 168, 8, dark[0], dark[1], S)
        drawGameText(ctx, ui.font ?? font, info[1], 168, 24 + (ui.font ? 1 : 0), dark[0], dark[1], S) // type : petite police aussi
      }
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ui])

  const g = layout === 0 ? null : GRID[layout]
  return (
    <div className="relative h-full w-full">
      <canvas ref={ref} width={W * S} height={H * S} className="block h-full w-full" style={{ imageRendering: 'pixelated' }} />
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
              left: `${((g.x - 8 + (i % 2) * g.dx) / W) * 100}%`,
              top: `${((g.y + Math.floor(i / 2) * g.dy) / H) * 100}%`,
              width: `${(g.dx / W) * 100}%`,
              height: `${(g.dy / H) * 100}%`
            }}
            onMouseEnter={() => onHover?.(i)}
            onClick={(e) => {
              e.currentTarget.blur()
              it.onPick()
            }}
          />
        ))}
    </div>
  )
}
