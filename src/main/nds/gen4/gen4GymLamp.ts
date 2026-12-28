// Arène d'Unionpolis : le faisceau de lampe (modèle, scintillement et tables de sa forme) et les cases où peut se
// trouver l'indice. Les tables sont retrouvées par leur forme dans les modules de code.
import { parseAnim, type UvShift } from '../../../shared/ds3d/anim'
import type { GymLamp, Vec } from '../../../shared/gymLamp'
import type { Cell } from '../../../shared/sinnohGym'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { unpacked, type NdsRom } from '../ndsRom'
import { EFFECTS, gymModel, modelNamed } from './gen4GymArt'

const ONE = 4096
const DIRS = 4
const LENGTHS = 6
const TABLE = DIRS * LENGTHS * 12

type Tables = Pick<GymLamp, 'turn' | 'scale' | 'offset'>

const table = (code: Buffer, at: number): Vec[][] =>
  Array.from({ length: DIRS }, (_, d) => Array.from({ length: LENGTHS }, (_, n) => [0, 4, 8].map((o) => code.readInt32LE(at + (d * LENGTHS + n) * 12 + o) / ONE) as Vec))

/** Tables de la forme du faisceau dans un module ; null si elles n'y sont pas. */
export function findLampTables(code: Buffer): Tables | null {
  // 24 tailles (profondeur toujours 1, largeur 1 au plus) suivies de 24 places en pixels entiers
  let at = -1
  for (let p = 0; p + 2 * TABLE <= code.length && at < 0; p += 4) {
    let ok = true
    for (let i = 0; i < DIRS * LENGTHS && ok; i++) {
      const q = p + i * 12
      const [x, y] = [code.readInt32LE(q), code.readInt32LE(q + 4)]
      ok = code.readInt32LE(q + 8) === ONE && x > 0 && x <= ONE && y > 0 && y <= 2 * ONE &&
        [0, 4, 8].every((o) => { const v = code.readInt32LE(q + TABLE + o); return v % ONE === 0 && Math.abs(v) <= 128 * ONE })
    }
    if (ok) at = p
  }
  if (at < 0) return null
  // quatre fiches de trois quarts de tour, la dernière donnée étant du remplissage
  for (let p = 0; p + DIRS * 8 <= code.length; p += 4) {
    const turn = Array.from({ length: DIRS }, (_, d) => [0, 2, 4].map((o) => code.readUInt16LE(p + d * 8 + o)) as Vec)
    if (turn.every((t, d) => t.every((v) => v % 90 === 0 && v <= 270) && t.some((v) => v) && !code.readUInt16LE(p + d * 8 + 6))) return { turn, scale: table(code, at), offset: table(code, at + TABLE) }
  }
  return null
}

const FOG = { rooms: [109, 119], badge: 91 } // sur 128, valeurs posées par le code de l'arène

const shapes = new WeakMap<NdsRom, Omit<GymLamp, 'fog'> | null>()

function lampShape(rom: NdsRom): Omit<GymLamp, 'fog'> | null {
  const file = modelNamed(rom, EFFECTS, 'gym_light1')
  const model = file < 0 ? null : gymModel(rom, EFFECTS, file)
  const part = model?.parts[0]
  const tex = part && model.textures[part.texture]
  if (!part || !tex) return null
  let tables: Tables | null = null
  for (let k = 0; k < overlayCount(rom) && !tables; k++) tables = findLampTables(readOverlay(rom, k))
  if (!tables) return null
  // scintillement : l'animation qui fait glisser la texture de ce matériau
  let shift: UvShift[] = [[1, 1, 0, 0]]
  for (const f of rom.narc(EFFECTS)) {
    const b = unpacked(f)
    if (b.toString('latin1', 0, 4) !== 'BTA0' || !b.includes(Buffer.from(part.material + '\0', 'latin1'))) continue
    const anim = parseAnim(b)
    if (anim?.kind === 'uv') shift = Array.from({ length: anim.frames }, (_, i) => anim.at(i).get(part.material) ?? [1, 1, 0, 0])
  }
  return { ...tables, pos: Array.from(part.pos), uv: Array.from(part.uv), tex: { w: tex.w, h: tex.h, rgba: Buffer.from(tex.rgba).toString('base64') }, shift }
}

/** Faisceau et noirceur d'une salle (0 ou 1) ; undefined si la ROM ne les donne pas. */
export function gymLamp(rom: NdsRom, room: number): GymLamp | undefined {
  let shape = shapes.get(rom)
  if (shape === undefined) shapes.set(rom, (shape = lampShape(rom)))
  return shape ? { ...shape, fog: [FOG.rooms[room], FOG.badge] } : undefined
}

const CLUES = [[15, 8], [27, 20]] // taille des tables de cases, une par salle, posées en (1, 3)

const clueCache = new WeakMap<NdsRom, Cell[][]>()

/** Cases où l'indice peut être posé (0 dans la table) : la table dont toutes les cases permises sont du sol. */
export function clueCells(rom: NdsRom, room: number, floor: (x: number, y: number) => boolean): Cell[] {
  let known = clueCache.get(rom)
  if (!known) clueCache.set(rom, (known = []))
  if (known[room]) return known[room]
  const [w, h] = CLUES[room]
  let best: Cell[] = []
  for (let k = 0; k < overlayCount(rom); k++) {
    const code = readOverlay(rom, k)
    for (let p = 0; p + w * h <= code.length; p++) {
      const cells: Cell[] = []
      let ok = true
      for (let i = 0; i < w * h && ok; i++) {
        const v = code[p + i]
        if (v === 1) continue
        const at: Cell = [(i % w) + 1, Math.floor(i / w) + 3]
        ok = v === 0 && floor(...at)
        cells.push(at)
      }
      if (ok && cells.length > best.length) best = cells
    }
  }
  return (known[room] = best)
}
