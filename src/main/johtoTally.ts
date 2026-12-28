// Comptes du {#Dex} à HeartGold : vus, pris, complet, et la réplique de l'appréciation.
import type { SaveData } from '@shared/mon'
import { TALLY } from '@shared/sinnohRun/johtoTally'
import { gen4RegionalDex } from './nds/gen4/gen4GameData'
import { isHgss } from './nds/hgss/hgssRom'
import { sdatNames } from './nds/gen4/dsSoundPlates'
import { platinumRom } from './sinnohData'

// hors du « complet » : monstres qu'on ne peut pas obtenir en jouant (supposé : listes de la décompilation)
export const JOHTO_MYTHS = [151, 251]
export const NATIONAL_MYTHS = [151, 251, 385, 386, 489, 490, 491, 492, 493]
// Paliers des appréciations (nombre de pris, borne comprise) ; vérifiés dans le code de la ROM par l'essai.
export const JOHTO_STEPS = [9, 19, 34, 49, 64, 79, 94, 109, 124, 139, 154, 169, 184, 199, 214, 229, 244, 253]
export const NATIONAL_STEPS = [100, 150, 200, 250, 300, 350, 400, 435, 465, 475, 483]

/** Rang de la réplique dans la banque de l'évaluation ; au-delà du dernier palier, selon le sexe. */
export function johtoRating(caught: number, girl: boolean): number {
  const at = JOHTO_STEPS.findIndex((n) => caught <= n)
  return at >= 0 ? 28 + at : girl ? 23 : 22
}
export function oakRating(caught: number, girl: boolean): number {
  const at = NATIONAL_STEPS.findIndex((n) => caught <= n)
  return at >= 0 ? 46 + at : girl ? 25 : 24
}

/** `johto` : les numéros nationaux du dex de Johto, lus dans la ROM. */
export function tally(what: number, dex: SaveData['dex'], johto: number[], girl: boolean): number {
  const national = (list: number[]): number[] => [...new Set(list)].filter((n) => n >= 1 && n <= 493)
  const local = new Set(johto)
  const seen = national(dex.seen)
  const caught = national(dex.caught)
  const johtoCounted = caught.filter((n) => local.has(n) && !JOHTO_MYTHS.includes(n)).length
  const nationalCounted = caught.filter((n) => !NATIONAL_MYTHS.includes(n)).length
  switch (what) {
    case TALLY.johtoSeen: return seen.filter((n) => local.has(n)).length
    case TALLY.johtoOwned: return caught.filter((n) => local.has(n)).length
    case TALLY.nationalSeen: return seen.length
    case TALLY.nationalOwned: return caught.length
    case TALLY.johtoDone: return johtoCounted >= johto.length - JOHTO_MYTHS.length ? 1 : 0
    case TALLY.nationalDone: return nationalCounted >= 493 - NATIONAL_MYTHS.length ? 1 : 0
    case TALLY.johtoRating: return johtoRating(johtoCounted, girl)
    case TALLY.nationalRating: return oakRating(nationalCounted, girl)
  }
  return 0
}

/** undefined = pas de ce module. */
export async function johtoTallyService(op: string, a: number[], save: SaveData, girl: boolean): Promise<number | undefined> {
  if (op !== 'johtotally') return undefined
  const rom = await platinumRom()
  if (!rom || !isHgss(rom)) return 0
  const count = (what: number): number => tally(what, save.dex, gen4RegionalDex(rom), girl)
  if (a[0] !== TALLY.johtoFanfare && a[0] !== TALLY.nationalFanfare) return count(a[0])
  // deux airs : l'ordinaire, et celui du {#Dex} complet (au-delà du dernier palier)
  const done = a[0] === TALLY.johtoFanfare ? count(TALLY.johtoRating) < 28 : count(TALLY.nationalRating) < 46
  return Math.max(0, sdatNames(rom).indexOf(done ? 'SEQ_ME_HYOUKA6' : 'SEQ_ME_HYOUKA1'))
}
