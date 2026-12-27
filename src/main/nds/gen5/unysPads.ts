// Plateaux de la 5e arène (zone 97) : debout sur l'un d'eux, avancer dans son sens fait glisser par-dessus le vide jusqu'à
// son jumeau. Dans le jeu, le code s'en charge sans script ; la table se retrouve dans les modules de code par sa forme.
// Le modèle qui porte la glissade se pose entre les deux plateaux d'une paire : la distance dit lequel des quatre.
import { parseBmd } from '../../../shared/ds3d/mdl0'
import type { CoordEvent } from '../../../shared/mapEvents'
import type { Dir } from '../../../shared/movement'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { unysVar } from '../../../shared/unysFlags'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import type { Gen5Instance } from './gen5Scene'
import { unysFrame } from './unysMap'

export const PAD_GYM = 97
const SLIDES = 25200 * 0x10000 // adresses à nous, après celles des montagnes russes
const MODELS = 'a/1/3/8' // un modèle par distance, dans les quatre premiers fichiers
const LENGTHS = [7, 4, 18, 14] // cases au-dessus du vide, selon le genre (dans le code, pas dans la table)
const DIRS: Dir[] = ['up', 'down', 'left', 'right']
const STEP = [[0, -1], [0, 1], [-1, 0], [1, 0]]
const PLAYER = 255
const FRAMES = 4 // images par case
const OFF_VAR = 0x40b7 // 1 : plateaux arrêtés

export interface Pad {
  kind: number // 0 à 3
  x: number // case de la matrice
  z: number
  dir: number // 0 haut, 1 bas, 2 gauche, 3 droite
}

export const padArrival = (p: Pad): { x: number; z: number } => ({ x: p.x + STEP[p.dir][0] * (LENGTHS[p.kind] + 2), z: p.z + STEP[p.dir][1] * (LENGTHS[p.kind] + 2) })

/** Suites de fiches de 8 octets {genre, x, z, sens, interrupteur} qui vont par paires : chacune mène à l'autre. */
export function findPads(b: Buffer): Pad[][] {
  const out: Pad[][] = []
  const at = (o: number): Pad | null =>
    o + 8 <= b.length && b.readUInt32LE(o) < 4 && b[o + 4] && b[o + 5] && b[o + 6] < 4 ? { kind: b.readUInt32LE(o), x: b[o + 4], z: b[o + 5], dir: b[o + 6] } : null
  const twins = (p: Pad, q: Pad): boolean => {
    const [a, c] = [padArrival(p), padArrival(q)]
    return a.x === q.x && a.z === q.z && c.x === p.x && c.z === p.z
  }
  for (let o = 0; o + 16 <= b.length; o += 4) {
    const pads: Pad[] = []
    for (;;) {
      const p = at(o + pads.length * 8)
      const q = p && at(o + pads.length * 8 + 8)
      if (!p || !q || !twins(p, q)) break
      pads.push(p, q)
    }
    if (pads.length >= 8) out.push(pads)
    o += pads.length * 8
  }
  return out
}

const cache = new WeakMap<NdsRom, Pad[]>()
export function readPads(rom: NdsRom): Pad[] {
  let got = cache.get(rom)
  if (got) return got
  const found = readGen5Modules(rom).overlays.flatMap(({ data }) => findPads(data))
  if (found.length !== 1) throw new Error(`plateaux de l'arène : ${found.length} tables au lieu d'une`)
  cache.set(rom, (got = found[0]))
  return got
}

export function unysPads(rom: NdsRom): { coords: CoordEvent[]; scripts: Record<string, IrInstr[]> } {
  const f = unysFrame(rom, PAD_GYM, 0)
  const [ox, oz] = [f.x0 * f.side, f.z0 * f.side]
  const coords: CoordEvent[] = []
  const scripts: Record<string, IrInstr[]> = {}
  readPads(rom).forEach((p, i) => {
    const to = padArrival(p)
    const key = SLIDES + i
    scripts[String(key)] = [['u_begin', PAD_GYM, ox, oz], ['lockall'], ['u_slide', PLAYER, to.x, to.z, (LENGTHS[p.kind] + 2) * FRAMES], ['releaseall'], ['u_finish'], ['end']]
    coords.push({ x: p.x - ox, y: p.z - oz, trigger: unysVar(OFF_VAR), value: 0, script: ROM_BASE + key, push: DIRS[p.dir] })
  })
  return { coords, scripts }
}

/** Les modèles des glissades, à poser dans le décor (repère de la matrice, une case = 16). */
export function unysPadProps(rom: NdsRom): Gen5Instance[] {
  const files = rom.narc(MODELS)
  const models = LENGTHS.map((_, k) => parseBmd(unpacked(files[k])))
  const pads = readPads(rom)
  return pads.flatMap((p, i) => {
    const model = models[p.kind]
    if (i % 2 || !model) return []
    const q = pads[i + 1]
    return [{ model, pos: [(p.x + q.x + 1) * 8, 0, (p.z + q.z + 1) * 8], prop: null }]
  })
}
