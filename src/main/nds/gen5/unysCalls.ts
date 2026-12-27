// Appels vidéo de l'histoire (Vokit) : qui parle, dans quel ordre, et les lignes de texte de chacun.
// Un fichier par appel : quatre personnes (1 octet chacune), quatre lieux (2 octets), puis des ordres de 4 octets.
import type { NdsRom } from '../ndsRom'

const CALLS = 'a/2/3/4'
const HEADER = 12
const SPEAK = 1
/** Textes du système : le fichier de l'appel n suit ce rang ; juste après les huit appels, le nom de chacun. */
export const CALL_TEXTS = 384
const NOBODY = 255
export const CALL_PLAYER = 0
export const CALL_RIVAL = 1

export interface CallLine {
  who: number // personne qui parle (rang dans le fichier des noms)
  face: number // place à l'écran
  text: number // ligne du fichier de l'appel
}

/** Les phrases de l'appel n (à partir de 1), dans l'ordre ; null s'il n'existe pas. */
export function readUnysCall(rom: NdsRom, n: number): CallLine[] | null {
  const b = rom.narc(CALLS)[n - 1]
  if (!b || b.length < HEADER) return null
  const out: CallLine[] = []
  for (let o = HEADER; o + 4 <= b.length && b[o] !== 0; o += 4) {
    if (b[o] === SPEAK) out.push({ face: b[o + 1], who: b[b[o + 1]] ?? NOBODY, text: b.readUInt16LE(o + 2) })
  }
  return out
}

/** Fichier des noms des correspondants. */
export const callNames = (rom: NdsRom): number => CALL_TEXTS + rom.narc(CALLS).length + 1
