import type { AbilityMsgKey, BattleTexts } from '@shared/battleTexts'
import { engineOf, type Reader } from './gbaMaps'
import { chr } from './gbaText'
import { titleCase } from './gbaNames'

// Textes de combat de dresseur, retrouvés par leur contenu (ROM française et USA : une liste de motifs par langue) :
// - « {20} veut se battre ! » et « {20} envoie {6} ! » : {20} = classe + nom du dresseur, {6} = monstre (codes du jeu) ;
// - noms des classes de dresseurs : entrées de 13 octets, la 81e est « RIVAL » (classe du rival, vérifiée sur la ROM, même mot dans les deux langues).
// Arguments des commandes FC (charmap de la 3e génération) : 04 couleurs = 3, 0B musique et 10 bruitage = 2, 07/09/0A/0F/15-18 = 0, autres 1.
const FC_ARGS: Record<number, number> = { 0x04: 3, 0x07: 0, 0x09: 0, 0x0a: 0, 0x0b: 2, 0x0f: 0, 0x10: 2, 0x15: 0, 0x16: 0, 0x17: 0, 0x18: 0 }
function encode(s: string): number[] {
  return [...s].map((c) => (c === ' ' ? 0 : c >= 'A' && c <= 'Z' ? 0xbb + c.charCodeAt(0) - 65 : 0xd5 + c.charCodeAt(0) - 97))
}

// `map` : code de substitution du jeu -> balise. Dans ces phrases : {20} {22} = dresseur, {23} = joueur, {0}/{6} = monstre ou somme.
export function template(r: Reader, start: number, map: Record<number, string> = { 0x20: '{TRAINER}', 0x06: '{MON}' }): string {
  let out = ''
  for (let i = 0; i < 200; i++) {
    const b = r.u8(start + i)
    if (b === 0xff) break
    if (b === 0xfd) {
      const code = r.u8(start + ++i)
      out += map[code] ?? ''
    } else if (b === 0xfe || b === 0xfa) out += '\n'
    else if (b === 0xfb) out += '\n\n'
    else if (b === 0xfc) i += 1 + (FC_ARGS[r.u8(start + i + 1)] ?? 1) // commande de texte (pause, musique...) et ses arguments
    else if (b === 0xb7) out += '₽'
    else out += chr(b) ?? ''
  }
  return out
}

function className(r: Reader, o: number): string | null {
  let s = ''
  for (let i = 0; i < 13; i++) {
    const b = r.u8(o + i)
    if (b === 0xff) return s.length > 0 ? s : null
    const c = chr(b)
    s += c ?? '?'
  }
  return null
}

// Début de la chaîne qui précède `at` (la chaîne précédente se termine par 0xFF).
function prevStart(r: Reader, at: number): number {
  let i = at - 2
  while (i > 0 && r.u8(i) !== 0xff) i--
  return i + 1
}

function after(r: Reader, at: number): number {
  let i = at
  while (r.u8(i) !== 0xff && i < at + 300) i++
  return i + 1
}

