// Événements des zones de 5e génération : archive a/1/2/6, un fichier par `zone.events`.
// En-tête : u32 taille des fiches + 4, puis 4 nombres (u8) ; fiches des panneaux (20 octets), habitants (36),
// passages (20), déclencheurs (22) ; ensuite la table des scripts de carte, et des zéros jusqu'à un multiple de 4.
// Positions : x vers l'est, z vers le sud, y = hauteur. Une zone à rails donne une position sur un rail.
import type { NdsRom } from '../ndsRom'
import type { Gen5Zone } from './gen5Zones'

const EVENTS = 'a/1/2/6'
const SIZES = [20, 36, 20, 22] as const
const MAX_KIND = 4 // 1 = conditions, 2 = arrivée dans la zone, 3 = nouveau chargement, 4 = rechargement

export type Gen5MapScript =
  | { type: number; script: number }
  | { type: 1; conditions: { variable: number; value: number; script: number }[] }

export interface Gen5RailPos {
  rail: true
  component: number
  front: number
  side: number
}
export type Gen5GridPos = { rail: false; x: number; z: number; y: number }

export interface Gen5Sign {
  script: number
  condition: number
  direction: number
  pos: Gen5GridPos | Gen5RailPos // grille en cases
}

export interface Gen5Npc {
  id: number
  model: number
  movement: number
  type: number // genre d'événement (dresseur qui guette, objet...)
  flag: number // drapeau qui le cache, 0 = aucun
  script: number // 3000 + dresseur, ou 5000 + dresseur (second d'un duo)
  direction: number
  params: [number, number, number]
  area: { width: number; height: number } // zone de déplacement
  pos: Gen5GridPos | Gen5RailPos // x, z en cases ; y en virgule fixe (65536 = 1 case)
}

export interface Gen5Warp {
  zone: number // 65535 sur quelques passages
  warp: number // passage d'arrivée dans cette zone
  unk4: number
  transition: number
  // grille : x, y, z en unités du monde (16 par case) ; width, height en cases
  pos:
    | (Gen5GridPos & { width: number; height: number; unk: number })
    | (Gen5RailPos & { frontSpan: number; sideSpan: number; param: number })
}

export interface Gen5Trigger {
  script: number
  value: number // valeur de la variable qui l'active
  variable: number
  type: number
  // grille en cases
  pos: (Gen5GridPos & { width: number; height: number }) | (Gen5RailPos & { frontSpan: number; sideSpan: number })
  unk: number
}

export interface Gen5Events {
  signs: Gen5Sign[]
  npcs: Gen5Npc[]
  warps: Gen5Warp[]
  triggers: Gen5Trigger[]
  initScripts: Gen5MapScript[]
}

function walkMapScripts(b: Buffer, at: number): { scripts: Gen5MapScript[]; end: number } | null {
  const scripts: Gen5MapScript[] = []
  const tables: { from: number; into: { variable: number; value: number; script: number }[] }[] = []
  let p = at
  for (;;) {
    if (p < 0 || p + 2 > b.length) return null
    const type = b.readUInt16LE(p)
    if (type === 0) break
    if (type > MAX_KIND || p + 6 > b.length) return null
    if (type === 1) {
      const conditions: { variable: number; value: number; script: number }[] = []
      tables.push({ from: p + 6 + b.readInt32LE(p + 2), into: conditions })
      scripts.push({ type: 1, conditions })
    } else {
      const script = b.readUInt32LE(p + 2)
      if (script > 0xffff) return null
      scripts.push({ type, script })
    }
    p += 6
  }
  const entriesEnd = p + 2
  let end = entriesEnd
  for (const t of tables) {
    if (t.from < entriesEnd) return null
    for (let q = t.from; ; q += 6) {
      if (q + 2 > b.length) return null
      const variable = b.readUInt16LE(q)
      if (variable === 0) {
        end = Math.max(end, q + 2)
        break
      }
      if (q + 6 > b.length) return null
      t.into.push({ variable, value: b.readUInt16LE(q + 2), script: b.readUInt16LE(q + 4) })
    }
  }
  return { scripts, end }
}

/** Table de scripts de carte à partir de `at` ; null si ce n'en est pas une bien formée. */
export const parseMapScripts = (b: Buffer, at = 0): Gen5MapScript[] | null => walkMapScripts(b, at)?.scripts ?? null

