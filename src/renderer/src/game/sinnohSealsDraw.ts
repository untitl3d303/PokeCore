// Dessin des fenêtres des sceaux sur un écran de console (256x192) : images de la ROM et police DS.
import { canvas as blank, textW, write } from '@shared/dsImg'
import type { FontData } from '@shared/battleUi'
import type { SealArt, SealMon } from '@shared/sinnohSeals'
import { loadImage } from './gameText'

export interface SealPics {
  edit: HTMLImageElement
  plain: HTMLImageElement
  capsule: HTMLImageElement
  seals: (HTMLImageElement | null)[]
  mons: Map<string, HTMLImageElement>
}

export async function loadSealPics(art: SealArt, team: SealMon[]): Promise<SealPics> {
  const [edit, plain, capsule, seals, mons] = await Promise.all([
    loadImage(art.edit),
    loadImage(art.plain),
    loadImage(art.capsule),
    Promise.all(art.seals.map((u) => (u ? loadImage(u) : null))),
    Promise.all(team.map(async (m) => [m.uid, await loadImage(m.icon)] as const))
  ])
  return { edit, plain, capsule, seals, mons: new Map(mons) }
}

export interface Spot {
  id: string
  x: number
  y: number
  w: number
  h: number
}

export type Pen = ReturnType<typeof sealPen>

export function sealPen(g: CanvasRenderingContext2D, font: FontData | null) {
  const tmp = document.createElement('canvas')
  /** Texte à la police DS ; `align` : 0 à gauche de x, 1 centré sur x, 2 finissant à x. */
  const text = (s: string, x: number, y: number, align = 0, ink = '#404040', shadow = '#b8b8b8'): void => {
    if (!font) {
      g.font = '10px monospace'
      g.textBaseline = 'top'
      g.fillStyle = ink
      g.textAlign = align === 1 ? 'center' : align === 2 ? 'right' : 'left'
      g.fillText(s, x, y + 3)
      return
    }
    const w = textW(font, s)
    const img = blank(w + 2, 16)
    write(img, font, s, 0, 0, { ink, shadow, paper: null })
    tmp.width = img.width
    tmp.height = img.height
    tmp.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0)
    g.drawImage(tmp, Math.round(x - (align === 1 ? w / 2 : align === 2 ? w : 0)), y)
  }
  const panel = (x: number, y: number, w: number, h: number, fill = '#f8f8f8', edge = '#386878'): void => {
    g.fillStyle = edge
    g.fillRect(x, y, w, h)
    g.fillStyle = fill
    g.fillRect(x + 2, y + 2, w - 4, h - 4)
  }
  const frame = (s: Spot, color = '#e83828'): void => {
    g.strokeStyle = color
    g.lineWidth = 2
    g.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2)
  }
  /** Flèche dessinée (la police de la console n'en a pas) ; (x, y) : son centre. */
  const arrow = (x: number, y: number, dir: -1 | 1): void => {
    g.fillStyle = '#404040'
    for (let i = 0; i < 6; i++) g.fillRect(x + dir * (3 - i), y - i, 1, 2 * i + 1)
  }
  return { g, text, panel, frame, arrow }
}
