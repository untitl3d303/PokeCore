// Arbre Creux Blanc (ROM Blanc 2) : toutes les tables du donjon, dans le code du jeu, trouvées par leur forme.
// Salles, dresseurs, parts de chaque classe, places, niveaux, étages fixes du début et gains.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { readGen5Events } from './gen5Events'
import { readGen5Zones } from './gen5Zones'

export const [AREAS, FLOORS, ROOMS, PER_FLOOR, TEMPLATES, NONE_TYPE, TRAINERS, CLASSES] = [10, 5, 16, 32, 19, 19, 640, 30]
export const NOBODY = 660
const FOREST = 424 // Forêt Blanche : la sortie de l'arbre y mène
const WHITE = 22
const BLACK = 23
const VITAMINS = [45, 46, 47, 48, 49, 52]
const BERRIES = [169, 170, 171, 172, 173, 174, 50]
const WINGS = [565, 566, 567, 568, 569, 570, 50]

export interface TreePos { x: number; z: number }
export interface TreeTemplate { npcs: { npc: number; x: number; z: number }[]; kind: number }
export interface TreeNpc { move: number; type: number; direction: number; sight: number; w: number; h: number; script: number }
export interface TreeRoom { type: number; kind: number; open: number[] }
export interface TreeFixed { rooms: TreeRoom[]; trainers: number[]; specials: number[]; room: number; slot: number }
export interface TreeData {
  zones: number[] // par genre de salle : départ, arrivée, 2, 3, ordinaire, hall
  levels: number[][]
  sizes: number[][]
  floorCounts: number[]
  shares: number[][] // [secteur][classe]
  counts: number[][][] // [secteur][étage][salle type]
  templates: TreeTemplate[]
  npcs: TreeNpc[]
  looks: { obj: number; line: number; npc: number }[] // apparence -> sorte d'indice, voix
  trainers: { min: number; max: number; version: number; cls: number }[]
  entry: TreePos[][] // [genre][sens d'arrivée : haut, bas, gauche, droite]
  guards: TreePos[][] // [genre][côté : nord, sud, ouest, est]
  floorPos: TreePos
  arrivals: TreePos[]
  fixed: TreeFixed[] // les deux premiers secteurs, la première fois
  rewards: { items: number[]; weights: number[]; count: number }[]
  bosses: { trainer: number; value: number }[] // dresseur en haut de chaque secteur, et la valeur du lieu
}

const u16s = (b: Buffer, o: number, n: number): number[] => Array.from({ length: n }, (_, i) => b.readUInt16LE(o + i * 2))
const list = (n: number): number[] => Array.from({ length: n }, (_, i) => i)

function scan<T>(b: Buffer, size: number, step: number, test: (o: number) => T | null): T | null {
  for (let o = 0; o + size <= b.length; o += step) {
    const got = test(o)
    if (got !== null) return got
  }
  return null
}

const levelsAt = (b: Buffer): number[][] | null =>
  scan(b, AREAS * 4, 2, (o) => {
    const r = list(AREAS).map((i) => u16s(b, o + i * 4, 2))
    return r.every(([a, z], i) => a > 0 && z === a + 3 && z <= 100 && (!i || a === r[i - 1][1])) ? r : null
  })

const sizesAt = (b: Buffer): number[][] | null =>
  scan(b, AREAS * 8, 4, (o) => {
    const r = list(AREAS).map((i) => [b.readUInt32LE(o + i * 8), b.readUInt32LE(o + i * 8 + 4)])
    return r.every(([w, h]) => w === h && (w === 3 || w === 4)) && r.some(([w]) => w === 3) && r.some(([w]) => w === 4) ? r : null
  })

const looksAt = (b: Buffer): TreeData['looks'] | null =>
  scan(b, 30 * 8, 4, (o) => {
    const r = list(30).map((i) => ({ obj: b.readUInt32LE(o + i * 8), line: b[o + i * 8 + 4], npc: b[o + i * 8 + 5], pad: b.readUInt16LE(o + i * 8 + 6) }))
    const ok = r.every((e) => e.obj > 0 && e.obj < 600 && e.line < 8 && e.npc < 8 && !e.pad) && new Set(r.map((e) => e.obj)).size === 30
    return ok ? r.map(({ obj, line, npc }) => ({ obj, line, npc })) : null
  })

