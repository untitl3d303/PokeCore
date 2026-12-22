// Mise en scène : cartes, personnages, caméra, apparences : instructions « ds » jouées par runScript.
import type { MoveAct, Dir } from '../movement'
import { FOLLOW_MOVEMENT } from '../sinnohLooks'
import type { SinnohOp } from './types'

const DIRS: Dir[] = ['up', 'down', 'left', 'right'] // DS : 0 haut, 1 bas, 2 gauche, 3 droite
const FOLLOW = [48, 50] // types de mouvement DS « suit le joueur »

/** Type de mouvement DS -> numéro de shared/npcMove (même table que les habitants au chargement). */
export function sceneMovement(type: number): number {
  if (FOLLOW.includes(type)) return FOLLOW_MOVEMENT
  if (type === 2) return 1 // regarde autour
  if (type === 3) return 2 // se promène
  if (type === 4) return 3
  if (type === 5) return 5
  if (type >= 6 && type <= 13) return 0x0f + (type - 6)
  if (type >= 14 && type <= 17) return 7 + (type - 14) // immobile, tourné d'un côté
  if (type === 18 || type === 19) return 0x17 + (type - 18)
  if (type >= 21 && type <= 44) return 0x1d + (type - 21)
  if (type === 45 || type === 46) return 0x0d + (type - 45)
  return 8 // immobile
}

export const scenesOp: SinnohOp = async (op, a, c) => {
  const { vars, host } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  switch (op) {
    case 'dspos': { // [variable x, variable z, origine x, origine z] : case dans la matrice, comme la DS
      const p = host.playerPos?.()
      vars[a[0]] = (p?.x ?? 0) + a[2]
      vars[a[1]] = (p?.y ?? 0) + a[3]
      return true
    }
    case 'dsoffset': vars[a[0]] = value(a[1]) - a[2]; return true // [variable, valeur DS, origine de la carte]
    case 'dsobjpos': host.setObjectPos?.(value(a[0]), value(a[1]) - a[3], value(a[2]) - a[4]); return true
    case 'dsobjdir': host.turnObject?.(value(a[0]), DIRS[value(a[1])] ?? 'down'); return true
    case 'dsobjmove': host.setObjectMovement?.(value(a[0]), sceneMovement(value(a[1]))); return true
    case 'dsvisible': host.setObjectHome?.(value(a[0]), { visible: a[1] === 1 }); return true
    case 'dsobjhome': host.setObjectHome?.(value(a[0]), { x: value(a[1]) - a[3], y: value(a[2]) - a[4] }); return true
    case 'dsobjhomedir': host.setObjectHome?.(value(a[0]), { dir: DIRS[value(a[1])] ?? 'down' }); return true
    case 'dsobjhomemove': host.setObjectHome?.(value(a[0]), { movement: sceneMovement(value(a[1])) }); return true
    case 'dssignpos': host.setSignPos?.(value(a[0]), value(a[1]) - a[3], value(a[2]) - a[4]); return true
    case 'dswarppos': host.setWarpPos?.(value(a[0]), value(a[1]) - a[3], value(a[2]) - a[4]); return true
    case 'dscamera': { // caméra libre posée à une case : elle part du joueur puis glisse jusque-là
      const p = host.playerPos?.()
      host.camera?.spawn()
      if (!p) return true
      const dx = value(a[0]) - a[2] - p.x
      const dy = value(a[1]) - a[3] - p.y
      const step = (d: Dir, n: number): MoveAct[] => Array.from({ length: Math.min(n, 64) }, () => ({ k: 'walk', d, frames: 1 }))
      const acts = [...step(dx < 0 ? 'left' : 'right', Math.abs(dx)), ...step(dy < 0 ? 'up' : 'down', Math.abs(dy))]
      if (acts.length) host.camera?.move(acts)
      return true
    }
    case 'dscameraend': host.camera?.remove(); return true
    case 'dsprevmap': vars[a[0]] = (await host.ds?.('prevzone')) ?? 0; return true
    case 'dsprewarp': await host.ds?.('prewarp'); return true
    case 'dsdw': await host.ds?.('dw', a[0], a[1], a[2]); return true // Monde Distorsion : dalle ou ascenseur
    case 'dsarrive': await host.ds?.('arrive', DIRS[value(a[0])] ?? 'down'); return true
  }
  return null
}
