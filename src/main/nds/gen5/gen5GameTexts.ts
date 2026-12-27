// Phrases de combat, de Centre de soins, de pêche et de pension de la ROM Blanc 2, aux formats des autres jeux.
// Chaque fichier de texte est reconnu à son contenu ; une phrase introuvable reste absente (repli de l'appli).
import { dsWord } from '../dsLang'
import type { BattleTexts } from '@shared/battleTexts'
import type { DaycareTexts } from '@shared/daycare'
import type { FishTexts } from '@shared/fishing'
import type { NurseTexts } from '@shared/nurse'
import type { NdsRom } from '../ndsRom'
import { readText } from '../ndsText'
import { readNdsNames } from '../ndsNames'
import { readGen5Text, type Gen5Line } from './gen5Text'

const SYSTEM = 'a/0/0/2'
const STORY = 'a/0/0/3'

type Roles = Record<string, string> // « type de variable:emplacement » -> jeton de l'appli

/** Ligne du jeu -> gabarit : variables remplacées (les autres codes retirés), pages en paragraphes. */
export function gen5Template(line: Gen5Line | undefined, roles: Roles = {}): string {
  return (line ?? [])
    .map((p) => {
      if (p.kind === 'text') return p.text
      if (p.kind === 'newline') return '\n'
      if (p.kind === 'page') return '\f'
      if (p.kind === 'var') return roles[`${p.type.toString(16)}:${p.args[0]}`] ?? ''
      return ''
    })
    .join('')
    .replace(/\f\n?/g, '\n\n')
    .trimEnd()
}

const plain = (line: Gen5Line | undefined): string => (line ?? []).map((p) => (p.kind === 'text' ? p.text : p.kind === 'newline' ? '\n' : '')).join('')

const banksCache = new WeakMap<NdsRom, Map<string, Gen5Line[][]>>()
function banks(rom: NdsRom, archive: string): Gen5Line[][] {
  let byArc = banksCache.get(rom)
  if (!byArc) banksCache.set(rom, (byArc = new Map()))
  let got = byArc.get(archive)
  if (!got) {
    got = rom.narc(archive).map((b) => {
      try {
        return readGen5Text(b)
      } catch {
        return [] // fichiers à plusieurs blocs : pas ceux cherchés ici
      }
    })
    byArc.set(archive, got)
  }
  return got
}

/** Premier fichier dont les lignes données répondent aux motifs. */
function bank(rom: NdsRom, archive: string, marks: Record<number, RegExp>): Gen5Line[] | null {
  return banks(rom, archive).find((t) => Object.entries(marks).every(([i, re]) => re.test(plain(t[Number(i)])))) ?? null
}

/** Noms des classes de dresseur : le fichier qui commence par deux fois « Dresseur » puis « Gamin ». */
function classNames(rom: NdsRom): string[] {
  const w = dsWord(rom)
  const trainer = w(/^Dresseur/, /Trainer$/)
  const i = banks(rom, SYSTEM).findIndex((t) => trainer.test(plain(t[0])) && plain(t[2]) === w('Gamin', 'Youngster'))
  return i < 0 ? [] : readText(rom.narc(SYSTEM)[i])
}

// le jeu écrit la classe puis le nom ; {TRAINER} contient déjà les deux
const TRAINER = { '10e:0': '{TRAINER}', '100:1': '\u0000' }
const FOE = { ...TRAINER, '102:2': '{MON}' }
const PLAYER = { '100:0': '{PLAYER}', '204:1': '{MONEY}', '109:1': '{ITEM}' }

