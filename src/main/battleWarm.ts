// Ce que le premier combat devait lire d'un coup (100 à 200 ms d'arrêt) : préparé pendant le chargement de la partie,
// par petits morceaux (le processus principal répond entre deux). Demandé avec l'habillage du combat (ipc.ts).
import { handlePlatineSound } from './platineSound'
import { loadAi } from './aiStore'
import { createWithMoves } from './dex'
import { emeraldMonAnim } from './gbaMonAnim'
import { activeRomPath } from './romStore'
import { isUnys, dsRegion, isSinnoh } from './sinnohPlay'
import { SINNOH_TRAINER } from '@shared/sinnohFlags'
import { UNYS_TRAINER } from '@shared/unysFlags'

let done = ''

export async function warmBattle(): Promise<void> {
  const path = await activeRomPath()
  const key = isUnys() ? 'unys' : isSinnoh() ? dsRegion() : (path ?? '')
  if (key === done) return
  done = key
  const steps: (() => Promise<unknown>)[] = [
    () => createWithMoves('pikachu', 5), // tables d'apprentissage (monstre jeté)
    () => loadAi()
  ]
  if (isUnys()) steps.push(() => handlePlatineSound({ op: 'battle', trainer: UNYS_TRAINER + 1 })) // fiches des dresseurs
  else if (isSinnoh()) steps.push(() => handlePlatineSound({ op: 'battle', trainer: SINNOH_TRAINER + 1 }))
  else steps.push(() => emeraldMonAnim(path, 1, false)) // Émeraude : tables d'entrée animée
  for (const step of steps) {
    await new Promise((r) => setImmediate(r))
    await step().catch((e) => console.error('préparation du combat :', e))
  }
}
