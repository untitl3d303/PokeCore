// Commandes de mise en scène des scripts d'Unys : personnages, fondus, caméra, portes, changements de carte, partenaire.
// Le terrain tourne à 30 images par seconde dans le jeu et à 60 chez nous : durées doublées.
import { ASK } from '../../../shared/unysAsk'
import type { IrInstr } from '../../../shared/scriptIr'
import { UNYS_RESERVED, unysVar } from '../../../shared/unysFlags'
import { movementOf } from '../gen4/sinnohPeople'
import type { Gen5Cmd } from './gen5Scripts'
import { isVar, val, type Family, type Flow, type Landing, type OpContext } from './unysOpKit'
import { unysMovementBytes } from './unysMoves'
import { unysMoveCode } from './unysPeople'

const PLAYER = 255
export const NEW_FRAME = 255 // passage « sur une case » de l'instruction de changement de carte
const [BLACK, WHITE] = [1, 2]
const WHITE_SCREENS = 12 // bits des fondus au blanc ; 3 : au noir
const TOP_SCREEN = 5 // un fondu qui ne touche que l'écran du bas ne se voit pas chez nous
const QUICK = [419, 420, 421, 422, 424]

const signed = (v: number): number => (v | 0) / 4096 / 16 // virgule fixe, 16 unités par case

export const WORLD_DONE = new Set([
  33, 100, 101, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 120, 179, 180, 190, 191, 192, 193, 194, 196, 211, 218, 219, 220, 295, 297, 319, 320, 321, 322, 323, 324, 325, 326, 327, 328,
  419, 420, 421, 422, 423, 424, 427, 428, 429, 430, 471, 472, 473, 591, 592, 593, 702, 744, 745
])

export function leave(x: OpContext, zone: number, to: Landing | null, dir: number): Flow {
  if (!to) return 'stop'
  x.push(['u_leave', zone, to.ox, to.oy], ['dsprewarp'], ['warpstay', to.group, to.index, NEW_FRAME, to.x, to.y], ['dsarrive', dir], ['u_arrived'])
  return 'next'
}

