// Scènes du Monde Distorsion que la console joue avec son propre code : ombre de Giratina qui passe, gardiens des lacs
// qui montrent l'énigme, arrivée de Giratina, Hélio qui s'en va, Cynthia emportée par la dalle. Positions et listes de
// mouvements lues dans le module de la ROM, par leur forme.
import { DW_CYRUS, type DwShadow } from '../../../shared/distortion'
import { GEN4_CRY_ID, isGen4Distortion } from '../../../shared/gen4Songs'
import { ROM_BASE, type IrInstr, type ScriptIR } from '../../../shared/scriptIr'
import type { NdsRom } from '../ndsRom'
import { openSdat } from '../sdat'
import { readDistortion } from './gen4DistortionData'
import { shadowPicture } from './gen4DistortionArt'
import { distortionRides, type LiftRide } from './gen4DistortionRides'
import { distortionLayout, type Layout } from './gen4DistortionMap'
import { LIFT } from './gen4Heights'
import { readZoneHeaders, type ZoneHeader } from './gen4Maps'
import { movementBytes } from './gen4ScriptMoves'

const PLAYER = 255
const FPS = 30
const GIRATINA = 487
const GUARDS: Record<number, [localId: number, species: number]> = { 12: [131, 480], 13: [132, 482], 14: [133, 481] } // commande de case -> gardien
const CYRUS = 134
const CYNTHIA = 128
const NORTH = 0 // sens des actions de mouvement DS : nord, sud, ouest, est
const SOUTH = 1
const EAST = 3
const SLOW = 8 // marche à 1 point par tour
const WALK = 12 // marche ordinaire
const WAIT32 = 66
const WAIT8 = 63
// Arrivée de Giratina : 10 cases au-dessus, 1 point par tour puis un demi sur la dernière (durées supposées)
const ARRIVAL_HEIGHT = 160
const ARRIVAL_TURNS = 176

// ---- ombres ----
export interface Shadow { x: number; y: number; z: number; rot: number; sound: number; scale: number; delta: [number, number, number]; steps: number }

const ROTATIONS: [number, number, number][] = [[0, 0, 0], [0, 180, 0], [0, 90, 0], [0, 270, 0], [90, 0, 0]]
const SIZE = 36

/** Une fiche d'ombre à cet endroit ; null si ce n'en est pas une. */
function shadowAt(b: Buffer, o: number): Shadow | null {
  if (o + SIZE > b.length) return null
  const rot = b[o + 6]
  const sound = b[o + 7]
  const scale = b.readInt32LE(o + 8)
  if (rot > 4 || sound > 2 || (scale !== 1024 && scale !== 2048 && scale !== 4096)) return null
  if (b.readInt32LE(o + 12) !== scale || b.readInt32LE(o + 16) !== scale) return null
  const delta: [number, number, number] = [b.readInt32LE(o + 20), b.readInt32LE(o + 24), b.readInt32LE(o + 28)]
  if (delta.every((v) => !v) || delta.some((v) => v % 4096 || Math.abs(v) > 64 * 4096)) return null
  const steps = b.readInt32LE(o + 32)
  if (steps < 8 || steps > 256) return null
  return {
    x: b.readInt16LE(o), y: b.readInt16LE(o + 2), z: b.readInt16LE(o + 4), rot, sound, scale: scale / 4096,
    delta: delta.map((v) => v / 4096) as Shadow['delta'], steps
  }
}

const eventShadows = (l: Layout): Buffer[] => l.data.events.flatMap((e) => e.cmds.filter((c) => c.kind === 7).map((c) => c.args.subarray(0, SIZE)))

/** L'ombre lancée par les scripts : la seule fiche du module qu'aucune case n'emploie. */
export function scriptShadow(rom: NdsRom): Shadow | null {
  const d = readDistortion(rom)
  const used = [...d.maps.values()].flatMap((m) => m.events.flatMap((e) => e.cmds.filter((c) => c.kind === 7).map((c) => c.args.subarray(0, SIZE))))
  for (let o = 0; o + SIZE <= d.code.length; o += 4) {
    const s = shadowAt(d.code, o)
    if (s && !used.some((u) => u.equals(d.code.subarray(o, o + SIZE)))) return s
  }
  return null
}

