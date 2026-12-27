// Maîtres des capacités et acheteurs d'objets des scripts d'Unys : attaques oubliées, apprises ou retrouvées, comptoirs à
// Tessons, objet montré à quelqu'un, prix qu'il en donne.
import { tr } from './lang/tr'
import type { SinnohOp } from './sinnohRun/types'
import { ASK, UNYS_ASK } from './unysAsk'
import { itemFromUnys, itemToUnys } from './unysItems'
import { commitUnys, unysState } from './unysState'

const NONE = 255
const MOVES = 4
const HM_MOVES = [15, 19, 57, 70, 127, 291]
/** Comptoirs à Tessons : 246 rouges, 245 bleus, 244 jaunes, 243 verts. */
export const TUTOR_SHOPS = [246, 245, 244, 243]
const SHARDS = [72, 73, 74, 75]
/** Où le comptoir range sa réponse : issue (0 rien, 1 ne peut pas l'apprendre, 2 oui), attaque, place, prix. */
const DEAL = [0x400c, 0x400d, 0x400e, 0x400f]

export const unysTeachOp: SinnohOp = async (op, a, c) => {
  const { vars, host } = c
  const s = unysState(c)
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[]): Promise<number> => (await host.story?.(name, args)) ?? 0
  const ask = (...args: number[]): Promise<number> => story(UNYS_ASK, args)
  const window = async (name: string, ...args: number[]): Promise<number> => (await host.ds?.(name, ...args)) ?? NONE
  /** Prix d'un objet dans [objet, prix]... ; 0 : il n'en veut pas. */
  const price = (item: number, from: number): number => {
    for (let i = from; i + 1 < a.length; i += 2) if (a[i] === item) return a[i + 1]
    return 0
  }
  switch (op) {
    case 'u_replace': { // variable oubliée ?, variable rang, place, attaque à apprendre (0 : l'Effaceur, CS comprises)
      c.decision()
      const [slot, learn] = [value(a[2]), value(a[3])]
      let at = await window('pickMove', slot)
      while (learn && at < MOVES && HM_MOVES.includes(await ask(ASK.move, slot, at))) {
        await c.show(tr("Une capacité de CS ne s'oublie pas comme ça.", "HM moves can't be forgotten now."))
        at = await window('pickMove', slot)
      }
      vars[a[0]] = at < MOVES ? 1 : 0
      vars[a[1]] = at < MOVES ? at : 0
      return true
    }
    case 'u_learn': { // place, rang, attaque (0 : l'oublier)
      const [slot, at, move] = [value(a[0]), value(a[1]), value(a[2])]
      await story(move ? 'sinnohsetmove' : 'sinnohforget', move ? [slot, at, move] : [slot, at])
      return true
    }
    case 'u_remind': c.decision(); vars[a[0]] = (await window('remind', value(a[1]))) === 0 ? 0 : 1; return true
    case 'u_gift': { // variable, espèce, niveau, talent (3 : caché), sexe, nature + 1, objet, de N
      const full = (await story('getpartysize', [])) >= 6
      const got = !full && (await story('unysgift', a.slice(1).map(value))) === 1
      vars[a[0]] = got ? 1 : 0
      if (got) await commitUnys(c)
      return true
    }
    case 'u_tutormart': { // boutique, variable, adresse des noms d'attaques, puis pour chaque comptoir : longueur, [attaque, prix, bit]...
      const tutor = TUTOR_SHOPS.indexOf(value(a[0]))
      if (tutor < 0) return true
      c.decision()
      let at = 3
      for (let i = 0; i < tutor; i++) at += 1 + a[at] * 3
      const list = Array.from({ length: a[at] }, (_, i) => a.slice(at + 1 + i * 3, at + 4 + i * 3))
      vars[a[1]] = 1
      for (const v of DEAL) vars[v] = 0
      const own = await story('countitem', [itemFromUnys(SHARDS[tutor])])
      const labels = list.map(([move, cost]) => `${c.textAt(a[2] + move)} (${cost})`)
      for (;;) {
        const pick = (await host.choose?.(labels, true)) ?? -1
        if (pick < 0) return true
        const [move, cost, bit] = list[pick]
        if (own < cost) {
          await c.show(tr("Tu n'as pas assez de Tessons.", "You don't have enough shards."))
          continue
        }
        const slot = await window('pickMon')
        if (slot < 6) DEAL.forEach((v, i) => (vars[v] = [0, move, slot, cost][i]))
        if (slot < 6) vars[DEAL[0]] = (await ask(ASK.paid, tutor, bit, slot)) ? 2 : 1
        return true
      }
    }
    case 'u_bagpick': { // variable choisi ?, variable objet
      c.decision()
      await commitUnys(c)
      const item = itemToUnys((await host.ds?.('bagitem')) ?? 0)
      vars[a[0]] = item ? 1 : 0
      vars[a[1]] = item
      return true
    }
    case 'u_wants': { // variable, objets qu'il cherche
      let has = 0
      for (const n of a.slice(1)) {
        const id = itemFromUnys(n)
        if (id && (await story('countitem', [id])) + (s.items.get(id) ?? 0) > 0) has = 1
        if (has) break
      }
      vars[a[0]] = has
      return true
    }
    case 'u_price': vars[a[0]] = price(value(a[1]), 2); return true
    case 'u_pricetext': c.state.buffers[a[0]] = String(price(value(a[1]), 2)); return true
    case 'u_sellto': s.money += price(value(a[0]), 1); return true
    case 'u_userparam': { // variable, acteur, [numéro, valeur]...
      vars[a[0]] = price(value(a[1]), 2)
      return true
    }
  }
  return null
}