/** Parts des classes : deux tables de 10 × 30, la blanche (classes 0 à 11, 28, 29) puis la noire (12 à 27). */
const sharesAt = (b: Buffer): number[][] | null =>
  scan(b, AREAS * CLASSES * 2, 1, (o) => {
    const fits = (at: number, mine: (c: number) => boolean): boolean => {
      for (let a = 0; a < AREAS; a++) {
        let sum = 0
        for (let c = 0; c < CLASSES; c++) {
          const v = b[at + a * CLASSES + c]
          if (v > 3 || (v && !mine(c))) return false
          sum += v
        }
        if (sum < 6 || sum > PER_FLOOR) return false
      }
      return true
    }
    const white = (c: number): boolean => c < 12 || c >= 28
    return fits(o, white) && fits(o + AREAS * CLASSES, (c) => c >= 12 && c < 28) ? list(AREAS).map((a) => [...b.subarray(o + a * CLASSES, o + (a + 1) * CLASSES)]) : null
  })

/** Salles de chaque sorte par secteur et étage : la table blanche se sert des types 17 et 18, jamais 15 ni 16. */
const countsAt = (b: Buffer): number[][][] | null => {
  const STRIDE = FLOORS * 20
  return scan(b, AREAS * STRIDE, 1, (o) => {
    for (let a = 0; a < AREAS; a++) {
      let ended = false
      for (let f = 0; f < FLOORS; f++) {
        let sum = 0
        for (let t = 0; t < 20; t++) {
          const v = b[o + a * STRIDE + f * 20 + t]
          if (v > 4 || (v && (t === 15 || t === 16))) return null
          // le type 19 : salles sans personne
          sum += v
        }
        if ((!f && !sum) || (sum && ended) || sum > ROOMS) return null
        ended = !sum
      }
    }
    if (!b[o + 3 * STRIDE + 17]) return null
    return list(AREAS).map((a) => list(FLOORS).map((f) => [...b.subarray(o + a * STRIDE + f * 20, o + a * STRIDE + f * 20 + 20)]))
  })
}

const templatesAt = (b: Buffer): TreeTemplate[] | null =>
  scan(b, TEMPLATES * 56, 4, (o) => {
    const out: TreeTemplate[] = []
    for (let i = 0; i < TEMPLATES; i++) {
      const at = o + i * 56
      const [group, n, kind] = [b[at], b[at + 1], b.readUInt32LE(at + 4)]
      if (group > 2 || n < 1 || n > 4 || kind < 2 || kind > 4) return null
      const npcs = list(n).map((k) => ({ npc: b.readUInt16LE(at + 8 + k * 12), x: b.readInt32LE(at + 12 + k * 12), z: b.readInt32LE(at + 16 + k * 12) }))
      if (npcs.some((p) => p.npc > 20 || p.x < 1 || p.x > 15 || p.z < 1 || p.z > 15)) return null
      out.push({ npcs, kind })
    }
    return out
  })

const npcsAt = (b: Buffer): TreeNpc[] | null =>
  scan(b, 21 * 24, 4, (o) => {
    const out = list(21).map((i) => {
      const at = o + i * 24
      const [move, type, direction, sight] = u16s(b, at, 4)
      return { move, type, direction, sight, w: b.readInt32LE(at + 12), h: b.readInt32LE(at + 16), script: b.readUInt16LE(at + 20) }
    })
    return out.every((n) => [0x130, 0x138, 0x140, 0x148].includes(n.script) && n.direction < 4 && n.w >= 0 && n.w < 9 && n.h >= 0 && n.h < 9) ? out : null
  })

const trainersAt = (b: Buffer): TreeData['trainers'] | null =>
  scan(b, TRAINERS * 4, 2, (o) => {
    for (let i = 0; i < TRAINERS; i++) {
      const [min, max, version, cls] = [b[o + i * 4], b[o + i * 4 + 1], b[o + i * 4 + 2], b[o + i * 4 + 3]]
      if (min > max || max >= AREAS || (version && version !== WHITE && version !== BLACK) || cls >= CLASSES) return null
    }
    return list(TRAINERS).map((i) => ({ min: b[o + i * 4], max: b[o + i * 4 + 1], version: b[o + i * 4 + 2], cls: b[o + i * 4 + 3] }))
  })

