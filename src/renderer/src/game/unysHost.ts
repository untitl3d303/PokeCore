// Mise en scène des scripts d'Unys, côté fenêtre : marche calculée, déplacements du joueur, partenaire, secousse.
import { setUnysBox } from './unysBox'
import { unysCurve } from './unysCurve'
import { unysCutin } from './unysCutin'
import { unysDemo } from './unysDemo'
import { unysScriptCam, unysScriptMech, unysScriptShake } from './unysFieldScene'
import { tr } from '@shared/lang/tr'
import type { MoveAct } from '@shared/movement'
import { FOLLOW_MOVEMENT } from '@shared/sinnohLooks'
import { unysRoute } from '@shared/unysRoute'
import { unysGlide } from '@shared/unysRunStage'
import type MapScene from './MapScene'
import { isSurfing } from './MapScene'
import { unysSignBoard } from './unysSign'
import { unysCall, unysCallFace } from './unysCallScreen'
import { unysStadium } from './unysStadiumCard'
import { unysScriptStadium } from './unysFieldScene'
import { unysAwardScreen, unysStadiumBoard } from './unysStadiumBoard'
import type { HostPart } from './sinnohHost/types'

const PLAYER = 255
const [THROUGH_PEOPLE, THROUGH_WALLS] = [1, 2]
const STILL = 8 // immobile, tourné vers le bas

const cellOf = (s: MapScene, id: number): { x: number; y: number } | null => (id === PLAYER ? s.getTile() : s.objectCell(id))

/** Chemin jusqu'à (x, y) ; `frames` négatif : durée totale d'une glissade en ligne droite. */
function walk(s: MapScene, id: number, x: number, y: number, how: number, frames: number, northFirst: boolean): void {
  const from = cellOf(s, id)
  if (!from) return
  if (frames < 0) return s.moveObject(id, unysGlide(x - from.x, y - from.y, -frames))
  const player = s.getTile()
  const blocked = (cx: number, cy: number): boolean => {
    if (!(how & THROUGH_PEOPLE) && (s.objectAt(cx, cy) || (id !== PLAYER && player.x === cx && player.y === cy))) return true
    return !(how & THROUGH_WALLS) && !s.objectAt(cx, cy) && !s.isFree(cx, cy, false, 0)
  }
  s.moveObject(id, unysRoute(from, { x, y }, northFirst, blocked).map((d): MoveAct => ({ k: 'walk', d, frames })))
}

export const unysHost: HostPart = (op, args, d) => {
  const n = args.map(Number)
  const s = d.silent ? null : d.scene()
  switch (op) {
    case 'walk':
      if (s) walk(s, n[0], n[1], n[2], n[3], n[4], n[5] === 1)
      return 0
    case 'curve': return s ? unysCurve(s, n) : 0 // le personnage, la case de base, puis la courbe
    case 'put': s?.dwPut(n[0], n[1]); return 0
    case 'unysbox': { // bulle : ses bords et, si quelqu'un parle, sa queue (le jeu montre 16 points par case, joueur au milieu)
      const from = s && n.length > 1 ? cellOf(s, n[1]) : null
      setUnysBox(n[0], from && s ? Math.min(232, Math.max(24, 128 + (from.x - s.getTile().x) * 16)) : null)
      return 0
    }
    case 'unyscall': return d.silent ? 0 : unysCall(n[0])
    case 'unysstadium': return d.silent ? 0 : unysScriptStadium(n[0], n[1], n[2], n[3], String(args[4] ?? ''))
    case 'unysboard': return d.silent ? 0 : unysStadiumBoard(n)
    case 'unysaward': return d.silent ? 0 : unysAwardScreen(n)
    case 'unysstade': return d.silent ? 0 : unysStadium(n[0], n[1], String(args[2] ?? ''))
    case 'unysface': return d.silent ? 0 : unysCallFace(n[0], n[1])
    case 'unyssign': return d.silent ? 0 : unysSignBoard(n[0], !!n[1])
    case 'actorpos': {
      const at = s && cellOf(s, n[0])
      if (at) (args[1] as number[]).push(at.x, at.y)
      return 0
    }
    case 'actorat': return s?.objectAt(n[0], n[1])?.localId ?? -1
    case 'exstate': return isSurfing() ? 2 : d.field?.onBike() ? 1 : 0
    case 'hallname': { // Galerie Concorde : mot à écrire, rangé dans la liste reçue
      if (d.silent || !d.askName) return 0
      const title = [tr('Nom de la galerie ?', 'Avenue name?'), tr('Ton titre ?', 'Your title?'), tr('Ton expression ?', 'Your phrase?'), tr('Ton cri du cœur ?', 'When impressed?')][n[0]] ?? ''
      return d.askName(title, '').then((name) => (name && (args[1] as string[]).push(name), 0))
    }
    case 'password': // Frégate : le mot est rendu dans la liste reçue ; rien si l'on renonce
      if (d.silent || !d.askName) return 0
      return d.askName(tr('Mot de passe ?', 'Password?'), '').then((word) => (word && (args[1] as string[]).push(word), 0))
    case 'bagitem': return d.silent || !d.bagPick ? 0 : d.bagPick(-1).then((n) => n ?? 0) // montrer un objet à quelqu'un
    case 'mech3d': return s ? unysScriptMech(args as (string | number)[]) : 0
    case 'cam3d': return s ? unysScriptCam(n) : 0
    case 'cutin3d': return s ? unysCutin(n[0], n[1] === 1) : 0
    case 'demo3d': return s ? unysDemo(n[0], n[1], d.here()) : 0
    case 'shake':
      if (s && n.length >= 9) unysScriptShake(n.slice(1))
      return s ? s.shakeScreen((n[0] * 1000) / 60, 0.006).then(() => 0) : 0
    case 'foe': // habitant, script à lui parler, nouvelle apparence (0 : la sienne) : dresseurs des stades
      if (n[2]) s?.showObject(n[0], true, n[2])
      s?.setObjectScript(n[0], n[1])
      return 0
    case 'pair': { // personnage, il suit ?, script à lui parler (adresse ; 0 : le même), celui dont il prend la place
      const from = s && n.length > 3 ? { at: s.objectCell(n[3]), dir: s.objectFacing(n[3]) } : null
      s?.setObjectMovement(n[0], args[1] ? FOLLOW_MOVEMENT : STILL)
      if (n[2]) s?.setObjectScript(n[0], n[2])
      if (from?.at) s?.setObjectPos(n[0], from.at.x, from.at.y)
      if (from?.dir) s?.turnObject(n[0], from.dir)
      return 0
    }
  }
  return null
}
