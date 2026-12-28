// Rubans, foulards, Jardin Trophée et villa : commandes de Platine -> instructions du moteur. Essayé avant les autres sujets.
import type { Translate } from './types'

export const translateGifts: Translate = (t) => {
  if (t.stdMsg) return null // HeartGold : pas ici
  const { a, c, v, push } = t
  switch (c.cmd) {
    case 0x1ec: return push(['dstrophyadd'])
    case 0x1ed: return push(['dstrophyslot', v(0)])
    case 0x22f: return push(['dsribcount', v(0)])
    case 0x230: return push(['dsribhas', v(0), v(1), v(2)]) // (réponse, place, ruban)
    case 0x231: return push(['dsribgive', v(0), v(1)])
    case 0x232: return push(['dsribname', a[0], v(1)])
    case 0x23a: return push(['dsfootprint', v(0), v(1), v(2)]) // (a une empreinte, sorte, place)
    case 0x281: return push(['dscondition', v(0), v(1), v(2)]) // (place, qualité, réponse)
    case 0x2f0: return undefined // villa : les meubles sont posés à l'arrivée sur la carte
    case 0x30f: return push(['dsfurniture', v(0), v(1)])
  }
  return null
}
