// Ascenseurs de Volucité et dresseurs qui changent dans les stades de Méanville, et quelques questions sans objet chez nous.
import type { IrInstr } from '../../../shared/scriptIr'
import { UNYS_COASTER, UNYS_RESERVED, unysVar } from '../../../shared/unysFlags'
import { HALL_WORD } from '../../../shared/unysRunHall'
import { UNYS_FOE_VARS } from '../../../shared/unysRunCity'
import { isVar, TABLE, val, type CityContext, type Family, type Flow, type OpContext } from './unysOpKit'
import { leave } from './unysOpsWorld'

export const CITY_DONE = new Set([285, 380, 449, 450, 451, 455, 460, 480, 481, 482, 483, 484, 485, 543, 544, 563, 585, 586, 614, 667, 727])

const OWN = 0x400 // le fichier de textes du script
const TABLE_VAR = 0x7d80 // table d'ascenseur en cours (sa position dans le fichier)
const SEASON_RANK = 0x7d81
const APPLY = 0x7001 // valeur réservée : poser les dresseurs dès que la carte est là
const [SINGLE, SECOND] = [3000, 5000] // numéro de script d'un dresseur
const [AS_SECOND, AS_TRIPLE] = [200, 400] // ce que la variable d'un habitant retient, en plus de la fiche + 1
const NOTHING = 0xffff
const DOWN = 1
const AVENUE = 490 // la Galerie Concorde

const applied = new WeakMap<CityContext, IrInstr>()

/** Une suite d'instructions jouée seulement si la variable vaut `value`. */
const when = (x: OpContext, variable: number, value: number, code: IrInstr[]): void =>
  x.push(['compare_var_to_value', variable, value], ['call_if', 1, x.city.side([...code, ['return']])])

/** Ce qu'il faut pour que l'habitant dont la variable vaut `value` prenne ce script et cette apparence. */
function offer(x: OpContext, value: number, script: number, look: number): void {
  let apply = applied.get(x.city)
  if (!apply) {
    applied.set(x.city, (apply = ['u_foes'] as unknown as IrInstr))
    x.city.side([['setvar', UNYS_RESERVED, 0], apply, ['end']], APPLY)
  }
  const list = apply as unknown as (string | number)[]
  if (!list.some((v, i) => i % 3 === 1 && v === value)) list.push(value, x.city.foe(script), look)
}

export const unysCityOps: Family = (c, x): Flow | null => {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  switch (c.id) {
    case 285: return 'next' // monstre favori de la carte de dresseur : pas sur la nôtre
    case 460: case 563: case 586: case 614: return push(['setvar', unysVar(a[0]), 0]) // ni voisins de C-Gear, ni rival de clairière, ni visiteur étranger
    case 727: return push(['setvar', unysVar(a[1]), 0]) // Tour Union : aucun pays connu par le réseau
    // ascenseur : une fiche par étage (message, zone, x, y, z) ; la valeur choisie est le rang dans la table
    case 449: return x.floors?.has(a[0]) ? push(['setvar', TABLE_VAR, a[0]]) : null
    case 450:
      for (const [at, floors] of x.floors ?? []) {
        const entries = floors.flatMap(([line, zone], i): IrInstr[] => (zone === x.zone ? [] : [['dsentry', i, x.text(OWN, line)]]))
        when(x, TABLE_VAR, at, entries)
      }
      return 'next'
    case 451: {
      const choice = val(a[0])
      for (const [at, floors] of x.floors ?? []) {
        const inner: IrInstr[] = []
        const sub: OpContext = { ...x, push: (...ins) => void inner.push(...ins) }
        for (const [i, [, zone, fx, , fz]] of floors.entries()) {
          const go: IrInstr[] = []
          if (leave({ ...x, push: (...ins) => void go.push(...ins) }, zone, x.place(zone, fx, fz), DOWN) === 'stop') return 'stop'
          when(sub, choice, i, go)
        }
        when(x, TABLE_VAR, at, inner)
      }
      return 'next'
    }
    // stades : quels dresseurs sont là aujourd'hui
    case 481: case 482: return x.city.stadium() ? 'next' : 'stop'
    case 483: case 480: { // (classement, habitant, [second habitant], rang)
      const table = x.city.stadium()
      if (!table || a.some(isVar)) return 'stop'
      const [group, rank] = [a[0], a[a.length - 1]]
      const i = Math.max(0, table.findIndex((t) => t.group === group && t.rank === rank))
      const npcs = a.slice(1, -1)
      npcs.forEach((npc, k) => {
        const value = (k ? AS_SECOND : 0) + i + 1
        offer(x, value, (k ? SECOND : SINGLE) + table[i].trainer, 0)
        x.push(['setvar', UNYS_FOE_VARS + npc, value])
      })
      return push(['setvar', UNYS_RESERVED, APPLY])
    }
    case 484: { // trois habitants, puis les fiches tirées au sort : dresseur et apparence
      const table = x.city.stadium()
      if (!table) return 'stop'
      table.forEach((t, i) => offer(x, AS_TRIPLE + i + 1, SINGLE + t.trainer, x.look(t.model) ?? 0))
      a.slice(0, 3).forEach((npc, k) =>
        x.push(['u_calc', 0, UNYS_FOE_VARS + npc, val(a[3 + k])], ['u_calc', 1, UNYS_FOE_VARS + npc, AS_TRIPLE + 1]))
      return push(['setvar', UNYS_RESERVED, APPLY])
    }
    case 380: return push(['u_calc', 1, UNYS_COASTER + a[0], 1], ['u_calc', 5, UNYS_COASTER + a[0], 2], ['u_lever', a[0]]) // aiguillage des montagnes russes
    case 667: return push(['u_hallword', a[0], HALL_WORD.name, x.player, x.name(TABLE.places, AVENUE) + AVENUE])
    case 543: case 544: { // (rang, reçoit l'apparence ou le numéro du dresseur)
      const foes = x.city.seasons()
      if (!foes) return 'stop'
      if (!isVar(a[0])) return foes[a[0]] ? push(['setvar', unysVar(a[1]), c.id === 543 ? foes[a[0]].look : foes[a[0]].trainer]) : 'stop'
      const from = unysVar(a[0]) === unysVar(a[1]) ? SEASON_RANK : unysVar(a[0])
      if (from === SEASON_RANK) push(['copyvar', SEASON_RANK, unysVar(a[0])])
      foes.forEach((f, i) => when(x, from, i, [['setvar', unysVar(a[1]), c.id === 543 ? f.look : f.trainer]]))
      return 'next'
    }
    case 485: {
      const table = x.city.stadium()
      return table ? push(...table.map((t): IrInstr => ['u_beaten', 0, t.trainer])) : 'stop'
    }
    case 585: return push(['u_six', ...a.slice(0, 6).map((v) => (isVar(v) ? unysVar(v) : NOTHING))])
  }
  return null
}
