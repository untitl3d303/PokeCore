// Essai du mode 2J scindé sans son écran du lanceur (développement seulement). POKECOOP_DUO=solo, ou invite:<n>[:prete]
// pour un vrai duo (« prete » = l'invité joue une sauvegarde du joueur principal). POKECOOP_DUO_PADS=2 : deux manettes.
import { app } from 'electron'
import type { TwinInput } from '@shared/twin'
import { openTwin } from './layout'

export function openTryout(): void {
  const [kind, id, lend] = (process.env['POKECOOP_DUO'] ?? '').split(':')
  if (app.isPackaged || !kind) return
  const pad = (index: number): TwinInput => ({ kind: 'pad', index })
  const inputs: [TwinInput, TwinInput] = process.env['POKECOOP_DUO_PADS'] === '2' ? [pad(0), pad(1)] : [{ kind: 'keyboard' }, pad(0)]
  void openTwin(kind === 'solo' ? { mode: 'solo', link: false, player: { kind: 'solo' }, inputs } : { mode: 'duo', link: false, player: { kind: 'guest', id: id ?? '', lend: lend === 'prete' }, inputs })
    .catch((e) => console.error('[partie 2] pas démarrée', e))
}
