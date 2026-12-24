// Début de l'histoire de Johto, côté fenêtre : le départ choisi au labo et le nom du rival.
import { JOHTO_STARTERS } from '@shared/johtoStarters'
import { tr } from '@shared/lang/tr'
import { setNameVars } from '../dialogBus'
import { showLabBalls } from '../labBalls'
import type { HostDeps, HostPart } from './types'

const DEFAULT_RIVAL = 'Silver'

// Même écran qu'à Sinnoh ; le monstre est créé aussitôt (le script du labo lit l'équipe juste après).
async function chooseStarter(d: HostDeps): Promise<number> {
  if (await window.api.partySlot(0)) return 0 // ancienne partie : le monstre est déjà là
  const labels = await window.api.sinnohStarter(-1)
  if (!labels) return 0
  // la machine aux Balls ; la liste de noms si elle ne peut pas être montrée
  let i = (await d.johtoStarterCase?.().catch(() => null)) ?? null
  if (i === null) {
    await d.message(tr('Choisis ton premier {#Mon}.', 'Choose your first {#Mon}.'))
    i = Math.max(0, await d.choose(labels, false))
  }
  if (await window.api.sinnohStarter(i)) return 0
  void showLabBalls(d.scene(), d.here()) // une Ball de moins sur la machine
  return JOHTO_STARTERS[i] ?? 0
}

async function nameRival(d: HostDeps): Promise<number> {
  const name = (await d.askName?.(tr('Comment s’appelle-t-il ?', 'What is his name?'), DEFAULT_RIVAL))?.trim().slice(0, 10) || DEFAULT_RIVAL
  await window.api.storyOp('johtorivalname', Array.from(name, (c) => c.charCodeAt(0)))
  setNameVars({ RIVAL: name })
  return 0 // 1 ferait reposer la question
}

export const johtoStartHost: HostPart = (op, _args, d) => {
  switch (op) {
    case 'johtoStarter': return d.silent ? 0 : chooseStarter(d)
    case 'johtoNameRival': return d.silent ? 0 : nameRival(d)
  }
  return null
}
