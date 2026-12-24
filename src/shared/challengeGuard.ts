// Garde-fou des défis d'Émeraude (Zone de Combat, Tentes, Butte d'entraînement) : les scripts de la ROM finissent un défi à la sortie du
// bâtiment. Un joueur emmené ailleurs sans passer par eux (téléportation coop, menu développeur) garderait sinon ses menus bloqués, une
// infirmière sans effet ou un chronomètre qui tourne. À chaque carte : défi en cours hors de ses cartes = abandonné (série arrêtée).
import type { TentState } from './battleTent'
import { setActive, towerOf } from './frontier'
import { hallByKind, hallOf, setHallActive } from './frontierHalls'
import { PIKE_MAPS } from './frontierPike'
import { PYRAMID_MAPS } from './frontierPyramid'
import { DOME_MAPS } from './frontierDome'
import type { HillMaps, HillState } from './trainerHill'

type Here = { group: number; index: number }
const STATUS_RUNNING = [1, 99] // 1 : combat suivant préparé (couloir) ; 99 : dans la salle

const PIKE_RUN: number[] = Object.values(PIKE_MAPS) // bâtiments où l'équipe de défi (copies) existe, groupe de l'accueil

const PYRAMID_RUN: number[] = Object.values(PYRAMID_MAPS)
const DOME_RUN: number[] = Object.values(DOME_MAPS) // le Dôme n'a pas de copies à soigner, mais un tableau en cours

// Vrai si le défi vient d'être abandonné (état à sauvegarder).
export function dropTentChallenge(s: TentState | undefined, here: Here): boolean {
  if (!s || (!s.run && !STATUS_RUNNING.includes(s.status))) return false
  if (!s.lobby && !s.run) return false // pas de bâtiment connu : on ne touche à rien
  const inside = (!s.lobby || s.lobby.group === here.group) && (!s.run || (s.facility === 'fpyramid' ? PYRAMID_RUN : PIKE_RUN).includes(here.index)) && (s.facility !== 'fdome' || DOME_RUN.includes(here.index))
  if (inside) return false
  const lvl = s.lvlMode === 1 ? 1 : 0
  const h = hallByKind(s.facility)
  if (h) {
    const st = hallOf(s, h)
    setHallActive(st, h, st.mode, lvl, false)
  } else if (s.facility === 'tower') setActive(towerOf(s), towerOf(s).mode, lvl, false)
  s.run = undefined
  s.status = 0
  s.battleNum = 0
  return true
}

// Butte : accueil, étages, toit et monte-charge (juste après le toit) ; ailleurs, le défi s'arrête et le chronomètre aussi.
export function dropHillChallenge(s: HillState, maps: HillMaps, here: Here): boolean {
  if (!s.active && s.since === null) return false
  if (here.group === maps.entrance[0] && here.index >= maps.entrance[1] && here.index <= maps.roof[1] + 1) return false
  s.active = false
  s.since = null
  return true
}
