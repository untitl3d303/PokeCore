// Course d'un corps que le jeu n'a dessiné qu'en marche (tous les personnages sauf les héros) : ses propres images de
// marche, penchées comme le héros. On mesure de combien la tête du héros avance et descend dans chaque image de course,
// et on déplace d'autant la tête du skin ; le buste suit, les pieds ne bougent pas.
import { isDsRegion } from '../game'
import type { SkinRegion } from './skins'
import { pose, type Person } from './figs'

const RUN = 18
const FROM = [0, 3, 4, 1, 5, 6, 2, 7, 8] // image de marche qui sert à chaque image de course (9 à 17 : penché, foulée, foulée)

export interface Strip { width: number; height: number; frames: number; data: Uint8ClampedArray }

export function withRun(r: SkinRegion, heroId: number, hero: Person, body: Person, bodyId: number, sheet: Strip): Strip {
  // GBA : la course du héros n'est presque pas penchée, les autres gardent leur marche
  if (!isDsRegion(r) || sheet.frames !== 9 || hero.sheet.frames < RUN) return sheet
  const fw = sheet.width / 9, h = sheet.height, width = fw * RUN
  const out = new Uint8ClampedArray(width * h * 4)
  for (let y = 0; y < h; y++) out.set(sheet.data.subarray(y * sheet.width * 4, (y + 1) * sheet.width * 4), y * width * 4)
  const copy = (f: number, x: number, y: number, from: number, X: number, Y: number): void => {
    const s = (y * sheet.width + from * fw + x) * 4
    if (sheet.data[s + 3] && X >= 0 && X < fw && Y >= 0 && Y < h) out.set(sheet.data.subarray(s, s + 4), (Y * width + f * fw + X) * 4)
  }
  FROM.forEach((from, k) => {
    const f = 9 + k, goal = pose(r, heroId, hero, f), now = pose(r, bodyId, body, from), view = now.view
    const neck = body.oy + now.dy + (view === 2 ? body.stand.side : body.stand.chin) // dernière ligne de la tête
    let feet = 0, left = fw, right = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < fw; x++) if (sheet.data[(y * sheet.width + from * fw + x) * 4 + 3]) { feet = y; if (y <= neck) { left = Math.min(left, x); right = Math.max(right, x) } }
    // jamais hors du cadre : la tête reste entière
    const dx = Math.max(-left, Math.min(fw - 1 - right, goal.dx - now.dx)), dy = Math.max(-1, goal.dy - now.dy)
    const span = Math.max(1, feet - neck)
    // tête plus haute que dans la marche : la ligne du cou est répétée, sans trou
    for (let y = feet; y > neck + Math.min(0, dy); y--) {
      const src = Math.max(y, neck + 1), slide = Math.round((dx * (feet - y)) / span)
      for (let x = 0; x < fw; x++) copy(f, x, src, from, x + slide, y)
    }
    for (let y = 0; y <= neck; y++) for (let x = 0; x < fw; x++) copy(f, x, y, from, x + dx, y + dy)
    // le décalage peut laisser un trou d'un point ou un point seul : rebouché, effacé
    const at = (x: number, y: number): number => (y * width + f * fw + x) * 4
    const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < fw && y < h && out[at(x, y) + 3] > 0
    for (let y = 0; y < h; y++) for (let x = 0; x < fw; x++) {
      const near = [on(x, y - 1), on(x, y + 1), on(x - 1, y), on(x + 1, y)].filter(Boolean).length
      if (!on(x, y) && near === 4) out.copyWithin(at(x, y), at(x, y - 1), at(x, y - 1) + 4)
      else if (on(x, y) && !near && !on(x - 1, y - 1) && !on(x + 1, y - 1) && !on(x - 1, y + 1) && !on(x + 1, y + 1)) out.fill(0, at(x, y), at(x, y) + 4)
    }
  })
  return { width, height: h, frames: RUN, data: out }
}