/** Octet qui suit le dernier lu par la table ; null si elle est mal formée. */
export const mapScriptsEnd = (b: Buffer, at = 0): number | null => walkMapScripts(b, at)?.end ?? null

export function parseGen5Events(b: Buffer): Gen5Events {
  const out: Gen5Events = { signs: [], npcs: [], warps: [], triggers: [], initScripts: [] }
  if (b.length === 4 && b.readUInt32LE(0) === 0) return out // fichier vide
  const bad = (why: string): never => {
    throw new Error(`événements illisibles : ${why}`)
  }
  if (b.length < 8) bad(`${b.length} octets`)
  const counts = [b[4], b[5], b[6], b[7]]
  const entities = 8 + counts.reduce((sum, n, i) => sum + n * SIZES[i], 0)
  if (entities !== 4 + b.readUInt32LE(0) || entities > b.length) bad('tailles des fiches')

  let o = 8
  const u16 = (k: number): number => b.readUInt16LE(o + k)
  const s16 = (k: number): number => b.readInt16LE(o + k)
  const i32 = (k: number): number => b.readInt32LE(o + k)
  const isRail = (k: number): boolean => (u16(k) > 1 ? bad(`genre de position ${u16(k)}`) : u16(k) === 1)
  // Octets de la position que la forme lue n'emploie pas : toujours à zéro.
  const unused = (from: number, to: number): void => {
    if (b.subarray(o + from, o + to).some((v) => v !== 0)) bad('octets de position inutilisés')
  }
  const rail = (k: number): Gen5RailPos => ({ rail: true, component: u16(k), front: u16(k + 2), side: s16(k + 4) })

  for (let i = 0; i < counts[0]; i++, o += SIZES[0]) {
    const onRail = isRail(6)
    if (onRail) unused(14, 20)
    out.signs.push({
      script: u16(0),
      condition: u16(2),
      direction: u16(4),
      pos: onRail ? rail(8) : { rail: false, x: i32(8), z: i32(12), y: i32(16) }
    })
  }
  for (let i = 0; i < counts[1]; i++, o += SIZES[1]) {
    const onRail = isRail(24) // u32 : le mot haut doit être nul
    unused(26, 28)
    if (onRail) unused(34, 36)
    out.npcs.push({
      id: u16(0),
      model: u16(2),
      movement: u16(4),
      type: u16(6),
      flag: u16(8),
      script: u16(10),
      direction: u16(12),
      params: [u16(14), u16(16), u16(18)],
      area: { width: u16(20), height: u16(22) },
      pos: onRail ? rail(28) : { rail: false, x: u16(28), z: u16(30), y: i32(32) }
    })
  }
  for (let i = 0; i < counts[2]; i++, o += SIZES[2]) {
    const onRail = isRail(6)
    out.warps.push({
      zone: u16(0),
      warp: u16(2),
      unk4: b[o + 4],
      transition: b[o + 5],
      pos: onRail
        ? { ...rail(8), frontSpan: u16(14), sideSpan: u16(16), param: u16(18) }
        : { rail: false, x: u16(8), y: u16(10), z: u16(12), width: u16(14), height: u16(16), unk: u16(18) }
    })
  }
  for (let i = 0; i < counts[3]; i++, o += SIZES[3]) {
    const onRail = isRail(8)
    out.triggers.push({
      script: u16(0),
      value: u16(2),
      variable: u16(4),
      type: u16(6),
      pos: onRail
        ? { ...rail(10), frontSpan: u16(16), sideSpan: u16(18) }
        : { rail: false, x: u16(10), z: u16(12), width: u16(14), height: u16(16), y: s16(18) },
      unk: u16(20)
    })
  }

  const table = walkMapScripts(b, entities) ?? bad('table des scripts de carte')
  if (b.subarray(table.end).some((v) => v !== 0)) bad('octets après la table des scripts')
  out.initScripts = table.scripts
  return out
}

export function readGen5Events(rom: NdsRom, zone: Gen5Zone): Gen5Events {
  const file = rom.narc(EVENTS)[zone.events]
  if (!file) throw new Error(`zone ${zone.id} : pas de fichier d'événements ${zone.events}`)
  return parseGen5Events(file)
}