export const unysWorldOp: Family = (c: Gen5Cmd, x: OpContext) => {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  switch (c.id) {
    case 33: x.reserve(a[0]); return push(['setvar', UNYS_RESERVED, a[0]])
    // personnages
    case 100: {
      const list = x.moves(a[1])
      return list ? push(['u_move', val(a[0]), ...unysMovementBytes(list)]) : 'stop'
    }
    case 101: return push(['u_moved'])
    case 103: return push(['u_actorpos', val(a[0]), unysVar(a[1]), unysVar(a[2])])
    case 104: return push(['u_actorpos', PLAYER, unysVar(a[0]), unysVar(a[1])])
    case 105: { // x, z, sens, numéro, modèle, comportement
      const look = isVar(a[4]) ? null : x.look(a[4])
      return look === null ? 'stop' : push(['u_new', val(a[3]), look, val(a[0]), val(a[1]), val(a[2])])
    }
    case 106: return push(['u_ownflag', val(a[0]), unysVar(a[1])])
    case 107: return push(['u_show', val(a[0])])
    case 108: return push(['u_hide', val(a[0])])
    case 109: return push(['u_put', val(a[0]), val(a[1]), val(a[3]), val(a[4])])
    case 110: return push(['dsfacing', unysVar(a[0])])
    case 111: return push(['u_front', unysVar(a[0]), unysVar(a[1])])
    case 112: return push(['u_actorat', unysVar(a[0]), unysVar(a[1]), val(a[2]), val(a[4])])
    case 113: return push(['u_railpos', PLAYER, unysVar(a[0]), unysVar(a[1]), unysVar(a[2]), ...x.railSpots()])
    case 114: return push(['u_railpos', val(a[0]), unysVar(a[1]), unysVar(a[2]), unysVar(a[3]), ...x.railSpots()])
    case 124: return push(['u_railput', val(a[0]), val(a[1]), val(a[2]), ...x.railSpots()])
    case 546: return push(['u_ask', unysVar(a[0]), ASK.anville])
    case 548: return push(['u_ask', unysVar(a[2]), ASK.iv, val(a[0]), val(a[1])])
    case 90: return 'next' // mot à la mode (questionnaire des trains en ligne) : rien de choisi chez nous
    case 115: return isVar(a[1]) ? 'stop' : push(['u_behave', val(a[0]), movementOf(unysMoveCode(a[1]), 1)])
    case 120: return push(['u_exstate', unysVar(a[0])])
    case 591: return isVar(a[4]) ? 'stop' : push(['u_walk', val(a[0]), val(a[1]), val(a[2]), val(a[3]), a[4] * 2, val(a[5])])
    case 702: return isVar(a[4]) ? 'stop' : push(['u_slide', val(a[0]), val(a[1]), val(a[3]), a[4] * 2])
    // fondus : un noir (ou un blanc) reste jusqu'au fondu inverse
    case 179: return a[0] & TOP_SCREEN ? push(['u_fade', a[2] <= a[1] ? 0 : a[0] & WHITE_SCREENS ? WHITE : BLACK]) : 'next'
    case 744: return isVar(a[0]) ? 'stop' : push(['u_fade', a[0] === 1 ? BLACK : WHITE])
    case 745: return push(['u_fade', 0])
    case 420: case 428: return push(['u_fade', BLACK])
    case 422: case 430: return push(['u_fade', WHITE])
    case 427: case 429: return push(['u_fade', 0])
    case 180: case 423: return 'next' // un fondu est déjà attendu
    // caméra : à plat, seule la case visée est suivie ; la vue en 3D reçoit les valeurs de la ROM telles quelles
    case 319: return push(['u_camon'])
    case 320: return push(['u_camoff'])
    case 321: case 322: return push(['u_camx', 6, c.id - 321])
    case 323: return push(['u_cam', Math.floor(signed(a[3])), Math.floor(signed(a[5])), a[6] * 2, a[0], a[1], a[2] | 0, (a[3] | 0) / 4096, (a[4] | 0) / 4096, (a[5] | 0) / 4096])
    case 324: return push(['u_camback', a[0] * 2])
    case 327: return push(['u_camback', a[0] * 2, 1])
    case 325: return push(['u_camwait'])
    case 326: { // position toute faite : pas de case à suivre à plat
      const p = x.extra.camera(a[0])
      return p ? push(['u_camx', 1, p[0], p[1], p[2], p[3], p[4], p[5], a[1], p[6]]) : 'next'
    }
    case 328: return push(['u_shake', isVar(a[2]) || isVar(a[3]) ? 0 : Math.max(1, a[2] * a[3] * 2), ...a.slice(0, 8).map(val)])
    // portes du décor
    case 295: return push(['u_handle', unysVar(a[0]), val(a[2]), val(a[3])])
    case 297: return push(['u_prop', val(a[0]), val(a[1])])
    // changements de carte
    case 190: case 191: case 194: return leave(x, a[0], x.place(a[0], a[1], a[2]), a[3])
    case 193: return leave(x, a[0], x.place(a[0], a[1], a[2]), 1)
    case 196: return leave(x, a[0], x.place(a[0], a[1], a[3]), a[4])
    case 192: case 583: return leave(x, a[0], x.railPlace(a[0], a[1], a[2], a[3]), a[4])
    case 211: return push(['u_zone', unysVar(a[0])])
    case 471: return push(['u_signat', val(a[0]), val(a[1]), val(a[3])])
    case 472: {
      const [dx, dz] = isVar(a[0]) ? [0, 0] : x.extra.warpShift(a[0])
      return push(['u_warpat', val(a[0]), isVar(a[1]) ? val(a[1]) : a[1] + dx, isVar(a[3]) ? val(a[3]) : a[3] + dz])
    }
    case 473: {
      const id = isVar(a[0]) ? null : x.npc(a[0])
      return id === null ? 'stop' : push(['u_home', id, val(a[2]), val(a[4]), val(a[1])])
    }
    case 218: return push(['u_remap', val(a[0]), val(a[1])]) // la carte qui suit est relue
    // sortie « d'où l'on vient » : ici même, ou une case donnée
    case 219: return push(['u_exit'])
    case 220: {
      const to = [a[0], a[2], a[4]].some(isVar) ? null : x.place(a[0], a[2], a[4])
      return to ? push(['u_exit', to.group, to.index, to.x, to.y]) : 'stop'
    }
    // partenaire
    case 592: return push(['u_pair', val(a[0]), val(a[3]), val(a[4]), val(a[2]), ...x.partners()])
    case 593: return push(['u_unpair', val(a[0]), ...x.partners()])
  }
  return QUICK.includes(c.id) ? push(['u_fade', 0]) : null
}
