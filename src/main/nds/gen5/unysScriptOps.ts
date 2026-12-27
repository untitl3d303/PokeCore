// Une commande de script d'Unys -> instructions du moteur. Ce qui n'est pas ici arrête proprement le script (unysScripts).
// Les numéros et le sens des commandes ont été relevés sur la ROM ; les opérations « u_ » sont dans shared/unysRun.
import { unysOnceOps } from './unysOpsOnce'
import { lookSpeech } from './unysGenderSites'
import type { IrInstr } from '../../../shared/scriptIr'
import { ASK } from '../../../shared/unysAsk'
import { unysVar } from '../../../shared/unysFlags'
import { UNYS_TEMP } from '../../../shared/unysRun'
import type { Gen5Cmd } from './gen5Scripts'
import { ACT_DONE, unysActOps } from './unysOpsAct'
import { HOLLOW_DONE, unysHollowOps } from './unysOpsHollow'
import { TEACH_DONE, unysTeachOps } from './unysOpsTeach'
import { TRADE_DONE, unysTradeOps } from './unysOpsTrade'
import { DAY_DONE, unysDayOps } from './unysOpsDay'
import { CHECK_DONE, unysCheckOps } from './unysOpsCheck'
import { BOAT_DONE, unysBoatOps } from './unysOpsBoat'
import { unysHallOps } from './unysOpsHall'
import { unysCupOps } from './unysOpsCup'
import { unysSubwayOps } from './unysOpsSubway'
import { TRIAL_DONE, unysTrialOps } from './unysOpsTrial'
import { unysTreeOps } from './unysOpsTree'
import { CITY_DONE, unysCityOps } from './unysOpsCity'
import { FIGHT_DONE, unysFightOps } from './unysOpsFight'
import { SHORE_DONE, unysShoreOps } from './unysOpsShore'
import { SCENE_DONE, unysSceneOps } from './unysOpsScene'
import { unysFrigateOps } from './unysOpsFrigate'
import { LEAGUE_DONE, unysLeagueOps } from './unysOpsLeague'
import { unysLiftOps } from './unysOpsLift'
import { unysIcirrusOps } from './unysIcirrus'
import { unysRuinOps } from './unysRuins'
import { STATUE_DONE, unysStatueOps } from './unysOpsStatues'
import { SHOP_DONE, unysShopOps } from './unysOpsShop'
import { isVar, TABLE, val, type Flow, type OpContext } from './unysOpKit'
import { PLAY_DONE, unysPlayOps } from './unysOpsPlay'
import { unysWorldOp, WORLD_DONE } from './unysOpsWorld'

export const OWN_TEXTS = 0x400 // « le fichier de textes du script »
const STACK_CONDITION = 255

/**
 * Sans effet visible chez nous, sautées : sons, musiques, réglages de texte, commandes vides ; annonces sans fil et
 * réseau (316 à 318, 477, 628 à 630, 633) ; statistiques, sondages, médailles et rivaux de clairière (521, 551, 610, 611,
 * 625, 627, 671, 707, 709, 737) ; écran du bas (407 à 410) ; article ajouté au menu (231, le nôtre a tout), photo de l’équipe victorieuse (286) ; décors remis en place (296, 298 à 302), décor animé de
 * l'arène d'Ondes-sur-Mer (657, 658), préparation d'un écran plein (330, 331).
 */
export const IGNORED = new Set([
  0, 1, 6, 7, 51, 55, 152, 155, 158, 159, 160, 161, 162, 163, 164, 166, 167, 168, 169, 170, 171, 172, 201, 217, 222, 228, 231, 286, 296, 298, 299, 300, 301, 302, 316, 317, 318,
  330, 331, 407, 408, 409, 410, 477, 521, 551, 558, 565, 568, 570, 576, 577, 581, 582, 587, 588, 595, 610, 611, 625, 627, 628, 629, 630, 633, 657, 658, 671, 693, 707, 709, 737, 749
])

/**
 * Effets que le joueur verrait dans le jeu et que nous n'avons pas : sautés, l'histoire continue ; comptés à part.
 * Arène de Port Yoneuve : bruits et lumières des plateaux et conteneurs (390, 397).
 * Arène de Parsemille : souffle des ventilateurs (699).
 * Volucité : foule de la rue (308), toiles des cocons (616, 617). Arène de Méanville : projecteur et podium (602 à 607).
 */