/** Deux tables de 6 genres × 5 places : arrivées (entrée par le bas en haut de l'écran) et barrières. */
function placesAt(b: Buffer, guards: boolean): TreePos[][] | null {
  return scan(b, 6 * 5 * 12, 4, (o) => {
    const cell = (k: number, d: number): number[] => [0, 4, 8].map((p) => b.readInt32LE(o + (k * 5 + d) * 12 + p))
    for (let k = 0; k < 6; k++)
      for (let d = 0; d < 5; d++) {
        const [x, y, z] = cell(k, d)
        if (y || x < 0 || x > 15 || z < 0 || z > 15 || ((k === 5 || d === 4) && (x || z))) return null
      }
    const [north, south] = [cell(0, 0)[2], cell(0, 1)[2]]
    if (!north || !south || (guards ? north >= south : north <= south) || String(cell(0, 0)) !== String(cell(2, 0)) || String(cell(0, 2)) !== String(cell(4, 2))) return null
    return list(5).map((k) => list(4).map((d) => ({ x: cell(k, d)[0], z: cell(k, d)[2] })))
  })
}

/** Cases d'arrivée : départ d'étage (deux fois, une par version), puis les deux portes du hall. */
const arrivalsAt = (b: Buffer): { floorPos: TreePos; arrivals: TreePos[] } | null =>
  scan(b, 48, 4, (o) => {
    const v = list(12).map((i) => b.readInt32LE(o + i * 4))
    const pos = (i: number): boolean => v[i * 3] > 0 && v[i * 3] < 16 && !v[i * 3 + 1] && v[i * 3 + 2] >= 0 && v[i * 3 + 2] < 16
    if (![0, 1, 2, 3].every(pos) || v[2] || v[5] || v[0] !== v[3] || !v[8] || v[8] !== v[11] || v[6] >= v[9]) return null
    return { floorPos: { x: v[3], z: v[5] }, arrivals: [{ x: v[6], z: v[8] }, { x: v[9], z: v[11] }] }
  })

/** Étages tout faits (16 salles de 24 octets) et, juste avant, huit listes de 32 dresseurs. */
function fixedAt(b: Buffer, templates: TreeTemplate[]): TreeFixed[] | null {
  const at: number[] = []
  for (let o = 512; o + ROOMS * 24 <= b.length; o += 4)
    if (list(ROOMS).every((i) => b[o + i * 24] <= NONE_TYPE && b[o + i * 24 + 1] <= 4 && b[o + i * 24 + 20] === i)) at.push(o)
  if (at.length < 4) return null
  const rooms = (o: number): TreeRoom[] => list(ROOMS).map((i) => ({ type: b[o + i * 24], kind: b[o + i * 24 + 1], open: list(4).map((k) => b.readUInt32LE(o + i * 24 + 4 + k * 4)) }))
  const lists = list(8).map((i) => u16s(b, at[0] - 512 + i * 64, PER_FLOOR))
  const count = (r: TreeRoom): number => (r.type === NONE_TYPE ? 0 : templates[r.type].npcs.length)
  const unique = [...new Map(at.map((o) => [String(b.subarray(o, o + ROOMS * 24)), rooms(o)])).values()]
  // Le premier secteur a le moins de dresseurs
  unique.sort((x, y) => x.reduce((s, r) => s + count(r), 0) - y.reduce((s, r) => s + count(r), 0))
  if (unique.length !== 2) return null
  const out: TreeFixed[] = []
  for (const [mode, floor] of unique.entries()) {
    const slots = floor.reduce((s, r) => s + count(r), 0)
    // liste des dresseurs : autant que de places, puis du remplissage ; celle des deux versions se reconnaît aux dresseurs à part (650+)
    const mine = lists.find((l) => l[slots - 1] !== 1 && l.slice(slots).every((v) => v === 1) && l.slice(0, slots).some((v) => v >= TRAINERS + 10))
    const special = mine?.slice(0, slots).find((v) => v >= TRAINERS + 10)
    const specials = lists.find((l) => l[0] === special && l.slice(1).every((v) => v === l[1]) && l[1] === special! + 1)
    if (!mine || !specials) return null
    // la cible (le dresseur à battre) : salle 2 au premier secteur, salle 9 au second (constantes du code)
    const room = mode ? 9 : 2
    const slot = floor.slice(0, room).reduce((s, r) => s + count(r), 0)
    out.push({ rooms: floor, trainers: mine, specials, room, slot })
  }
  return out
}