// Textes de rappel et de fin de combat (retrouvés par leur contenu, une liste de motifs par langue : FR puis US).
// Chaque motif est la fin d une phrase caractéristique ; le premier trouvé dans la ROM gagne.
function extractEnd(r: Reader): Partial<BattleTexts> {
  const out: Partial<BattleTexts> = {}
  const find = (pats: number[][]): number => {
    for (const p of pats) {
      const i = r.rom.indexOf(Buffer.from(p))
      if (i >= 0) return i
    }
    return -1
  }
  const retire = find([
    [0xfd, 0x20, 0x00, ...encode('retire'), 0xfe, 0xfd, 0x00, 0xab, 0xff],
    [0xfd, 0x20, 0x00, ...encode('withdrew'), 0xfe, 0xfd, 0x00, 0xab, 0xff]
  ])
  if (retire >= 0) out.retires = template(r, retire, { 0x20: '{TRAINER}', 0x00: '{MON}' })
  const mon = { 0x00: '{MON}' }
  // « Reviens, {MON} ! » / « {MON}, come back! » : 4 variantes qui se suivent (la première est juste avant en français, deux phrases plus haut en anglais)
  const comeBack = find([
    [...encode('Reviens'), 0xb8, 0x00, 0xfd, 0x00, 0xab, 0xff],
    [0xfd, 0x00, 0xb8, 0x00, ...encode('come back'), 0xab, 0xff]
  ])
  if (comeBack >= 0) {
    const ok = after(r, comeBack)
    out.recall = [prevStart(r, comeBack), comeBack, ok, after(r, ok)].map((o) => template(r, o, mon))
  }
  const money = { 0x23: '{PLAYER}', 0x00: '{MONEY}' }
  const wins = find([
    [0xfd, 0x23, 0x00, ...encode('remporte'), 0x00, 0xfd, 0x00, 0xb7, 0xab],
    [0xfd, 0x23, 0x00, ...encode('got'), 0x00, 0xb7, 0xfd, 0x00, 0xfe, ...encode('for winning')]
  ])
  if (wins >= 0) {
    out.wins = template(r, wins, money)
    const noMons = after(r, wins)
    out.lostNoMons = template(r, noMons, money)
    out.lostPanic = template(r, after(r, noMons), money)
  }
  const pay = find([
    [0xfd, 0x23, 0x00, ...encode('paye'), 0x00, 0xfd, 0x00, 0xb7],
    [0xfd, 0x23, 0x00, ...encode('paid'), 0x00, 0xb7, 0xfd, 0x00]
  ])
  if (pay >= 0) {
    out.lostPay = template(r, pay, money)
    out.lostOut = template(r, after(r, pay), money)
  }
  return out
}

// Table des textes de combat (gBattleStringsTable) : 374 pointeurs à la suite, le premier vers « {24} » seul
// (texte de défaite du dresseur, FD 24 FF). Même ordre en FR et en US : un texte = une place fixe (STRINGID - 12).
// Émeraude : 369 textes (mêmes places pour ceux utilisés ici).
const STR_COUNT = 374
const STR_MIN = 369
export function stringTable(r: Reader): number | null {
  const lose = Buffer.from([0xfd, 0x24, 0xff])
  for (let j = r.rom.indexOf(lose); j >= 0; j = r.rom.indexOf(lose, j + 1)) {
    const ptr = Buffer.alloc(4)
    ptr.writeUInt32LE(0x08000000 + j)
    for (let q = r.rom.indexOf(ptr); q >= 0; q = r.rom.indexOf(ptr, q + 1)) {
      if (q % 4 !== 0) continue
      let n = 0
      while (n < STR_COUNT && r.isPtr(r.u32(q + n * 4))) n++
      if (n >= STR_MIN) return q
    }
  }
  return null
}

// Noms des talents : 78 entrées de 13 octets, la première est « ------- » (talent 0), la 10e est Statik / Static (talent 9).
function abilityNames(r: Reader): string[] | null {
  const none = Buffer.from([0xae, 0xae, 0xae, 0xae, 0xae, 0xae, 0xae, 0xff])
  for (let i = r.rom.indexOf(none); i >= 0; i = r.rom.indexOf(none, i + 1)) {
    const names: string[] = []
    for (let k = 0; k < 78; k++) {
      const n = className(r, i + k * 13)
      if (n === null || n.includes('?')) break
      names.push(n)
    }
    if (names.length === 78) return names
  }
  return null
}

