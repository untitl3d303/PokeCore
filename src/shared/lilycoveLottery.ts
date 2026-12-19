// Loterie du grand magasin de Nénucrique (Émeraude, specials EM260, 261, 339, 220, 221, 345).
// Numéro du jour (0 à 65535) tiré du jour de l'horloge et du numéro de dresseur ; comparé, chiffre par chiffre depuis la droite,
// au numéro de dresseur de chaque monstre (équipe puis PC, hors oeufs) ; 2 chiffres ou plus donnent un lot de la ROM.
import { EM_SPECIAL_ONLY } from './specialMap'

const em = (n: number): number => EM_SPECIAL_ONLY + n
export const LOTTERY = { number: em(260), pick: em(261), buffer: em(339), screenOn: em(220), screenOff: em(221), onAir: em(345) }
export const LOTTERY_SPECIALS = Object.values(LOTTERY)
const VAR_RESULT = 0x800d

export interface LotteryMon {
  ot: number // numéro de dresseur (0 à 65535)
  egg: boolean
  name: string
}

// Numéro du jour : suite congruentielle du jeu (ISO_RANDOMIZE2), remise à zéro chaque jour d'après le numéro de dresseur
export function lotteryNumber(day: number, trainerId: number): number {
  let v = (Math.imul(trainerId & 0xffff, 0x10001) ^ Math.imul(day, 2654435761)) >>> 0
  for (let i = 0; i < 3; i++) v = (Math.imul(v, 1103515245) + 24691) >>> 0
  return (v >>> 16) & 0xffff
}

export function matchingDigits(win: number, ot: number): number {
  let n = 0
  for (let i = 0; i < 5; i++) {
    if (win % 10 !== ot % 10) break
    win = Math.floor(win / 10)
    ot = Math.floor(ot / 10)
    n++
  }
  return n
}

export interface Ticket {
  match: number // 0 = rien, sinon chiffres qui concordent moins 1 (1 à 4 : indice du lot + 1)
  inParty: boolean
  name: string
}

// PickLotteryCornerTicket : le meilleur monstre (l'équipe d'abord, un monstre du PC ne gagne que s'il fait strictement mieux)
export function pickTicket(win: number, party: LotteryMon[], pc: LotteryMon[]): Ticket {
  let best: Ticket = { match: 0, inParty: true, name: '' }
  const scan = (list: LotteryMon[], inParty: boolean): void => {
    for (const m of list) {
      if (m.egg) continue
      const n = matchingDigits(win, m.ot)
      if (n > best.match && n > 1) best = { match: n - 1, inParty, name: m.name }
    }
  }
  scan(party, true)
  scan(pc, false)
  return best
}

export interface LotteryDeps {
  day: number
  trainerId: number
  party: LotteryMon[]
  pc: LotteryMon[]
  prizes: number[] // lots de la ROM (4)
}

export function lotterySpecial(id: number, ctx: { vars: Record<number, number>; buffers: string[] }, d: LotteryDeps): number {
  const { vars, buffers } = ctx
  const res = (n: number): number => {
    vars[VAR_RESULT] = n & 0xffff
    return n
  }
  if (id === LOTTERY.number) return res(lotteryNumber(d.day, d.trainerId))
  if (id === LOTTERY.buffer) {
    buffers[0] = String(vars[VAR_RESULT] ?? 0).padStart(5, '0')
    return 0
  }
  if (id === LOTTERY.pick) {
    const t = pickTicket(vars[VAR_RESULT] ?? 0, d.party, d.pc)
    vars[0x8004] = t.match
    if (t.match > 0) {
      vars[0x8005] = d.prizes[t.match - 1] ?? 0
      vars[0x8006] = t.inParty ? 0 : 1
      buffers[0] = t.name
    }
    return 0
  }
  return 0 // écran de l'ordinateur et émission de télé : sans effet chez nous
}