export const SKIPPED = new Set([292, 390, 397, 699, 399, 400, 58, 59, 117, 118, 119, 122, 126, 143, 303, 304, 305, 337, 378, 379, 381, 589, 377, 412, 426, 575, 584, 199, 684, 720, 308, 602, 603, 604, 605, 607, 615, 617])

const WORD_TABLES: Record<number, number> = {
  77: TABLE.items, 78: TABLE.items, 79: TABLE.items, 81: TABLE.moves, 86: TABLE.types,
  87: TABLE.species, 88: TABLE.species, 89: TABLE.places, 97: TABLE.classes, 98: TABLE.classes, 666: TABLE.natures
}
// 38 ajoute, 39 retire, 41 et 42 copient, 43 à 45 ×, ÷, reste, 18 et 19 « et », « ou » -> opération de u_calc
const CALCS: Record<number, number> = { 18: 6, 19: 7, 38: 1, 39: 2, 41: 0, 42: 0, 43: 3, 44: 4, 45: 5 }

/** Commandes traduites (certaines s'arrêtent quand même, selon ce qu'on leur donne). */
export const DONE = new Set([
  ...WORLD_DONE, ...PLAY_DONE, ...FIGHT_DONE, ...SHOP_DONE, ...ACT_DONE, ...CITY_DONE, ...HOLLOW_DONE, ...TEACH_DONE, ...TRADE_DONE, ...DAY_DONE, ...CHECK_DONE, ...BOAT_DONE, ...SHORE_DONE, ...SCENE_DONE, ...STATUE_DONE, ...LEAGUE_DONE, ...SKIPPED, ...TRIAL_DONE, 391, 396, 398, 401, 616,
  2, 3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 25, 26, 27, 28, 29, 30, 31, 32, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45,
  46, 47, 48, 49, 50, 52, 53, 54, 56, 57, 60, 61, 62, 63, 67, 560, 68, 69, 70, 72, 73, 74, 75, 76, 77, 78, 79, 81, 83, 84, 86, 87, 88, 89, 92, 97, 98, 116, 656, 666
])

