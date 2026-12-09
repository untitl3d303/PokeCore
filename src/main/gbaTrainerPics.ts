import type { Reader } from './gbaMaps'
import { pictureOf, trainerPicTables } from './gbaOakIntro'

// Images des dresseurs adverses (64x64) : l'étiquette de l'image est le numéro d'image `pic` de l'entrée du dresseur.
export function extractTrainerPics(r: Reader, picIds: number[]): { name: string; data: Buffer }[] {
  const { pics, pals } = trainerPicTables(r)
  const out: { name: string; data: Buffer }[] = []
  for (const id of [...new Set(picIds)]) {
    const png = pictureOf(r, pics, pals, id)
    if (png) out.push({ name: `tp-${id}.png`, data: png })
  }
  return out
}
