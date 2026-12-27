// Script d'un dresseur posé sur une carte : le combat du moteur (il voit le joueur), puis ce que fait le script commun
// du jeu après la victoire (soin de l'équipe, cadeau) ; déjà battu, il recommence le soin, ou dit sa phrase d'après.
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { UNYS_TRAINER } from '../../../shared/unysFlags'
import type { Gen5Trainer } from './gen5Trainers'

// Phrases : avant, après, pas assez de monstres (dresseur seul, premier et second d'un duo), vaincu, soin, cadeau
const KINDS = { single: [0, 2, 24], first: [3, 5, 6], second: [7, 9, 10] }
const DEFEAT = 1
const HEAL = [13, 14]
const GIFT = [15, 16]

export interface TrainerScript {
  n: number
  second: boolean // le second d'un duo
  info: Gen5Trainer
  at: number // clé du script ; la suivante sert à ce qui suit la victoire
  begin: IrInstr
  text: (kind: number) => number // adresse de sa phrase, 0 s'il n'en a pas
  give: (item: number) => IrInstr[] | null
  put: (key: number, code: IrInstr[]) => number
}

export function unysTrainerScript(t: TrainerScript): number {
  const { info, begin } = t
  const double = info.style === 1 || info.style === 2
  const [intro, after, alone] = KINDS[info.style !== 1 ? 'single' : t.second ? 'second' : 'first'].map(t.text)
  const say = (text: number): IrInstr[] => (text ? [['u_next'], ['message', text], ['u_said'], ['u_wait'], ['u_close']] : [])
  const heal: IrInstr[] = [...say(t.text(HEAL[0])), ['u_heal'], ...say(t.text(HEAL[1]))]
  const gift = (): IrInstr[] => {
    const call = t.give(info.reward)
    return call ? [...say(t.text(GIFT[0])), ...call, ...say(t.text(GIFT[1]))] : []
  }
  const closing: IrInstr[] = [['releaseall'], ['u_finish'], ['end']]
  const done = t.at + 1
  t.put(done, [begin, ['lockall'], ['faceplayer'], ...(info.heals ? heal : info.reward ? gift() : []), ...closing])
  const later = info.heals ? heal : say(info.reward ? t.text(GIFT[1]) : after)
  const words = (p: number): [number, number] => [p & 0xffff, p >>> 16]
  const head = [UNYS_TRAINER + t.n, 0, ...words(intro), ...words(t.text(DEFEAT))]
  const battle = (double ? ['trainerbattle', 6, ...head, ...words(alone), ...words(ROM_BASE + done)] : ['trainerbattle', 1, ...head, ...words(ROM_BASE + done)]) as IrInstr
  return t.put(t.at, [battle, begin, ['lockall'], ['faceplayer'], ...later, ...closing])
}
