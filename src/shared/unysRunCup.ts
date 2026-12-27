// Scripts d'Unys, Tournoi de Port Yoneuve : inscription, choix de l'équipe, tours et combats.
import type { SinnohOp } from './sinnohRun/types'
import { ASK, UNYS_ASK } from './unysAsk'
import { UNYS_TRAINER, unysVar } from './unysFlags'
import { cupVars, PWT_ASK, UNYS_PWT } from './unysPwt'
import { commitUnys } from './unysState'

/** Nos variables (0x7ca0 à 0x7cff), gardées dans la partie. */
export const UNYS_CUP = {
  created: 0x7ca0,
  tournament: 0x7ca1,
  round: 0x7ca2,
  category: 0x7ca3,
  style: 0x7ca4,
  type: 0x7ca5,
  wins: 0x7ca6,
  points: 0x7ca7, // Points de Combat gagnés (pas encore dépensables)
  fighting: 0x7ca8, // tour du combat en cours (0 : aucun) : la partie sait alors quelle équipe engager
  picks: 0x7cb0 // trois places de l'équipe, + 1
} as const
export const CUP_PICKS = 3
const FIRST_ROUND = 2 // tour 1 : inscrit ; 2 à 4 : les combats ; 5 : vainqueur
const PARTY = 6
const HATCHED = 1 // ASK.count : sans les œufs
const TRIES = 30
const PLAYER_PORTRAIT = 20

export const unysCupOp: SinnohOp = async (op, a, c) => {
  const { vars, host } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const ask = async (...args: number[]): Promise<number> => (await host.story?.(UNYS_ASK, args)) ?? 0
  const round = (): number => (vars[UNYS_CUP.round] ?? 0) - FIRST_ROUND
  /** Grand écran du stade : mode 0 les deux, 1 le joueur, 2 l'adversaire, 3 éteint ; a[from] : trois noms puis trois classes. */
  const screen = async (mode: number, from: number): Promise<void> => {
    const at = Math.min(2, Math.max(0, round()))
    await host.ds?.('unysstade', mode, a[from + 3 + at] ?? 0, c.textAt(a[from + at] ?? a[from]))
  }
  switch (op) {
    case 'u_cupSay': // phrase de l'adversaire du tour ; le nom du rival est son deuxième mot
      c.state.buffers[1] = c.textAt(a[0])
      await c.show(c.textAt(a[1 + round()] ?? a[1]))
      return true
    case 'u_cupScreen': await screen(value(a[0]), 1); return true
    case 'u_cupFace': await screen(value(a[0]) === PLAYER_PORTRAIT ? 1 : 2, 1); return true
    case 'u_cupNew': case 'u_cupEnd': // inscription ouverte ou fermée ; les victoires et les points restent
      if (op === 'u_cupEnd') await host.ds?.('unysstade', 3, 0, '')
      for (const k of [UNYS_CUP.tournament, UNYS_CUP.round, UNYS_CUP.style, UNYS_CUP.fighting, ...[0, 1, 2].map((i) => UNYS_CUP.picks + i)]) vars[k] = 0
      vars[UNYS_CUP.created] = op === 'u_cupNew' ? 1 : 0
      return true
    case 'u_cupEnter': // 0 : on peut choisir ; 3 : pas assez de monstres
      vars[a[0]] = (await ask(ASK.count, HATCHED)) >= CUP_PICKS ? 0 : 3
      return true
    case 'u_cupPick': { // trois choix dans la fenêtre d'équipe ; annuler : 0
      c.decision()
      const picks: number[] = []
      for (let i = 0; i < TRIES && picks.length < CUP_PICKS; i++) {
        const at = (await host.ds?.('pickMon')) ?? PARTY
        if (at >= PARTY) break
        if (!picks.includes(at) && !(await ask(ASK.egg, at))) picks.push(at)
      }
      const full = picks.length === CUP_PICKS
      picks.forEach((at, i) => (vars[UNYS_CUP.picks + i] = full ? at + 1 : 0))
      vars[a[0]] = full ? 1 : 0
      return true
    }
    case 'u_cupFoe': vars[a[0]] = a[1 + round()] ?? 0; return true // apparence de l'adversaire du tour
    case 'u_cupName': c.state.buffers[a[0]] = c.textAt(a[1 + round()] ?? a[1]); return true
    case 'u_cupFight': { // variable résultat (1 : gagné), trois rivaux selon le premier monstre, puis les deux autres
      const at = round()
      const enemy = at === 0 ? a[1 + (vars[unysVar(0x4030)] ?? 0)] : a[3 + at]
      if (at < 0 || at > 2 || enemy === undefined) return 'end'
      c.decision()
      vars[UNYS_CUP.fighting] = at + 1
      await commitUnys(c)
      await host.story?.(UNYS_PWT, [PWT_ASK.keep, ...cupVars(vars)])
      const won = host.trainerBattle ? await host.trainerBattle(UNYS_TRAINER + value(enemy), undefined, true) : true
      vars[UNYS_CUP.fighting] = 0
      vars[a[0]] = won ? 1 : 0
      return true
    }
  }
  return null
}
