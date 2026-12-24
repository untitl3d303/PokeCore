// Objets, argent, boutiques, noms : instructions « ds » jouées par runScript.
import { dsPocketOf, itemFromDs } from '../sinnohItems'
import { COIN_MAX } from '../johtoVoltorb'
import { fillDs } from '../sinnohOps'
import { SINNOH_BADGE, sinnohFlag } from '../sinnohFlags'
import type { SinnohOp } from './types'
import { takeDsBpDue } from './sinnohFrontierOp'

/** Drapeaux à nous, au-delà de ceux du jeu : objets cachés ramassés, plants de baies cueillis. */
export const SINNOH_HIDDEN = 0x70000
export const SINNOH_BERRY = 0x60000
// rang de boutique selon le nombre de badges (0 à 8)
const MART_RANK = [1, 2, 2, 3, 3, 4, 4, 5, 6]

export const itemsOp: SinnohOp = async (op, a, c) => {
  const { vars, host, state } = c
  const val = (v: number, isVar: number): number => (isVar ? vars[v] ?? 0 : v)
  const num = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[], fallback = 0): Promise<number> => (await host.story?.(name, args)) ?? fallback
  const text = (slot: number, ptr: number): void => {
    state.buffers[slot] = c.textAt(ptr).replace(/\n+/g, ' ')
  }
  switch (op) {
    case 'dsitem': { // 0 donner, 1 retirer, 2 place libre, 3 en avoir
      const id = itemFromDs(num(a[1]))
      const count = num(a[2])
      const due = a[0] === 0 ? takeDsBpDue() : 0 // payé en PCo : points et objet ensemble
      if (due) vars[a[3]] = (await c.host.ds?.('frontier', 'buyitem', id, count, due)) ?? 0
      else if (a[0] === 0) vars[a[3]] = id && (await story('additem', [id, count], 0)) ? 1 : 0
      else if (a[0] === 1) vars[a[3]] = await story('removeitem', [id, count])
      else if (a[0] === 2) { // pile de 999 au plus, 99 pour une CT ou CS (BAG_MAX du jeu)
        const max = num(a[1]) >= 328 && num(a[1]) < 428 ? 99 : 999
        vars[a[3]] = (await story('countitem', [id])) + count <= max ? 1 : 0
      }
      else vars[a[3]] = await story('checkitem', [id, count])
      return true
    }
    case 'dsistm': {
      const n = num(a[0])
      vars[a[1]] = n >= 328 && n < 428 ? 1 : 0
      return true
    }
    case 'dspocket': vars[a[1]] = dsPocketOf(num(a[0])); return true
    case 'dscount': vars[a[1]] = await story('countitem', [itemFromDs(num(a[0]))]); return true
    case 'dsheld': vars[a[1]] = await story('hasheld', [itemFromDs(num(a[0]))]); return true
    case 'dsflagvar': { // drapeau dont le numéro est dans une variable
      const f = num(a[0])
      c.flags.add(f >= SINNOH_BERRY ? f : sinnohFlag(f))
      return true
    }
    case 'dsbox': { // a : montrer / fermer / mettre à jour, argent ou jetons, x, y, somme, titre
      await c.host.ds?.('box', a[0], a[1], a[4] < 0 ? '' : c.textAt(a[4]), a[5] < 0 ? '' : c.textAt(a[5]))
      return true
    }
    case 'dsmoney': { // 0 gagner, 1 payer, 2 en avoir assez
      const amount = val(a[1], a[2])
      if (a[0] === 0) await story('addmoney', [amount])
      else if (a[0] === 1) await story('removemoney', [amount])
      else vars[a[3]] = await story('checkmoney', [amount])
      return true
    }
    case 'dscoins': { // 0 gagner, 1 payer, 2 combien, 3 reste-t-il de la place, 4 en avoir assez
      const amount = val(a[1], a[2])
      if (a[0] === 0) await story('addcoins', [amount])
      else if (a[0] === 1) await story('removecoins', [amount])
      else {
        const has = await story('checkcoins', [])
        vars[a[3]] = a[0] === 2 ? has : a[0] === 3 ? (has + amount <= COIN_MAX ? 1 : 0) : has >= amount ? 1 : 0
      }
      return true
    }
    case 'dsprize': { // a : rang, rang est une variable, sortie objet, sortie prix, puis les couples
      const at = 4 + 2 * val(a[0], a[1])
      vars[a[2]] = a[at] ?? 0
      vars[a[3]] = a[at + 1] ?? 0
      return true
    }
    case 'dsmart': {
      const badges = [0, 1, 2, 3, 4, 5, 6, 7].filter((n) => c.flags.has(SINNOH_BADGE + n)).length
      const items: number[] = []
      for (let i = 0; i + 1 < a.length; i += 2) if (MART_RANK[badges] >= a[i + 1]) items.push(a[i])
      c.decision()
      await host.mart?.(items)
      return true
    }
    case 'dsmartsp': {
      const want = num(a[0])
      for (let i = 1, k = 0; i < a.length; i += a[i] + 1, k++)
        if (k === want) {
          c.decision()
          await host.mart?.(a.slice(i + 1, i + 1 + a[i]))
          break
        }
      return true
    }
    case 'dsgmenu': state.menu = { dest: a[0], cancelable: a[1] !== 0, values: [], labels: [], base: a[2] }; return true
    case 'dsentry': { // menu à textes communs : le numéro d'entrée vise la banque commune
      const m = state.menu
      if (m?.base === undefined) return null
      m.values.push(num(a[0]))
      // entrée à trous (lot puis prix) : sur DS le prix est posé en colonne, ici après « : »
      const entry = c.textAt(m.base + (a[1] & 0xffff)).replace('}{DS', '} : {DS')
      m.labels.push(fillDs(entry, state).replace(/\n+/g, ' '))
      return true
    }
    case 'dsstr': text(a[0], a[1] + val(a[2], a[3])); return true
    case 'dsnum': state.buffers[a[0]] = a[1] < 0 ? '...' : String(a[1]); return true
    case 'dscounterpart': text(a[0], a[1] + (host.gender?.() === 1 ? 0 : 1)); return true
    case 'dstmname': { // [emplacement, banque des attaques, objet, variable ?, ...attaques des CT]
      const rank = val(a[2], a[3]) - 328
      text(a[0], a[1] + (a[4 + rank] ?? 0))
      return true
    }
    case 'dspartyspecies': text(a[0], a[1] + (await story('partyspecies', [val(a[2], a[3])]))); return true
    case 'dspartymovename': text(a[0], a[1] + (await story('partymoveat', [val(a[2], a[3]), val(a[4], a[5])]))); return true
    case 'dsstarter': { // a = [emplacement, banque des espèces, variable, qui : 0 joueur, 1 rival, 2 ami]
      const mine = vars[a[2]] ?? 0
      const trio = [387, 390, 393] // Tortipouss, Ouisticram, Tiplouf
      const at = trio.indexOf(mine)
      text(a[0], a[1] + (a[3] === 0 || at < 0 ? mine : trio[(at + a[3]) % 3]))
      return true
    }
    case 'dsfossilcount': {
      let total = 0
      for (const ds of a.slice(1)) total += await story('countitem', [itemFromDs(ds)])
      vars[a[0]] = total
      return true
    }
    case 'dsfossilspecies': { // [dest, objet, variable ?, objet 1, espèce 1, ...]
      const item = val(a[1], a[2])
      vars[a[0]] = 0
      for (let i = 3; i + 1 < a.length; i += 2) if (a[i] === item) vars[a[0]] = a[i + 1]
      return true
    }
    case 'dsfossilfind': { // le fossile qui fait atteindre le rang demandé
      const threshold = num(a[2])
      vars[a[0]] = 0
      vars[a[1]] = 0
      let total = 0
      for (let i = 0; i < a.length - 3; i++) {
        total += await story('countitem', [itemFromDs(a[3 + i])])
        if (total >= threshold) {
          vars[a[0]] = a[3 + i]
          vars[a[1]] = i
          break
        }
      }
      return true
    }
  }
  return null
}
