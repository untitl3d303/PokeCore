// Ce qui bouge dans le décor d'une zone d'Unys, calculé après le décor fixe, morceau par morceau, et gardé sur le
// disque par zone et par saison. Même forme de sortie que Sinnoh (vignettes et portes).
import { existsSync, readFileSync } from 'fs'
import type { DsMeshPart } from '../../../shared/ds3d/mdl0'
import type { UnysSeason } from '../../../shared/unysSeason'
import type { AnimCell, Recorder } from '../gen4/gen4AnimCells'
import { CELL_BYTES } from '../gen4/gen4AnimCells'
import { AnimPacker, decodeCells, encodeCells } from '../gen4/gen4AnimPack'
import type { SinnohMoving } from '../gen4/gen4Compose'
import type { DoorShot } from '../gen4/gen4Doors'
import type { PartAnim } from '../gen4/gen4TileAnim'
import type { NdsRom } from '../ndsRom'
import { gen5Motions } from './gen5Anim'
import { PIECE, planOf, savePiece, type UnysPlan } from './gen5Compose'
import { gen5Doors } from './gen5Doors'
import { Gen5Recorder, MAX_STATES } from './gen5Recorder'
import { drawGen5, instancesIn, type Gen5Motion } from './gen5Render'

/** À augmenter quand ce qui bouge change : les anciens fichiers ne sont plus relus. */
export const GEN5_MOVING_VERSION = 1

/** La planche des vignettes fait 64 de large : au plus 256 rangées, soit 4096 pixels. */
const MAX_FRAMES = 64 * 255

/** Pleine mer : au-delà de tant de morceaux qui bougent, moitié moins d'états (temps de calcul, planche). */
const WIDE = 8

interface Raw {
  cells: AnimCell[] // x, y en pixels depuis le coin du cadre
  doors: DoorShot[]
}

type Motions = ReturnType<typeof gen5Motions>

/** Une surface de ce morceau bouge-t-elle ? Sinon, rien à redessiner. */
const moves = (p: UnysPlan, of: Motions, x: number, z: number): boolean =>
  instancesIn(p.scene, { x: x * PIECE, y: z * PIECE, w: PIECE, h: PIECE }).some((i) => i.model.parts.some((part: DsMeshPart) => of(i, part)))

/** Vignettes d'un morceau. */
function pieceCells(p: UnysPlan, of: Motions, x: number, z: number, states: number): AnimCell[] {
  const r = { x: x * PIECE, y: z * PIECE, w: PIECE, h: PIECE }
  let rec: Gen5Recorder | undefined
  const motion: Gen5Motion = {
    // le rasteriseur ne fait qu'appeler `source`, `wants` et `add`
    start: (c) => void (c.rec = (rec = new Gen5Recorder(c.w, c.h, c.color, states)) as unknown as Recorder),
    anim: (i, part) => of(i, part) as unknown as PartAnim | undefined
  }
  const img = drawGen5(p.scene, r, motion)
  return rec!.cells(img.top)
}

/** La moitié des états (chacun tenu plus longtemps). */
function halved(c: AnimCell): AnimCell {
  const n = Math.ceil(c.steps.length / 2)
  const data = new Uint8Array(n * CELL_BYTES)
  for (let s = 0; s < n; s++) data.set(c.data.subarray(2 * s * CELL_BYTES, (2 * s + 1) * CELL_BYTES), s * CELL_BYTES)
  return { ...c, data, steps: Array.from({ length: n }, (_, s) => [s, c.steps[2 * s][1] + (c.steps[2 * s + 1]?.[1] ?? 0)] as [number, number]) }
}

/** Planche trop haute : les animations les plus longues perdent un état sur deux, jusqu'à tenir. */
function fit(cells: AnimCell[]): AnimCell[] {
  for (;;) {
    const seen = new Map<string, number>()
    for (const c of cells) seen.set(Buffer.from(c.data).toString('latin1'), c.steps.length)
    let total = 0
    for (const n of seen.values()) total += n
    const longest = Math.max(...cells.map((c) => c.steps.length))
    if (total <= MAX_FRAMES || longest <= 2) return cells
    cells = cells.map((c) => (c.steps.length === longest ? halved(c) : c))
  }
}

function packed({ cells, doors }: Raw): SinnohMoving {
  const packer = new AnimPacker()
  packer.add(cells, 0, 0)
  return { anim: packer.pack(), doors }
}

/** Calcule un morceau à la fois : la main est rendue entre deux, pour que le décor fixe passe devant. */
export function* composeGen5Moving(rom: NdsRom, cacheDir: string, zone: number, season: UnysSeason, events: readonly number[] = []): Generator<undefined, SinnohMoving> {
  // planOf crée aussi le dossier
  const p = planOf(rom, cacheDir, zone, season, events)
  const path = `${p.dir}/z${zone}-${season}${p.key.match(/-e[\d.]+$/)?.[0] ?? ''}-${GEN5_MOVING_VERSION}.move`
  if (existsSync(path)) {
    try {
      return packed(decodeCells(readFileSync(path)))
    } catch {
      // fichier abîmé : on recalcule
    }
  }
  const of = gen5Motions(p.scene)
  const pieces: { x: number; z: number }[] = [...p.ring]
  for (let z = p.z0; z <= p.z1; z++) for (let x = p.x0; x <= p.x1; x++) pieces.push({ x, z })
  const live = new Set(pieces.filter(({ x, z }) => moves(p, of, x, z)))
  const states = live.size > WIDE ? MAX_STATES / 2 : MAX_STATES
  const cells: AnimCell[] = []
  const doors: DoorShot[] = []
  for (const piece of pieces) {
    const { x, z } = piece
    const [dx, dy] = [(x - p.x0) * PIECE, (z - p.z0) * PIECE]
    if (live.has(piece)) for (const c of pieceCells(p, of, x, z, states)) cells.push({ ...c, x: c.x + dx, y: c.y + dy })
    // portes : cases et pixels comptés depuis le coin du cadre
    const [ox, oy] = [p.x0 * PIECE, p.z0 * PIECE]
    for (const d of gen5Doors(p.scene, { x: x * PIECE, y: z * PIECE, w: PIECE, h: PIECE }))
      doors.push({ ...d, tx: d.tx - ox / 16, tz: d.tz - oy / 16, x: d.x - ox, y: d.y - oy })
    yield
  }
  const raw: Raw = { cells: cells.length ? fit(cells) : cells, doors }
  savePiece(path, encodeCells(raw.cells, raw.doors))
  return packed(raw)
}

/** Tout d'un coup (tests, ou sans le fil). */
export function movingUnys(rom: NdsRom, cacheDir: string, zone: number, season: UnysSeason, events: readonly number[] = []): SinnohMoving {
  const it = composeGen5Moving(rom, cacheDir, zone, season, events)
  for (;;) {
    const step = it.next()
    if (step.done) return step.value
  }
}
