// Commandes que les scènes d'un lieu demandent : appels vidéo, saut vers une case, médailles, sauvegarde, musique en morceaux de l'arène
// d'Ondes-sur-Mer, studio du Pokéwood (visite et histoire ; le film lui-même n'est pas joué).
import type { IrInstr } from '../../../shared/scriptIr'
import { unysVar } from '../../../shared/unysFlags'
import { UNYS_TEMP } from '../../../shared/unysRun'
import type { Gen5Cmd } from './gen5Scripts'
import { isVar, TABLE, val, type Family, type Flow, type OpContext } from './unysOpKit'

export const ACT_DONE = new Set([654, 123, 165, 311, 312, 341, 564, 620, 622, 719])

// Arène dont la musique perd un instrument à chaque dresseur battu : la piste k joue tant que la variable
// temporaire k - 1 est éteinte (c'est ce que le script de la zone y range).
const BAND_ZONE = 502
const BAND_VAR = 0x4000

const STUDIO = 10 // module du Pokéwood
/** Préparer ou ranger le studio, choisir la distribution : rien à montrer. */
const STUDIO_IGNORED = new Set([1004, 1007, 1011, 1012, 1014, 1022, 1026])
/** Réponses toujours nulles (aucun film gardé, aucun nouveau scénario) : commande -> rangs des variables. */
const STUDIO_ZERO: Record<number, number[]> = { 1006: [2], 1008: [0], 1009: [1], 1015: [2], 1016: [0], 1017: [1], 1019: [1, 2], 1020: [1] }
const PLAYER = 255
const FILM = 1000 // tourner le film : fini, sans l'avoir joué

export const unysActOps: Family = (c: Gen5Cmd, x: OpContext) => {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  if (x.plugin === STUDIO && c.id >= FILM) {
    if (STUDIO_IGNORED.has(c.id)) return 'next'
    const zero = STUDIO_ZERO[c.id]
    if (zero) return push(...zero.map((i): IrInstr => ['setvar', unysVar(a[i]), 0]))
    return c.id === FILM ? push(['setvar', unysVar(a[2]), 1]) : null
  }
  switch (c.id) {
    case 654: { // 6e arène : l'homme de l'entrée est soufflé dix cases plus bas, contre le joueur qui recule d'une
      const [px, pz] = [UNYS_TEMP + 1, UNYS_TEMP + 2]
      const down = (who: number, n: number, frames: number): IrInstr[] => [['u_actorpos', who, px, pz], ['u_calc', 1, pz, n], ['u_slide', who, px, pz, frames]]
      return push(...down(val(a[0]), 10, 60), ...down(PLAYER, 1, 4))
    }
    case 564: return push(['u_put', val(a[0]), val(a[1]), val(a[2]), val(a[3])]) // tombe du ciel sur la case (Heatran) : posé, sans la chute
    case 123: return push(['u_jump', val(a[0]), val(a[1]), val(a[3])]) // acteur, x, hauteur, z
    case 165: // cette piste joue-t-elle ?
      if (x.zone !== BAND_ZONE || isVar(a[1])) return push(['setvar', unysVar(a[0]), 0])
      return push(['u_push', unysVar(BAND_VAR + a[1] - 1)], ['u_const', 0], ['u_cmp', 1], ['u_pop', unysVar(a[0])])
    // sauvegarder : la vraie sauvegarde, avec ce que le script vient de donner ; jamais d'autre partie en travers
    case 311: return push(['u_commit'], ['dssave', unysVar(a[0])])
    case 312: return push(...a.map((v): IrInstr => ['setvar', unysVar(v), 0]))
    case 341: {
      const lines = isVar(a[0]) ? null : x.call(a[0])
      return lines ? push(['u_close'], ['dsbuffer', 0, x.player], ['u_call', a[0]], ...lines.flatMap((l): IrInstr[] => [['u_next'], ['u_face', l.face, l.length], ['message', l.at], ['u_said']]), ['u_close'], ['u_call', 0]) : 'stop'
    }
    case 620: return push(['u_text', a[0], x.name(TABLE.medals, isVar(a[1]) ? null : a[1]), val(a[1])])
    case 622: return push(['setvar', unysVar(a[1]), x.medals(a[0])])
    case 719: return push(['setvar', unysVar(a[3]), 0]) // liste des habitats : pas encore, donc jamais complète
  }
  return null
}
