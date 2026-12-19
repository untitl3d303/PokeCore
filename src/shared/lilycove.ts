// Nénucrique, grand magasin et Centre (étape B7a-2) : Fan Club, loterie, dames. Répartition des specials et dépendances
// (le processus principal fournit les données de la ROM et de la sauvegarde, le renderer les écrans de choix).
import { FAN_SPECIALS, fanSpecial } from './lilycoveFan'
import { LADY_SPECIALS, ladySpecial, newDay, newLilycoveState, type LilycoveRom, type LilycoveState } from './lilycoveLady'
import { LOTTERY_SPECIALS, lotterySpecial, type LotteryMon } from './lilycoveLottery'
import { EM_SPECIAL_ONLY } from './specialMap'

export const EM_SHOW_DIPLOMA = EM_SPECIAL_ONLY + 267 // Special_ShowDiploma (motel de Nénucrique) : l'image du diplôme n'existe pas chez nous, un message à la place
export const LILYCOVE_SPECIALS = [...FAN_SPECIALS, ...LOTTERY_SPECIALS, ...LADY_SPECIALS, EM_SHOW_DIPLOMA]
export const LILYCOVE_API = 0x1f10 // special inventé : le processus principal rend les données (LilycoveData en JSON dans {STR1})
export const isLilycoveSpecial = (id: number): boolean => LILYCOVE_SPECIALS.includes(id)

// Ce que le processus principal sait de la ROM et de la partie
export interface LilycoveData {
  rom: LilycoveRom
  trainerId: number
  hours: number
  party: LotteryMon[]
  pc: LotteryMon[]
  fanNames: string[] // Wallace, Steven, Brawly, Winona, Phoebe, Glacia
  items: string[] // numéro d'objet -> nom
}

export interface LilycoveEnv {
  data: LilycoveData
  day: number // jour de l'horloge
  rand: () => number
  ladyWord: string
  pickItem: () => Promise<number | null>
  chooseAnswer: (question: string, choices: string[]) => Promise<number>
  pickBlock: () => Promise<{ flavors: number[] } | null>
}

export async function lilycoveSpecial(id: number, story: { lilycove?: LilycoveState }, ctx: { vars: Record<number, number>; buffers: string[] }, env: LilycoveEnv): Promise<number> {
  const d = env.data
  if (FAN_SPECIALS.includes(id)) return fanSpecial(id, ctx, { hours: d.hours, names: d.fanNames, rand: env.rand })
  if (LOTTERY_SPECIALS.includes(id)) return lotterySpecial(id, ctx, { day: env.day, trainerId: d.trainerId, party: d.party, pc: d.pc, prizes: d.rom.lottery })
  const state = (story.lilycove ??= newLilycoveState(d.trainerId, d.rom, env.day, env.rand))
  newDay(state, env.day)
  return ladySpecial(id, ctx, {
    rom: d.rom, state, itemName: (n) => d.items[n] ?? '', pickItem: env.pickItem, chooseAnswer: env.chooseAnswer, pickBlock: env.pickBlock, rand: env.rand, ladyWord: env.ladyWord
  })
}

// État des dames à sauvegarder : gardé seulement s'il a la bonne forme (sinon la dame du jour est refaite).
export function cleanLilycove(s: LilycoveState | undefined): LilycoveState | undefined {
  if (!s || typeof s !== 'object' || !Number.isInteger(s.lady) || !s.favor || !s.quiz || !s.contest) return undefined
  return JSON.stringify(s).length < 4000 ? s : undefined
}
