// Mise en scène : cartes, personnages, caméra, apparences : commandes DS -> instructions du moteur.
import { JOFX } from '../../../../shared/johtoDecor'
import { sinnohMapId } from '../../../../shared/sinnoh'
import type { Translate } from './types'

const CAMERA = 0xf1 // personnage « caméra » des scripts DS
const ENGINE_CAMERA = 127 // le même dans le moteur (gameProfile)
// DS : 0 haut, 1 bas, 2 gauche, 3 droite
const WHITE = 0x7fff
const TEMP_X = 0x8fe0 // variables temporaires (non sauvegardées) pour la case d'arrivée

// Sans effet visible ici : comptoirs déplacés, animations de porte, secousses et clignotements,
// sortie spéciale, partenaire (il suit grâce à son type de mouvement), attente de transition
const SKIPPED = new Set([0x161, 0x162, 0x18c, 0x25e, 0x261, 0x266, 0x283, 0x2cd, 0x1f8, 0x269, 0x26a, 0x308, 0x309, 0x6b, 0xbd])

export const translateScenes: Translate = (t) => {
  const { c, a, v, push } = t
  // Platine : 0x161/0x162 posent et retirent vraiment le partenaire (compilés plus loin)
  if (SKIPPED.has(c.cmd) && !(!t.stdMsg && (c.cmd === 0x161 || c.cmd === 0x162))) return undefined
  const { x: ox, z: oz } = t.origin(t.zone)
  switch (c.cmd) {
    // portes : 0x168 charge (carte, case, étiquette), 0x169 attend, 0x16a décharge, 0x16b ouvre, 0x16c ferme
    case 0x168: return push(['dsdoor', 0, a[4], v(2), v(3), a[0] * 32 - ox, a[1] * 32 - oz])
    case 0x169: case 0x16a: return push()
    case 0x16b: return push(['dsdoor', 1, a[0]])
    case 0x16c: return push(['dsdoor', 2, a[0]])
    case 0x23b: return push(['jofx', JOFX.heal, v(0)]) // soin au Centre : nombre de Balls (HeartGold : sa commande 487)
    case 0x5f: return push(['waitmovement', 0], ['waitmovement', ENGINE_CAMERA])
    case 0x5e: {
      if (a[0] !== CAMERA) return null
      const at = t.movement()
      return at === null ? 'stop' : push(['applymovement', ENGINE_CAMERA, at])
    }
    case 0x66: return push(['dscamera', v(0), v(1), ox, oz])
    case 0x67: return push(['dscameraend'])
    case 0x69: return push(['dspos', v(0), v(1), ox, oz])
    // 0x186, 0x188, 0x189 changent la fiche du personnage (sa prochaine apparition) ; 0x187 et 0x6d le personnage présent
    case 0x186: return push(['dsobjhome', v(0), v(1), v(2), ox, oz])
    case 0x187: return push(['dsobjpos', v(0), v(1), v(3), ox, oz], ['dsobjdir', v(0), v(4)])
    case 0x189: return push(['dsobjhomedir', v(0), v(1)])
    case 0x188: return push(['dsobjhomemove', v(0), v(1)])
    case 0x6d: return push(['dsobjmove', v(0), v(1)])
    case 0x18b: return push(['dssignpos', v(0), v(1), v(2), ox, oz])
    case 0x18a: return push(['dswarppos', v(0), v(1), v(2), ox, oz])
    case 0x1b1: return push(['dsvisible', v(0), 1])
    case 0x1b2: return push(['dsvisible', v(0), 0])
    case 0x190: return push(['delay', Math.min(a[0], 600) * 2])
    case 0x200: return push(['dsprevmap', v(0)])
    case 0xbc: { // transition, images, type (0 = vers la couleur, 1 = retour), couleur
      const white = a[3] === WHITE
      return push(['fadescreen', a[2] === 0 ? (white ? 2 : 1) : white ? 3 : 0, a[0] * a[1]]) // tours = paliers x tours par palier
    }
    case 0xbe: { // carte, (inutilisé), x, z, direction : le script continue sur la nouvelle carte
      if (a[0] >= 0x4000) return 'stop' // carte choisie par une variable (salles en ligne)
      const to = sinnohMapId(a[0])
      const at = t.origin(a[0])
      // case donnée par une variable (ascenseurs, Colonnes Lances) : ramenée à la carte pendant le script
      const local = (i: number, origin: number, temp: number): number => {
        if (a[i] < 0x4000) return a[i] - origin
        push(['dsoffset', temp, v(i), origin])
        return temp
      }
      const x = local(2, at.x, TEMP_X)
      const z = local(3, at.z, TEMP_X + 1)
      return push(['dsprewarp'], ['warpstay', to.group, to.index, 255, x, z], ['dsarrive', v(4)])
    }
  }
  return null
}