export function gen5BattleTexts(rom: NdsRom): BattleTexts | null {
  const w = dsWord(rom)
  const t = bank(rom, SYSTEM, w({ 9: /veulent se battre/, 65: /attrapé/, 85: /pleuvoir/ }, { 9: /You are challenged by/, 65: /was caught/, 85: /started to rain/ }))
  if (!t) return null
  const line = (i: number, roles: Roles): string => gen5Template(t[i], roles).replace(/ ?\u0000/g, '')
  const own = (i: number): string => line(i, { '102:0': '{MON}' })
  const spent = banks(rom, SYSTEM).flat().find((l) => w(/n'a plus de capacités!$/, /has no\nmoves left!$/).test(plain(l)))
  const moved = bank(rom, SYSTEM, w({ 231: /au milieu/, 233: /ennemi/ }, { 231: /to the center/, 233: /foe's/ })) // messages « sur un monstre » : le joueur, sauvage, ennemi
  return {
    shifted: moved ? [231, 232, 233].map((i) => gen5Template(moved[i], { '102:0': '{MON}' })) : undefined,
    rotated: [41, 39].map((i) => line(i, { '100:0': '{TRAINER}' })), // à droite, à gauche
    classNames: classNames(rom),
    abilityNames: readNdsNames(rom).abilities,
    wants: line(7, TRAINER),
    sendsOut: line(14, FOE),
    retires: line(30, FOE),
    recall: [27, 26, 28, 29].map(own),
    wins: line(58, PLAYER),
    lostNoMons: line(54, PLAYER),
    lostPanic: line(55, PLAYER),
    lostPay: line(56, PLAYER),
    lostOut: line(57, PLAYER),
    ballThrow: { used: line(33, PLAYER), fails: [61, 62, 63, 64].map((i) => line(i, {})), caught: line(65, { '101:0': '{MON}' }) },
    noMovesLeft: spent ? gen5Template(spent, { '102:0': '{MON}' }) : undefined,
    weatherStarts: { sun: line(84, {}), rain: line(85, {}), sandstorm: line(86, {}), hail: line(87, {}) }
  }
}

export interface Gen5ObeyTexts {
  refuse: string // il se blesse ensuite tout seul
  ignore: string[]
  nap: string
  asleep: string
}

/** Phrases de désobéissance ({MON}), à la suite dans le fichier des messages de combat. */
export function gen5ObeyTexts(rom: NdsRom): Gen5ObeyTexts | null {
  const t = bank(rom, SYSTEM, dsWord(rom)({ 188: /n'ob.it pas/, 193: /sieste/, 194: /dort/ }, { 188: /won't obey/, 193: /to nap/, 194: /while asleep/ }))
  if (!t) return null
  const line = (i: number): string => gen5Template(t[i], { '10c:0': '{MON}' })
  return { refuse: line(188), ignore: [189, 190, 191, 192].map(line), nap: line(193), asleep: line(194) }
}

export function gen5NurseTexts(rom: NdsRom): NurseTexts | null {
  const w = dsWord(rom)
  const t = bank(rom, STORY, w({ 0: /Bienvenue au Centre/, 6: /je prends/, 7: /Merci d'avoir attendu/ }, { 0: /Hello, and welcome to/, 6: /I'll take your/, 7: /Thank you for waiting/ }))
  if (!t) return null
  const boot = bank(rom, STORY, { 0: w(/allume le PC/, /booted up the PC/) })
  return {
    greeting: gen5Template(t[0]),
    taking: gen5Template(t[6]),
    done: gen5Template(t[7]),
    bye: gen5Template(t[8]),
    pcBoot: boot ? gen5Template(boot[0], { '100:0': '{PLAYER}' }) : undefined
  }
}

export function gen5FishTexts(rom: NdsRom): FishTexts | null {
  const t = bank(rom, STORY, dsWord(rom)({ 5: /mordu à l'hameçon/, 6: /Rien de rien/ }, { 5: /Landed a/, 6: /Not even a nibble/ }))
  return t && { hooked: gen5Template(t[5]), nibble: gen5Template(t[6]), away: gen5Template(t[8]) }
}

export function gen5DaycareTexts(rom: NdsRom): DaycareTexts | null {
  const w = dsWord(rom)
  const care = bank(rom, STORY, w({ 0: /Pension/, 2: /très bien s'entendre|très bien s’entendre/ }, { 0: /Day-Care/, 2: /get along very well/ }))
  if (!care) return null
  const egg = bank(rom, STORY, w({ 1: /de sortir de l/, 2: /surnom/ }, { 1: /hatched from the Egg/, 2: /nickname/ }))
  const newborn = (i: number): string => gen5Template(egg?.[i], { '101:0': '{STR1}' })
  return {
    // la phrase sur l'entente est la dernière page de chaque réplique
    compat: [2, 3, 4, 5].map((i) => gen5Template(care[i]).split('\n\n').pop() ?? ''),
    hatch: egg ? newborn(1) : undefined,
    nick: egg ? newborn(2) : undefined
  }
}

export interface Gen5Words {
  mon: string
  dex: string
}

/** Mots du menu, tels que la ROM les écrit. */
export function gen5Words(rom: NdsRom): Gen5Words | null {
  const t = bank(rom, SYSTEM, { 1: /^POK.DEX$/, 2: /^POK.MON$/ })
  return t && { dex: plain(t[1]), mon: plain(t[2]) }
}
