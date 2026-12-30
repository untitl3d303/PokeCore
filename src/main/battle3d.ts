// Combat affiché en 3D (Ultra-Soleil) : la seule fonction qui le décide. Affichage seulement, les règles ne changent pas.
import { arenaIn3d, in3d } from '@shared/battleStyle'
import { battleState } from './battleStyle'
import { arenaGen } from './nds/dsStore'

export { ultraSunReady } from './battleStyle'

/** « ce combat est en 3D » : choix « Ultra-Soleil », ou génération cochée que seul Ultra-Soleil montre */
export async function battleIn3d(): Promise<boolean> {
  const arena = arenaGen()
  const s = await battleState()
  return arena === null ? in3d(s.resolved) : arenaIn3d(s.choice, s.has.ultra, arena)
}
