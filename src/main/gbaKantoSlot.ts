// Machine à sous de Rouge Feu / Vert Feuille lue dans la ROM du joueur, sans adresse en dur :
// - entrée : commande de script playslotmachine -> PlaySlotMachine ; la grappe de code autour (romCluster) cite ses tables ;
// - règles, reconnues à leur forme : 3 bandes de 21 symboles 0..6 (chacune commence par le 7), juste après les seuils des
//   6 machines, eux-mêmes après les 5 lignes {3 cases, mise minimale} ; les gains (7 valeurs croissantes) les suivent ;
// - sons et textes : arguments constants des appels des tâches (table des 16 tâches d'écran).
import { codeCluster, inCluster, type CodeCluster } from '@shared/romCluster'
import { romLiterals, thumbCalls, type ThumbCall } from '@shared/romScan'
import { KANTO_SLOT_ID, type KantoSlotRules } from '@shared/kantoSlot'
import type { KantoSlotSounds, KantoSlotTexts } from '@shared/kantoSlotTypes'
import type { Reader } from './gbaMaps'
import { engineOf } from './gbaMaps'
import { textAt } from './gbaOakIntro'
import { BASE, isData, isRom, isThumb } from './gbaSpriteKit'
import { findPlaySlotMachine } from './gbaSlotMachine'
import { specialFunc } from './romSpecialScan'

const TASKS = 16
const TASK = { init: 0, noCoins: 9, quit: 10, help: 14 } as const

export interface KantoSlotCode {
  cluster: CodeCluster
  tasks: number[] // tâches d'écran (adresses avec le bit Thumb)
  rules: KantoSlotRules
  se: KantoSlotSounds
  texts: KantoSlotTexts
}

export const bytesAt = (r: Reader, p: number, n: number): number[] => Array.from({ length: n }, (_, i) => r.u8(r.off(p) + i))
export const halvesAt = (r: Reader, p: number, n: number): number[] => Array.from({ length: n }, (_, i) => r.u16(r.off(p) + i * 2))

const rising = (v: number[]): boolean => v.every((x, i) => i === 0 || x > v[i - 1])

function readRules(r: Reader, cl: CodeCluster): KantoSlotRules | null {
  for (const p of [...cl.data].sort((a, b) => a - b)) {
    if (!isData(r, p)) continue
    const strip = bytesAt(r, p, 63)
    const reels = [0, 1, 2].map((k) => strip.slice(k * 21, k * 21 + 21))
    if (!strip.every((x) => x <= 6) || !reels.every((v) => v[0] === 0 && new Set(v).size >= 5)) continue
    const odds = Array.from({ length: 6 }, (_, m) => halvesAt(r, p - 84 + m * 14, 7))
    if (!odds.every((row) => rising(row.slice(0, 6)) && row[5] < 0x4000 && row[6] < 0x400)) continue
    const payouts = halvesAt(r, (p + 63 + 1) & ~1, 7)
    if (payouts[0] !== 0 || !rising(payouts)) continue
    // les lignes finissent juste avant les seuils (à l'alignement près)
    const lines = [20, 21, 22]
      .map((back) => Array.from({ length: 5 }, (_, i) => bytesAt(r, p - 84 - back + i * 4, 4)))
      .find((rows) => rows.every((l) => [0, 1, 2].every((k) => l[k] >= 3 * k && l[k] < 3 * k + 3) && l[3] >= 1 && l[3] <= 3))
    if (!lines) continue
    return { reels, odds, payouts, lines: lines.map((l) => ({ cells: [l[0], l[1], l[2]], bet: l[3] })) }
  }
  return null
}

export function readKantoSlotCode(r: Reader): KantoSlotCode | null {
  if (engineOf(r) !== 'firered') return null
  const entry = findPlaySlotMachine(r)
  if (entry === null) return null
  const cl = codeCluster(r.rom, entry)
  const tasks = [...cl.tables.values()].find((f) => f.length === TASKS)
  const rules = readRules(r, cl)
  if (!tasks || !rules) return null

  const ext = (f: number): ThumbCall[] => thumbCalls(r.rom, f & ~1, 300).calls.filter((k) => !inCluster(cl, k.target))
  const small = (v: number | null): v is number => v !== null && v > 0 && v < 0x100
  // PlaySE : même son à l'ouverture et à la fermeture de la fiche (les réglages d'écran, eux, sont aussi appelés avec 0)
  const zero = new Set(cl.funcs.flatMap(ext).filter((k) => k.args[0] === 0).map((k) => k.target))
  const close = ext(tasks[TASK.help + 1])
  const help = ext(tasks[TASK.help]).find((k) => small(k.args[0]) && !zero.has(k.target) && close.some((c) => c.target === k.target && c.args[0] === k.args[0]))
  if (!help) return null
  const playSe = help.target
  let bet: number | null = null
  let stop: number | null = null
  let pin: number | null = null
  let fan: number[] = []
  for (const f of cl.funcs) {
    const calls = ext(f)
    const se = calls.filter((k) => k.target === playSe && small(k.args[0])).map((k) => k.args[0] as number)
    // boucle de jeu : mise (deux fois) puis arrêt d'un rouleau ; paiement : deux fanfares puis le son d'une pièce
    if (new Set(se).size === 2) [bet, stop] = [se[0], se.find((s) => s !== se[0])!]
    const songs = calls.filter((k) => k.target !== playSe && k.args[0] !== null && k.args[0] >= 0x100 && k.args[0] < 0x200)
    if (songs.length >= 2 && se.length === 1) {
      fan = songs.map((k) => k.args[0] as number)
      pin = se[0]
    }
  }
  const textOf = (f: number): string | null => {
    for (const k of thumbCalls(r.rom, f & ~1, 40).calls)
      for (const a of k.args) {
        const t = isRom(r, a) ? textAt(r, a) : null
        if (t) return t
      }
    return null
  }
  const none = textOf(tasks[TASK.noCoins])
  const quit = textOf(tasks[TASK.quit])
  if (bet === null || stop === null || pin === null || fan.length < 2 || !none || !quit) return null
  if (!isThumb(r, tasks[TASK.init] ?? null)) return null
  return { cluster: cl, tasks, rules, se: { bet, stop, pin, help: help.args[0] as number, jackpot: fan[0], win: fan[1] }, texts: { none, quit } }
}

// GetRandomSlotMachineId : table[Random() % n], chances 0..5 croissantes ; n = diviseur passé au reste.
export function readKantoMachines(r: Reader): number[] | null {
  const f = specialFunc(r, KANTO_SLOT_ID)
  if (f === null) return null
  const n = thumbCalls(r.rom, f + BASE, 40).calls.map((k) => k.args[1]).find((v): v is number => v !== null && v > 5 && v < 64)
  if (n === undefined) return null
  for (const p of romLiterals(r.rom, f + BASE, 40)) {
    if (!isData(r, p)) continue
    const t = bytesAt(r, p, n)
    if (t[0] === 0 && t.every((x, i) => x <= 5 && (i === 0 || x >= t[i - 1])) && t[n - 1] > 0) return t
  }
  return null
}
