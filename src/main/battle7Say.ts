// Phrases du journal (les nôtres, pas celles du jeu), une par événement typé.
import { STAT_NAMES7, statusText7, weatherText7 } from '@shared/battle7Text'
import type { Cause7, End7Reason, Effect7, Stat7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'

export const say = {
  turn: (n: number) => tr(`Tour ${n}`, `Turn ${n}`),
  enter: (name: string, side: string, forced: boolean) =>
    forced ? tr(`${name} est entraîné au combat !`, `${name} was dragged out!`) : side === 'p1' ? tr(`À toi, ${name} !`, `Go, ${name}!`) : tr(`L'adversaire envoie ${name} !`, `The opponent sends out ${name}!`),
  leave: (name: string) => tr(`${name} revient.`, `${name} comes back.`),
  move: (name: string, move: string) => tr(`${name} utilise ${move} !`, `${name} used ${move}!`),
  hit: (effect: Effect7, crit: boolean) =>
    [crit ? tr('Coup critique !', 'A critical hit!') : '', effect === 'super' ? tr('C’est super efficace !', 'It’s super effective!') : effect === 'resisted' ? tr('Ce n’est pas très efficace…', 'It’s not very effective…') : ''].filter(Boolean).join(' '),
  miss: (name: string) => tr(`${name} évite l'attaque !`, `${name} avoided the attack!`),
  immune: (name: string) => tr(`${name} n'est pas affecté.`, `${name} is unaffected.`),
  hurt: (name: string, cause: Cause7) => (cause.kind === 'move' ? '' : tr(`${name} perd des PV (${cause.name}).`, `${name} is hurt (${cause.name}).`)),
  heal: (name: string) => tr(`${name} récupère des PV.`, `${name} regained HP.`),
  status: statusText7,
  boost: (name: string, stat: Stat7, delta: number) =>
    delta > 0
      ? tr(`${STAT_NAMES7(stat)} de ${name} monte${delta > 1 ? ' beaucoup' : ''} !`, `${name}'s ${STAT_NAMES7(stat)} rose${delta > 1 ? ' sharply' : ''}!`)
      : tr(`${STAT_NAMES7(stat)} de ${name} baisse${delta < -1 ? ' beaucoup' : ''} !`, `${name}'s ${STAT_NAMES7(stat)} fell${delta < -1 ? ' sharply' : ''}!`),
  weather: weatherText7,
  effect: (name: string, on: boolean) => (on ? tr(`${name} prend effet.`, `${name} takes effect.`) : tr(`${name} prend fin.`, `${name} ended.`)),
  side: (name: string, side: string, on: boolean) => {
    const camp = side === 'p1' ? tr('ton camp', 'your side') : tr('le camp adverse', 'the opposing side')
    return on ? tr(`${name} : ${camp}.`, `${name} on ${camp}.`) : tr(`${name} disparaît de ${camp}.`, `${name} left ${camp}.`)
  },
  ability: (name: string, ability: string) => tr(`Talent de ${name} : ${ability}.`, `${name}'s Ability: ${ability}.`),
  item: (name: string, item: string, lost: boolean) => (lost ? tr(`${name} n'a plus : ${item}.`, `${name} lost its ${item}.`) : tr(`Objet de ${name} : ${item}.`, `${name}'s item: ${item}.`)),
  mega: (name: string, kind: 'mega' | 'primal' | 'ultra') =>
    kind === 'mega' ? tr(`${name} méga-évolue !`, `${name} Mega Evolved!`) : kind === 'primal' ? tr(`${name} retrouve sa forme primitive !`, `${name} underwent Primal Reversion!`) : tr(`${name} libère une lumière intense !`, `${name} burst into light!`),
  forme: (name: string) => tr(`${name} change de forme !`, `${name} changed form!`),
  zpower: (name: string) => tr(`${name} libère toute sa puissance Z !`, `${name} unleashes its Z-Power!`),
  fail: (name: string, reason: string) => {
    const why: Record<string, string> = {
      par: tr(`${name} est paralysé et ne peut pas agir !`, `${name} is paralyzed and can't move!`),
      slp: tr(`${name} dort.`, `${name} is asleep.`),
      frz: tr(`${name} est gelé.`, `${name} is frozen.`),
      flinch: tr(`${name} a la trouille !`, `${name} flinched!`),
      recharge: tr(`${name} doit se reposer.`, `${name} must recharge.`)
    }
    return why[reason] ?? tr('Mais cela échoue.', 'But it failed.')
  },
  faint: (name: string) => tr(`${name} est K.O. !`, `${name} fainted!`),
  end: (winner: string | null, reason: End7Reason) => {
    if (reason === 'run') return tr('Tu prends la fuite.', 'You got away.')
    const head = reason === 'forfeit' ? tr('Abandon. ', 'Forfeit. ') : reason === 'limit' ? tr('Limite de tours atteinte. ', 'Turn limit reached. ') : ''
    return head + (winner === 'p1' ? tr('Tu gagnes !', 'You win!') : winner === 'p2' ? tr('Tu perds.', 'You lose.') : tr('Égalité.', 'It’s a tie.'))
  }
}
