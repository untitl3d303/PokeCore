// Machines à sous de la salle de jeux (Émeraude) lues dans la ROM du joueur, sans adresse en dur :
// - entrée : commande de script 0x89 (playslotmachine) -> son 1er appel avec un pointeur de code en r1 (la fonction de
//   retour à la carte) = PlaySlotMachine ; la grappe de code autour (romCluster) donne ses tables ;
// - règles : table des symboles des rouleaux (3 x 21 octets 0..6, chaque rouleau a les 7 symboles), puis les tables qui la
//   suivent dans l'ordre du jeu (positions de départ, chances, biais, Reel Time, gains...) ; chacune doit être citée par
//   le code (sauf celle collée aux rouleaux) et passer son contrôle de forme ;
// - états : table de 29 fonctions de la tâche principale ; sons et textes = arguments constants des appels de ces états
//   (5 mise : PlaySE ; 12 arrêt ; 14 fanfares gros lot / gain ; 6, 21, 23, 25 : textes) ; pièce = état 1 de la tâche de
//   paiement (table de 3 fonctions qui appelle PlaySE).
// Vérifié (ROM FR) : PlaySlotMachine 0x812A184, rouleaux 0x85ABC5A, gains 0x85ABE14, états 0x85ABA3C.
import { codeCluster, inCluster, type CodeCluster } from '@shared/romCluster'
import { romLiterals, thumbCalls } from '@shared/romScan'
import type { SlotLuck, SlotRules } from '@shared/slotMachine'
import { EM_SLOT_MACHINE_ID } from '@shared/mauville'
import type { Reader } from './gbaMaps'
import { engineOf } from './gbaMaps'
import { textAt } from './gbaOakIntro'
import { BASE, isData, isRom, isThumb } from './gbaSpriteKit'
import { scriptCmdTable } from './gbaStepCallbacks'
import { specialFunc } from './romSpecialScan'

const PLAYSLOTMACHINE = 0x89
const STATES = 29
const ST = { bet: 5, need3: 6, stop: 12, check: 14, quit: 21, max: 23, none: 25 } as const

export interface SlotSounds {
  bet: number
  stop: number
  pin: number
  jackpot: number
  win: number
}
export interface SlotTexts {
  need3: string
  quit: string
  max: string
  none: string
}
export interface SlotCode {
  entry: number // PlaySlotMachine
  cluster: CodeCluster
  states: number[]
  rules: SlotRules
  se: SlotSounds
  texts: SlotTexts
}

export function findPlaySlotMachine(r: Reader): number | null {
  const cmds = scriptCmdTable(r)
  if (cmds === null) return null
  const handler = r.u32(cmds + PLAYSLOTMACHINE * 4)
  if (!isThumb(r, handler)) return null
  const c = thumbCalls(r.rom, handler & ~1, 30).calls.find((k) => isThumb(r, k.args[1]))
  return c ? c.target : null
}

const bytes = (r: Reader, o: number, n: number): number[] => Array.from({ length: n }, (_, i) => r.u8(o + i))
const halves = (r: Reader, o: number, n: number, signed = false): number[] =>
  Array.from({ length: n }, (_, i) => (signed ? (r.u16(o + i * 2) << 16) >> 16 : r.u16(o + i * 2)))
const rows = (v: number[], w: number): number[][] => Array.from({ length: v.length / w }, (_, i) => v.slice(i * w, i * w + w))

// Rouleaux puis tables suivantes (ordre de déclaration du jeu), contrôlées une à une.
function readRules(r: Reader, cl: CodeCluster): SlotRules | null {
  const reelsAt = [...cl.data].sort((a, b) => a - b).find((p) => {
    const v = bytes(r, r.off(p), 63)
    return v.every((x) => x <= 6) && [0, 1, 2].every((k) => new Set(v.slice(k * 21, k * 21 + 21)).size === 7)
  })
  if (reelsAt === undefined) return null
  let o = r.off(reelsAt)
  const cited = (n: number): boolean => cl.data.has(BASE + o) && n > 0
  const take = <T>(n: number, read: () => T, mustCite = true): T | null => {
    if (mustCite && !cited(n)) return null
    const v = read()
    o += n
    return v
  }
  const reels = rows(bytes(r, o, 63), 21)
  o += 63
  const reelTimeSymbols = bytes(r, o, 6)
  o = (o + 6 + 1) & ~1
  const startPos = take(12, () => rows(halves(r, o, 6, true), 2))
  const specialOdds = take(18, () => rows(bytes(r, o, 18), 3))
  const biasSpecial = take(18, () => rows(bytes(r, o, 18), 6))
  const biasRegular = take(30, () => rows(bytes(r, o, 30), 6))
  const reelTimeNormal = take(102, () => rows(bytes(r, o, 102), 17))
  const reelTimeLucky = take(102, () => rows(bytes(r, o, 102), 17))
  const explode = take(10, () => halves(r, o, 5))
  const reelTimeSpeed = take(20, () => rows(halves(r, o, 10), 2))
  const quarterBoost = take(10, () => halves(r, o, 5))
  const biasSymbols = take(8, () => bytes(r, o, 8))
  const biasesSpecial = take(6, () => halves(r, o, 3))
  const biasesRegular = take(10, () => halves(r, o, 5))
  const symbolToMatch = take(8, () => bytes(r, o, 7))
  const matchFlags = take(18, () => halves(r, o, 9))
  const payouts = take(18, () => halves(r, o, 9))
  if (!startPos || !specialOdds || !biasSpecial || !biasRegular || !reelTimeNormal || !reelTimeLucky || !explode || !reelTimeSpeed) return null
  if (!quarterBoost || !biasSymbols || !biasesSpecial || !biasesRegular || !symbolToMatch || !matchFlags || !payouts) return null
  // contrôles de forme
  if (!startPos.flat().every((p) => p >= 0 && p < 21) || !reelTimeSymbols.every((s) => s <= 6)) return null
  if (!matchFlags.every((f, i) => f === 1 << i) || payouts[2] !== 0 || !payouts.every((p, i) => i === 2 || p > 0)) return null
  if (![...biasesSpecial, ...biasesRegular].every((b) => b > 0 && (b & (b - 1)) === 0) || !biasSymbols.every((s) => s <= 6)) return null
  if (new Set(symbolToMatch).size !== 7 || !explode.every((p) => p > 0 && p <= 256)) return null
  return {
    reels, reelTimeSymbols, startPos, specialOdds, biasSpecial, biasRegular, reelTimeNormal, reelTimeLucky, explode, reelTimeSpeed,
    quarterBoost, biasSymbols, biasesSpecial, biasesRegular, symbolToMatch, payouts, shocks: []
  }
}

