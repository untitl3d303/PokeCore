// Portes d'une carte : chaque porte dessinée est rattachée à la case de passage qu'elle ferme, et les vues de
// toutes les portes sont réunies en une bande (colonne = porte, rangée = vue) comme celles des autres régions.
import { TICK_MS, type DoorInfo, type DoorStep } from '../../../shared/doorAnim'
import { encodePngRgba } from '../../png'
import type { DoorShot } from './gen4Doors'

const TILE = 16

export function sinnohDoors(shots: DoorShot[] | undefined, warps: { x: number; y: number }[]): DoorInfo | undefined {
  const found: { d: DoorShot; x: number; y: number }[] = []
  for (const w of warps) {
    // la porte la plus proche de la case de passage, à une case près
    let best: DoorShot | undefined
    let dist = 3
    for (const d of shots ?? []) {
      const far = Math.abs(d.tx - w.x) + Math.abs(d.tz - w.y)
      if (Math.abs(d.tx - w.x) <= 1 && Math.abs(d.tz - w.y) <= 1 && far < dist) [best, dist] = [d, far]
    }
    if (best) found.push({ d: best, x: w.x, y: w.y })
  }
  if (!found.length) return undefined
  const w = Math.max(...found.map((f) => f.d.w))
  const h = Math.max(...found.map((f) => f.d.h))
  const views = Math.max(...found.map((f) => f.d.frames))
  const width = w * found.length
  const rgba = Buffer.alloc(width * h * views * 4)
  found.forEach(({ d }, i) => {
    for (let v = 0; v < d.frames; v++)
      for (let y = 0; y < d.h; y++) {
        const from = (v * d.h + y) * d.w * 4
        rgba.set(d.data.subarray(from, from + d.w * 4), ((v * h + y) * width + i * w) * 4)
      }
  })
  // les durées sont comptées en images à 60 par seconde, l'unité de la chronologie des portes
  const steps = (d: DoorShot, opening: boolean): DoorStep[] => {
    const list = Array.from({ length: d.frames }, (_, v) => ({ ticks: d.ticks * (1000 / 60 / TICK_MS), view: opening ? v : d.frames - 1 - v }))
    return opening ? list : [...list, { ticks: d.ticks, view: -1 }]
  }
  return {
    cells: found.map(({ d, x, y }) => ({ x, y, size: 1, sound: d.stairs ? 2 : d.sliding ? 1 : 0, ox: d.x - x * TILE, oy: d.y - y * TILE, open: steps(d, true), close: steps(d, false), ...(d.rise ? { rise: d.rise } : {}) })),
    open: [],
    close: [],
    frame: { w, h },
    pngBase64: encodePngRgba(width, h * views, rgba).toString('base64')
  }
}
