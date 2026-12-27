// Scripts d'Unys, ce qui touche à la partie : objets, argent, équipe, drapeaux, horloge, choix du premier monstre.
// Objets et argent attendent la fin du script (commitUnys) : un script coupé ne donne rien.
import { fillDs } from './sinnohOps'
import { itemFromUnys } from './unysItems'
import { unysTaken } from './unysDaily'
import { SINNOH_BADGE } from './sinnohFlags'
import type { SinnohOp } from './sinnohRun/types'
import { ASK, PARAM, UNYS_ASK, UNYS_HEAL } from './unysAsk'
import { unysBeaten, unysFlag, UNYS_SYSTEM } from './unysFlags'
import { unysSeason } from './unysSeason'
import { commitUnys, unysState } from './unysState'

const NO_ONE = 255 // choix dans l'équipe annulé
const PARTY = 6
const PILE = 999

export const unysPlayOp: SinnohOp = async (op, a, c) => {
  const { vars, host, flags } = c
  const s = unysState(c)
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const story = async (name: string, args: number[]): Promise<number> => (await host.story?.(name, args)) ?? 0
  const ask = (...args: number[]): Promise<number> => story(UNYS_ASK, args)
  const setFlag = (f: number, on: boolean): void => {
    if (!f) return
    // le jeu ne montre ni ne cache personne quand un drapeau change : seulement à la prochaine entrée sur la carte
    const sys = host.sys
    const same = f === UNYS_SYSTEM.mon ? sys?.monGet : f === UNYS_SYSTEM.dex ? sys?.dexGet : f === UNYS_SYSTEM.shoes ? sys?.runShoes : undefined
    for (const g of same === undefined ? [f] : [f, same]) if (on) flags.add(g); else flags.delete(g)
  }
  switch (op) {
    case 'u_item': { // 0 donner, 1 retirer, 2 place libre, 3 en avoir assez ; objet, quantité, variable
      const id = itemFromUnys(value(a[1]))
      const n = value(a[2])
      const have = id ? (await story('countitem', [id])) + (s.items.get(id) ?? 0) : 0
      const ok = !!id && (a[0] === 0 || a[0] === 2 ? have + n <= PILE : have >= n)
      if (ok && a[0] < 2) s.items.set(id, (s.items.get(id) ?? 0) + (a[0] ? -n : n))
      vars[a[3]] = ok ? 1 : 0
      return true
    }
    case 'u_count': { // objet, variable
      const id = itemFromUnys(value(a[0]))
      vars[a[1]] = id ? (await story('countitem', [id])) + (s.items.get(id) ?? 0) : 0
      return true
    }
    case 'u_money': { // 0 gagner, 1 payer, 2 en avoir assez ; montant, variable
      const n = value(a[1])
      if (a[0] < 2) s.money += a[0] ? -n : n
      else vars[a[2]] = (await story('checkmoney', [Math.max(0, n - s.money)])) ? 1 : 0
      return true
    }
    case 'u_mon': { // variable, espèce, niveau (0 : œuf)
      const full = (await story('getpartysize', [])) >= PARTY
      const got = !full && (await story(a[2] ? 'givemon' : 'giveegg', a[2] ? [value(a[1]), value(a[2])] : [value(a[1])])) !== 2
      vars[a[0]] = got ? 1 : 0
      if (got) await commitUnys(c)
      return true
    }
    case 'u_starter': { // variable, puis les trois noms
      c.decision()
      const names = a.slice(1).map((t) => fillDs(c.textAt(t), c.state))
      vars[a[0]] = Math.max(0, (await host.choose?.(names, false)) ?? 0)
      return true
    }
    case 'u_ask': vars[a[0]] = await ask(a[1], ...a.slice(2).map(value)); return true
    case 'u_find': { // espèce, variable trouvé, variable place
      const at = await ask(ASK.find, value(a[0]))
      vars[a[1]] = at ? 1 : 0
      if (at) vars[a[2]] = at - 1
      return true
    }
    case 'u_heal': await story(UNYS_HEAL, []); return true
    case 'u_nickname': { // variable, place : 1 si un surnom a été validé
      c.decision()
      await host.ds?.('nickname', value(a[1]))
      vars[a[0]] = await ask(ASK.param, value(a[1]), PARAM.nickname)
      return true
    }
    case 'u_pick': { // variable choisi, variable place
      c.decision()
      const at = (await host.ds?.('pickMon')) ?? NO_ONE
      vars[a[0]] = at < PARTY ? 1 : 0
      vars[a[1]] = at < PARTY ? at : 0
      return true
    }
    case 'u_setflag': setFlag(a[2] ? unysFlag(value(a[1])) : a[1], a[0] === 1); return true // allumer ?, drapeau, « dans une variable »
    case 'u_flagin': vars[a[1]] = flags.has(unysFlag(value(a[0]))) ? 1 : 0; return true // drapeau dont le numéro est dans une variable
    case 'u_beaten': { // 0 effacer, 1 poser, 2 lire ; dresseur, variable
      const f = unysBeaten(value(a[1]))
      if (a[0] === 2) vars[a[2]] = flags.has(f) ? 1 : 0
      else setFlag(f, a[0] === 1)
      return true
    }
    case 'u_badge': setFlag(SINNOH_BADGE + value(a[0]), true); await story('unysbadgeteam', [value(a[0])]); return true
    case 'u_zone': vars[a[0]] = s.zone ?? 0; return true
    case 'u_clock': { // renseignement, variable(s)
      const d = new Date()
      const got = [[a[0] === 0 ? await ask(ASK.dayPart) : 0], [d.getDay()], [d.getMonth() + 1, d.getDate()], [d.getHours(), d.getMinutes()], [unysSeason()]][a[0]] ?? []
      got.forEach((v, i) => a[i + 1] !== undefined && (vars[a[i + 1]] = v))
      return true
    }
    case 'u_once': return unysTaken(flags, vars, a[0], a[1]) ? 'end' : true // objet caché déjà ramassé
  }
  return null
}
