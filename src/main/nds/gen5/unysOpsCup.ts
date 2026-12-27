// Commandes du Tournoi mondial de Port Yoneuve : accueil (module 6) et arène (module 7). Ce qui dépend du tournoi choisi
// devient « u_pwt » (shared/unysRunPwt) avec, pour celui de l'histoire, les dresseurs que ses scripts désignent.
// Les téléchargements n'existent pas chez nous ; le palmarès se lit en phrases, pas sur son écran à deux écrans.
import type { IrInstr } from '../../../shared/scriptIr'
import { unysVar } from '../../../shared/unysFlags'
import { UNYS_CUP } from '../../../shared/unysRunCup'
import { isVar, TABLE, val, type Family, type Flow, type OpContext } from './unysOpKit'

const [ENTRANCE, STADIUM] = [6, 7]
const ENTRY_TEXTS = 668 // textes de l'accueil : la liste des tournois porte leur nom
const STORY_LABEL = 26
const NO_SLOT = 0xff
const ENTRANTS_LOOKS = 128
// Arène : liste de l'équipe (le menu la montre) et préparation de l'équipe adverse, sans rien à montrer
const SCENERY = new Set([1029, 1030, 1036, 1039])
const INTRODUCTION = 7 // parmi les huit phrases d'un participant

/** Textes du tournoi mondial, ajoutés au script : adresse de la première ligne de chaque liste. */
function banks(x: OpContext, stadium: boolean): number[] | null {
  const data = x.city.pwt()
  if (!data) return null
  const all = (file: number, count: number): number => {
    const first = x.text(file, 0, false, true)
    for (let i = 1; i < count; i++) x.text(file, i, false, true)
    return first
  }
  const party = all(data.banks.party, Math.max(...data.info.map((i) => i.name)) + 1)
  const species = x.name(TABLE.species, null)
  if (!stadium) return [0, 0, party, species]
  data.trainers.slice(0, ENTRANTS_LOOKS).forEach((t) => x.look(t.look)) // images des adversaires possibles
  return [all(data.banks.names, data.trainers.length), all(data.banks.lines, data.lineCount), party, species]
}

export const unysCupOps: Family = (c, x): Flow | null => {
  if ((x.plugin !== ENTRANCE && x.plugin !== STADIUM) || c.id < 1000) return null
  const a = c.args
  const stadium = x.plugin === STADIUM
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  const get = (slot: number, to = a[0]): Flow => push(['copyvar', unysVar(to), slot])
  const set = (slot: number): Flow => (isVar(a[0]) ? push(['copyvar', slot, unysVar(a[0])]) : push(['setvar', slot, a[0]]))
  const give = (to: number, value: number): Flow => push(['setvar', unysVar(to), value])
  const pwt = (...args: number[]): IrInstr => ['u_pwt', c.id, x.plugin, ...(banks(x, stadium) ?? [0, 0, 0, 0]), ...args]
  const run = (...args: number[]): Flow => push(pwt(...args))
  switch (c.id) {
    case 1002: return get(UNYS_CUP.created)
    case 1003: return set(UNYS_CUP.round)
    case 1004: return get(UNYS_CUP.round)
    case 1009: return set(UNYS_CUP.style)
    case 1010: return get(UNYS_CUP.style)
    case 1011: return set(UNYS_CUP.tournament)
    case 1012: return get(UNYS_CUP.tournament)
    case 1013: return set(UNYS_CUP.type)
    case 1014: return get(UNYS_CUP.type)
    case 1015: return set(UNYS_CUP.category)
    case 1016: return get(UNYS_CUP.category)
    case 1000: case 1001: case 1005: return run()
    case 1017: return run()
    case 1018: return run(val(a[0]), val(a[1]), unysVar(a[2]))
    case 1024: return run(unysVar(a[0]))
    case 1044: return run(a[0], val(a[1]), x.text(ENTRY_TEXTS, STORY_LABEL))
  }
  if (!stadium) {
    switch (c.id) {
      case 1006: case 1007: return run(val(a[0]), unysVar(a[1]))
      case 1008: return give(a[0], 1)
      case 1020: return run(unysVar(a[0]))
      case 1022: return give(a[1], NO_SLOT) // pas de trophées exposés
      case 1023: case 1031: for (const v of a) give(v, 0); return 'next'
      case 1025: return give(a[0], 0) // aucun tournoi téléchargé
      case 1026: case 1028: return 'next'
      case 1038: return run(val(a[0]))
      case 1046: case 1048: case 1057: case 1058: return run(unysVar(a[0]))
      case 1049: for (const v of a) give(v, 0); return 'next'
      case 1050: { // palmarès : [variable, titre, total, puis compteur et nom de chaque ligne] ; 0 = liste refermée
        const list = x.city.pwt()?.record
        if (!list) return give(a[0], 0)
        const at = (line: number): number => x.text(list.bank, line, false, true)
        return run(unysVar(a[0]), at(list.title), at(list.total), ...list.rows.flatMap(([record, line]) => [record, at(line)]))
      }
      case 1051: return give(a[1], 0)
    }
    return 'stop'
  }
  if (SCENERY.has(c.id)) return 'next'
  const data = x.city.cup()
  if (!data) return 'stop'
  const [first, ...others] = data.rounds
  const names = (): number[] => others.map((r) => x.name(TABLE.trainers, r.name) + r.name)
  const say = (line: number, actor?: number): Flow => {
    const texts = data.rounds.map((r) => x.text(data.bank, r.line * 8 + line, false, true))
    const box: IrInstr = actor === undefined ? ['u_box', 0] : ['u_box', 0, actor]
    return push(['u_next'], box, pwt(line, x.rival, ...texts), ['u_said'])
  }
  const screen = (mode: number): Flow => run(mode, x.rival, ...names(), first.cls, ...others.map((r) => r.cls))
  switch (c.id) {
    case 1019: return run(unysVar(a[0]))
    case 1031: return run()
    case 1032: return run(val(a[0]))
    case 1033: return run(val(a[0]), val(a[1]))
    case 1034: return run(a[0], val(a[1]))
    case 1035: case 1037: return c.id === 1035 ? run() : 'next' // l'échange est fait au moment du combat
    case 1040: return run(unysVar(a[0]), ...data.rounds.map((r) => r.look))
    case 1041: return say(a[0], val(a[1]))
    case 1042: return run(unysVar(a[0]), ...first.trainers, ...others.map((r) => r.trainers[0]))
    case 1043: return say(INTRODUCTION)
    case 1045: return run(val(a[0]), x.rival, ...names())
    case 1052: case 1060: return screen(val(a[0]))
    case 1053: return run(val(a[0]), x.rival, ...names(), first.cls, ...others.map((r) => r.cls), val(a[1])) // place, côté
    case 1047: case 1056: return run(val(a[0])) // tableau des matchs, foule
    case 1054: return run() // entrée en scène
    case 1055: return run(val(a[0]), val(a[1])) // lumières
  }
  return 'stop'
}
