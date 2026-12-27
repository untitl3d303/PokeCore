// Portraits des dresseurs Platine. Cinq fichiers par dresseur : morceaux, palette, découpage, animation,
// image entière. L'image entière (160x80, deux images de 80x80) est chiffrée, comme les créatures ;
// les morceaux (poses du lancer, vu de dos) sont en clair et assemblés par le découpage.
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'
import { colorize, crop, decryptChars, linearToIndexed, readNcer, readNcgr, readPalette, renderCell, type NdsImage } from './gen4Gfx'
import { readGen4Text } from './gen4Text'
import { TEXT_ARCHIVE } from './gen4Names'

const FILES = 5
const SIZE = 80
const front = (rom: NdsRom): Buffer[] => rom.narc('poketool/trgra/trfgra.narc')
const back = (rom: NdsRom): Buffer[] => rom.narc('poketool/trgra/trbgra.narc')

/** Nombre de classes de dresseurs ayant un portrait de face. */
export const trainerClassCount = (rom: NdsRom): number => Math.floor(front(rom).length / FILES)
/** Dresseurs vus de dos : 0 héros, 1 héroïne, 2 rival, 3 à 7 les cinq partenaires, 8 à 10 anciennes tenues de 0 à 2. */
export const trainerBackCount = (rom: NdsRom): number => Math.floor(back(rom).length / FILES)

function scan(arc: Buffer[], n: number, frame: number, fromEnd: boolean): NdsImage | null {
  const px = linearToIndexed(decryptChars(readNcgr(arc[n * FILES + 4]).data, fromEnd))
  const width = px.length / SIZE
  const half = crop(px, width, frame * SIZE, 0, SIZE, SIZE)
  return half.some((v) => v) ? colorize(half, SIZE, readPalette(arc[n * FILES + 1])) : null
}

/** Portrait de face 80x80 d'une classe ; null si la classe ou l'image n'existe pas. */
export function trainerImage(rom: NdsRom, classe: number, frame = 0): NdsImage | null {
  if (!Number.isInteger(classe) || classe < 0 || classe >= trainerClassCount(rom) || (frame !== 0 && frame !== 1)) return null
  return scan(front(rom), classe, frame, isHgss(rom))
}

/** Poses du dresseur vu de dos (lancer), 80x80 ; liste vide si le numéro n'existe pas. */
export function trainerBackFrames(rom: NdsRom, index: number): NdsImage[] {
  if (!Number.isInteger(index) || index < 0 || index >= trainerBackCount(rom)) return []
  const arc = back(rom)
  const ncer = readNcer(arc[index * FILES + 2])
  const { data } = readNcgr(arc[index * FILES])
  const palette = readPalette(arc[index * FILES + 1])
  return ncer.cells.map((_, i) => colorize(renderCell(ncer, i, data, SIZE, SIZE), SIZE, palette))
}

/** Noms français des classes (indice = classe) : la banque d'une ligne par portrait. */
export function trainerClassNames(rom: NdsRom): string[] {
  const count = trainerClassCount(rom)
  const boy = dsWord(rom)('Gamin', 'Youngster')
  const hit = rom.narc(TEXT_ARCHIVE).map(readGen4Text).find((t) => t.length === count && t.some((l) => l.includes(boy)))
  if (!hit) throw new Error('banque de texte introuvable : classes de dresseurs')
  return hit
}
