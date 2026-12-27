// Carte de Sinnoh : ce que la console ajoute au dessin. Cases qui ont un nom (table des blocs de la ROM, lieux
// cachés compris), descriptions, noms hors de la grande matrice (Mont Couronné), icônes des villes. Tout se
// retrouve par le nom des fichiers ou par la forme des tables dans le code.
import type { NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { archive, cellImage, palette, type Img } from './gen4UiGfx'
import { readGen4Text } from './gen4Text'
import { TEXT_ARCHIVE } from './gen4Names'
import { readMatrix, readZoneHeaders } from './gen4Maps'
import { sinnohMap } from './sinnohMap'
import { townMapGrid } from './gen4TownMap'

const NONE = 0xffff

export interface TownBlock {
  x: number
  z: number
  zone: number // 0 : lieu inconnu
  area: number // rang dans les textes de la carte, 0xffff : rien
  land: number
  hidden: boolean // n'a de nom qu'une fois découvert
  areaFlag: [type: number, flag: number] // 0 : toujours ; 1 : arrivée sur place ; 2 : drapeau de l'histoire
  landFlag: [type: number, flag: number]
}

/** Binaires du jeu : code principal puis modules chargés à la demande. */
function* code(rom: NdsRom): Generator<Buffer> {
  const h = rom.read(0x20, 0x10)
  yield rom.read(h.readUInt32LE(0), h.readUInt32LE(12))
  for (let i = 0; i < overlayCount(rom); i++) yield readOverlay(rom, i)
}

// Couples (x u16, z u16, zone u32) qui nomment les blocs sans zone sur la grande matrice.
function offMatrix(rom: NdsRom, blank: Set<string>, zones: number): Map<string, number> {
  for (const b of code(rom))
    for (let o = 0; o + 8 * blank.size <= b.length; o += 2) {
      const out = new Map<string, number>()
      for (let a = o; a + 8 <= b.length; a += 8) {
        const key = `${b.readUInt16LE(a)},${b.readUInt16LE(a + 2)}`
        const zone = b.readUInt32LE(a + 4)
        if (!blank.has(key) || out.has(key) || !zone || zone >= zones) break
        out.set(key, zone)
      }
      if (out.size === blank.size) return out
    }
  throw new Error('table des noms hors matrice introuvable')
}

const blocksCache = new WeakMap<NdsRom, TownBlock[]>()

export function townBlocks(rom: NdsRom): TownBlock[] {
  let out = blocksCache.get(rom)
  if (out) return out
  const b = rom.file('data/tmap_block.dat')
  const flags = rom.file('data/tmap_flags.dat')
  const n = b.readUInt32LE(0)
  if (b.length !== 4 + n * 24 || flags.length !== 4 + n * 4) throw new Error('table des blocs de la carte : taille inattendue')
  const m = readMatrix(rom, 0)
  out = []
  for (let i = 0; i < n; i++) {
    const u = (k: number): number => b.readUInt16LE(4 + i * 24 + k * 2)
    const f = (k: number): number => flags[4 + i * 4 + k]
    out.push({
      x: u(0),
      z: u(1),
      zone: m.zones?.[u(1) * m.width + u(0)] ?? 0,
      area: u(4),
      land: u(5),
      hidden: u(10) !== 0,
      areaFlag: [f(0), f(1)],
      landFlag: [f(2), f(3)]
    })
  }
  const blank = new Set(out.filter((c) => !c.zone).map((c) => `${c.x},${c.z}`))
  const named = offMatrix(rom, blank, readZoneHeaders(rom).length)
  for (const c of out) if (!c.zone) c.zone = named.get(`${c.x},${c.z}`) ?? 0
  blocksCache.set(rom, out)
  return out
}

/** Banque des textes de la carte : une chaîne par description, juste après les deux titres. */
export function townTexts(rom: NdsRom, blocks = townBlocks(rom)): string[] {
  const count = 1 + Math.max(...blocks.flatMap((c) => [c.area, c.land]).filter((v) => v !== NONE))
  const hit = rom
    .narc(TEXT_ARCHIVE)
    .map(readGen4Text)
    .find((t) => t.length === count && !t[0].includes('\n') && t[0].trim().endsWith('?') && t.slice(2).every((s) => s.length > 0))
  if (!hit) throw new Error('textes de la carte introuvables')
  return hit
}

export interface TownIcon {
  zone: number
  special: number // 0 : ville ; 1 Parc des Amis, 2 Route Victoire, 3 Ligue
  shape: number // pose de l'image
  color: number // 0 bourg, 1 ville
  x: number // pixel du repère dans l'image de la carte, avant le décalage de la grille
  y: number
}

const ICON = 20
const icons = new WeakMap<NdsRom, TownIcon[]>()

// Fiche : zone u32, drapeau u32, forme u8, couleur u8, cas particulier u16, x u32, y u32.
export function townIcons(rom: NdsRom): TownIcon[] {
  let out = icons.get(rom)
  if (out) return out
  const zones = readZoneHeaders(rom).length
  for (const b of code(rom)) {
    const ok = (a: number): boolean =>
      a + ICON <= b.length && b.readUInt32LE(a) > 0 && b.readUInt32LE(a) < zones && b.readUInt32LE(a + 4) < 128 && b[a + 8] < 7 && b[a + 9] < 2 && b.readUInt16LE(a + 10) < 4 && b.readUInt32LE(a + 12) < 256 && b.readUInt32LE(a + 16) < 256
    for (let o = 0; o + ICON * 18 <= b.length; o += 4) {
      // les trois premières villes portent les drapeaux 0, 1, 2
      if (![0, 1, 2].every((k) => ok(o + k * ICON) && b.readUInt32LE(o + k * ICON + 4) === k)) continue
      let n = 3
      while (ok(o + n * ICON)) n++
      if (n < 18) continue
      out = Array.from({ length: n }, (_, i) => {
        const a = o + i * ICON
        return { zone: b.readUInt32LE(a), shape: b[a + 8], color: b[a + 9], special: b.readUInt16LE(a + 10), x: b.readUInt32LE(a + 12), y: b.readUInt32LE(a + 16) }
      })
      icons.set(rom, out)
      return out
    }
  }
  throw new Error('table des villes de la carte introuvable')
}

/** Image d'une ville : grise tant qu'on n'y est pas allé, en couleur ensuite, éclairée quand le curseur la vise. */
export function townIconImage(rom: NdsRom, icon: TownIcon, state: 'new' | 'seen' | 'lit'): Img & { x: number; y: number } {
  const arc = archive(rom, ['tmap_gra.narc'], 30, { 2: 'RLCN', 16: 'RGCN', 17: 'RECN' })
  const bank = state === 'new' ? 5 : (state === 'seen' ? 6 : 8) + icon.color
  return cellImage(arc[17], arc[16], palette(arc[2]), icon.shape, bank)
}

/**
 * Bloc de la grande matrice d'où l'on est entré : la console place le héros devant la porte par où il est passé.
 * On remonte les portes du lieu jusqu'à dehors (la plus proche) ; un étage sans porte vers dehors (ascenseur,
 * marais) prend celle des autres salles du même bâtiment.
 */
export function outsideBlock(rom: NdsRom, zone: number): [number, number] | null {
  const zones = readZoneHeaders(rom)
  const found = byDoors(rom, zone)
  if (found) return found
  // noms de la ROM : « D06R0201 », les salles d'un bâtiment partagent le début
  for (const cut of [2, 4]) {
    const head = zones[zone].name.slice(0, -cut)
    if (!/^[A-Z]\d\d/.test(head)) continue
    for (const z of zones) {
      if (z.id === zone || z.matrix === 0 || !z.name.startsWith(head)) continue
      const at = byDoors(rom, z.id)
      if (at) return at
    }
  }
  return null
}

function byDoors(rom: NdsRom, zone: number): [number, number] | null {
  const zones = readZoneHeaders(rom)
  const seen = new Set([zone])
  let layer = [zone]
  for (let depth = 0; depth < 8 && layer.length; depth++) {
    const next: number[] = []
    for (const z of layer) {
      let warps
      try {
        warps = sinnohMap(rom, z).warps
      } catch {
        continue
      }
      for (const w of warps) {
        const to = (w.group << 8) | w.index
        if (!zones[to] || seen.has(to)) continue
        if (zones[to].matrix === 0) {
          const door = sinnohMap(rom, to).warps[w.warpId]
          const at = door && townMapGrid(rom).blockOf(to, door.x, door.y)
          if (at) return at
          continue
        }
        seen.add(to)
        next.push(to)
      }
    }
    layer = next
  }
  return null
}