/** Gains : vitamines, ailes, baies, leurs poids sur 100, et le nombre donné par secteur. */
function rewardsAt(b: Buffer): TreeData['rewards'] | null {
  const items = (ids: number[]): number[] | null =>
    scan(b, ids.length * 2, 2, (o) => {
      const v = u16s(b, o, ids.length)
      return new Set(v).size === ids.length && v.every((x) => ids.includes(x)) ? v : null
    })
  const weights = (n: number): number[] | null =>
    scan(b, n * 2, 2, (o) => {
      const v = u16s(b, o, n)
      return v.every((x) => x >= 8 && x <= 20) && v.reduce((s, x) => s + x, 0) === 100 ? v : null
    })
  const counts = scan(b, AREAS, 1, (o) => {
    const v = [...b.subarray(o, o + AREAS)]
    return v.every((x) => x === 1 || x === 2) && v.join('') === '1112211221' ? v : null
  })
  const [vit, wing, berry, six, seven] = [items(VITAMINS), items(WINGS), items(BERRIES), weights(6), weights(7)]
  if (!vit || !wing || !berry || !six || !seven || !counts) return null
  return counts.map((count, a) => ({ count, ...(a < 5 ? { items: vit, weights: six } : { items: a < 9 ? wing : berry, weights: seven }) }))
}

/** Onze couples [dresseur, valeur], les dresseurs de deux en deux : la suite de la version blanche commence plus bas. */
function bossesAt(rom: NdsRom): TreeData['bosses'] | null {
  let best: TreeData['bosses'] | null = null
  const all = (n: number): number[] => Array.from({ length: n }, (_, k) => k)
  for (let i = 0; i < overlayCount(rom); i++) {
    const b = readOverlay(rom, i)
    for (let o = 0; o + 88 <= b.length; o += 4) {
      const first = b.readUInt32LE(o)
      if (first < 2 || first > 800) continue
      const trainer = (k: number): number => b.readUInt32LE(o + k * 8)
      const value = (k: number): number => b.readUInt32LE(o + k * 8 + 4)
      if (!all(9).every((k) => trainer(k) === first + k * 2 && value(k) >= 30 && value(k) <= 37)) continue
      if (!best || first < best[0].trainer) best = all(11).map((k) => ({ trainer: trainer(k), value: value(k) }))
    }
  }
  return best
}

/** Les six zones : arrivée en dernier, reliée à la Forêt Blanche. */
function zonesAt(rom: NdsRom, b: Buffer): number[] | null {
  const zones = readGen5Zones(rom)
  return scan(b, 12, 2, (o) => {
    const v = u16s(b, o, 6)
    const hall = zones[v[5]]
    if (!hall || new Set(v).size !== 6 || !v.every((z) => zones[z]?.parent === hall.id && zones[z].place === hall.place)) return null
    return readGen5Events(rom, hall).warps.some((w) => w.zone === FOREST) ? v : null
  })
}

function read(rom: NdsRom): TreeData | null {
  let code: Buffer | null = null
  for (let i = 0; i < overlayCount(rom) && !code; i++) {
    const b = readOverlay(rom, i)
    if (levelsAt(b) && sharesAt(b)) code = b
  }
  if (!code) return null
  const templates = templatesAt(code)
  const parts = {
    levels: levelsAt(code), sizes: sizesAt(code), looks: looksAt(code), shares: sharesAt(code), counts: countsAt(code), templates, npcs: npcsAt(code),
    trainers: trainersAt(code), entry: placesAt(code, false), guards: placesAt(code, true), zones: zonesAt(rom, code), rewards: rewardsAt(code),
    fixed: templates && fixedAt(code, templates), bosses: bossesAt(rom)
  }
  const arrivals = arrivalsAt(code)
  if (!arrivals || Object.values(parts).some((v) => !v)) {
    console.error('Arbre Creux : table absente', Object.entries(parts).filter(([, v]) => !v).map(([k]) => k), !arrivals)
    return null
  }
  const got = parts as { [K in keyof typeof parts]: NonNullable<(typeof parts)[K]> }
  // étages d'un secteur : ceux dont la table des salles n'est pas vide
  return { ...got, ...arrivals, floorCounts: got.counts.map((a) => a.filter((f) => f.some((n) => n)).length) }
}

const cache = new WeakMap<NdsRom, TreeData | null>()

export function readUnysTree(rom: NdsRom): TreeData | null {
  let got = cache.get(rom)
  if (got === undefined) cache.set(rom, (got = read(rom)))
  return got
}
