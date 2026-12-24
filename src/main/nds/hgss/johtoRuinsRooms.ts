// Salles cachées des Ruines d'Alpha : dans trois salles, un geste devant le mur (objet ou capacité) joue un script que
// rien d'autre n'appelle. La 4e (Ho-Oh) s'ouvre en examinant le mur.
import { itemFromDs } from '../../../shared/sinnohItems'

const ROPE = 78
const WATER_STONE = 84

/** Nom de la carte -> geste (clé « ruins:... » de dsField) et numéro du script dans la carte. */
export function ruinsScripts(map: string): [string, number][] {
  if (map === 'D24R0202') return [[`ruins:item:${itemFromDs(ROPE)}`, 3]]
  if (map === 'D24R0204') return [['ruins:flash', 3]]
  if (map === 'D24R0206') return [[`ruins:item:${itemFromDs(WATER_STONE)}`, 3]]
  return []
}
