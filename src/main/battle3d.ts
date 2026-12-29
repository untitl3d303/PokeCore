// Combat affiché en 3D (Ultra-Soleil) : la seule fonction qui le décide. Affichage seulement, les règles ne changent pas.
import { in3d } from '@shared/battleStyle'
import { battleState } from './battleStyle'

export { ultraSunReady } from './battleStyle'

/** « ce combat est en 3D » : choix « Ultra-Soleil », ou génération cochée que seul Ultra-Soleil montre */
export async function battleIn3d(): Promise<boolean> {
  return in3d((await battleState()).resolved)
}
