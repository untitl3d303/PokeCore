// Textes de combat Platine au format BattleTexts (battle-text.json de la ROM GBA). La banque est reconnue à son contenu,
// les messages sont à une place fixe dans la banque. Une phrase existe en « à moi / sauvage / ennemi » : on prend la
// forme « à moi », le nom affiché porte déjà la précision.
import type { AbilityMsgKey, BattleTexts } from '@shared/battleTexts'
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { DS_LINES } from './gen4BattleLines'
import { TEXT_ARCHIVE } from './gen4Names'
import { readGen4Text } from './gen4Text'
import { trainerClassNames } from './gen4Trainers'

// Variables du jeu (commande:rang) : 101 surnom, 103 dresseur ou joueur, 105 talent, 106 attaque, 10d stat, 10f type, 136 somme.
type Roles = Record<string, string>

const HAT: Roles = { '105:1': '{ABILITY}', '101:0': '{HOLDER}' }
const HT: Roles = { ...HAT, '101:2': '{TARGET}' }

const ABILITY_MSG: Record<AbilityMsgKey, [number, Roles]> = {
  intimidate: [662, { ...HT, '10d:3': '{ATK}' }],
  blockedIntimidate: [727, { ...HT, '105:3': '{X}' }],
  noStatLoss: [669, HAT],
  noLoss: [704, { ...HAT, '10d:2': '{X}' }],
  speedBoost: [622, { ...HAT, '10d:2': '{SPE}' }],
  rain: [619, HAT],
  sand: [695, HAT],
  sun: [698, HAT],
  rainDish: [692, HAT],
  absorbHeal: [635, HAT],
  useless: [638, { ...HAT, '106:2': '{MOVE}' }],
  ineffective: [734, HAT],
  noBurn: [686, HAT],
  noPar: [644, HAT],
  noPsn: [650, HAT],
  awake: [329, HAT],
  noConfusion: [653, HAT],
  noLove: [647, HAT],
  traced: [679, { '101:0': '{HOLDER}', '101:1': '{TARGET}', '105:2': '{ABILITY}' }],
  tookAttack: [724, HAT],
  anchors: [659, HAT],
  damp: [628, { ...HT, '106:3': '{MOVE}' }],
  blocks: [689, { ...HAT, '106:2': '{MOVE}' }],
  flashFire: [656, HAT],
  colorChange: [641, { ...HAT, '10f:2': '{X}' }],
  levitate: [21, HAT],
  protectedBy: [625, HAT],
  stickyHold: [714, { ...HAT, '106:2': '{MOVE}' }],
  loafing: [828, { '101:0': '{HOLDER}' }],
  liquidOoze: [720, {}]
}

/** Ligne du jeu -> gabarit : variables remplacées, sauts d'écran en paragraphes, (le signe monétaire est déjà décodé) */
export function gen4Template(line: string, roles: Roles): string {
  return line
    .replace(/\{10e:\d+,\d+\} \{103:\d+,\d+\}/g, '{TRAINER}')
    .replace(/\{([0-9a-f]+):(\d+)[^}]*\}/g, (_m, cmd: string, i: string) => roles[`${cmd}:${i}`] ?? '')
    .replace(/[\r\f]/g, '\n\n')
    .trimEnd()
}

// La banque des textes de combat (Platine et HeartGold : mêmes places).
export const combatBank = (rom: NdsRom) => {
  const said = dsWord(rom)(/veut se battre/, /You are challenged by/)
  return (t: string[]): boolean => t.length > 1200 && said.test(t[970] ?? '')
}

/** Démonstration de capture faite par `who` (dresseur montré de dos) : les phrases du jeu, au format des autres jeux. */
export function gen4DemoTexts(rom: NdsRom, who: string, girl: boolean): { ask: string; throwNow: string; usedItem: string; caught: string } {
  const lines = rom.narc(TEXT_ARCHIVE).map(readGen4Text).find(combatBank(rom))
  if (!lines) throw new Error('banque de texte introuvable : combat')
  return {
    ask: gen4Template(lines[921], { '101:0': '{MON}' }),
    throwNow: gen4Template(lines[girl ? 1227 : 1226], {}),
    usedItem: gen4Template(lines[857], { '103:0': who, '108:1': '{ITEM}' }),
    caught: gen4Template(lines[867], { '101:0': '{MON}' })
  }
}

export function gen4BattleTexts(rom: NdsRom): BattleTexts {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const find = (what: string, ok: (t: string[]) => boolean): string[] => {
    const hit = banks.find(ok)
    if (!hit) throw new Error(`banque de texte introuvable : ${what}`)
    return hit
  }
  const w = dsWord(rom)
  const lines = find('combat', combatBank(rom))
  const abilities = find('talents', (t) => t.length === 124 && t[1] === w('Puanteur', 'Stench'))
  const stats = find('stats', (t) => t.length === 9 && t[0] === w('PV', 'HP') && t[1] === w('Attaque', 'Attack'))
  const speed = stats.find((s) => s === w('Vitesse', 'Speed')) ?? ''
  const at = (i: number, roles: Roles): string => gen4Template(lines[i], roles)
  const money: Roles = { '103:0': '{PLAYER}', '136:1': '{MONEY}' }
  const msgs: Partial<Record<AbilityMsgKey, string>> = {}
  for (const [key, [i, roles]] of Object.entries(ABILITY_MSG)) msgs[key as AbilityMsgKey] = at(i, roles).replace('{ATK}', stats[1]).replace('{SPE}', speed)
  const mon: Roles = { '101:0': '{MON}' }
  const sent: Roles = { '101:2': '{MON}' }
  return {
    classNames: trainerClassNames(rom).map((c) => c.replace(/\{[^}]*\}/g, '').trim()),
    wants: at(969, {}),
    sendsOut: at(972, sent),
    retires: at(989, sent),
    recall: [987, 985, 986, 988].map((i) => at(i, mon)),
    wins: at(33, money),
    lostNoMons: at(36, money),
    lostPay: at(35, money),
    lostOut: at(37, money),
    lostPanic: at(34, money),
    abilityNames: abilities.map((a, i) => (i === 0 ? '-------' : a)),
    abilityStatus: { slp: at(50, HT), psn: at(66, HT), brn: at(88, HT), frz: at(104, HT), par: at(123, HT) },
    abilityHurt: at(672, HT),
    abilityLove: at(707, HT),
    abilityMsg: msgs,
    ballThrow: { used: at(857, { '103:0': '{PLAYER}', '108:1': '{ITEM}' }), fails: [863, 864, 865, 866].map((i) => at(i, {})), caught: at(867, mon) },
    noMovesLeft: at(608, mon),
    lines: Object.fromEntries(Object.entries(DS_LINES).map(([key, [i, roles]]) => [key, at(i, roles)])),
    weatherStarts: { rain: at(872, {}), sandstorm: at(873, {}), sun: at(808, {}), hail: at(810, {}) }
  }
}
