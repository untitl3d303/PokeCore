// Téléphone de Johto : drapeaux des numéros, revanches et cadeaux, choix d'une réplique. Aucune lecture de ROM ici.
// Tout tient dans les drapeaux et variables de l'histoire : chaque joueur a ses propres appels.
import { sinnohFlag } from './sinnohFlags'

export const seekFlag = (contact: number): number => sinnohFlag(0x3100 + contact) // revanche demandée
export const giftFlag = (contact: number): number => sinnohFlag(0x3200 + contact) // cadeau à remettre
export const giftVar = (contact: number): number => 0x3200 + contact // objet promis (numéro DS)

export const beatenFlag = (trainer: number): number => 0x40000 + trainer
export const rematchGroupFlag = (index: number): number => sinnohFlag(0x97b + index) // supposé
export const ROCKETS_FLAG = sinnohFlag(0xc6) // Tour Radio libérée (supposé)

export interface CallContext {
  flags: number[]
  vars: Record<number, number>
  group: number
  index: number
}

export interface JohtoCall {
  name: string
  art: import('./dsImg').Img | null
  pages: string[]
  set: number[]
  clear: number[]
  vars: Record<number, number>
  ask?: { yes: string[]; no: string[]; set: number[] } // question oui / non après la dernière page
}

/** Contexte de la condition d'une réplique de dresseur. */
export interface PickState {
  seeking: boolean
  gift: boolean
  rockets: boolean
  day: number // 0 dimanche
  time: number // 0 matin, 1 jour, 2 nuit
  weekday: number // jour de revanche de la fiche
  timeOfDay: number
  rematch: (script: number) => boolean // cette réplique propose une revanche
  rnd: () => number
}

export interface CallHeader {
  type: number
  chance: number
  scriptType: number // 0 simple, 1 avec deux créatures citées, 2 une phrase sur onze
  script: number
}

/** Heures du téléphone : matin 4-9, jour 10-19, nuit sinon. */
export const callTime = (hour: number): number => (hour >= 4 && hour < 10 ? 0 : hour >= 10 && hour < 20 ? 1 : 2)

const empty = (h: CallHeader): boolean => h.type === 0 || h.type === 255

function allows(h: CallHeader, s: PickState): boolean {
  const roll = (): boolean => Math.floor(s.rnd() * 100) <= h.chance
  switch (h.type) {
    case 2: return !s.seeking && !s.gift && !(!s.rockets && h.scriptType === 0 && s.rematch(h.script)) && roll()
    case 3: return s.rockets && s.day === s.weekday && s.time === s.timeOfDay && roll()
    case 4: return (s.day === 2 || s.day === 4 || s.day === 6) && roll()
    case 5: return false // prise de la Tour Radio : drapeau inconnu, jamais dite
    case 7: return s.rockets && s.seeking && roll()
    case 8: return s.gift && roll()
    default: return roll()
  }
}

/** Première réplique dont la condition passe ; sinon la dernière essayée ; rien si la liste est vide. */
export function pickHeader(list: CallHeader[], s: PickState): CallHeader | null {
  let last = list[0]
  for (const h of list) {
    if (empty(h)) break
    if (allows(h, s)) return h
    last = h
  }
  return last && !empty(last) ? last : null
}

/** Dresseur de la revanche : `row` = [base, base, 2e, 3e, 4e, 0] de la table du jeu. 0 = pas de ligne. */
export function rematchTrainer(row: number[] | null | undefined, has: (flag: number) => boolean): number {
  if (!row) return 0
  let i = 1
  for (; i < 6; i++) {
    if (!row[i]) {
      i--
      break
    }
    if (row[i] !== 0xffff && !has(beatenFlag(row[i]))) break
  }
  if (i > 5) i = 5
  if (i > 0 && !has(rematchGroupFlag(i))) {
    let j = i - 1
    while (j > 0 && row[j] === 0xffff) j--
    i = j
  }
  return row[i] ?? 0
}

/** Texte brut d'une réplique -> pages : mots variables `{1xx:case}` remplis par `buffers`. */
export function callPages(raw: string, buffers: string[]): string[] {
  const text = raw.replace(/\{1[0-9a-f]{2}:(\d+)[^}]*\}/g, (_, n) => buffers[Number(n)] ?? '').replace(/\{[^}]*\}/g, '')
  return text.split(/[\r\f]+/).map((p) => p.trim()).filter(Boolean)
}
