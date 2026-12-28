// Extras de HeartGold : diplômes du {#Dex}, salle des générateurs et envol de Peter. Essayé avant les autres sujets.
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const own = (n: number): number => HGSS_OWN + n

export const translateKeeps: Translate = ({ c, a, v, push }) => {
  switch (c.cmd) {
    // 0 : Johto, 1 : National ; le troisième (feuilles brillantes) n'est pas dessiné
    case own(0x1a9): return a[0] < 2 ? push(['dss_diploma', a[0]]) : undefined
    case own(0x2c6): return push(['jkgen']) // machines selon l'état des Électrode
    case own(0x307): return push(['jkfly', v(0), v(1)]) // le personnage et sa créature s'envolent
  }
  return null
}