// Autres talents : place dans la table (STRINGID - 12) et rôle de chaque code du jeu dans la phrase.
// Codes : 0F attaquant, 10 défenseur, 11 monstre touché par l'effet, 13 monstre du script ; 18/19/1A/1B leurs talents ; 14 attaque ; 00/01 tampons.
const H = '{HOLDER}'
const T = '{TARGET}'
const A = '{ABILITY}'
const ABILITY_MSG: Record<AbilityMsgKey, [number, Record<number, string>]> = {
  intimidate: [193, { 0x13: H, 0x1a: A, 0x10: T }], // « {HOLDER}'s INTIMIDATE cuts {TARGET}'s ATTACK! »
  blockedIntimidate: [329, { 0x10: H, 0x19: A, 0x13: T, 0x00: '{X}' }], // Corps Sain contre Intimidation ({X} = Intimidation)
  noStatLoss: [194, { 0x13: H, 0x1a: A }],
  noLoss: [297, { 0x13: H, 0x1a: A, 0x00: '{X}' }], // Hyper Cutter, Regard Vif ({X} = stat)
  speedBoost: [182, { 0x13: H, 0x1a: A }],
  rain: [181, { 0x13: H, 0x1a: A }],
  sand: [296, { 0x13: H, 0x1a: A }],
  sun: [319, { 0x13: H, 0x1a: A }],
  rainDish: [295, { 0x0f: H, 0x18: A }],
  absorbHeal: [185, { 0x10: H, 0x19: A }], // Absorb Volt / Absorb Eau
  useless: [315, { 0x10: H, 0x19: A, 0x14: '{MOVE}' }],
  ineffective: [334, { 0x13: H, 0x1a: A }], // Garde Mystik
  noBurn: [293, { 0x11: H, 0x1b: A }],
  noPar: [187, { 0x11: H, 0x19: A }],
  noPsn: [189, { 0x11: H, 0x19: A }],
  awake: [107, { 0x10: H, 0x19: A }],
  noConfusion: [190, { 0x10: H, 0x19: A }],
  noLove: [188, { 0x10: H, 0x19: A }],
  traced: [196, { 0x13: H, 0x00: T, 0x01: A }], // Calque : {ABILITY} = talent copié sur {TARGET}
  tookAttack: [322, { 0x10: H, 0x19: A }],
  anchors: [192, { 0x10: H, 0x19: A }],
  damp: [184, { 0x10: H, 0x19: A, 0x0f: T, 0x14: '{MOVE}' }],
  blocks: [294, { 0x10: H, 0x19: A, 0x14: '{MOVE}' }],
  flashFire: [191, { 0x10: H, 0x19: A }],
  colorChange: [186, { 0x10: H, 0x19: A, 0x00: '{X}' }],
  levitate: [320, { 0x10: H, 0x19: A }],
  protectedBy: [183, { 0x10: H, 0x19: A }],
  stickyHold: [299, { 0x10: H, 0x19: A, 0x14: '{MOVE}' }],
  loafing: [266, { 0x0f: H }],
  liquidOoze: [301, {}]
}

// Messages des talents de contact (Statik, Point Poison, Corps Ardent, Pose Spore, Peau Dure, Joli Sourire).
// Places dans la table (vérifiées sur Rouge Feu FR et US) : codes {1A}/{19} = talent, {13}/{10} = porteur, {11}/{0F} = cible.
function extractAbilityTexts(r: Reader): Partial<BattleTexts> {
  const out: Partial<BattleTexts> = {}
  const names = abilityNames(r)
  if (names) out.abilityNames = names
  const table = stringTable(r)
  if (table === null) return out
  const at = (i: number, map: Record<number, string>): string => template(r, r.off(r.u32(table + i * 4)), map)
  const scr = { 0x1a: '{ABILITY}', 0x13: '{HOLDER}', 0x11: '{TARGET}' }
  out.abilityStatus = { slp: at(24, scr), psn: at(29, scr), brn: at(35, scr), frz: at(38, scr), par: at(44, scr) }
  const def = { 0x19: '{ABILITY}', 0x10: '{HOLDER}', 0x0f: '{TARGET}' }
  out.abilityHurt = at(195, def)
  out.abilityLove = at(298, def)
  const msgs: Partial<Record<AbilityMsgKey, string>> = {}
  for (const [key, [i, map]] of Object.entries(ABILITY_MSG)) msgs[key as AbilityMsgKey] = at(i, map)
  out.abilityMsg = msgs
  // Émeraude : STRINGID_DONTLEAVEBIRCH (227) -> place 215, fuite refusée au 1er combat (vérifié FR/US : romEmerald.test.ts)
  if (engineOf(r) === 'emerald') out.dontLeaveBirch = at(215, {})
  // Émeraude, capture guidée de Timmy : STRINGID_WALLYUSEDITEM 258, GOTCHAPKMNCAUGHTWALLY 268, YOUTHROWABALLNOWRIGHT 333
  if (engineOf(r) === 'emerald') out.wally = { usedItem: at(246, { 0x16: '{ITEM}' }), caught: at(256, { 0x06: '{MON}' }), throwNow: at(321, {}) }
  // Rouge Feu, leçon du vieil homme : STRINGID_OLDMANUSEDITEM 258, puis la phrase de capture ordinaire (267)
  if (engineOf(r) === 'firered') out.wally = { usedItem: at(246, { 0x16: '{ITEM}' }), caught: at(255, { 0x06: '{MON}' }), throwNow: '' }
  // météo du terrain au début du combat : STRINGID_ITISRAINING 272, SANDSTORMISRAGING 273, SUNLIGHTSTRONG 241 (mêmes n° RF / Émeraude)
  // STRINGID_PKMNHASNOMOVESLEFT 168 -> place 156 (B_ACTIVE_NAME_WITH_PREFIX = 0x12)
  out.noMovesLeft = at(156, { 0x12: '{MON}' })
  out.weatherStarts = { rain: at(260, {}), sandstorm: at(261, {}), sun: at(229, {}) }
  return out
}

