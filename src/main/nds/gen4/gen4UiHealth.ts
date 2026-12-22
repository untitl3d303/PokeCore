// Cadres de PV, leurs morceaux et chiffres, résumé d'équipe et étiquettes de types.
import { DS_TYPES, type DsBoxKind, type DsType, type DsUi } from '../../../shared/dsUi'
import { unpacked, type NdsRom } from '../ndsRom'
import type { DsFonts } from './gen4UiFont'
import { readNcer } from './gen4Gfx'
import { archive, canvas, cellImage, chars, cssColor, paint, palette, tile4, blit, type Img } from './gen4UiGfx'
import { healthParts, PART_COUNT } from './gen4UiSearch'

export const battleArchive = (rom: NdsRom): Buffer[] =>
  archive(rom, ['battle_graphic/pl_batt_obj.narc', 'battle/graphic/pl_batt_obj.narc'], 343, {
    71: 'RLCN', 187: 'RECN', 188: 'RGCN', 190: 'RECN', 191: 'RGCN', 200: 'RGCN', 207: 'RECN', 208: 'RGCN', 234: 'RGCN', 341: 'RECN'
  })

// Cadre : [pose, image]. Le joueur seul a la grande pose, tous les autres la petite.
const BOXES: Record<DsBoxKind, [number, number]> = {
  player: [190, 191],
  foe: [187, 188],
  playerDouble1: [199, 200],
  playerDouble2: [202, 203],
  foeDouble1: [193, 194],
  foeDouble2: [196, 197]
}

// Étiquette de chaque type dans l'archive (rangées par nom, pas par numéro).
const TYPE_ICON: Record<DsType, number> = {
  normal: 234, fighting: 225, flying: 227, poison: 235, ground: 229, rock: 237, bug: 231, ghost: 228, steel: 238,
  mystery: 236, fire: 226, water: 241, grass: 233, electric: 222, psychic: 223, ice: 230, dragon: 221, dark: 224
}

const strip = (tiles: Buffer, count: number, pal: Uint8Array): Img => {
  const out = canvas(count * 8, 8)
  for (let i = 0; i < count; i++) blit(out, paint(tile4(tiles, i), 8, pal), i * 8, 0)
  return out
}

/** Chiffres 8x8 : 1 = encre, 2 = ombre, 0 = rien (le fond du cadre reste). */
export function digitStrip(fonts: DsFonts, pal: Uint8Array, ink: number, shadow: number, bank = 0): Img {
  const n = fonts.digits.length / 32
  const out = canvas(n * 8, 8)
  const colors = new Uint8Array(12)
  colors.set(pal.subarray((bank * 16 + ink) * 4, (bank * 16 + ink) * 4 + 3), 4)
  colors.set(pal.subarray((bank * 16 + shadow) * 4, (bank * 16 + shadow) * 4 + 3), 8)
  colors[7] = colors[11] = 255
  for (let i = 0; i < n; i++) blit(out, paint(tile4(fonts.digits, i), 8, colors), i * 8, 0)
  return out
}

// La palette d'une étiquette n'est pas écrite à côté d'elle : on garde la banque dont la couleur de fond
// est la plus proche de celle du bouton d'attaque du même type.
function typeIcon(data: Buffer, iconPal: Uint8Array, button: Uint8Array): Img {
  const want = [0, 1, 2].map((c) => (button[4 * 4 + c] + button[5 * 4 + c]) / 2)
  let best: Img | null = null
  let dist = Infinity
  for (let bank = 0; bank < 3; bank++) {
    const px = new Uint8Array(32 * 16)
    for (let t = 0; t < 8; t++) {
      const src = tile4(data, t)
      for (let y = 0; y < 8; y++) px.set(src.subarray(y * 8, y * 8 + 8), ((t >> 2) * 8 + y) * 32 + (t % 4) * 8)
    }
    const used = new Map<number, number>()
    for (const v of px) if (v) used.set(v, (used.get(v) ?? 0) + 1)
    const main = [...used].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
    const d = Math.hypot(...[0, 1, 2].map((c) => iconPal[(bank * 16 + main) * 4 + c] - want[c]))
    if (d < dist) {
      dist = d
      best = paint(px, 32, iconPal, bank)
    }
  }
  return best!
}

// La barre du résumé est la pose la plus large d'une image qui en contient plusieurs.
function widest(cells: Buffer, image: Buffer, pal: Uint8Array): Img {
  const n = readNcer(cells).cells.length
  return Array.from({ length: n }, (_, i) => cellImage(cells, image, pal, i)).reduce((a, b) => (b.width > a.width ? b : a))
}

export function buildHealth(rom: NdsRom, fonts: DsFonts, movePals: Uint8Array[]): { health: DsUi<Img>['health']; types: Record<DsType, Img> } {
  const arc = battleArchive(rom)
  const pal = palette(arc[71])
  const boxes = {} as Record<DsBoxKind, Img>
  for (const [kind, [cell, img]] of Object.entries(BOXES)) boxes[kind as DsBoxKind] = cellImage(arc[cell], arc[img], pal)
  const stockPal = palette(arc[72])
  const types = {} as Record<DsType, Img>
  const iconPal = palette(arc[74])
  DS_TYPES.forEach((t, i) => (types[t] = typeIcon(chars(unpacked(arc[TYPE_ICON[t]])), iconPal, movePals[i])))
  const top = palette(arc[110])
  return {
    types,
    health: {
      boxes,
      parts: strip(healthParts(rom), PART_COUNT, pal),
      digits: digitStrip(fonts, pal, 14, 2),
      partyDigits: canvas(8, 8), // remplacé par l'écran d'équipe, qui a ses couleurs
      name: { ink: cssColor(pal, 14), shadow: cssColor(pal, 2), paper: null },
      tray: {
        player: [0, 1, 2, 3].map((i) => cellImage(arc[207], arc[208], stockPal, i)),
        foe: [0, 1, 2, 3].map((i) => cellImage(arc[204], arc[205], stockPal, i)),
        bar: widest(arc[341], arc[340], top)
      }
    }
  }
}
