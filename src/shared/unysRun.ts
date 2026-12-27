// Instructions propres aux scripts d'Unys (préfixe « u_ »), jouées par runScript à la suite de celles de Sinnoh :
// pile de calcul, calculs sur variables, noms dans les emplacements, attente des messages, et arrêt sans trace.
import type { SinnohOp } from './sinnohRun/types'
import { pronounOf } from './pronoun'
import { unysFightOp } from './unysRunFight'
import { unysShopOp } from './unysRunShop'
import { unysCupOp } from './unysRunCup'
import { unysPwtOp } from './unysRunPwt'
import { unysSubwayOp } from './unysRunSubway'
import { unysTrialOp } from './unysRunTrial'
import { unysTreeOp } from './unysRunTree'
import { unysHollowOp } from './unysRunHollow'
import { unysTeachOp } from './unysRunTeach'
import { unysRaftOp } from './unysRunRafts'
import { unysStatueOp } from './unysRunStatues'
import { unysFrigateOp } from './unysRunFrigate'
import { unysLeagueOp } from './unysRunLeague'
import { unysHallOp } from './unysRunHall'
import { unysCityOp } from './unysRunCity'
import { unysPlayOp } from './unysRunPlay'
import { unysDayOp } from './unysRunDay'
import { unysTradeOp } from './unysRunTrade'
import { unysStageOp } from './unysRunStage'
import { unysSceneOp } from './unysRunScene'
import { UNYS_RESERVED } from './unysFlags'
import { beginUnys, clearStage, commitUnys, stopUnys, unysState } from './unysState'

export const UNYS_TEMP = 0xf000 // variable de passage du compilateur (saut sur la pile)
export const UNYS_LOCAL = 0x8100 // variables propres au script (unysFlags) : vidées à chaque lancement
// Même ordre que le jeu : < = > <= >= != ou et.
const COMPARE: ((x: number, y: number) => boolean)[] = [
  (x, y) => x < y, (x, y) => x === y, (x, y) => x > y, (x, y) => x <= y, (x, y) => x >= y, (x, y) => x !== y,
  (x, y) => x === 1 || y === 1, (x, y) => x === 1 && y === 1
]
// 0 copie, 1 +, 2 -, 3 ×, 4 ÷, 5 reste, 6 et, 7 ou (sur 16 bits)
const CALC: ((x: number, y: number) => number)[] = [
  (_x, y) => y, (x, y) => x + y, (x, y) => x - y, (x, y) => x * y, (x, y) => (y ? Math.floor(x / y) : 0), (x, y) => (y ? x % y : 0),
  (x, y) => x & y, (x, y) => x | y
]

export const unysOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('u_')) return null
  const { vars, host, flags } = c
  const s = unysState(c)
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const wait = async (): Promise<void> => {
    if (!s.unread) return
    s.unread = false
    await host.waitButton?.()
  }
  switch (op) {
    case 'u_begin':
      for (const k of Object.keys(vars)) if (Number(k) >= UNYS_LOCAL) delete vars[Number(k)]
      beginUnys(c, a[0] ?? null, [a[1] ?? 0, a[2] ?? 0]) // zone, origine de sa carte
      return true
    case 'u_const': s.stack.push(a[0]); return true
    case 'u_push': s.stack.push(value(a[0])); return true
    case 'u_pushflag': s.stack.push(flags.has(a[0]) ? 1 : 0); return true
    case 'u_pop': {
      const v = s.stack.pop() ?? 0
      if (a[0]) vars[a[0]] = v & 0xffff
      return true
    }
    case 'u_math': case 'u_cmp': {
      const right = s.stack.pop() ?? 0
      const left = s.stack.pop() ?? 0
      s.stack.push(op === 'u_cmp' ? (COMPARE[a[0]]?.(left, right) ? 1 : 0) : CALC[a[0]](left, right) & 0xffff)
      return true
    }
    case 'u_calc': vars[a[1]] = CALC[a[0]](vars[a[1]] ?? 0, value(a[2])) & 0xffff; return true
    case 'u_flag': vars[a[1]] = flags.has(a[0]) ? 1 : 0; return true
    case 'u_text': c.state.buffers[a[0]] = c.textAt(a[1] + value(a[2])); return true
    case 'u_next': await wait(); return true // un nouveau message remplacerait celui qu'on n'a pas lu
    case 'u_said': s.unread = true; return true
    case 'u_wait': s.unread = false; await host.waitButton?.(); return true
    case 'u_close': await wait(); host.closeText?.(); return true
    // le pronom, sauf marque « l'autre héros parle » : l'apparence
    case 'u_msgg': await c.show(c.textAt(a[(a[2] ? (host.gender?.() === 1 ? 1 : 0) : pronounOf(host))])); return true
    case 'u_pronoun': vars[a[0]] = pronounOf(host); return true
    case 'u_read': s.unread = false; return true // la question ou le menu qui suit montre que le message a été lu
    case 'u_finish': // la fin du script rend toujours l'image et la caméra, sauf si un script réservé prend la suite
      await wait()
      host.closeText?.()
      if (!vars[UNYS_RESERVED]) await clearStage(c)
      await commitUnys(c)
      return true
    case 'u_commit': await commitUnys(c); return true
    case 'u_fade': // 0 : l'image revient ; 1 noir, 2 blanc
      if (!a[0] && !s.dark) return true
      if (a[0] && s.rode) return (s.rode = false), true // le trajet a été montré en 3D : pas de noir
      s.dark = a[0] !== 0
      await host.fade?.(a[0])
      return true
    case 'u_box': // argent : 0 montrer, 1 fermer, 2 mettre à jour
      s.box = a[0] !== 1
      await host.ds?.('box', a[0], 0, '', '')
      return true
    case 'u_check': return vars[a[0]] === a[1] ? true : stopUnys(c, a[2]) // fichier de textes attendu
    case 'u_stop': return stopUnys(c, a[0])
  }
  return (await unysSceneOp(op, a, c)) ?? (await unysPwtOp(op, a, c)) ?? (await unysSubwayOp(op, a, c)) ?? (await unysTrialOp(op, a, c)) ?? (await unysTreeOp(op, a, c)) ?? (await unysCupOp(op, a, c)) ?? (await unysFightOp(op, a, c)) ?? (await unysPlayOp(op, a, c)) ?? (await unysShopOp(op, a, c)) ?? (await unysHallOp(op, a, c)) ?? (await unysHollowOp(op, a, c)) ?? (await unysTeachOp(op, a, c)) ?? (await unysCityOp(op, a, c)) ?? (await unysRaftOp(op, a, c)) ?? (await unysStatueOp(op, a, c)) ?? (await unysFrigateOp(op, a, c)) ?? (await unysLeagueOp(op, a, c)) ?? (await unysTradeOp(op, a, c)) ?? (await unysDayOp(op, a, c)) ?? unysStageOp(op, a, c)
}
