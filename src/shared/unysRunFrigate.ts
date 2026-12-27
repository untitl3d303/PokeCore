// Scripts d'Unys, Frégate : tuyaux du labyrinthe (quatre par commutateur) et mot de passe de la passerelle.
import type { SinnohOp } from './sinnohRun/types'
import { ASK, UNYS_ASK } from './unysAsk'
import { unysState } from './unysState'

export const PANEL_COUNT = 16
export const PANEL_VARS = 0x7db0 // une par panneau, gardée : 1 s'il n'est plus comme au départ
const PER_SWITCH = 4
export const PASSWORDS = 5
const LETTERS = 10

/** Vrai si le tuyau est sorti (il fait un pont). */
export const panelOut = (vars: Record<number, number>, start: number[], i: number): boolean => (start[i] === 1) !== (vars[PANEL_VARS + i] === 1)

/** Majuscules et accents ne comptent pas. */
export const plainWord = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

export const unysFrigateOp: SinnohOp = async (op, a, c) => {
  const { vars, host } = c
  switch (op) {
    case 'u_panels': { // commutateur, premier habitant : ses quatre panneaux basculent
      for (let i = a[0] * PER_SWITCH; i < (a[0] + 1) * PER_SWITCH; i++) vars[PANEL_VARS + i] = vars[PANEL_VARS + i] ? 0 : 1
      return true
    }
    case 'u_panelshow': // premier habitant, puis l'état de départ : chaque panneau a deux dessins, sorti puis rentré
      for (let i = 0; i < PANEL_COUNT; i++) {
        const out = panelOut(vars, a.slice(1), i)
        host.showObject?.(a[0] + i, out)
        host.showObject?.(a[0] + PANEL_COUNT + i, !out)
      }
      return true
    case 'u_passindex': vars[a[0]] = ((await host.story?.(UNYS_ASK, [ASK.trainerId])) ?? 0) % PASSWORDS; return true
    case 'u_password': { // variable, puis les cinq mots : 1 si c'est celui de ce joueur
      c.decision()
      unysState(c).unread = false
      const typed: string[] = []
      await host.ds?.('password', LETTERS, typed)
      const mine = c.textAt(a[1 + (((await host.story?.(UNYS_ASK, [ASK.trainerId])) ?? 0) % PASSWORDS)])
      vars[a[0]] = typed[0] !== undefined && plainWord(typed[0]) === plainWord(mine) ? 1 : 0
      return true
    }
  }
  return null
}
