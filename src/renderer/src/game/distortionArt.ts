// Monde Distorsion : ce que les images de la ROM ne couvrent pas. La dalle la plus courante de ces images
// bouche les cases foulées restées sans dessin (coin entre sol et mur, surface sans modèle), et une flèche sur les points de saut.
import type Phaser from 'phaser'
import type { DwData, DwDir } from '@shared/distortion'

const TILE = 16
const ROCK = '#a4626e'
const ARROW: Record<DwDir, [number, number][]> = {
  up: [[8, 3], [12, 9], [4, 9]],
  down: [[8, 13], [12, 7], [4, 7]],
  left: [[3, 8], [9, 4], [9, 12]],
  right: [[13, 8], [7, 4], [7, 12]]
}

type Draw = { key: string; x: number; y: number }
export type Placed = { image: CanvasImageSource; x: number; y: number }

/** Cases qu'on foule et que ni le décor ni les images de la ROM ne couvrent, et la dalle la plus courante de ceux-ci.
 *  `up` : pixels dont le décor d'une case est dessiné au-dessus d'elle. */
function bare(shown: Placed[], collision: number[], width: number, up: (i: number) => number): { cells: number[]; stone: HTMLCanvasElement | null } {
  const height = Math.floor(collision.length / width)
  const canvas = document.createElement('canvas')
  canvas.width = width * TILE
  canvas.height = height * TILE
  const c = canvas.getContext('2d', { willReadFrequently: true })
  if (!c) return { cells: [], stone: null }
  for (const s of shown) c.drawImage(s.image, s.x, s.y)
  const data = c.getImageData(0, 0, canvas.width, canvas.height).data
  const cells: number[] = []
  const seen = new Map<string, { n: number; x: number; y: number }>()
  for (let i = 0; i < width * height; i++) {
    if (collision[i] === 1) continue
    const at = ((Math.floor(i / width) * TILE + 8 - up(i)) * canvas.width + (i % width) * TILE + 8) * 4
    if (data[at + 3] < 128 || data[at] + data[at + 1] + data[at + 2] < 24) cells.push(i)
    else if (collision[i] === 0) {
      const [x, y] = [(i % width) * TILE, Math.max(0, Math.floor(i / width) * TILE - up(i))]
      let key = ''
      for (let p = 0; p < TILE; p += 5) for (let q = 0; q < TILE; q += 5) key += data[((y + p) * canvas.width + x + q) * 4] + ','
      const tile = seen.get(key)
      if (tile) tile.n++
      else seen.set(key, { n: 1, x, y })
    }
  }
  const best = [...seen.values()].sort((a, b) => b.n - a.n)[0]
  let stone: HTMLCanvasElement | null = null
  if (best) {
    stone = document.createElement('canvas')
    stone.width = stone.height = TILE
    stone.getContext('2d')?.drawImage(canvas, best.x, best.y, TILE, TILE, 0, 0, TILE, TILE)
  }
  canvas.width = canvas.height = 0
  return { cells, stone }
}

export function panelArt(scene: Phaser.Scene, dw: DwData, shown: Placed[], collision: number[], width: number): Draw[] {
  const out: Draw[] = []
  const draw = (id: string, ox: number, oy: number, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void, up = 0): void => {
    const key = `dw-${id}`
    if (scene.textures.exists(key)) scene.textures.remove(key)
    const tex = scene.textures.createCanvas(key, w * TILE, h * TILE)
    if (!tex) return
    paint(tex.context)
    tex.refresh()
    out.push({ key, x: ox * TILE, y: oy * TILE - up })
  }
  const lifted = (i: number): number => (i % width < dw.floor.w && Math.floor(i / width) < dw.floor.h ? dw.lift : 0)
  const { cells: found, stone } = bare(shown, collision, width, lifted)
  const missing = new Set(found)
  const slabs = (id: string, ox: number, oy: number, w: number, h: number, cells: number[], water: Set<number>, up = 0): void => {
    if (!cells.length) return
    const set = new Set(cells)
    draw(id, ox, oy, w, h, (c) => {
      for (const i of cells) {
        const x = (i % width) - ox
        const y = Math.floor(i / width) - oy
        const [px, py] = [x * TILE, y * TILE]
        if (stone) c.drawImage(stone, px, py)
        else {
          c.fillStyle = ROCK
          c.fillRect(px, py, TILE, TILE)
        }
        if (water.has(i)) {
          c.fillStyle = 'rgba(50,130,255,0.75)'
          c.fillRect(px, py, TILE, TILE)
        }
        c.fillStyle = '#1c34d8'
        if (x === 0 || (!set.has(i - 1) && collision[i - 1] === 1)) c.fillRect(px, py, 2, TILE)
        if (x === w - 1 || (!set.has(i + 1) && collision[i + 1] === 1)) c.fillRect(px + TILE - 2, py, 2, TILE)
        if (y === 0 || (!set.has(i - width) && collision[i - width] === 1)) c.fillRect(px, py, TILE, 2)
        if (y === h - 1 || (!set.has(i + width) && collision[i + width] === 1)) c.fillRect(px, py + TILE - 3, TILE, 3)
      }
    }, up)
  }
  slabs('floor', 0, 0, dw.floor.w, dw.floor.h, [...missing].filter((i) => i % width < dw.floor.w), new Set(), dw.lift)
  dw.panels.forEach((p, n) => slabs(`p${n}`, p.x, p.y, p.w, p.h, p.walk.filter((i) => missing.has(i)), new Set(p.water)))

  const small = (id: string, x: number, y: number, paint: (c: CanvasRenderingContext2D) => void): void =>
    draw(id, x, y, 1, 1, paint, lifted(y * width + x))
  const marks = new Map<string, DwDir[]>()
  for (const j of dw.jumps) marks.set(`${j.x},${j.y}`, [...(marks.get(`${j.x},${j.y}`) ?? []), j.dir])
  for (const [cell, dirs] of marks) {
    const [x, y] = cell.split(',').map(Number)
    small(`j${x}-${y}`, x, y, (c) => {
      for (const dir of dirs) {
        c.beginPath()
        ARROW[dir].forEach(([ax, ay], i) => (i ? c.lineTo(ax, ay) : c.moveTo(ax, ay)))
        c.closePath()
        c.fillStyle = 'rgba(255,240,160,0.95)'
        c.fill()
        c.strokeStyle = 'rgba(60,20,20,0.9)'
        c.stroke()
      }
    })
  }
  return out
}
