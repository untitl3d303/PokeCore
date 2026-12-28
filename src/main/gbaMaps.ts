import { reflectMask } from './gbaReflect'
import type { ReflectMask } from '@shared/stepFxRules'
import { decompressLz77 } from '@shared/lz77'
import { tilesetAnimation } from './gbaTilesetAnim'
import { extractDoors, type DoorGfx } from './gbaDoors'
import type { DoorCell, DoorStep } from '@shared/doorAnim'
import { wallCodeOf } from '@shared/tileWalls'
import type { Direction, MapConnection, ObjectEvent, WarpEvent } from '@shared/maps'
import { commonBehavior, EM_ONLY, engineOfCode, profileOf, type Engine, type GameProfile } from '@shared/gameProfile'
import { tileFlagsOf } from './gbaTileFlags'


const BASE = 0x08000000
const MAX_RENDER_BLOCKS = 30000

const WATER_MIN = 0x10
const WATER_MAX = 0x15
// Eau surfable = drapeau 1 de la table d'attributs des comportements lue par MetatileBehavior_IsSurfable (0x8059D64, ROM FR) :
// 0x10-0x13, 0x15, 0x1A, 0x1B et les courants des Îles Écume 0x50-0x53. Sans les courants, le joueur « posait pied » dessus en surfant.
// 0x14 (gardé : pas de case passable avec ce comportement) reste compté comme avant.
const SOOTOPOLIS_WATER = 0x114 // MB_SOOTOPOLIS_DEEP_WATER d'Émeraude (EM_ONLY | 0x14) : surfable, on y plonge
const isWater = (b: number): boolean => b === SOOTOPOLIS_WATER || (b >= WATER_MIN && b <= WATER_MAX) || b === 0x1a || b === 0x1b || (b >= 0x50 && b <= 0x53)
const GRASS_BEHAVIOR = 0x02
// Corniches (comportements des cases) : 0x38 saut vers l'est, 0x39 ouest, 0x3A nord, 0x3B sud.
const DOOR_BEHAVIOR = 0x69
const LEDGE_FIRST = 0x38
const FEEDER_BEHAVIOR = EM_ONLY | 0x87 // MB_POKEBLOCK_FEEDER d'Émeraude (numéro commun)
const PC_BEHAVIOR = 0x83 // à vérifier sur la ROM (voir le test de diagnostic)
const CONN_DIRS: Record<number, Direction> = { 1: 'down', 2: 'up', 3: 'left', 4: 'right' }

export interface Reader {
  rom: Buffer
  u8: (o: number) => number
  u16: (o: number) => number
  u32: (o: number) => number
  isPtr: (v: number) => boolean
  off: (v: number) => number
}

// Moteur de la ROM lu dans l'en-tête (code de jeu en 0xAC) : Rouge Feu / Vert Feuille ou Émeraude.
export function engineOf(r: Reader): Engine {
  return engineOfCode(r.rom.toString('latin1', 0xac, 0xb0))
}

export function gameProfileOf(r: Reader): GameProfile {
  return profileOf(engineOf(r))
}

export function createReader(rom: Buffer): Reader {
  // octets lus un par un : plus rapide que readUInt32LE, appelé des millions de fois par les recherches dans la ROM
  return {
    rom,
    u8: (o) => (o >= 0 && o < rom.length ? rom[o] : 0),
    u16: (o) => (o >= 0 && o + 2 <= rom.length ? rom[o] | (rom[o + 1] << 8) : 0),
    u32: (o) => (o >= 0 && o + 4 <= rom.length ? (rom[o] | (rom[o + 1] << 8) | (rom[o + 2] << 16) | (rom[o + 3] << 24)) >>> 0 : 0),
    isPtr: (v) => v >= BASE && v < BASE + rom.length,
    off: (v) => v - BASE
  }
}

function validLayout(r: Reader, p: number): boolean {
  if (!r.isPtr(p)) return false
  const o = r.off(p)
  if (o + 0x18 > r.rom.length) return false
  const w = r.u32(o)
  const h = r.u32(o + 4)
  if (w < 1 || h < 1 || w > 500 || h > 500) return false
  return [8, 12, 16, 20].every((k) => r.isPtr(r.u32(o + k)))
}

function validHeader(r: Reader, o: number): boolean {
  const events = r.u32(o + 4)
  const scripts = r.u32(o + 8)
  const conn = r.u32(o + 12)

  return (
    validLayout(r, r.u32(o)) &&
    (events === 0 || r.isPtr(events)) &&
    (scripts === 0 || r.isPtr(scripts)) &&
    (conn === 0 || r.isPtr(conn))
  )
}

export interface MapTable {
  tableOffset: number
  groups: number[][]
}