/** Les ombres d'un étage, images comprises : d'abord celle des scripts, puis celles des cases dans leur ordre. */
export function distortionShadows(rom: NdsRom, l: Layout): DwShadow[] {
  const o = l.data.offset
  return [scriptShadow(rom), ...eventShadows(l).map((b) => shadowAt(b, 0))].map((s) => {
    const pic = s && shadowPicture(rom, ROTATIONS[s.rot], s.scale)
    if (!s || !pic) return { png: '', x0: 0, y0: 0, x1: 0, y1: 0, ms: 0, under: false }
    const spot = (n: number): [number, number] => {
      const x = s.x * 16 + (s.rot === 4 ? 8 : 0) + s.delta[0] * n
      const y = s.y * 16 + s.delta[1] * n
      const z = s.z * 16 + s.delta[2] * n
      return [Math.round(x - o.x * 16 + pic.ox), Math.round(z - o.z * 16 - LIFT * (y - l.floorY * 16) + pic.oy) - l.dw.lift]
    }
    const [x0, y0] = spot(0)
    const [x1, y1] = spot(s.steps)
    return { png: pic.png, x0, y0, x1, y1, ms: Math.round((s.steps * 1000) / FPS), under: s.y < l.floorY }
  })
}

// ---- listes de mouvements du module : {action, nombre} sur 16 bits, closes par {0xFE, 0} ----
type Moves = [number, number][]
export function moveLists(code: Buffer): Moves[] {
  const out: Moves[] = []
  for (let end = 0; end + 4 <= code.length; end += 4) {
    if (code.readUInt32LE(end) !== 0xfe) continue
    let at = end
    while (at >= 4) {
      const action = code.readUInt16LE(at - 4)
      const count = code.readUInt16LE(at - 2)
      if (action > 153 || !count || count > 64) break
      at -= 4
    }
    if (at < end) out.push(Array.from({ length: (end - at) / 4 }, (_, i): [number, number] => [code.readUInt16LE(at + i * 4), code.readUInt16LE(at + i * 4 + 2)]))
  }
  return out
}

/** Gardiens qui marchent en montrant l'énigme : listes qui commencent par une longue attente. */
export function tutoLists(code: Buffer): { slow?: Moves; walk: Moves[]; look: Moves[] } {
  const all = moveLists(code).filter((l) => l[0][0] === WAIT32 && l.length > 1)
  const second = (l: Moves): number => l[1][0]
  return {
    slow: all.find((l) => second(l) >= 4 && second(l) < 8),
    walk: all.filter((l) => second(l) === WALK + EAST && l[1][1] === 2), // le joueur au nord, puis au sud
    look: all.filter((l) => second(l) === WAIT8)
  }
}

/** Départ d'Hélio : trois listes selon sa colonne (2, 1 ou 0 pas à l'est puis le même trajet) ; celle du milieu. */
export function cyrusList(code: Buffer): Moves | null {
  const all = moveLists(code)
  const east = (l: Moves, n: number, last: Moves): boolean =>
    l.length === 2 && l[0][0] === WALK + EAST && l[0][1] === n && l[1][0] === WALK + NORTH && l[1][1] === last[0][1]
  const straight = all.filter((l) => l.length === 1 && l[0][0] === WALK + NORTH)
  return straight.map((c) => (all.some((l) => east(l, 2, c)) ? all.find((l) => east(l, 1, c)) : undefined)).find((l) => l) ?? null
}

// ---- Cynthia sur la dalle ----
const RIDERS: Record<string, { from: string; localId: number; value: number; pick: number }> = {
  D34R0102: { from: 'D34R0101', localId: 129, value: 2, pick: 0 }, // avancée 2 : montée sur la dalle du 1er étage
  D34R0109: { from: 'D34R0108', localId: 134, value: 7, pick: 1 } // énigme finie : sa fiche d'après le saut
}

/** Sa place à l'arrivée : la même par rapport au joueur que sur la dalle de départ. */
export function passengers(rom: NdsRom, header: ZoneHeader): { localId: number; value: number; gfx: number; x: number; y: number }[] {
  const r = RIDERS[header.name]
  if (!r || !isGen4Distortion(header.id)) return []
  const prev = readZoneHeaders(rom).find((h) => h.name === r.from)
  const l = prev && distortionLayout(rom, prev)
  if (!l) return []
  const fiches = l.data.objects.filter((o) => o.localId === r.localId)
  const o = fiches[Math.min(r.pick, fiches.length - 1)]
  const ride = distortionRides(rom, l).lifts.find((k) => k.zone === header.id && !k.up)
  if (!o || !ride) return []
  const at = l.cell({ ...o.at, y: l.floorY }, -1)
  return [{ localId: CYNTHIA, value: r.value, gfx: o.gfx, x: ride.tx + at.x - ride.x, y: ride.ty + at.y - ride.y }]
}