// Secousse d'arrêt : 5 demi-mots 1..16 cités par la tâche d'un rouleau (table de 5 états).
function readShocks(r: Reader, cl: CodeCluster): number[] | null {
  for (const [, fns] of cl.tables) {
    if (fns.length !== 5) continue
    for (const f of fns)
      for (const v of romLiterals(r.rom, f & ~1, 200)) {
        if (!isData(r, v) || !cl.data.has(v)) continue
        const h = halves(r, r.off(v), 5)
        if (h.every((x, i) => x >= 1 && x <= 16 && (i === 0 || x >= h[i - 1]))) return h
      }
  }
  return null
}

export function readSlotCode(r: Reader): SlotCode | null {
  if (engineOf(r) !== 'emerald') return null
  const entry = findPlaySlotMachine(r)
  if (entry === null) return null
  const cl = codeCluster(r.rom, entry)
  const states = [...cl.tables.values()].find((f) => f.length === STATES)
  const rules = readRules(r, cl)
  if (!states || !rules) return null
  const ext = (f: number): { target: number; args: (number | null)[] }[] => thumbCalls(r.rom, f & ~1).calls.filter((k) => !inCluster(cl, k.target))
  const small = (v: number | null): v is number => v !== null && v > 0 && v < 0x400
  const betCall = ext(states[ST.bet]).find((k) => small(k.args[0]))
  if (!betCall) return null
  const playSe = betCall.target
  const seOf = (f: number): number | null => ext(f).find((k) => k.target === playSe && small(k.args[0]))?.args[0] ?? null
  const stop = seOf(states[ST.stop])
  const fan = ext(states[ST.check]).filter((k) => k.target !== playSe && small(k.args[0])).map((k) => k.args[0] as number)
  let pin: number | null = null
  for (const fns of cl.tables.values()) if (fns.length === 3 && pin === null) pin = seOf(fns[1])
  if (stop === null || pin === null || fan.length < 2) return null
  const textOf = (f: number): string | null => {
    // texte : adresse paire ou impaire
    for (const k of ext(f))
      for (const a of k.args) {
        const t = isRom(r, a) ? textAt(r, a) : null
        if (t) return t
      }
    return null
  }
  const need3 = textOf(states[ST.need3])
  const quit = textOf(states[ST.quit])
  const max = textOf(states[ST.max])
  const none = textOf(states[ST.none])
  if (!need3 || !quit || !max || !none) return null
  const shocks = readShocks(r, cl)
  if (shocks) rules.shocks = shocks
  return { entry, cluster: cl, states, rules, se: { bet: betCall.args[0] as number, stop, pin, jackpot: fan[0], win: fan[fan.length - 1] }, texts: { need3, quit, max, none } }
}

// GetSlotMachineId (EM288) : chance = table[(tendance de Myokara + graine[machine]) % 12]. Tables de 12 octets de son pool :
// graines = 1..12 mélangés ; chances = 0..5 croissantes commençant à 0 (l'autre table croissante = jour de promo PokéNews).
export function readMachineLuck(r: Reader): SlotLuck | null {
  const f = specialFunc(r, EM_SLOT_MACHINE_ID)
  if (f === null) return null
  const tabs = romLiterals(r.rom, f + BASE, 120)
    .filter((v) => isData(r, v))
    .map((v) => bytes(r, r.off(v), 12))
  const seeds = tabs.find((t) => [...t].sort((a, b) => a - b).every((x, i) => x === i + 1))
  const ids = tabs.find((t) => t[0] === 0 && t.every((x, i) => x <= 5 && (i === 0 || x >= t[i - 1])))
  return seeds && ids ? { seeds, ids } : null
}