export function findMapTable(r: Reader): MapTable | null {
  const headers = new Set<number>()
  for (let at = 0; at + 0x1c <= r.rom.length; at += 4) {
    if (validHeader(r, at)) headers.add(at)
  }
  const isHeaderPtr = (v: number): boolean => r.isPtr(v) && headers.has(r.off(v))

  let bestStart = 0
  let bestLen = 0
  let pos = 0
  while (pos + 4 <= r.rom.length) {
    let n = 0
    for (;;) {
      const v = r.u32(pos + n * 4)
      if (!r.isPtr(v) || !isHeaderPtr(r.u32(r.off(v)))) break
      n++
    }
    if (n > bestLen) {
      bestStart = pos
      bestLen = n
    }
    pos += n > 0 ? n * 4 : 4
  }
  if (bestLen < 20) return null

  const starts: number[] = []
  for (let i = 0; i < bestLen; i++) starts.push(r.off(r.u32(bestStart + i * 4)))
  const sorted = [...new Set(starts)].sort((a, b) => a - b)
  const groups = starts.map((start) => {
    const next = sorted.find((s) => s > start)
    const limit = next !== undefined ? next : start + 4 * 512
    const list: number[] = []
    for (let a = start; a < limit; a += 4) {
      const v = r.u32(a)
      if (!isHeaderPtr(v)) break
      list.push(r.off(v))
    }
    return list
  })
  return { tableOffset: bestStart, groups }
}

interface Tileset {
  off: number // offset de l'en-tête du tileset dans la ROM
  tiles: Uint8Array
  palettes: number[][]
  metatiles: number
  attrs: number
}

function readTileset(r: Reader, ptr: number): Tileset {
  const o = r.off(ptr)
  const compressed = r.u8(o) === 1
  const tilesOff = r.off(r.u32(o + 4))
  const tiles = compressed
    ? decompressLz77(r.rom, tilesOff)
    : r.rom.subarray(tilesOff, tilesOff + 0x4000)
  const palOff = r.off(r.u32(o + 8))
  const palettes: number[][] = []
  for (let p = 0; p < 16; p++) {
    const cols: number[] = []
    for (let c = 0; c < 16; c++) cols.push(r.u16(palOff + p * 32 + c * 2))
    palettes.push(cols)
  }
  let attrs = -1
  for (const at of [16, 20]) {
    const v = r.u32(o + at)
    if (r.isPtr(v) && (v & 1) === 0) attrs = r.off(v)
  }
  return { off: o, tiles, palettes, metatiles:r.off(r.u32(o + 12)), attrs }
}

