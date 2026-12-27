// Attaques de terrain, vélo, mécanismes des arènes et des cartes : commandes DS -> instructions du moteur.
import { sinnohMapId } from '../../../../shared/sinnoh'
import { SINNOH_DEFOG, SINNOH_STRENGTH } from '../../../../shared/sinnohFlags'
import type { Translate } from './types'

// 0 : éteindre, 1 : allumer, 2 : lire (dans la variable en 2e argument)
const FLAG_FUNCS: Record<number, number> = { 0x1cf: SINNOH_STRENGTH, 0x1d1: SINNOH_DEFOG }

// Mécanismes d'arène et de la Ligue liés au décor 3D (eau, plateformes, horloge, engrenages, ascenseurs) : la carte 2D
// reste franchissable sans eux, les scripts continuent.
const SCENERY = new Set([0x16f, 0x171, 0x172, 0x173, 0x174, 0x175, 0x25c, 0x25d, 0x23c, 0x2c9, 0x2bf, 0x11d, 0xc9])

export const translateField: Translate = (t) => {
  const { c, a, push, v } = t
  if (SCENERY.has(c.cmd)) return undefined
  switch (c.cmd) {
    case 0x25b: return push(['dslift']) // salle à plateforme mobile : sinnohMap n'y ferme aucun dénivelé
    case 0x11b: { // ascenseur : l'étage choisi devient la sortie (zone, porte, case)
      const to = sinnohMapId(a[0])
      return push(['setdynamicwarp', to.group, to.index, a[1], a[2], a[3]])
    }
    case 0x2ca: return push(['dsgym', 1]) // horloge de Vestigion
    case 0x170: return push(['dsgym', 0]) // bouton de Verchamps
    case 0x176: return push(['dsgym', 0, a[0]]) // bouton de Rivamar : sens du quart de tour
    case 0x160: return push(['setvar', v(0), 0]) // aucun partenaire ne gêne Surf ou Escalade
    case 0xbf: return push(['dsuse', 0]) // Escalade
    case 0xc0: return push(['dsuse', 1]) // Surf
    case 0xc1: return push(['dsuse', 2]) // Cascade
    case 0xc3: return push(['dsflash'])
    case 0xc4: return push(['dsdefog'])
    case 0xc5: return push(['dsfieldmove', v(0)]) // bandeau « le monstre utilise sa capacité »
    case 0x29e: return push(['setvar', v(1), 1]) // animation de l'obstacle : finie tout de suite
    case 0xc7: return push(['dsonbike', v(0)])
    case 0xc8: return push(['dssetbike', a[0]])
    case 0x1cf: case 0x1d1: {
      const flag = FLAG_FUNCS[c.cmd]
      if (a[0] === 2) return push(['dsflagget', flag, v(1)])
      return push([a[0] === 1 ? 'setflag' : 'clearflag', flag])
    }
    case 0x1d0: return a[0] === 2 ? push(['dsflashget', v(1)]) : a[0] === 1 ? push(['dsflash']) : undefined
  }
  return null
}
