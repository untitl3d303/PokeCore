// HeartGold, créatures sauvages (effets 0 à 5) : herbe et grotte se couvrent de carrés noirs qui grandissent,
// l'eau monte en deux plans d'images. Le jour éclaire en blanc, la nuit en noir (l'eau : pareil).
import { end, flash, lin, quad, shot, type Film } from '../tasks'
import type { Scene, Shape } from '../types'
import { waves } from '../wild'

/** Ordres des 48 carrés de 32 x 32, lus dans la ROM. */
export interface HgWildTables {
  /** Sol : une moitié de l'ordre, l'autre carré est à l'opposé (47 - numéro). */
  land: { day: number[]; night: number[] }
  /** Grotte : deux suites qui avancent ensemble. */
  cave: { a: number[]; b: number[] }
}

const SIDE = 32
const GROW = 4
const PAIRS = 24

/** Un couple de carrés part à chaque image et grandit en quatre images depuis son centre. */
function* blocks(s: Scene, pairs: [number, number][], square: boolean): Film {
  const size = lin(0, SIDE, GROW)
  for (let f = 0; f < PAIRS + GROW; f++) {
    const paint: Shape[] = []
    for (let start = 0; start <= Math.min(f, PAIRS - 1); start++) {
      const w = size(f - start)
      const h = square ? w : SIDE
      for (const block of pairs[start]) {
        const x = (block % 8) * SIDE + SIDE / 2
        const y = Math.floor(block / 8) * SIDE + SIDE / 2
        if (w) paint.push({ t: 'rect', x: x - w / 2, y: y - h / 2, w, h })
      }
    }
    s.paint = paint
    yield shot(s)
  }
  yield* end(s, -16)
}

export function* land(s: Scene, night: boolean, tables: HgWildTables): Film {
  yield shot(s)
  yield* flash(s, night ? -16 : 16, 2)
  const order = tables.land[night ? 'night' : 'day']
  yield* blocks(s, order.map((b): [number, number] => [b, 47 - b]), false)
}

export function* cave(s: Scene, night: boolean, tables: HgWildTables): Film {
  yield shot(s)
  yield* flash(s, night ? -16 : 16, 2)
  const at = (b: number): number => (night ? 47 - b : b)
  yield* blocks(s, tables.cave.a.map((b, i): [number, number] => [at(b), at(tables.cave.b[i])]), true)
}

/** Balancement des bulles : 16 points, 15 degrés par image. */
const sway = (f: number): number => Math.floor(Math.sin((((f * 2730) & 0xffff) / 0x10000) * 2 * Math.PI) * 16)

export function* water(s: Scene, night: boolean): Film {
  yield shot(s)
  yield* flash(s, night ? -16 : 16, 2)
  yield shot(s)
  const rise = quad(0, 320, 0, 18)
  const bubbles = quad(0, 320, 8, 30)
  const WAVE_AT = 11
  for (let f = 0; f <= WAVE_AT + 18; f++) {
    // la carte ondule sous les bulles puis sous la vague
    s.shake = waves(f / 2, 10, 3)
    s.layers = [{ img: 'bubbles', x: sway(f), y: Math.floor(bubbles(f)) }]
    if (f >= WAVE_AT) s.layers.push({ img: 'wave', x: 0, y: Math.floor(rise(f - WAVE_AT)) })
    yield shot(s)
  }
  s.layers = []
  s.shake = null
  yield* end(s, -16)
}
