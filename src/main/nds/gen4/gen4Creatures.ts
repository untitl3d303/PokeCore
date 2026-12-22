// Images de combat des créatures Platine : 160x80 chiffrées (2 images de 80x80 côte à côte).
// Archive principale : 6 fichiers par numéro national (dos femelle, dos mâle, face femelle, face mâle,
// palette normale, palette chromatique). Une case image vide = ce sexe n'existe pas.
// Archive des formes : disposition propre à chaque espèce (ci-dessous).
import type { NdsRom } from '../ndsRom'
import { colorize, crop, decryptChars, linearToIndexed, readNcgr, readPalette, type NdsImage } from './gen4Gfx'

export interface CreatureOptions {
  back?: boolean
  female?: boolean
  shiny?: boolean
  /** 0 ou 1 : les deux images d'animation. */
  frame?: number
  /** Forme (0 = forme de base). */
  form?: number
}

export const SPECIES_COUNT = 493
const SIZE = 80

// Les noms internes contiennent le mot du jeu : on les repère par motif dans la liste des fichiers.
export function findRomFile(rom: NdsRom, pattern: RegExp): string {
  const hit = [...rom.files.keys()].find((k) => pattern.test(k))
  if (!hit) throw new Error(`fichier absent de la ROM : ${pattern}`)
  return hit
}
const mainArchive = (rom: NdsRom): Buffer[] => rom.narc(findRomFile(rom, /\/pl_[a-z]+gra\.narc$/))
const formArchive = (rom: NdsRom): Buffer[] => rom.narc(findRomFile(rom, /\/pl_otherp[a-z]+\.narc$/))

// Forme dans l'archive des formes : case image (face 0 = dos, 1 = face) et case palette.
interface FormSet {
  forms: number
  /** Faux : la forme 0 est dans l'archive principale. */
  base: boolean
  image(face: number, form: number): number
  palette(shiny: number, form: number): number
  /** Case dans le fichier des décalages verticaux des formes. */
  offset(face: number, form: number): number
}
// Rangement « dos, face » par forme.
const paired = (forms: number, first: number, pal: number, yFirst = first, base = true): FormSet => ({
  forms,
  base,
  image: (face, form) => first + face + form * 2,
  palette: (shiny, form) => pal + shiny + form * 2,
  offset: (face, form) => yFirst + face + form * 2
})
// Rangement « les dos de toutes les formes, puis les faces ».
const split = (forms: number, first: number, pal: (shiny: number, form: number) => number): FormSet => ({
  forms,
  base: true,
  image: (face, form) => first + face * forms + form,
  palette: pal,
  offset: (face, form) => first + face * forms + form
})

const FORMS: Record<number, FormSet> = {
  201: { ...paired(28, 8, 156), palette: (s) => 156 + s },
  351: split(4, 64, (s, f) => 158 + s * 4 + f),
  386: { ...paired(4, 0, 154), palette: (s) => 154 + s },
  412: paired(3, 72, 166),
  413: paired(3, 78, 172),
  421: split(2, 92, (s, f) => 186 + s * 2 + f),
  422: split(2, 84, (s, f) => 178 + s + f * 2),
  423: split(2, 88, (s, f) => 182 + s + f * 2),
  479: paired(6, 138, 232, 140, false),
  487: paired(2, 150, 244, 152, false),
  492: paired(2, 134, 228, 136, false),
  493: paired(18, 96, 190)
}

/** Nombre de formes d'une espèce (1 = pas de forme à part). */
export function creatureFormCount(numero: number): number {
  return FORMS[numero]?.forms ?? 1
}

const validSpecies = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= SPECIES_COUNT

// Décode un fichier image et garde l'une des deux moitiés.
function decode(file: Buffer, pal: Buffer, frame: number): NdsImage | null {
  const { data } = readNcgr(file)
  const px = linearToIndexed(decryptChars(data))
  const width = px.length / SIZE
  const half = crop(px, width, frame * SIZE, 0, SIZE, SIZE)
  // Certaines espèces n'ont pas de deuxième image : sa moitié est vide.
  return half.some((v) => v) ? colorize(half, SIZE, readPalette(pal)) : null
}

// Case du sexe demandé dans l'archive principale, ou l'autre si elle est vide ; -1 si les deux le sont.
function genderSlot(arc: Buffer[], numero: number, back: boolean, female: boolean): number {
  const first = numero * 6 + (back ? 0 : 2)
  const want = first + (female ? 0 : 1)
  if (arc[want]?.length) return want
  const other = first + (female ? 1 : 0)
  return arc[other]?.length ? other : -1
}

/** Image 80x80 d'une créature ; null si le numéro, la forme ou l'image n'existe pas. */
export function creatureImage(rom: NdsRom, numero: number, o: CreatureOptions = {}): NdsImage | null {
  const form = o.form ?? 0
  const frame = o.frame ?? 0
  if (!validSpecies(numero) || (frame !== 0 && frame !== 1)) return null
  if (!Number.isInteger(form) || form < 0 || form >= creatureFormCount(numero)) return null
  const set = FORMS[numero]
  const face = o.back ? 0 : 1
  const shiny = o.shiny ? 1 : 0
  if (set && (set.base || form > 0)) {
    const arc = formArchive(rom)
    const file = arc[set.image(face, form)]
    return file?.length ? decode(file, arc[set.palette(shiny, form)], frame) : null
  }
  const arc = mainArchive(rom)
  const slot = genderSlot(arc, numero, !!o.back, !!o.female)
  return slot < 0 ? null : decode(arc[slot], arc[numero * 6 + 4 + shiny], frame)
}

/** Œuf vu en combat (`special` = l'œuf de la créature marine). Une seule face. */
export function eggImage(rom: NdsRom, special = false): NdsImage | null {
  const arc = formArchive(rom)
  const i = special ? 1 : 0
  return decode(arc[132 + i], arc[226 + i], 0)
}

/** Sexes existants et vrai si les deux images de face ou de dos diffèrent. */
export function creatureGenders(rom: NdsRom, numero: number): { male: boolean; female: boolean; differs: boolean } {
  if (!validSpecies(numero)) return { male: false, female: false, differs: false }
  const arc = mainArchive(rom)
  const a = numero * 6
  const male = !!arc[a + 3]?.length
  const female = !!arc[a + 2]?.length
  const differs = male && female && (!arc[a].equals(arc[a + 1]) || !arc[a + 2].equals(arc[a + 3]))
  return { male, female, differs }
}

/** Nombre de pixels dont l'image descend à l'écran en combat (réglage lu dans la ROM). */
export function creatureYOffset(rom: NdsRom, numero: number, o: CreatureOptions = {}): number | null {
  const form = o.form ?? 0
  if (!validSpecies(numero) || form < 0 || form >= creatureFormCount(numero)) return null
  const set = FORMS[numero]
  const face = o.back ? 0 : 1
  if (set) {
    const arc = rom.narc(findRomFile(rom, /\/height_o\.narc$/))
    return arc[set.offset(face, form)]?.[0] ?? null
  }
  const arc = rom.narc(findRomFile(rom, /\/height\.narc$/))
  const want = numero * 4 + (face ? 2 : 0) + (o.female ? 0 : 1)
  const other = numero * 4 + (face ? 2 : 0) + (o.female ? 1 : 0)
  return arc[want]?.[0] ?? arc[other]?.[0] ?? null
}
