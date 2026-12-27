// Pension et petits services des scripts d'Unys qui changent la partie ou ouvrent une fenêtre.
import type { SinnohOp } from './sinnohRun/types'
import { UNYS_DAY, UNYS_HAPPY, UNYS_IV, UNYS_NAME } from './unysAsk'
import { commitUnys } from './unysState'

const SPECIALS = [184, 183, 187, 192] // pension : donner l'œuf, le laisser, confier, reprendre
const PARTY = 6
const CANCEL = 7
const NAME_LENGTH = 16
/** Demandes à la partie sans réponse : bonheur, valeur, forme, forme de Motisma (service de Sinnoh). */
export const SERVICES = { happy: 0, value: 1, form: 2, rotom: 3 } as const
const NAMES = [UNYS_HAPPY, UNYS_IV, 'unyssetform', 'sinnohsetform']

export const unysDayOp: SinnohOp = async (op, a, c) => {
  const { vars, host, state } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  /** Nom demandé à la partie lettre par lettre : elle ne répond que par des nombres. */
  const nameOf = async (kind: number, at: number): Promise<string> => {
    let name = ''
    for (let i = 0; i < NAME_LENGTH; i++) {
      const code = (await host.story?.(UNYS_NAME, [kind, at, i])) ?? 0
      if (!code) break
      name += String.fromCharCode(code)
    }
    return name
  }
  switch (op) {
    case 'u_service': await host.story?.(NAMES[a[0]], a.slice(1).map(value)); return true
    case 'u_dayact': // acte (voir SPECIALS), place
      c.decision()
      await commitUnys(c) // l'argent part avant que le monstre revienne
      await host.story?.(UNYS_DAY, [SPECIALS[a[0]], value(a[1])])
      return true
    case 'u_dayselect': { // variable : place choisie, 7 si on renonce
      c.decision()
      const at = (await host.ds?.('pickMon')) ?? CANCEL
      vars[a[0]] = at < PARTY ? at : CANCEL
      return true
    }
    case 'u_dayname': state.buffers[a[0]] = await nameOf(1, value(a[1])); return true // emplacement de texte, pensionnaire
    case 'u_gymname': state.buffers[a[0]] = await nameOf(2 + a[0], value(a[1])); return true // rang (et emplacement de texte), Badge
    case 'u_tradename': state.buffers[a[1]] = await nameOf(0, value(a[0])); return true // échange passé, emplacement de texte
  }
  return null
}
