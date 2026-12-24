// Personnages du monde d'une ROM DS de 4e génération : textures des planches et table
// « numéro d'apparence -> fichier », lue dans le code du jeu (trouvée par sa forme, jamais par adresse).
import { parseTex0, type Tex0 } from '../../../shared/ds3d/tex0'
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { hgssLookTable } from '../hgss/hgssLooks'
import { isHgss } from '../hgss/hgssRom'

export const MMODEL = 'data/mmodel/mmodel.narc'

export interface Image {
  w: number
  h: number
  rgba: Uint8Array
}

const END = 0xffff
const MIN_ENTRIES = 200

/**
 * Cherche la table des planches : paires (apparence, fichier) de u32, la première pour l'apparence 0 (le héros),
 * des apparences toutes différentes, des fichiers qui existent, une fin marquée 0xFFFF. La plus longue gagne.
 */
export function findSpriteTable(code: Buffer, files: number): Map<number, number> {
  let best = new Map<number, number>()
  for (let start = 0; start + 8 <= code.length; start += 4) {
    if (code.readUInt32LE(start) !== 0 || code.readUInt32LE(start + 4) >= files) continue
    const found = new Map<number, number>()
    for (let p = start; p + 8 <= code.length; p += 8) {
      const id = code.readUInt32LE(p)
      if (id === END) {
        if (found.size >= MIN_ENTRIES && found.size > best.size) best = found
        break
      }
      const file = code.readUInt32LE(p + 4)
      if (id > END || file >= files || found.has(id)) break
      found.set(id, file)
    }
  }
  return best
}

const tables = new WeakMap<NdsRom, Map<number, number>>()

export function spriteTable(rom: NdsRom): Map<number, number> {
  let t = tables.get(rom)
  if (t) return t
  if (isHgss(rom)) {
    t = new Map([...hgssLookTable(rom)].map(([look, l]) => [look, l.file]))
    tables.set(rom, t)
    return t
  }
  const files = rom.narc(MMODEL).length
  for (let i = 0; i < overlayCount(rom) && !t?.size; i++) t = findSpriteTable(readOverlay(rom, i), files)
  if (!t?.size) throw new Error('table des apparences introuvable')
  tables.set(rom, t)
  return t
}

/** Bloc de textures d'un fichier BTX0 ; null pour les autres (objets en 3D, listes d'animation). */
function textures(b: Buffer): Tex0 | null {
  if (b.toString('latin1', 0, 4) !== 'BTX0') return null
  const at = g3dBlocks(b).get('TEX0')
  return at === undefined ? null : parseTex0(b, at)
}

// Les noms finissent par « .1 », « .2 »... : le dictionnaire les range par ordre alphabétique, pas par numéro.
const rank = (name: string): number => parseInt(name.slice(name.lastIndexOf('.') + 1), 10) || 0

/** Images d'une planche, dans l'ordre de ses animations (dos, face, gauche, droite par groupes de 4). */
export function overworldImages(rom: NdsRom, file: number, palette = 0): Image[] {
  const b = rom.narc(MMODEL)[file]
  const t = b ? textures(b) : null
  if (!t) return []
  const out: Image[] = []
  const order = t.textures.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x.name) - rank(b.x.name))
  for (const { x, i } of order) {
    // une palette par planche ; quelques objets en ont une par image
    const rgba = t.decode(i, t.palettes.length === t.textures.length ? i : palette)
    if (!rgba) return []
    out.push({ w: x.w, h: x.h, rgba })
  }
  return out
}
