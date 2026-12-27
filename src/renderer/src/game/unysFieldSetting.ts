// Les réglages cachés de la vue en 3D d'Unys, lus dans `localStorage`.
import { inUnys } from './unysTalk'

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
/** La 3D d'Unys, allumée au départ. `localStorage['pokecoop.unys3d'] = '0'`, puis relancer la partie : image à plat. */
export const unys3dWanted = (): boolean => inUnys() && read('pokecoop.unys3d') !== '0'
/** Échelle de rendu : 1 = la définition de l'écran. */
export const renderScale = (): number => Math.min(2, Math.max(0.25, Number(read('pokecoop.unys3dEchelle')) || 1))
