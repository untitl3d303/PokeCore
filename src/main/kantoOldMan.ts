// Leçon de capture du vieil homme (Rouge Feu) : le combat guidé a besoin d'un monstre côté joueur pour le simulateur,
// mais dans le jeu il n'y en a pas. La vue envoyée à l'écran perd ce monstre, son entrée et les phrases qui le nomment.
import type { BattleView } from '@shared/battle'

export function oldManView(view: BattleView): BattleView {
  const name = view.player?.name.toLowerCase()
  const names = (s: string | undefined): boolean => !!name && !!s && s.toLowerCase().includes(name)
  return {
    ...view,
    player: null,
    party: [],
    log: view.log.filter((l) => l.trim() !== '' && !names(l)),
    events: view.events.filter((e) => !(e.fx === 'enter' && e.side === 0) && !names(e.text))
  }
}
