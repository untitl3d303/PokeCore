// Scripts communs, Centres, magasins, casino, accueil.
// Instructions « jo... » de Johto jouées par runScript (écrites par nds/hgss/ops/common).
import { sinnohFlag } from '../sinnohFlags'
import { SINNOH_BERRY } from './items'
import type { SinnohOp } from './types'

// numéro de drapeau lu dans une variable : déjà converti pour les objets au sol (même règle que « dsflagvar »)
const flagIn = (n: number): number => (n >= SINNOH_BERRY ? n : sinnohFlag(n))

// pension existante : noms des deux confiés (181), puis son état (182 : 2 = un seul, 3 = deux)
export const johtoCommonOp: SinnohOp = async (op, a, c) => {
  if (op === 'joveil') { // [personnage, 1 = caché mais toujours là]
    c.host.setObjectHome?.(a[0] >= 0x4000 ? c.vars[a[0]] ?? 0 : a[0], { veil: a[1] === 1 })
    return true
  }
  if (op === 'joradio') { // [variable de la réponse, air demandé] : la radio allumée répond
    c.vars[a[0]] = (await c.host.ds?.('joradio', a[1])) === 1 ? 1 : 0
    return true
  }
  if (op === 'joflagvar') { // [variable qui contient le numéro du drapeau, variable de la réponse]
    c.vars[a[1]] = c.flags.has(flagIn(c.vars[a[0]] ?? 0)) ? 1 : 0
    return true
  }
  if (op === 'joflagclear') { // [variable qui contient le numéro]
    c.flags.delete(flagIn(c.vars[a[0]] ?? 0))
    return true
  }
  if (op !== 'joDayTail') return null
  const names: string[] = ['', '']
  const ask = async (id: number, copy?: [number, number][]): Promise<number> => (await c.host.ds?.('daycare', id, 0, names, copy)) ?? 0
  await ask(181, [[0, 0], [1, 1]])
  c.state.buffers[0] = names[(await ask(182)) === 3 ? 1 : 0]
  c.vars[a[0]] = 0 // l'espèce ne sert qu'au cri
  return true
}
