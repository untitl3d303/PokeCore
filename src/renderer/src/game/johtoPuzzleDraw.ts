// Dessin de l'écran du bas du puzzle (256 x 192) : plateau, cases marquées, dalles, curseur du clavier.
import type { PuzzleArt, PuzzleTile } from '@shared/johtoPuzzle'

export interface PuzzleImages { board: HTMLImageElement; tiles: HTMLImageElement[]; marks: HTMLImageElement[]; ghost: HTMLImageElement; quit: HTMLImageElement }

export interface PuzzleView {
  tiles: PuzzleTile[]
  held: { i: number; px: number; py: number; drop: { x: number; y: number } | null } | null // px, py : centre
  cursor: { x: number; y: number } | null
  turning: { i: number; k: number } | null // k de 0 à 1
  white: number // 0 à 1 : éclat de la réussite
}

export const CELL = 32
export const GRID_X = 32 // bord gauche de la grille 6 x 6
export const QUIT = { x: 208, y: 168, w: 48, h: 24 }

const image = (png: string): Promise<HTMLImageElement> =>
  new Promise((done, fail) => {
    const img = new Image()
    img.onload = () => done(img)
    img.onerror = () => fail(new Error('image illisible'))
    img.src = `data:image/png;base64,${png}`
  })

export async function loadImages(art: PuzzleArt): Promise<PuzzleImages> {
  const [board, ghost, quit] = await Promise.all([art.board, art.ghost, art.quit].map(image))
  return { board, ghost, quit, tiles: await Promise.all(art.tiles.map(image)), marks: await Promise.all(art.marks.map(image)) }
}

export function drawPuzzle(g: CanvasRenderingContext2D, img: PuzzleImages, art: PuzzleArt, v: PuzzleView): void {
  g.imageSmoothingEnabled = false
  g.clearRect(0, 0, 256, 192)
  g.drawImage(img.board, 0, 0)
  const at = (x: number, y: number): [number, number] => [GRID_X + x * CELL, y * CELL]
  if (v.held) {
    const { i, drop } = v.held
    const home = v.tiles[i]
    g.drawImage(img.marks[2], ...at(home.x, home.y))
    if (drop) g.drawImage(img.marks[drop.x === home.x && drop.y === home.y ? 1 : 0], ...at(drop.x, drop.y))
  }
  const tile = (i: number, cx: number, cy: number, turn: number, lit = false): void => {
    g.save()
    g.translate(cx, cy)
    g.rotate((turn * Math.PI) / 2)
    g.drawImage(img.tiles[i], -16, -16)
    if (lit && v.white) {
      g.globalAlpha = v.white
      g.filter = 'brightness(0) invert(1)'
      g.drawImage(img.tiles[i], -16, -16)
    }
    g.restore()
  }
  v.tiles.forEach((t, i) => {
    if (v.held?.i === i) return
    const [x, y] = at(t.x, t.y)
    tile(i, x + 16, y + 16, t.rot + (v.turning?.i === i ? v.turning.k : 0), true)
  })
  if (v.held) {
    const t = v.tiles[v.held.i]
    g.drawImage(img.ghost, v.held.px - 16, v.held.py - 16)
    tile(v.held.i, v.held.px - 2, v.held.py - 2, t.rot + (v.turning?.i === v.held.i ? v.turning.k : 0))
  }
  if (v.cursor) {
    g.strokeStyle = '#fff'
    g.lineWidth = 1
    g.strokeRect(...at(v.cursor.x, v.cursor.y), CELL, CELL)
    g.strokeStyle = '#c03028'
    g.strokeRect(GRID_X + v.cursor.x * CELL + 1.5, v.cursor.y * CELL + 1.5, CELL - 3, CELL - 3)
  }
  g.drawImage(img.quit, QUIT.x, QUIT.y)
  g.font = 'bold 10px monospace'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#fff'
  g.fillText(art.quitText, QUIT.x + QUIT.w / 2, QUIT.y + 12)
}
