// Zone de Combat : comptoir de la Tour, points de combat et guichets des deux jeux -> instructions « dsfr »
// (shared/sinnohRun/sinnohFrontierOp). HeartGold numérote quelques commandes à sa façon.
import { sinnohVar } from '../../../../shared/sinnohFlags'
import { HGSS_OWN, readHgssCommand } from '../../hgss/hgssScripts'
import { endsFlow, readCommand } from '../gen4Scripts'
import type { Translate, TranslateCtx } from './types'

const PICK_OPPONENTS = 52 // dernière question avant d'entrer : la série se joue ici, depuis l'accueil
const own = (n: number): number => HGSS_OWN + n
// Variables « défi en cours » du comptoir, relevées dans le script de chaque jeu (première, dernière)
const RUN_VARS = { platinum: [0x40d8, 0x40df], hgss: [0x414b, 0x4152] }
const SHOW = 0
const HIDE = 1
const UPDATE = 2

// Un achat ou une attaque suit-il ce retrait de points ? Alors les points partent avec lui.
function paysLater(t: TranslateCtx): boolean {
  const read = t.stdMsg ? readHgssCommand : readCommand
  for (let at = t.c.next, i = 0; i < 24; i++) {
    const c = read(t.buf, at)
    if (!c || endsFlow(c.cmd)) return false
    if (c.cmd === 0x7b || c.cmd === 0x2e9) return true // donner un objet, poser une attaque
    at = c.next
  }
  return false
}

// Points de combat, leur boîte, guichets : mêmes commandes dans les deux jeux, sauf la boîte et les maîtres
function translatePoints(t: TranslateCtx): 'end' | undefined | null {
  const { a, c, v, push } = t
  const box = (action: number): undefined => {
    const banks = t.items()?.banks
    push(['dsfrbox', action, banks && banks.bpLine >= 0 ? t.text(banks.menu, banks.bpLine) : -1])
    return undefined
  }
  switch (c.cmd) {
    case 0x297: return push(['dsfrbp', 0, v(0)])
    case 0x298: return push(['dsfrbp', 1, v(0)])
    case 0x299: return push(['dsfrbp', 2, v(0), paysLater(t) ? 1 : 0])
    case 0x29a: return push(['dsfrbp', 3, v(0), v(1)])
  }
  if (!t.stdMsg) {
    switch (c.cmd) {
      case 0x294: return box(SHOW)
      case 0x295: return box(HIDE)
      case 0x296: return box(UPDATE)
      case 0x2d8: return push(['dsfrshop', a[0]])
    }
    return null
  }
  switch (c.cmd) {
    case own(0x74): return a[0] === 1 ? box(SHOW) : null
    case own(0x76): return a[0] === 1 ? box(UPDATE) : null
    case own(0x28c): return push(['dsfrtutor', 0, v(0), v(1), v(2)]) // (case, maître, réponse)
    case own(0x28d): return push(['dsfrtutor', 1, v(0), v(1), v(3)]) // (case, maître, page, attaque choisie)
    case own(0x28f): return push(['dsfrtutor', 2, v(0), v(1)]) // (attaque, prix)
  }
  return null
}

export const translateFrontier: Translate = (t) => {
  // Usine de Combat : première commande de l'hôtesse propre à la zone ; tout le comptoir se joue côté jeu
  // (0x4004 : hôtesse du Multi). La banque de texte du script dit de quel bâtiment il s'agit.
  if (t.c.cmd === 0x313 && t.bank === t.items()?.banks.factoryCounter) {
    t.push(['dsfrfactory', 0x4004], ['closemessage'], ['releaseall'], ['end'])
    return 'end'
  }
  // Hall de Combat : même première commande, banque du comptoir du Hall (0x4004 : Multi)
  if (t.c.cmd === 0x313 && t.bank === t.items()?.banks.hallCounter) {
    t.push(['dsfrhall', 0x4004], ['closemessage'], ['releaseall'], ['end'])
    return 'end'
  }
  // Arcade de Combat : même première commande, banque de son comptoir
  if (t.c.cmd === 0x313 && t.bank === t.items()?.banks.arcadeCounter) {
    t.push(['dsfrarcade', 0x4004], ['closemessage'], ['releaseall'], ['end'])
    return 'end'
  }
  // Castel de Combat : de même
  if (t.c.cmd === 0x313 && t.bank === t.items()?.banks.castleCounter) {
    t.push(['dsfrcastle', 0x4004], ['closemessage'], ['releaseall'], ['end'])
    return 'end'
  }
  // panneaux des records (les deux jeux) : l'écran des records ; Scène : choix de la créature (Platine)
  if (t.c.cmd === 0x2c8) return t.push(['dsfrrecords', t.v(0), t.v(1), t.v(2)])
  if (t.c.cmd === 0x2de) return t.push(['dsfrhallmon', t.v(1), t.v(2)])
  const points = translatePoints(t)
  if (points !== null) return points
  const { a, c, v, push } = t
  const hgss = !!t.stdMsg
  // HeartGold : la question au comptoir a son propre numéro, et le 0x1dd de Platine y veut dire autre chose
  const cmd = !hgss ? c.cmd : c.cmd === own(0x19c) ? 0x1dd : c.cmd === 0x1dd ? -1 : c.cmd
  switch (cmd) {
    case 0x1da: return push(['dsfropen'])
    case 0x1db: return push(['dsfrmode', a[1]]) // reprise ou non, puis Solo, Duo, Multi...
    case 0x1dc: return undefined
    case 0x1df: case 0x1e0: return push(['setvar', v(0), 0])
    case 0x1dd: { // question, argument, variable de réponse
      if (a[0] !== PICK_OPPONENTS) return push(['dsfrask', a[0], v(1), v(2)])
      // les variables « défi en cours » du script repartent de zéro, pour que la carte ne rejoue rien ensuite
      const [first, last] = hgss ? RUN_VARS.hgss : RUN_VARS.platinum
      for (let n = first; n <= last; n++) push(['setvar', sinnohVar(n), 0])
      push(['dsfrrun'], ['closemessage'], ['releaseall'], ['end'])
      return 'end'
    }
    case 0x1ff: return push(['dsfrban', t.text(t.bank, a[0]), a[1]]) // refus avec les espèces interdites
  }
  return null
}
