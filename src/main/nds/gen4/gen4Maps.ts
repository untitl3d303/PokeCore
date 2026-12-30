// Cartes de 4e génération : table des en-têtes de zone (dans le code principal), matrices et collisions.
// La table est retrouvée par sa forme : autant de fiches de 24 octets que de noms internes de zone,
// dont chaque numéro d'archive tombe dans l'archive correspondante.
import type { NdsRom } from '../ndsRom'
import { readHgssZones } from '../hgss/hgssMaps'
import { isHgss } from '../hgss/hgssRom'

export const ARCHIVES = {
  area: 'fielddata/areadata/area_data.narc',
  matrix: 'fielddata/mapmatrix/map_matrix.narc',
  scripts: 'fielddata/script/scr_seq.narc',
  events: 'fielddata/eventdata/zone_event.narc',
  wild: 'fielddata/encountdata/pl_enc_data.narc',
  land: 'fielddata/land_data/land_data.narc',
  text: 'msgdata/pl_msg.narc'
}
const ZONE_NAMES = 'fielddata/maptable/mapname.bin' // 16 octets par zone
const HEADER = 24
export const NO_WILD = 0xffff

export interface ZoneHeader {
  id: number
  name: string // nom interne, pas celui affiché
  area: number // textures et décors (area_data)
  matrix: number
  scripts: number
  initScripts: number // lancés à l'arrivée
  texts: number
  dayMusic: number
  nightMusic: number
  wild: number // NO_WILD = pas de rencontres
  events: number
  place: number
  label?: number // indice du nom de lieu affiché
  weather: number
  camera: number
  flags: number // type de carte (bits 0-6), fond de combat (bits 7-11), vélo, course...
  follow?: number // HeartGold : créature qui suit (0 jamais, 1 petites seulement, 2 toutes)
  radio?: boolean // HeartGold : la radio se capte ici
  calls?: { out: boolean; in: boolean; mom: number } // HeartGold : téléphone (appeler, être appelé, salut de Maman)
}

type Counts = Record<'area' | 'matrix' | 'scripts' | 'events' | 'wild' | 'text', number>

/** Positions possibles d'une table de `n` en-têtes valides dans le code. */
export function findHeaderTables(code: Buffer, n: number, c: Counts): number[] {
  const u16 = (o: number): number => code.readUInt16LE(o)
  const valid = (o: number): boolean =>
    code[o] < c.area &&
    u16(o + 2) < c.matrix &&
    u16(o + 4) < c.scripts &&
    u16(o + 6) < c.scripts &&
    u16(o + 8) < c.text &&
    (u16(o + 14) === NO_WILD || u16(o + 14) < c.wild) &&
    u16(o + 16) < c.events
  const hits: number[] = []
  for (let at = 0; n > 0 && at + n * HEADER <= code.length; at += 4) {
    let i = 0
    while (i < n && valid(at + i * HEADER)) i++
    if (i === n) hits.push(at)
  }
  return hits
}

// Lus une fois par ROM ouverte : la recherche de la table dans le code coûte 50 à 90 ms, et chaque carte la redemandait.
const headers = new WeakMap<NdsRom, ZoneHeader[]>()

export function readZoneHeaders(rom: NdsRom): ZoneHeader[] {
  let h = headers.get(rom)
  if (!h) headers.set(rom, (h = findZoneHeaders(rom)))
  return h
}

function findZoneHeaders(rom: NdsRom): ZoneHeader[] {
  if (isHgss(rom)) return readHgssZones(rom)
  const names = rom.file(ZONE_NAMES)
  const n = names.length / 16
  const h = rom.read(0x20, 0x10)
  const code = rom.read(h.readUInt32LE(0), h.readUInt32LE(12))
  const counts = Object.fromEntries(
    (['area', 'matrix', 'scripts', 'events', 'wild', 'text'] as const).map((k) => [k, rom.narc(ARCHIVES[k]).length])
  ) as Counts
  const hits = findHeaderTables(code, n, counts)
  if (hits.length !== 1) throw new Error(`table des zones : ${hits.length} candidates au lieu d'une`)
  return Array.from({ length: n }, (_, id) => {
    const o = hits[0] + id * HEADER
    const u16 = (k: number): number => code.readUInt16LE(o + k)
    return {
      id,
      name: names.toString('latin1', id * 16, id * 16 + 16).replace(/\0+$/, ''),
      area: code[o],
      matrix: u16(2),
      scripts: u16(4),
      initScripts: u16(6),
      texts: u16(8),
      dayMusic: u16(10),
      nightMusic: u16(12),
      wild: u16(14),
      events: u16(16),
      place: code[o + 18],
      label: code[o + 19], // fenêtre du nom de lieu à l’entrée (0 = aucune)
      weather: code[o + 20],
      camera: code[o + 21],
      flags: u16(22)
    }
  })
}

export interface MapMatrix {
  width: number // en blocs de 32 x 32 cases
  height: number
  prefix: string // préfixe des noms de modèles
  zones: number[] | null // zone de chaque bloc (absent : toute la matrice est à la zone qui l'ouvre)
  altitudes: number[] | null
  lands: number[] // terrain de chaque bloc (land_data) ; 0xFFFF = vide
  ground?: number // hauteur des cases sans plaque pour la couche haute (Monde Distorsion) ; absent : 0
}

export function parseMatrix(b: Buffer): MapMatrix {
  const width = b[0]
  const height = b[1]
  const size = width * height
  let o = 5 + b[4]
  const prefix = b.toString('latin1', 5, o)
  const u16s = (): number[] => {
    const out = Array.from({ length: size }, (_, i) => b.readUInt16LE(o + i * 2))
    o += size * 2
    return out
  }
  const zones = b[2] ? u16s() : null
  let altitudes: number[] | null = null
  if (b[3]) {
    altitudes = Array.from(b.subarray(o, o + size))
    o += size
  }
  return { width, height, prefix, zones, altitudes, lands: u16s() }
}

export const readMatrix = (rom: NdsRom, id: number): MapMatrix => parseMatrix(rom.narc(ARCHIVES.matrix)[id])

/** Les 32 x 32 cases d'un terrain : bit 15 = bloquée, octet bas = comportement (herbe, eau...). */
export function readTiles(rom: NdsRom, land: number): { blocked: boolean; kind: number }[] {
  const b = rom.narc(ARCHIVES.land)[land]
  if (!b || b.readUInt32LE(0) !== 2048) throw new Error(`terrain illisible : ${land}`)
  return Array.from({ length: 1024 }, (_, i) => {
    const v = b.readUInt16LE(16 + i * 2)
    return { blocked: (v & 0x8000) !== 0, kind: v & 0xff }
  })
}
