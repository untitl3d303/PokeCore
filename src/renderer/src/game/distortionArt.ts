// Les dalles des murs, plafonds et étages hauts du Monde Distorsion : une case du sol du décor, recopiée et teintée,
// un liseré sur les bords et une flèche sur les points de saut.
import type Phaser from 'phaser'
import type { DwData, DwDir } from '@shared/distortion'

const TILE = 16
// teinte par surface : étage haut, mur ouest, mur est, plafond
const TINT = ['rgba(255,255,255,0.08)', 'rgba(40,60,160,0.28)', 'rgba(20,110,120,0.28)', 'rgba(110,30,130,0.30)']
const ARROW: Record<DwDir, [number, number][]> = {
  up: [[8, 3], [12, 9], [4, 9]],
  down: [[8, 13], [12, 7], [4, 7]],
  left: [[3, 8], [9, 4], [9, 12]],
  right: [[13, 8], [7, 4], [7, 12]]
}

type Cell = { x: number; y: number }

/** Une case de sol bien entourée, près de l'entrée : le motif des dalles. */
function sample(dw: DwData, collision: number[], width: number): Cell {
  const open = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < dw.floor.w && y < dw.floor.h && collision[y * width + x] === 0
  let best: Cell = dw.entry
  let score = Infinity
  for (let y = 1; y < dw.floor.h - 1; y++)
    for (let x = 1; x < dw.floor.w - 1; x++) {
      if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => open(x + dx, y + dy))) continue
      const d = Math.abs(x - dw.entry.x) + Math.abs(y - dw.entry.y)
      if (d < score) [best, score] = [{ x, y }, d]
    }
  return best
}

export function panelArt(scene: Phaser.Scene, dw: DwData, image: CanvasImageSource, collision: number[], width: number): { key: string; x: number; y: number }[] {
  const from = sample(dw, collision, width)
  const out: { key: string; x: number; y: number }[] = []
  const draw = (id: string, ox: number, oy: number, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): void => {
    const key = `dw-${id}`
    if (scene.textures.exists(key)) scene.textures.remove(key)
    const tex = scene.textures.createCanvas(key, w * TILE, h * TILE)
    if (!tex) return
    paint(tex.context)
    tex.refresh()
    out.push({ key, x: ox * TILE, y: oy * TILE })
  }
  dw.panels.forEach((p, n) => {
    const walk = new Set(p.walk)
    const water = new Set(p.water)
    draw(`p${n}`, p.x, p.y, p.w, p.h, (c) => {
      for (const i of walk) {
        const x = (i % width) - p.x
        const y = Math.floor(i / width) - p.y
        const [px, py] = [x * TILE, y * TILE]
        c.drawImage(image, from.x * TILE, from.y * TILE, TILE, TILE, px, py, TILE, TILE)
        c.fillStyle = water.has(i) ? 'rgba(60,140,255,0.7)' : TINT[p.kind]
        c.fillRect(px, py, TILE, TILE)
        c.fillStyle = 'rgba(30,10,40,0.85)'
        if (!walk.has(i - 1) || x === 0) c.fillRect(px, py, 1, TILE)
        if (!walk.has(i + 1) || x === p.w - 1) c.fillRect(px + TILE - 1, py, 1, TILE)
        if (!walk.has(i - width)) c.fillRect(px, py, TILE, 1)
        if (!walk.has(i + width)) c.fillRect(px, py + TILE - 2, TILE, 2)
      }
    })
  })
  // flèches des sauts : une petite image par case
  const marks = new Map<string, DwDir[]>()
  for (const j of dw.jumps) marks.set(`${j.x},${j.y}`, [...(marks.get(`${j.x},${j.y}`) ?? []), j.dir])
  for (const [cell, dirs] of marks) {
    const [x, y] = cell.split(',').map(Number)
    draw(`j${x}-${y}`, x, y, 1, 1, (c) => {
      for (const dir of dirs) {
        c.beginPath()
        ARROW[dir].forEach(([ax, ay], i) => (i ? c.lineTo(ax, ay) : c.moveTo(ax, ay)))
        c.closePath()
        c.fillStyle = 'rgba(255,240,160,0.9)'
        c.fill()
        c.strokeStyle = 'rgba(60,20,20,0.9)'
        c.stroke()
      }
    })
  }
  return out
}
