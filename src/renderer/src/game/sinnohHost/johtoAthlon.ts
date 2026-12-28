// Pokéathlon, côté fenêtre : listes (prix, cartes), buveur de jus et écrans du Dôme. -1 = fermé (ou scène muette).
import { tr } from '@shared/lang/tr'
import { showPage } from '../marshViews'
import type { HostDeps, HostPart } from './types'

async function board(d: HostDeps, op: string, arg: number): Promise<number> {
  const scene = d.scene()
  if (!scene?.isReady()) return 0
  const view = await window.api.johtoJuice(op, arg)
  for (const png of view?.pages ?? []) await showPage(scene, png, 256, 192)
  return 0
}

export const johtoAthlonHost: HostPart = (op, args, d) => {
  if (op !== 'athlonpick' && op !== 'juicepick' && op !== 'athlonboard') return null
  if (d.silent) return -1
  const fail = (e: unknown): number => (console.error('[johto] pokéathlon', e), -1)
  if (op === 'juicepick') return d.pickParty?.([], tr('À qui le faire boire ?', 'Who will drink it?')).catch(fail) ?? -1
  if (op === 'athlonboard') return board(d, String(args[0]), Number(args[1])).catch(fail)
  return d.choose(args[0] as string[], true).catch(fail)
}