const RGB = new Uint8Array(32768 * 3)
for (let c = 0; c < 32768; c++) {
  RGB[c * 3] = Math.round(((c & 31) * 255) / 31)
  RGB[c * 3 + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
  RGB[c * 3 + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
}

// Animation de décor d'une carte : bande d'images (une rangée de 16 pixels par phase, une colonne par case animée).
export interface MapAnimation {
  cells: { x: number; y: number }[]
  phases: number
  tickMs: number // durée d'une phase (en ms), calculée à partir des vraies copies de tuiles du jeu
  slot: number[] // pour chaque case, numéro de sa colonne dans la bande (cases du même bloc = même colonne)
  cols: number // colonnes de la bande (64 au plus)
  pixels: Buffer
  width: number
  height: number
}

export interface RenderedDoors {
  cells: DoorCell[]
  open: DoorStep[]
  close: DoorStep[]
  pixels: Buffer // RGBA : colonne de 16 px par porte, 3 rangées de 32 px (vues de la porte ouverte)
  width: number
  height: number
}

export interface RenderedMeta {
  ids: number[] // numéros de blocs (10 bits) rangés dans l'image, dans l'ordre
  coll: number[] // collision du bloc s'il est passable (0 libre, 2 eau, 3 herbe haute)
  beh: number[] // comportement du bloc (numéros du jeu, comme wildAttr)
  pixels: Buffer // RGBA, 16 px de haut par bloc : rangée 0 = décor, rangée 1 = couche « dessus »
  width: number
  height: number
}

export interface RenderedMap {
  meta: RenderedMeta | null
  anim: MapAnimation | null
  doors: RenderedDoors | null // portes animées sur les cases de passage
  top: Buffer | null // RGBA : décor par-dessus le joueur
  border: { pixels: Buffer; width: number; height: number; bw: number; bh: number } | null // RGBA : blocs affichés hors de la carte
  width: number
  height: number
  mapsec: number
  cave: number // octet « grotte » de l'en-tête (1 = carte sombre qui demande Flash)
  weather: number // octet 0x16 de l'en-tête : météo (shared/weather)
  bike: number // octet 0x18 de l'en-tête : vélo permis (lu par le code de la ROM FR en 0x8055D7C : gMapHeader + 24)
  flags19: number // octet 0x19 de l'en-tête : bit 1 = course permise (lu par 0x80BD634 : gMapHeader + 25 & 2)
  pixels: Buffer
  collision: number[]
  counters: number[] // cases « comptoir » (comportement 0x80) : on parle par-dessus au vendeur / à l'infirmière
  behaviors: number[] // comportement de chaque case (octet d'attributs du jeu)
  ledges: number[] // 0 = rien, 1 saut vers l'est, 2 ouest, 3 nord, 4 sud
  elevations: number[] // hauteur de chaque case (4 bits hauts du bloc de carte, 0-15)
  walls: number[] // bords à sens unique (comportements 0x30-0x37, voir shared/tileWalls) : 0 = aucun
  wildAttr: number[] // par case : comportement | type de rencontre << 9 (1 terre : herbe, sol de grotte ; 2 eau) | terrain << 12 (2 eau)
  blocked: number
  pcs: { x: number; y: number; id: number }[] // cases « ordinateur » (comportement PC)
  feeders: { x: number; y: number }[] // Émeraude : mangeoires à blocs du Parc Safari (comportement 0x87)
  warps: WarpEvent[]
  connections: MapConnection[]
  mapType: number // en-tête +0x17 (5 = sous l'eau)
  diveTo?: { group: number; index: number } // connexion « plongée » (type 5) de l'en-tête
  emergeTo?: { group: number; index: number } // connexion « remontée » (type 6)
  objects: ObjectEvent[]
  reflect?: ReflectMask // cases qui reflètent : pixels où le reflet se voit
}

export function renderMap(r: Reader, headerOffset: number, extraIds: number[] = [], layoutPtr?: number, palette7?: number[]): RenderedMap | null {
function s16(r: Reader, o: number): number {
  const v = r.u16(o)
  return v & 0x8000 ? v - 0x10000 : v
}

function readWarps(r: Reader, header: number): WarpEvent[] {
  const evPtr = r.u32(header + 4)
  if (!r.isPtr(evPtr)) return []
  const ev = r.off(evPtr)
  const count = r.u8(ev + 1)
  const listPtr = r.u32(ev + 8)
  if (count === 0 || !r.isPtr(listPtr)) return []
  const base = r.off(listPtr)
  const out: WarpEvent[] = []
  for (let i = 0; i < count; i++) {
    const o = base + i * 8
    out.push({
      x: s16(r, o),
      y: s16(r, o + 2),
      warpId: r.u8(o + 5),
      index: r.u8(o + 6),
      group: r.u8(o + 7)
    })
  }
  return out
}

function readConnections(r: Reader, header: number): MapConnection[] {
  const ptr = r.u32(header + 12)
  if (!r.isPtr(ptr)) return []
  const o = r.off(ptr)
  const count = r.u32(o)
  const listPtr = r.u32(o + 4)
  if (count < 1 || count > 16 || !r.isPtr(listPtr)) return []
  const base = r.off(listPtr)
  const out: MapConnection[] = []
  for (let i = 0; i < count; i++) {
    const c = base + i * 12
    const dir = CONN_DIRS[r.u8(c)]
    if (!dir) continue
    out.push({ dir, offset: r.u32(c + 4) | 0, group: r.u8(c + 8), index: r.u8(c + 9) })
  }
  return out
}

// Connexions de plongée (5) et de remontée (6) : même liste que les bords, autres types.
function readDiveLinks(r: Reader, header: number): { diveTo?: { group: number; index: number }; emergeTo?: { group: number; index: number } } {
  const ptr = r.u32(header + 12)
  if (!r.isPtr(ptr)) return {}
  const o = r.off(ptr)
  const count = r.u32(o)
  const listPtr = r.u32(o + 4)
  if (count < 1 || count > 16 || !r.isPtr(listPtr)) return {}
  const out: { diveTo?: { group: number; index: number }; emergeTo?: { group: number; index: number } } = {}
  for (let i = 0; i < count; i++) {
    const c = r.off(listPtr) + i * 12
    const t = r.u8(c)
    const dest = { group: r.u8(c + 8), index: r.u8(c + 9) }
    if (t === 5) out.diveTo = dest
    else if (t === 6) out.emergeTo = dest
  }
  return out
}

function readObjects(r: Reader, header: number): ObjectEvent[] {
  const evPtr = r.u32(header + 4)
  if (!r.isPtr(evPtr)) return []
  const ev = r.off(evPtr)
  const count = r.u8(ev)
  const listPtr = r.u32(ev + 4)
  if (count === 0 || !r.isPtr(listPtr)) return []
  const base = r.off(listPtr)
  const out: ObjectEvent[] = []
  for (let i = 0; i < count; i++) {
    const o = base + i * 24
    out.push({
      localId: r.u8(o),
      graphicsId: r.u8(o + 1),
      x: s16(r, o + 4),
      y: s16(r, o + 6),
      trainer: r.u16(o + 12) !== 0,
      reveal: r.u16(o + 12), // rocher : drapeau effacé quand il tombe dans un trou (GetBoulderRevealFlag, 0x805FD98 lit +12)
      sight: r.u16(o + 14),
      script: r.u32(o + 16),
      movement: r.u8(o + 9),
      elevation: r.u8(o + 8) & 15,
      range: r.u8(o + 10),
      flag: r.u16(o + 20)
    })
  }
  return out
}

  const prof = gameProfileOf(r)
  const PRIMARY_TILES = prof.primaryTiles
  const PRIMARY_METATILES = prof.primaryMetatiles
  const PRIMARY_PALETTES = prof.primaryPalettes
  // Émeraude : pas de champ « rencontre / terrain » dans les attributs ; le jeu lit une table d'indicateurs par comportement
  // (bit 0 rencontres, bit 1 eau surfable), retrouvée dans la ROM.
  const tileFlags = prof.engine === 'emerald' ? tileFlagsOf(r) : null
  const layout = r.off(layoutPtr ?? r.u32(headerOffset)) // layoutPtr : autre mise en page (setmaplayoutindex)
  const width = r.u32(layout)
  const height = r.u32(layout + 4)
  if (width * height > MAX_RENDER_BLOCKS) return null
  const mapOff = r.off(r.u32(layout + 12))
  const primary = readTileset(r, r.u32(layout + 16))
  const secondary = readTileset(r, r.u32(layout + 20))
  if (palette7) secondary.palettes[7] = palette7 // lumières de la Ligue (main/gbaLeagueLight)

  const pw = width * 16
  const ph = height * 16
  const pixels = Buffer.alloc(pw * ph * 3)

  // Image dans laquelle on dessine : la carte entière, ou plus bas la bande des cases animées.
  let outBuf = pixels
  let outW = pw
  const put = (x: number, y: number, color: number): void => {
    const c = (color & 0x7fff) * 3
    const i = (y * outW + x) * 3
    outBuf[i] = RGB[c]
    outBuf[i + 1] = RGB[c + 1]
    outBuf[i + 2] = RGB[c + 2]
  }

  const backdrop = primary.palettes[0][0]
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) put(x, y, backdrop)

  // Tuiles animées au-delà de celles du tileset (eau déchaînée d'Atalanopolis pendant le combat Groudon / Kyogre) : la console a
  // toujours la place en mémoire vidéo et l'animation les remplit ; ici on agrandit, avec leur première image.
  const roomForAnims = (tiles: Uint8Array, off: number, sec: boolean): Uint8Array => {
    const over = (tilesetAnimation(r, off, sec)?.anims ?? []).filter((a) => a.events.some((e) => a.tile * 32 + e.frame.length > tiles.length))
    if (over.length === 0) return tiles
    const full = new Uint8Array(Math.max(tiles.length, ...over.flatMap((a) => a.events.map((e) => a.tile * 32 + e.frame.length))))
    for (const a of over) full.set(a.events[0].frame, a.tile * 32)
    full.set(tiles)
    return full
  }
  const tilesNow = { p: roomForAnims(primary.tiles, primary.off, false), s: roomForAnims(secondary.tiles, secondary.off, true) }
  const drawTile = (entry: number, px: number, py: number): void => {
    const idx = entry & 0x3ff
    const hflip = (entry >> 10) & 1
    const vflip = (entry >> 11) & 1
    const palIndex = (entry >> 12) & 15
    const pal = palIndex < PRIMARY_PALETTES ? primary.palettes[palIndex] : secondary.palettes[palIndex]
    const usePrimary = idx < PRIMARY_TILES
    const src = usePrimary ? tilesNow.p : tilesNow.s
    const tile = usePrimary ? idx : idx - PRIMARY_TILES
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const sx = hflip ? 7 - x : x
        const sy = vflip ? 7 - y : y
        const byte = src[tile * 32 + sy * 4 + (sx >> 1)] ?? 0
        const ci = sx & 1 ? byte >> 4 : byte & 15
        if (ci === 0) continue
        put(px + x, py + y, pal[ci])
      }
    }
  }

  // Couche « dessus » : tuiles dessinées par-dessus le joueur (RGBA, transparent ailleurs).
  const top = Buffer.alloc(pw * ph * 4)
  let hasTop = false
  let topBuf = top
  let topW = pw
  const drawTop = (entry: number, px: number, py: number): void => {
    const idx = entry & 0x3ff
    const hflip = (entry >> 10) & 1
    const vflip = (entry >> 11) & 1
    const palIndex = (entry >> 12) & 15
    const pal = palIndex < PRIMARY_PALETTES ? primary.palettes[palIndex] : secondary.palettes[palIndex]
    const usePrimary = idx < PRIMARY_TILES
    const src = usePrimary ? tilesNow.p : tilesNow.s
    const tile = usePrimary ? idx : idx - PRIMARY_TILES
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const sx = hflip ? 7 - x : x
        const sy = vflip ? 7 - y : y
        const byte = src[tile * 32 + sy * 4 + (sx >> 1)] ?? 0
        const ci = sx & 1 ? byte >> 4 : byte & 15
        if (ci === 0) continue
        const c = (pal[ci] & 0x7fff) * 3
        const i = ((py + y) * topW + px + x) * 4
        topBuf[i] = RGB[c]
        topBuf[i + 1] = RGB[c + 1]
        topBuf[i + 2] = RGB[c + 2]
        topBuf[i + 3] = 255
        if (topBuf === top) hasTop = true
      }
    }
  }

  // Type de couche d'une case (bits 29-30 des attributs) : 0 normal (2e couche par-dessus le joueur),
  // 1 couvert (tout sous le joueur), 2 séparé (2e couche par-dessus le joueur).
  // Attributs bruts d'un bloc (u32 en Rouge Feu, u16 en Émeraude) ; -1 = tileset sans attributs.
  const attrOf = (id: number): number => {
    const usePrimary = id < PRIMARY_METATILES
    const ts = usePrimary ? primary : secondary
    if (ts.attrs < 0) return -1
    const k = usePrimary ? id : id - PRIMARY_METATILES
    return prof.attrBytes === 4 ? r.u32(ts.attrs + k * 4) : r.u16(ts.attrs + k * 2)
  }
  // Émeraude : type de couche = bits 12-15 (mêmes valeurs 0 normal, 1 couvert, 2 séparé).
  const layerTypeOf = (id: number): number => {
    const a = attrOf(id)
    if (a < 0) return 0
    return prof.attrBytes === 4 ? (a >>> 29) & 3 : (a >> 12) & 15
  }

  const drawMetatile = (id: number, bx: number, by: number): void => {
    const usePrimary = id < PRIMARY_METATILES
    const base =
      (usePrimary ? primary.metatiles : secondary.metatiles) +
      (usePrimary ? id : id - PRIMARY_METATILES) * 16
    for (let layer = 0; layer < 2; layer++) {
      for (let t = 0; t < 4; t++) {
        drawTile(r.u16(base + layer * 8 + t * 2), bx * 16 + (t & 1) * 8, by * 16 + (t >> 1) * 8)
      }
    }
    if ((outBuf === pixels || topBuf !== top) && layerTypeOf(id) !== 1) {
      for (let t = 0; t < 4; t++) {
        drawTop(r.u16(base + 8 + t * 2), bx * 16 + (t & 1) * 8, by * 16 + (t >> 1) * 8)
      }
    }
  }

  // Comportement en numéro commun (Rouge Feu) : voir shared/gameProfile.
  const behaviorOf = (id: number): number => {
    const a = attrOf(id)
    if (a < 0) return 0
    return commonBehavior(prof.engine, a)
  }
  const emFlags = (id: number): number => {
    const a = attrOf(id)
    return a < 0 || !tileFlags ? 0 : (tileFlags[a & 0xff] ?? 0)
  }

  // Type de rencontre d'une case (bits 24-26 des attributs FRLG) : 0 aucune, 1 terre (herbe ET sol de grotte), 2 eau.
  // C'est ce champ que le jeu teste pour déclencher une rencontre en marchant, pas le comportement « hautes herbes ».
  // Émeraude : MetatileBehavior_IsLandWildEncounter / IsWaterWildEncounter = indicateur « rencontres » sans / avec « surfable ».
  const encounterTypeOf = (id: number): number => {
    if (prof.engine === 'emerald') {
      const f = emFlags(id)
      return f & 1 ? (f & 2 ? 2 : 1) : 0
    }
    const a = attrOf(id)
    return a < 0 ? 0 : (a >>> 24) & 7
  }

  // Terrain d'une case (bits 9-13 des attributs FRLG, masques 0x834D340) : 2 = eau, seul terrain où la canne s'utilise depuis la rive.
  // Émeraude : la canne se lance vers une case surfable (indicateur bit 1).
  const terrainOf = (id: number): number => {
    if (prof.engine === 'emerald') return emFlags(id) & 2 ? 2 : 0
    const a = attrOf(id)
    return a < 0 ? 0 : (a >>> 9) & 0x1f
  }

  // Cases animées : on redessine leurs blocs de 16x16 pour chaque phase du cycle (une rangée de la bande par phase).
  const buildAnim = (): MapAnimation | null => {
    const pa = tilesetAnimation(r, primary.off, false)
    const sa = tilesetAnimation(r, secondary.off, true)
    const anims = [
      ...(pa?.anims ?? []).map((a) => ({ ...a, sec: false, cycle: pa!.cycle })),
      ...(sa?.anims ?? []).map((a) => ({ ...a, sec: true, cycle: sa!.cycle }))
    ]
    if (anims.length === 0) return null
    const animated = new Set<number>()
    for (const a of anims) for (let k = 0; k < a.count; k++) animated.add(a.sec ? PRIMARY_TILES + a.tile + k : a.tile + k)
    const usesAnim = new Map<number, boolean>()
    const metaUses = (id: number): boolean => {
      let v = usesAnim.get(id)
      if (v === undefined) {
        const base = (id < PRIMARY_METATILES ? primary.metatiles : secondary.metatiles) + (id < PRIMARY_METATILES ? id : id - PRIMARY_METATILES) * 16
        v = false
        for (let i = 0; i < 8; i++) if (animated.has(r.u16(base + i * 2) & 0x3ff)) v = true
        usesAnim.set(id, v)
      }
      return v
    }
    const cells: { x: number; y: number; id: number }[] = []
    for (let by = 0; by < height; by++) {
      for (let bx = 0; bx < width; bx++) {
        const id = r.u16(mapOff + (by * width + bx) * 2) & 0x3ff
        if (metaUses(id)) cells.push({ x: bx, y: by, id })
      }
    }
    if (cells.length === 0) return null
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
    // Seules comptent les animations dont les tuiles servent vraiment à un bloc de cette carte.
    const usedTiles = new Set<number>()
    for (const id of new Set(cells.map((c) => c.id))) {
      const base = (id < PRIMARY_METATILES ? primary.metatiles : secondary.metatiles) + (id < PRIMARY_METATILES ? id : id - PRIMARY_METATILES) * 16
      for (let i = 0; i < 8; i++) usedTiles.add(r.u16(base + i * 2) & 0x3ff)
    }
    const used = anims.filter((a) => {
      for (let k = 0; k < a.count; k++) if (usedTiles.has(a.sec ? PRIMARY_TILES + a.tile + k : a.tile + k)) return true
      return false
    })
    if (used.length === 0) return null
    // Chronologie : un pas = plus grand diviseur commun des moments de copie ; le cycle total est le plus petit
    // multiple commun des compteurs des deux tilesets, réduit à sa plus petite période.
    // Les animations ne changent pas exactement à la même image (décalages de 1 ou 2 images) : on arrondit les
    // moments au pas le plus court entre deux copies (écart d'au plus quelques images à 60 Hz, invisible).
    let step = Infinity
    let total = 1
    for (const a of used) {
      const ts = a.events.map((e) => e.t)
      for (let i = 0; i < ts.length; i++) step = Math.min(step, (i + 1 < ts.length ? ts[i + 1] : a.cycle + ts[0]) - ts[i])
      total = (total * a.cycle) / gcd(total, a.cycle)
    }
    if (!isFinite(step) || step < 1) step = 1
    const frameAt = (a: (typeof used)[number], f: number): Uint8Array => {
      const t = f % a.cycle
      let cur = a.events[a.events.length - 1]
      for (const e of a.events) if (Math.floor(e.t / step) * step <= t) cur = e
      return cur.frame
    }
    const nTicks = Math.min(Math.round(total / step), 4096)
    const keyAt = (k: number): string => used.map((a) => Buffer.from(frameAt(a, k * step)).toString('latin1')).join('|')
    const keys: string[] = []
    for (let k = 0; k < nTicks; k++) keys.push(keyAt(k))
    let phases = nTicks
    for (let p = 1; p < nTicks; p++) {
      if (nTicks % p === 0 && keys.every((v, k) => v === keys[(k + p) % nTicks])) {
        phases = p
        break
      }
    }
    // Les bandes très hautes ne passent pas en texture : on garde les 96 premiers pas au pire.
    phases = Math.min(phases, 96)
    const tickMs = (step * 1000) / 59.7275
    // Les cases sont rangées sur 64 colonnes au plus (les grandes cartes ont des milliers de cases animées).
    // Deux cases au même bloc sont identiques à chaque phase : la bande ne garde qu'une colonne par bloc différent.
    const slotOfId = new Map<number, number>()
    const slot = cells.map((c) => {
      let s = slotOfId.get(c.id)
      if (s === undefined) slotOfId.set(c.id, (s = slotOfId.size))
      return s
    })
    const slotIds = [...slotOfId.keys()]
    const cols = Math.min(slotIds.length, 64)
    const rows = Math.ceil(slotIds.length / cols)
    const sw = cols * 16
    const sh = phases * rows * 16
    const strip = Buffer.alloc(sw * sh * 3)
    const saved = { p: tilesNow.p, s: tilesNow.s }
    outBuf = strip
    outW = sw
    for (let i = 0; i < sw * sh; i++) put(i % sw, Math.floor(i / sw), backdrop)
    for (let p = 0; p < phases; p++) {
      const pp = Uint8Array.from(saved.p)
      const ss = Uint8Array.from(saved.s)
      for (const a of used) (a.sec ? ss : pp).set(frameAt(a, p * step), a.tile * 32)
      tilesNow.p = pp
      tilesNow.s = ss
      slotIds.forEach((id, i) => drawMetatile(id, i % cols, p * rows + Math.floor(i / cols)))
    }
    tilesNow.p = saved.p
    tilesNow.s = saved.s
    outBuf = pixels
    outW = pw
    return { cells: cells.map((c) => ({ x: c.x, y: c.y })), phases, cols, tickMs, slot, pixels: strip, width: sw, height: sh }
  }

  // Blocs que les scripts posent par setmetatile : une rangée de blocs (16 px de haut) pour le décor complet,
  // puis en dessous une rangée pour la couche « dessus ».
  const buildMeta = (): RenderedMeta | null => {
    if (extraIds.length === 0) return null
    const n = extraIds.length
    const w = n * 16
    const rgb = Buffer.alloc(w * 16 * 3)
    const topStrip = Buffer.alloc(w * 16 * 4)
    const saved = { b: outBuf, w: outW, tb: topBuf, tw: topW }
    outBuf = rgb
    outW = w
    topBuf = topStrip
    topW = w
    for (let i = 0; i < w * 16; i++) put(i % w, Math.floor(i / w), backdrop)
    extraIds.forEach((id, k) => drawMetatile(id, k, 0))
    outBuf = saved.b
    outW = saved.w
    topBuf = saved.tb
    topW = saved.tw
    const rgba = Buffer.alloc(w * 32 * 4)
    for (let i = 0; i < w * 16; i++) {
      rgba[i * 4] = rgb[i * 3]
      rgba[i * 4 + 1] = rgb[i * 3 + 1]
      rgba[i * 4 + 2] = rgb[i * 3 + 2]
      rgba[i * 4 + 3] = 255
    }
    topStrip.copy(rgba, w * 16 * 4)
    const coll = extraIds.map((id) => {
      const b = behaviorOf(id)
      return isWater(b) ? 2 : b === GRASS_BEHAVIOR ? 3 : 0
    })
    return { ids: extraIds, coll, beh: extraIds.map((id) => behaviorOf(id)), pixels: rgba, width: w, height: 32 }
  }

  // Blocs de bordure : ce que le jeu affiche hors de la carte (arbres, eau, noir des intérieurs). Mise en page + 8 = blocs,
  // + 0x18/0x19 = largeur/hauteur en Rouge Feu ; Émeraude : toujours 2×2. Bloc de la case (x, y) hors carte = (x mod l, y mod h).
  const buildBorder = (): { pixels: Buffer; width: number; height: number; bw: number; bh: number } | null => {
    let bw = 2
    let bh = 2
    if (prof.engine !== 'emerald') {
      bw = r.u8(layout + 0x18)
      bh = r.u8(layout + 0x19)
    }
    if (bw < 1 || bh < 1 || bw > 8 || bh > 8) return null
    const ptr = r.u32(layout + 8)
    if (ptr < 0x8000000 || ptr >= 0xa000000) return null
    const bOff = r.off(ptr)
    const w = bw * 16
    const h = bh * 16
    const rgb = Buffer.alloc(w * h * 3)
    const topStrip = Buffer.alloc(w * h * 4)
    const saved = { b: outBuf, w: outW, tb: topBuf, tw: topW }
    outBuf = rgb
    outW = w
    topBuf = topStrip
    topW = w
    for (let i = 0; i < w * h; i++) put(i % w, Math.floor(i / w), backdrop)
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) drawMetatile(r.u16(bOff + (y * bw + x) * 2) & 0x3ff, x, y)
    outBuf = saved.b
    outW = saved.w
    topBuf = saved.tb
    topW = saved.tw
    // une seule image opaque : rien ne passe sous la bordure (on ne peut pas y marcher)
    const rgba = Buffer.alloc(w * h * 4)
    for (let i = 0; i < w * h; i++) {
      const top = topStrip[i * 4 + 3] !== 0
      rgba[i * 4] = top ? topStrip[i * 4] : rgb[i * 3]
      rgba[i * 4 + 1] = top ? topStrip[i * 4 + 1] : rgb[i * 3 + 1]
      rgba[i * 4 + 2] = top ? topStrip[i * 4 + 2] : rgb[i * 3 + 2]
      rgba[i * 4 + 3] = 255
    }
    return { pixels: rgba, width: w, height: h, bw, bh }
  }

  // Portes animées : pour chaque case de passage dont le bloc est une porte de la table du jeu, 3 vues (RGBA) de la porte ouverte.
  const buildDoors = (warps: WarpEvent[]): RenderedDoors | null => {
    const data = extractDoors(r)
    if (!data) return null
    const cells: { x: number; y: number; g: DoorGfx }[] = []
    for (const w of warps) {
      if (w.x < 0 || w.y < 0 || w.x >= width || w.y >= height || cells.some((c) => c.x === w.x && c.y === w.y)) continue
      const id = r.u16(mapOff + (w.y * width + w.x) * 2) & 0x3ff
      if (behaviorOf(id) !== DOOR_BEHAVIOR) continue // seules les portes animées (comportement 0x69, vérifié : 195 cases) s'ouvrent
      const g = data.gfx.find((d) => d.metatile === id)
      if (g) cells.push({ x: w.x, y: w.y, g })
    }
    if (cells.length === 0) return null
    const sw = cells.length * 16
    const sh = 96
    const rgba = Buffer.alloc(sw * sh * 4)
    cells.forEach((c, k) => {
      for (let view = 0; view < 3; view++) {
        const per = c.g.size === 0 ? 4 : 8
        const base = view * per * 32
        // taille 0 : une case, rangée basse de la fenêtre de 32 px ; taille 1 : la case du dessus puis la case de la porte
        for (let t = 0; t < per; t++) {
          const cellRow = c.g.size === 0 ? 1 : t >> 2
          const tx = (t & 3) & 1
          const ty = (t & 3) >> 1
          const pal = c.g.pals[t] < PRIMARY_PALETTES ? primary.palettes[c.g.pals[t]] : secondary.palettes[c.g.pals[t]]
          for (let y = 0; y < 8; y++)
            for (let x = 0; x < 8; x++) {
              const byte = c.g.tiles[base + t * 32 + y * 4 + (x >> 1)] ?? 0
              const ci = x & 1 ? byte >> 4 : byte & 15
              const color = (ci === 0 ? backdrop : pal[ci]) & 0x7fff
              const px = k * 16 + tx * 8 + x
              const py = view * 32 + cellRow * 16 + ty * 8 + y
              const i = (py * sw + px) * 4
              rgba[i] = RGB[color * 3]
              rgba[i + 1] = RGB[color * 3 + 1]
              rgba[i + 2] = RGB[color * 3 + 2]
              rgba[i + 3] = 255
            }
        }
      }
    })
    return { cells: cells.map((c) => ({ x: c.x, y: c.y, size: c.g.size, sound: c.g.sound })), open: data.open, close: data.close, pixels: rgba, width: sw, height: sh }
  }

  const collision: number[] = []
  const ledges: number[] = []
  const elevations: number[] = []
  const walls: number[] = []
  const wildAttr: number[] = []
  const behaviors: number[] = []
  const counters: number[] = []
  const pcs: { x: number; y: number; id: number }[] = []
  const feeders: { x: number; y: number }[] = []
  let blocked = 0
  for (let by = 0; by < height; by++) {
    for (let bx = 0; bx < width; bx++) {
      const v = r.u16(mapOff + (by * width + bx) * 2)
      let c = (v >> 10) & 3 ? 1 : 0
      if (c === 0) {
        const b = behaviorOf(v & 0x3ff)
        if (isWater(b)) c = 2
        else if (b === GRASS_BEHAVIOR) c = 3
      }
      const beh = behaviorOf(v & 0x3ff)
      if (beh === PC_BEHAVIOR) pcs.push({ x: bx, y: by, id: v & 0x3ff })
      if (beh === FEEDER_BEHAVIOR) feeders.push({ x: bx, y: by })
      behaviors.push(beh)
      if (beh === 0x80) counters.push(by * width + bx)
      ledges.push(beh >= LEDGE_FIRST && beh < LEDGE_FIRST + 4 ? beh - LEDGE_FIRST + 1 : 0)
      collision.push(c)
      elevations.push(v >> 12)
      walls.push(wallCodeOf(beh))
      wildAttr.push(beh | (encounterTypeOf(v & 0x3ff) << 9) | (terrainOf(v & 0x3ff) << 12))
      if (c === 1 || c === 2) blocked++
      drawMetatile(v & 0x3ff, bx, by)
    }
  }
  const anim = buildAnim()
  const meta = buildMeta()
  const warps = readWarps(r, headerOffset)
  const doors = buildDoors(warps)
  return {
    meta,
    doors,
    border: buildBorder(),
    width,
    height,
    anim,
    top: hasTop ? top : null,
    mapsec: r.u8(headerOffset + 0x14),
    cave: r.u8(headerOffset + 0x15),
    weather: r.u8(headerOffset + 0x16),
    // Émeraude : octet 0x1A = vélo (bit 0), Corde Sortie (bit 1), course (bit 2) ; ramené au format Rouge Feu
    // (0x18 vélo, 0x19 : bit 0 Corde Sortie, bit 1 course).
    bike: prof.engine === 'emerald' ? r.u8(headerOffset + 0x1a) & 1 : r.u8(headerOffset + 0x18),
    flags19: prof.engine === 'emerald' ? (r.u8(headerOffset + 0x1a) >> 1) & 3 : r.u8(headerOffset + 0x19),
    pixels,
    collision,
    behaviors,
    counters,
    ledges,
    elevations,
    walls,
    wildAttr,
    reflect: reflectMask(r, { width, height, idAt: (i) => r.u16(mapOff + i * 2) & 0x3ff, behaviorOf }, {
      entries: (id) => (id < PRIMARY_METATILES ? primary.metatiles + id * 16 : secondary.metatiles + (id - PRIMARY_METATILES) * 16),
      layerType: layerTypeOf,
      tile: (t) => (t < PRIMARY_TILES ? tilesNow.p.subarray(t * 32, t * 32 + 32) : tilesNow.s.subarray((t - PRIMARY_TILES) * 32, (t - PRIMARY_TILES) * 32 + 32))
    }),
    blocked,
    pcs,
    feeders,
    warps,
    connections: readConnections(r, headerOffset),
    mapType: r.u8(headerOffset + 0x17),
    ...readDiveLinks(r, headerOffset),
    objects: readObjects(r, headerOffset)
  }
}
