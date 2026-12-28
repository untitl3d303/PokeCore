// Plaques sonores de HeartGold, lues dans la ROM : les zones sont dans la section propre à HeartGold de chaque terrain
// (8 octets : bruit, portée, deux octets, x, z, x de fin, z de fin, dans le bloc de 32 cases). Les tables des bruits
// et des volumes sont cherchées par leur forme dans le code. Platine n'a pas ce procédé.
import { PLATE_OFF, type SoundPlate } from '../../../shared/dsSoundPlates'
import { isHgss } from '../hgss/hgssRom'
import { splitHgssLand } from '../hgss/hgssLand'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { openSdat } from '../sdat'
import { readMatrix, readZoneHeaders } from './gen4Maps'
import { SOUND_PATH } from './gen4Sound'
import { zoneBlocks } from './gen4Zone'

const LAND = 'a/0/6/5' // terrains d'origine : ceux présentés sous le nom de Platine ont perdu leurs plaques
const SOUNDS = 16
const RANGES = 3
const PLATE = 8
const BLOCK = 32

const names = new WeakMap<NdsRom, string[]>()
/** Noms des séquences de l'archive son (indice = numéro). */
export function sdatNames(rom: NdsRom): string[] {
  let n = names.get(rom)
  if (!n) names.set(rom, (n = openSdat(rom, SOUND_PATH).names.seq))
  return n
}

export interface PlateTables {
  sounds: number[] // numéro de séquence de chaque bruit
  volumes: number[][] // [bruit][portée]
  music: number[] // [portée]
}

/** 16 couples (bruitage, oui/non) : la table des bruits. */
function findSounds(b: Buffer, seqs: readonly string[]): number[] {
  const hits: number[] = []
  for (let at = 0; at + SOUNDS * 4 <= b.length; at += 2) {
    const found = new Set<number>()
    let low = 0
    for (let i = 0; i < SOUNDS; i++) {
      const id = b.readUInt16LE(at + i * 4)
      const name = seqs[id]
      if (b.readUInt16LE(at + i * 4 + 2) > 1 || !name?.startsWith('SEQ_SE_')) break
      if (name.includes('_N_')) low++
      found.add(id)
    }
    if (found.size === SOUNDS && low >= 8) hits.push(at)
  }
  return hits
}

/** 16 lignes de trois volumes croissants : la table des volumes. */
function findVolumes(b: Buffer): number[] {
  const hits: number[] = []
  for (let at = 0; at + SOUNDS * RANGES <= b.length; at++) {
    let i = 0
    while (i < SOUNDS && b[at + i * 3] >= 32 && b[at + i * 3] < b[at + i * 3 + 1] && b[at + i * 3 + 1] < b[at + i * 3 + 2] && b[at + i * 3 + 2] <= 127) i++
    if (i === SOUNDS) hits.push(at)
  }
  return hits
}

/** Les trois volumes de la musique (décroissants) rangés près de la table des volumes. */
function findMusic(b: Buffer, volumes: number): number[] | null {
  const near = Array.from({ length: 14 }, (_, d) => [volumes - d - RANGES, volumes + SOUNDS * RANGES + d]).flat()
  for (const at of near) {
    if (at < 0 || at + RANGES > b.length) continue
    const [a, c, d] = [b[at], b[at + 1], b[at + 2]]
    if (a <= 127 && a > c && c > d && d >= 16) return [a, c, d]
  }
  return null
}

export function findPlateTables(code: Buffer, seqs: readonly string[]): PlateTables | null {
  const s = findSounds(code, seqs)
  if (s.length !== 1) return null
  const v = findVolumes(code)
  if (v.length !== 1) return null
  const music = findMusic(code, v[0])
  if (!music) return null
  return {
    sounds: Array.from({ length: SOUNDS }, (_, i) => code.readUInt16LE(s[0] + i * 4)),
    volumes: Array.from({ length: SOUNDS }, (_, i) => Array.from(code.subarray(v[0] + i * RANGES, v[0] + (i + 1) * RANGES))),
    music
  }
}

const tables = new WeakMap<NdsRom, PlateTables | null>()
function plateTables(rom: NdsRom): PlateTables | null {
  let t = tables.get(rom)
  if (t !== undefined) return t
  const seqs = sdatNames(rom)
  t = null
  // le code du terrain est dans le module 1 : lui d'abord, puis les autres
  const count = overlayCount(rom)
  for (const id of [1, ...Array.from({ length: count }, (_, i) => i).filter((i) => i !== 1), -1]) {
    if (id >= count) continue
    t = findPlateTables(id < 0 ? readArm9(rom) : readOverlay(rom, id), seqs)
    if (t) break
  }
  if (!t) console.error('HeartGold : tables des plaques sonores introuvables')
  tables.set(rom, t)
  return t
}

/** Plaques d'un terrain (section propre à HeartGold), placées à partir du coin de son bloc. */
export function parsePlates(extra: Buffer, t: PlateTables, seqs: readonly string[], gym: boolean, dx: number, dy: number): SoundPlate[] {
  const out: SoundPlate[] = []
  for (let at = 0; at + PLATE <= extra.length; at += PLATE) {
    const [kind, range, , , x, z, x2, z2] = extra.subarray(at, at + PLATE)
    if (kind >= SOUNDS || range >= RANGES || x > x2 || z > z2 || x2 >= BLOCK || z2 >= BLOCK) continue
    const seq = t.sounds[kind]
    const name = seqs[seq]
    const off = name.endsWith('_TAKI') && gym ? PLATE_OFF.waterfall
      : name.endsWith('_DENGEKIBARIA') ? PLATE_OFF.barrier
      : name.endsWith('_IBIKI') ? PLATE_OFF.snoring
      : name.endsWith('_MOTER') ? PLATE_OFF.motor
      : undefined
    out.push({ x: dx + x, y: dy + z, x2: dx + x2, y2: dy + z2, seq, volume: t.volumes[kind][range], music: t.music[range], ...(off !== undefined && { off }) })
  }
  return out
}

/** Plaques sonores d'une zone, en cases de sa carte ; undefined : aucune (Platine, ou lecture impossible). */
export function soundPlates(rom: NdsRom, zoneId: number): SoundPlate[] | undefined {
  if (!isHgss(rom)) return undefined
  try {
    const zone = readZoneHeaders(rom)[zoneId]
    const blocks = zoneBlocks(readMatrix(rom, zone.matrix), zoneId)
    const lands = rom.narc(LAND)
    const extras = blocks.map((b) => (lands[b.land] ? splitHgssLand(lands[b.land]).extra : Buffer.alloc(0)))
    if (!extras.some((e) => e.length >= PLATE)) return undefined
    const t = plateTables(rom)
    if (!t) return undefined
    const x0 = Math.min(...blocks.map((b) => b.x))
    const z0 = Math.min(...blocks.map((b) => b.z))
    const gym = zone.name.includes('GYM')
    const out = blocks.flatMap((b, i) => parsePlates(extras[i], t, sdatNames(rom), gym, (b.x - x0) * BLOCK, (b.z - z0) * BLOCK))
    return out.length ? out : undefined
  } catch (e) {
    console.error('HeartGold, plaques sonores illisibles :', e) // la carte s'ouvre quand même
    return undefined
  }
}