export function translateUnys(c: Gen5Cmd, x: OpContext): Flow {
  const a = c.args
  const push = (...ins: IrInstr[]): Flow => {
    x.push(...ins)
    return 'next'
  }
  // message dont le numéro est `id` dans `file` : dit, puis à lire avant de fermer la boîte
  // `box` : bords de la bulle (0 ordinaire, 1 cri, 2 pensée) ou 3, la fenêtre sombre des messages système
  const say = (file: number, id: number, sign = false, box = 0, actor?: number): Flow => {
    if (isVar(file)) { // donné par une variable : celui de la zone, vérifié en jouant
      push(['u_check', unysVar(file), x.zoneTexts, c.id])
      return say(x.zoneTexts, id, sign, box, actor)
    }
    const said: IrInstr = isVar(id) ? ['dsmsg', unysVar(id), x.wholeText(file, sign)] : ['message', x.text(file, id, sign)]
    return push(['u_next'], ...(sign ? [] : [(actor === undefined ? ['u_box', box] : ['u_box', box, actor]) as IrInstr]), said, ['u_said'])
  }
  const finish = (): Flow => {
    if (x.called) x.push(['return'])
    else x.push(['u_finish'], ['end'])
    return 'end'
  }
  if (IGNORED.has(c.id) || SKIPPED.has(c.id)) return 'next'
  if (c.id === 391 || c.id === 396 || c.id === 398 || c.id === 616) return unysLiftOps(c, x)!
  switch (c.id) {
    case 2: case 29: return finish()
    case 3: return push(['delay', a[0] * 2]) // images à 30 par seconde
    case 4: return push(['call', x.jump(a[0])])
    case 5: x.push(['return']); return 'end'
    case 8: return push(['u_const', a[0]])
    case 9: return push(['u_push', val(a[0])])
    case 10: return push(['u_pop', unysVar(a[0])])
    case 11: return push(['u_pop', 0])
    case 12: case 13: case 14: case 15: return push(['u_math', c.id - 11]) // + - × ÷
    case 17: return a[0] > 7 ? 'stop' : push(['u_cmp', a[0]])
    case 25: return push(['compare_var_to_value', unysVar(a[0]), a[1]])
    case 26: return push(['compare_var_to_var', unysVar(a[0]), unysVar(a[1])])
    case 27: case 28: {
      const to = x.common(a[0])
      return to === null ? 'stop' : push(['call', to])
    }
    case 30: x.push(['goto', x.jump(a[0])]); return 'end'
    case 31:
      if (a[0] === STACK_CONDITION) return push(['u_pop', UNYS_TEMP], ['compare_var_to_value', UNYS_TEMP, 1], ['goto_if', 5, x.jump(a[1])])
      return a[0] > 5 ? 'stop' : push(['goto_if', a[0], x.jump(a[1])])
    case 32: return a[0] > 5 ? 'stop' : push(['call_if', a[0], x.jump(a[1])])
    case 40: return push(['setvar', unysVar(a[0]), a[1]])
    case 18: case 19: case 38: case 39: case 41: case 42: case 43: case 44: case 45:
      return push(['u_calc', CALCS[c.id], unysVar(a[0]), val(a[1])])
    case 46: return push(['lockall'])
    case 47: return push(['releaseall'])
    case 48: case 54: case 57: case 62: case 63: case 68: case 70: return push(['u_close'])
    case 49: case 50: case 75: return push(['u_wait'])
    case 52: case 53: return say(OWN_TEXTS, a[0], false, 3)
    case 56: case 69: return say(OWN_TEXTS, a[0])
    case 74: return say(OWN_TEXTS, a[0], false, 1) // le cri
    case 60: return say(a[0], a[1], false, a[4], a[2]) // qui parle (la queue de la bulle), bords de la bulle
    case 61: return say(a[0], a[1], false, a[3])
    case 67: case 560: return push(['u_signboard', val(a[1]), c.id === 560 ? 1 : 0]), say(OWN_TEXTS, a[0], true) // message, style du panneau ; 560 : écriture ancienne
    case 72: // selon le sexe du joueur
      return isVar(a[1]) || isVar(a[2]) ? 'stop' : push(['u_next'], ['u_box', a[5] ?? 0], (lookSpeech(x.textFile, a[1]) ? ['u_msgg', x.text(OWN_TEXTS, a[1]), x.text(OWN_TEXTS, a[2]), 1] : ['u_msgg', x.text(OWN_TEXTS, a[1]), x.text(OWN_TEXTS, a[2])]), ['u_said'])
    case 73: return say(OWN_TEXTS, a[1], false, a[5] ?? 0) // selon la version : la blanche dit le premier des deux
    case 76: return push(['dsbuffer', a[0], x.player])
    case 656: return push(['dsbuffer', a[0], x.rival])
    case 77: case 78: case 79: case 81: case 86: case 87: case 88: case 89: case 97: case 98: case 666:
      return push(['u_text', a[0], x.name(WORD_TABLES[c.id], isVar(a[1]) ? null : a[1]), val(a[1])])
    case 83: case 84: return push(['dspartyname', a[0], val(a[1])])
    case 92: return push(['dsnumber', a[0], val(a[1])])
    case 188: return push(['u_ask', unysVar(a[0]), ASK.spot]) // l'objet trouvé sur une tache
    case 116: return push(['faceplayer']) // se regarder dans les yeux
  }
  return unysTreeOps(c, x) ?? unysSubwayOps(c, x) ?? unysTrialOps(c, x) ?? unysCupOps(c, x) ?? unysCityOps(c, x) ?? unysHallOps(c, x) ?? unysActOps(c, x) ?? unysFightOps(c, x) ?? unysHollowOps(c, x) ?? unysTeachOps(c, x) ?? unysTradeOps(c, x) ?? unysDayOps(c, x) ?? unysCheckOps(c, x) ?? unysOnceOps(c, x) ?? unysBoatOps(c, x) ?? unysShoreOps(c, x) ?? unysSceneOps(c, x) ?? unysStatueOps(c, x) ?? unysFrigateOps(c, x) ?? unysLeagueOps(c, x) ?? unysShopOps(c, x) ?? unysIcirrusOps(c, x) ?? unysRuinOps(c, x) ?? unysPlayOps(c, x) ?? unysWorldOp(c, x) ?? 'stop'
}