// ---- instructions des scènes ----
interface Store { reserve(): number }

export function distortionScenes(rom: NdsRom, l: Layout, ir: ScriptIR, scripts: Store) {
  const code = readDistortion(rom).code
  const moves = (list: Moves): number => {
    const at = scripts.reserve()
    ;(ir.moves ??= {})[String(at - ROM_BASE)] = movementBytes(list)
    return at
  }
  const se = (name: string): IrInstr[] => {
    const n = openSdat(rom, 'data/sound/pl_sound_data.sdat').names.seq.indexOf(name)
    return n < 0 ? [] : [['playse', n]]
  }
  const cry = (species: number): IrInstr => ['playse', GEN4_CRY_ID + species]
  const shadows = eventShadows(l)
  return {
    /** Une case fait passer l'ombre : le joueur attend qu'elle soit partie. */
    shadow(args: Buffer): IrInstr[] {
      const k = shadows.findIndex((b) => b.equals(args.subarray(0, SIZE)))
      const s = shadowAt(args, 0)
      if (k < 0 || !s) return []
      const noise = s.sound === 1 ? [cry(GIRATINA)] : s.sound === 2 ? se('SEQ_SE_DP_FW019') : []
      return [['lockall'], ...noise, ['dsdwshadow', k + 1, 1], ['releaseall']]
    },
    arrival(): IrInstr[] {
      const id = l.data.objects.find((o) => o.cond === 3)?.localId
      if (id === undefined) return []
      return [['lockall'], ['addobject', id], cry(GIRATINA), ['dsdwlift', id, ARRIVAL_HEIGHT, 0, ARRIVAL_TURNS], ['releaseall']]
    },
    /** Un gardien monte d'en dessous, montre le rocher et repart. `z` : la rangée du joueur dans le monde. */
    tuto(kind: number, z: number): IrInstr[] {
      const [id, species] = GUARDS[kind]
      const o = l.data.objects.find((k) => k.localId === id)
      if (!o) return []
      const below = l.floorY + 1 - o.at.y // cases à monter
      const rise = Math.round(below * 16 * LIFT)
      const turns = (below * 16) / 2
      const lists = tutoLists(code)
      const top = z === o.at.z - 1 ? 0 : 1 // Créhelf : le joueur est sur la rangée du nord
      let act: IrInstr[]
      if (kind === 14 && lists.walk.length >= 2 && lists.look.length >= 2)
        act = [['applymovement', id, moves(lists.walk[top])], ['applymovement', PLAYER, moves(lists.look[top])], ['waitmovement', 0]]
      else if (kind === 13 && lists.slow) act = [['applymovement', id, moves(lists.slow)], ['waitmovement', 0]]
      // Créfollet : deux cases au nord, flotte, trois cases au sud (valeurs supposées)
      else act = [['applymovement', id, moves([[SLOW + NORTH, 2], [WAIT32, 1], [WAIT8, 2], [SLOW + SOUTH, 3]])], ['waitmovement', 0]]
      return [['lockall'], ['addobject', id], ['dsdwhold', id], cry(species), ['dsdwlift', id, -rise, 0, turns], ...act, ['dsdwlift', id, 0, -rise, turns], ['removeobject', id], ['releaseall']]
    },
    /** En arrivant par la dalle au 4e sous-sol, Hélio s'en va. Première instruction : le drapeau qui l'a déjà fait. */
    cyrus(ride: LiftRide): IrInstr[] {
      const headers = readZoneHeaders(rom)
      if (ride.up || headers[ride.zone]?.name !== 'D34R0105' || ride.zone === l.data.zone) return []
      const list = cyrusList(code)
      if (!list) return []
      return [['setflag', DW_CYRUS], ['applymovement', CYRUS, moves(list)], ['waitmovement', 0], ['removeobject', CYRUS], ['dsdwhold', CYRUS], ['setflag', DW_CYRUS]]
    }
  }
}
