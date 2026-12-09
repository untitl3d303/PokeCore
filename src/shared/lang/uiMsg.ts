// Libellés de l'écran de combat (menu, types, statuts, balles) en français et en anglais.
import { TYPE_FR, effectLabel } from '../battle'
import { wordsDeep } from './words'
import { BALL_FR } from '../catch'
import type { Lang } from './index'

const TYPE_EN: Record<string, string> = Object.fromEntries(Object.keys(TYPE_FR).map((t) => [t, t]))

const BALL_EN: Record<string, string> = {
  pokeball: '{#Ball}',
  greatball: 'Great Ball',
  ultraball: 'Ultra Ball',
  masterball: 'Master Ball',
  safariball: 'Safari Ball'
}

const fr = {
  types: TYPE_FR,
  balls: BALL_FR,
  status: { brn: 'BRU', par: 'PAR', slp: 'SOM', frz: 'GEL', psn: 'PSN', tox: 'PSN' } as Record<string, string>,
  effect: effectLabel,
  yes: 'OUI',
  no: 'NON',
  fight: 'COMBAT',
  bag: 'SAC',
  partyLabel: '{#MON}',
  run: 'FUITE',
  shortMain: ['Attaque', 'Sac', '{#Mon}', 'Fuite'],
  bigMain: { moves: 'ATTAQUE', bag: 'SAC', party: '{#MON}', run: 'FUITE' } as Record<string, string>,
  useOn: (item: string) => `Utiliser ${item} sur quel {#MON} ?`,
  throwBall: (ball: string) => `Tu lances une ${ball} !`,
  wildStart: 'Un {#Mon} sauvage apparaît !',
  wantsLearn: (mon: string, move: string) => `${mon} veut apprendre ${move}.`,
  whichForget: 'Quelle attaque oublier ?',
  whichMon: 'Quel {#Mon} envoyer ?',
  willSendOut: (trainer: string, mon: string) => `${trainer} va envoyer ${mon}.`,
  changeMon: 'Voulez-vous changer de {#Mon} ?',
  whichTarget: (move: string) => `${move} : quelle cible ?`,
  whatWillDo: (mon: string) => `Que doit faire ${mon} ?`
}

export type UiMsg = typeof fr

const en: UiMsg = {
  types: TYPE_EN,
  balls: BALL_EN,
  status: { brn: 'BRN', par: 'PAR', slp: 'SLP', frz: 'FRZ', psn: 'PSN', tox: 'PSN' },
  effect: (mult) => {
    if (mult === 0) return 'No effect ×0'
    if (mult < 1) return `Not very effective ×${mult === 0.5 ? '½' : '¼'}`
    if (mult === 1) return 'Neutral ×1'
    return `Super effective ×${mult}`
  },
  yes: 'YES',
  no: 'NO',
  fight: 'FIGHT',
  bag: 'BAG',
  partyLabel: '{#MON}',
  run: 'RUN',
  shortMain: ['Fight', 'Bag', '{#Mon}', 'Run'],
  bigMain: { moves: 'FIGHT', bag: 'BAG', party: '{#MON}', run: 'RUN' },
  useOn: (item) => `Use ${item} on which {#MON}?`,
  throwBall: (ball) => `You threw a ${ball}!`,
  wildStart: 'A wild {#MON} appeared!',
  wantsLearn: (mon, move) => `${mon} wants to learn ${move}.`,
  whichForget: 'Which move should be forgotten?',
  whichMon: 'Which {#MON} will you send out?',
  willSendOut: (trainer, mon) => `${trainer} is about to use ${mon}.`,
  changeMon: 'Will you change {#MON}?',
  whichTarget: (move) => `${move}: which target?`,
  whatWillDo: (mon) => `What will ${mon} do?`
}

export const UI_MSG: Record<Lang, UiMsg> = { fr: wordsDeep(fr), en: wordsDeep(en) } // jetons {#Mon}... remplacés à la lecture