export function extractBattleTexts(r: Reader): BattleTexts | null {
  // FR puis US : « {20} veut se battre ! » / « {20} wants to battle! », « envoie » / « sent out »
  const first = (pats: number[][]): number => {
    for (const p of pats) {
      const i = r.rom.indexOf(Buffer.from(p))
      if (i >= 0) return i
    }
    return -1
  }
  const w = first([
    [0xfd, 0x20, 0xfe, ...encode('veut se battre'), 0xab, 0xff],
    [0xfd, 0x20, 0xfe, ...encode('wants to battle'), 0xab, 0xff]
  ])
  const s = first([
    [0xfd, 0x20, 0x00, ...encode('envoie'), 0xfe, 0xfd, 0x06, 0xab, 0xff],
    [0xfd, 0x20, 0x00, ...encode('sent out'), 0xfe, 0xfd, 0x06, 0xab, 0xff]
  ])
  if (w < 0 || s < 0) return null
  const classNames = rivalClassTable(r) ?? emeraldClassTable(r)
  return classNames ? { classNames, wants: template(r, w), sendsOut: template(r, s), ...extractEnd(r), ...extractAbilityTexts(r) } : null
}

function namesAt(r: Reader, base: number, max: number): string[] {
  const names: string[] = []
  for (let k = 0; k < max; k++) {
    const n = className(r, base + k * 13)
    if (n === null) break
    names.push(titleCase(n))
  }
  return names
}

// Rouge Feu / Vert Feuille : on part de « RIVAL » (entrée 81, plus de 100 classes)
function rivalClassTable(r: Reader): string[] | null {
  const rival = Buffer.from([...encode('RIVAL'), 0xff])
  for (let i = r.rom.indexOf(rival); i >= 0; i = r.rom.indexOf(rival, i + 1)) {
    const base = i - 81 * 13
    if (base < 0) continue
    const names = namesAt(r, base, 120)
    if (names.length >= 100 && names[81] === 'Rival') return names
  }
  return null
}

// Émeraude : 66 classes ; les deux premières (dresseur 1 et 2) et celle du rival (0x32) portent le même nom
// (« DRESSEUR » / « {PKMN} TRAINER »), deux blocs de 13 octets identiques qui se suivent.
function emeraldClassTable(r: Reader): string[] | null {
  const rom = r.rom
  for (let base = 0; base + 26 <= rom.length; base++) {
    if (rom[base] === 0xff || rom[base] !== rom[base + 13] || rom.compare(rom, base, base + 13, base + 13, base + 26) !== 0) continue
    const names = namesAt(r, base, 80)
    if (names.length >= 60 && names.length < 100 && names[0] === names[0x32] && !names.slice(2).every((n) => n === names[0])) return names
  }
  return null
}
