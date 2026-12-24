// Pyramide de Combat (Zone de Combat d'Émeraude) : tables lues dans la ROM par leur forme, jamais par adresse.
// - modèles d'étage (16 fiches de 13 octets), lignes de choix du modèle (34 couples), tableaux d'objets au sol, monstres sauvages (2 x 20 tours de
//   8 fiches de 12 octets), emplacements de rencontre (7 tables de 12 cases niveau 5), genres d'indice, groupes de phrases par classe, phrases d'indice ;
// - plans de 8 x 8 cases : mises en page qui suivent celle de l'étage dans la table des mises en page, avec leurs personnages (carte de même mise en page).
import { nationalOf } from '@shared/dexOrder'
import type { PyramidSquare, PyramidTables, PyramidTemplate, PyramidWildMon, SquareObject } from '@shared/frontierPyramid'
import { ITEM_BALL_GFX, NUM_SQUARES, PICKUP_PER_ROUND, ROUNDS } from '@shared/frontierPyramid'
import { layoutPtrById } from './gbaLayouts'
import { renderMap, type MapTable, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { PYRAMID_MAPS } from '@shared/frontierPyramid'

const TEMPLATE = 16 // 13 octets + 3 de bourrage
const WILD_REC = 12
const WILD_PER_ROUND = 8
const MOVES = 355
const EXIT_BEHAVIOR = 0x0d // MB_BATTLE_PYRAMID_WARP

function find(rom: Uint8Array, pat: number[], from = 0, to = rom.length): number[] {
  const out: number[] = []
  for (let p = from; p + pat.length <= to; p++) {
    let ok = true
    for (let i = 0; i < pat.length; i++) if (rom[p + i] !== pat[i]) { ok = false; break }
    if (ok) out.push(p)
  }
  return out
}

function readTemplates(r: Reader): { at: number; list: PyramidTemplate[] } | null {
  for (const p of find(r.rom, [7, 3, 0, 0, 128, 0, 0, 1, 1, 2, 2, 3, 3])) {
    const list: PyramidTemplate[] = Array.from({ length: 16 }, (_, i) => {
      const o = p + i * TEMPLATE
      return { items: r.u8(o), trainers: r.u8(o + 1), itemPos: r.u8(o + 2), trainerPos: r.u8(o + 3), run: r.u8(o + 4), offsets: Array.from({ length: 8 }, (_, k) => r.u8(o + 5 + k)) }
    })
    if (list.every((t) => t.items >= 1 && t.items <= 8 && t.trainers >= 3 && t.trainers <= 8 && t.itemPos <= 4 && t.trainerPos <= 4 && t.run >= 64 && t.offsets.every((x) => x < 16))) return { at: p, list }
  }
  return null
}

function readOptions(r: Reader, near: number): { options: number[][]; starts: number[]; at: number } | null {
  for (const p of find(r.rom, [40, 0, 70, 1, 90, 2, 100, 3, 35, 1, 55, 2, 75, 3, 90, 4, 100, 10], near, near + 2048)) {
    const options = Array.from({ length: 34 }, (_, i) => [r.u8(p + i * 2), r.u8(p + i * 2 + 1)])
    const s = find(r.rom, [0, 4, 9, 14, 19, 24, 29], p + 68, p + 68 + 8)[0]
    if (s === undefined) continue
    if (options.every(([a, b]) => a <= 100 && b < 16)) return { options, starts: Array.from({ length: 7 }, (_, i) => r.u8(s + i)), at: p }
  }
  return null
}

function readPickup(r: Reader, near: number): { slots: number[][]; starts: number[]; pct: number[] } | null {
  for (const p of find(r.rom, [31, 0, 46, 1, 61, 2, 71, 3, 81, 4, 91, 5, 94, 6, 97, 7, 100, 8], Math.max(0, near - 4096), near + 8192)) {
    const slots = Array.from({ length: 63 }, (_, i) => [r.u8(p + i * 2), r.u8(p + i * 2 + 1)])
    const s = find(r.rom, [0, 9, 18, 27, 36, 45, 54], p + 126, p + 126 + 32)[0]
    const pct = find(r.rom, [30, 40, 50, 60, 70, 80, 85, 90, 95, 100], p, p + 2048)[0]
    if (s === undefined || pct === undefined || !slots.every(([a, b]) => a <= 100 && b < 10)) continue
    return { slots, starts: Array.from({ length: 7 }, (_, i) => r.u8(s + i)), pct: Array.from({ length: 10 }, (_, i) => r.u8(pct + i)) }
  }
  return null
}

// Tableaux [20 tours][10 objets] : les colonnes 0, 3 et 5 ne changent pas d'un tour à l'autre (soin, éther, rappel) ; le niveau 50 puis le niveau ouvert se suivent
function readPickupItems(r: Reader): number[][][] {
  const found: number[][][] = []
  for (let p = 0; p + ROUNDS * PICKUP_PER_ROUND * 2 <= r.rom.length; p += 2) {
    const a = r.u16(p)
    if (a < 1 || a > 376) continue
    let ok = true
    for (let row = 0; row < ROUNDS && ok; row++) {
      const o = p + row * PICKUP_PER_ROUND * 2
      if (r.u16(o) !== a || r.u16(o + 6) !== r.u16(p + 6) || r.u16(o + 10) !== r.u16(p + 10) || r.u16(o + 2) === r.u16(p + 6)) ok = false
      for (let c = 0; c < PICKUP_PER_ROUND && ok; c++) {
        const v = r.u16(o + c * 2)
        if (v < 1 || v > 376) ok = false
      }
    }
    if (!ok || r.u16(p + 2) === r.u16(p + PICKUP_PER_ROUND * 2 + 2)) continue
    found.push(Array.from({ length: ROUNDS }, (_, row) => Array.from({ length: PICKUP_PER_ROUND }, (_, c) => r.u16(p + (row * PICKUP_PER_ROUND + c) * 2))))
    p += ROUNDS * PICKUP_PER_ROUND * 2 - 2
    if (found.length === 2) break
  }
  return found
}

function wildRec(r: Reader, o: number, order: number[] | null): PyramidWildMon | null {
  const species = nationalOf(order, r.u16(o))
  const lvl = r.u8(o + 2)
  const ability = r.u8(o + 3)
  const moves = [0, 1, 2, 3].map((k) => r.u16(o + 4 + k * 2))
  if (species < 1 || species > 386 || lvl < 1 || lvl > 100 || ability > 2 || moves[0] === 0 || moves.some((m) => m >= MOVES)) return null
  return { species, lvl, ability, moves }
}

// Tableaux des monstres sauvages : 20 tours de 8 fiches ; on les trouve par la table de 20 pointeurs qui les désigne (96 octets d'écart) ; le niveau 50 a
// les niveaux de table les plus hauts, le niveau ouvert les plus bas
function readWild(r: Reader, order: number[] | null): { a: PyramidWildMon[][]; b: PyramidWildMon[][] } | null {
  const found: PyramidWildMon[][][] = []
  for (let p = 0; p + ROUNDS * 4 <= r.rom.length && found.length < 2; p += 4) {
    const first = r.u32(p)
    if (!r.isPtr(first)) continue
    let ok = true
    for (let i = 1; i < ROUNDS && ok; i++) ok = r.u32(p + i * 4) === first + i * WILD_PER_ROUND * WILD_REC
    if (!ok) continue
    const rounds: PyramidWildMon[][] = []
    for (let i = 0; i < ROUNDS && ok; i++) {
      const list: PyramidWildMon[] = []
      for (let k = 0; k < WILD_PER_ROUND; k++) {
        const m = wildRec(r, r.off(first) + (i * WILD_PER_ROUND + k) * WILD_REC, order)
        if (!m) { ok = false; break }
        list.push(m)
      }
      rounds.push(list)
    }
    if (ok) found.push(rounds)
  }
  if (found.length < 2) return null
  const top = (t: PyramidWildMon[][]): number => Math.max(...t.flat().map((m) => m.lvl))
  return top(found[0]) >= top(found[1]) ? { a: found[0], b: found[1] } : { a: found[1], b: found[0] }
}

// 7 tables de 12 cases (niveau 5, niveau 5, espèce 1 à 8), chacune suivie de sa fiche (taux de rencontre, pointeur vers la table) : 56 octets d'écart
function readWildSlots(r: Reader): { slots: number[][]; rates: number[] } | null {
  const ok = (p: number): boolean => {
    for (let i = 0; i < 12; i++) {
      const sp = r.u16(p + i * 4 + 2)
      if (r.u8(p + i * 4) !== 5 || r.u8(p + i * 4 + 1) !== 5 || sp < 1 || sp > 8) return false
    }
    return r.u32(p + 52) === p + 0x08000000
  }
  for (let p = 0; p + 7 * 56 <= r.rom.length; p += 4) {
    if (!ok(p) || (p >= 56 && ok(p - 56))) continue
    if (!Array.from({ length: 7 }, (_, i) => ok(p + i * 56)).every(Boolean)) continue
    return {
      slots: Array.from({ length: 7 }, (_, i) => Array.from({ length: 12 }, (_, k) => r.u16(p + i * 56 + k * 4 + 2) - 1)),
      rates: Array.from({ length: 7 }, (_, i) => r.u8(p + i * 56 + 48))
    }
  }
  return null
}

// Phrases d'indice : 6 groupes, chacun un triplet de pointeurs vers des tableaux de 4 (sortie), 9 (objets) et 8 (dresseurs) pointeurs qui se suivent
const ARROWS: Record<number, number> = { 0x79: 0xb7, 0x7a: 0x5b, 0x7b: 0xb9, 0x7c: 0xaf } // flèches : remplacées par des signes sûrs puis remises
const ARROW_CHARS: Record<string, string> = { '₽': '{up}', '%': '{down}', '×': '{left}', '·': '{right}' }
function textOf(r: Reader, ptr: number): string {
  const view: Reader = { ...r, u8: (o) => { const b = r.u8(o); return ARROWS[b] ?? b } }
  const t = decode(view, r.off(ptr)) ?? ''
  return t.replace(/[₽%×·]/g, (c) => ARROW_CHARS[c])
}
function readHints(r: Reader): { at: number; texts: string[][][] } | null {
  const triple = (p: number): boolean => {
    const a = r.u32(p)
    const b = r.u32(p + 4)
    const c = r.u32(p + 8)
    return r.isPtr(a) && b === a + 16 && c === b + 36 && r.isPtr(c) && r.isPtr(r.u32(r.off(a))) && r.isPtr(r.u32(r.off(c) + 28))
  }
  for (let p = 0; p + 6 * 12 <= r.rom.length; p += 4) {
    if (!triple(p)) continue
    if (!Array.from({ length: 6 }, (_, g) => triple(p + g * 12)).every(Boolean)) continue
    const out = Array.from({ length: 6 }, (_, g) => {
      const base = [r.u32(p + g * 12), r.u32(p + g * 12 + 4), r.u32(p + g * 12 + 8)]
      return base.map((arr, k) => Array.from({ length: [4, 9, 8][k] }, (_, i) => textOf(r, r.u32(r.off(arr) + i * 4))))
    })
    if (out.every((g) => g.every((k) => k.every((s) => s.length > 3)))) return { at: p, texts: out }
  }
  return null
}

// Genres d'indice des 8 dresseurs : 8 octets, les plus proches des phrases d'indice
function hintTypes(r: Reader, near: number): number[] {
  const at = find(r.rom, [3, 4, 5, 6, 7, 8, 3, 4]).sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0]
  return at === undefined ? [] : Array.from(r.rom.subarray(at, at + 8))
}

function readTextGroups(r: Reader): number[][] | null {
  const sig = [3, 4, 1, 0, 2, 3, 3, 3, 3, 2, 2, 2, 4, 2, 2, 0, 2, 2, 3, 4, 0, 1, 4, 5, 4, 5, 0, 4]
  for (let p = 0; p + 100 <= r.rom.length; p += 2) {
    if (!sig.every((g, k) => r.u8(p + k * 2 + 1) === g)) continue
    const rows = Array.from({ length: 50 }, (_, k) => [r.u8(p + k * 2), r.u8(p + k * 2 + 1)])
    if (rows.every(([c, g]) => c < 0x80 && g <= 5) && new Set(rows.map((x) => x[0])).size >= 30) return rows
  }
  return null
}

function readObjects(r: Reader, header: number): SquareObject[] {
  const ev = r.u32(header + 4)
  if (!r.isPtr(ev)) return []
  const e = r.off(ev)
  const count = r.u8(e)
  const list = r.u32(e + 4)
  if (!r.isPtr(list)) return []
  return Array.from({ length: count }, (_, i) => {
    const o = r.off(list) + i * 24
    const s16 = (a: number): number => (r.u16(a) << 16) >> 16
    return { x: s16(o + 4), y: s16(o + 6), gfx: r.u8(o + 1), movement: r.u8(o + 9), range: r.u8(o + 10), sight: r.u16(o + 14), trainer: r.u8(o + 1) !== ITEM_BALL_GFX, script: r.u32(o + 16) }
  }).map(({ script: _s, ...rest }) => rest)
}
function objectScripts(r: Reader, header: number): { item: number; trainer: number } {
  const e = r.off(r.u32(header + 4))
  const list = r.off(r.u32(e + 4))
  const out = { item: 0, trainer: 0 }
  for (let i = 0; i < r.u8(e); i++) {
    const s = r.u32(list + i * 24 + 16)
    if (r.u8(list + i * 24 + 1) === ITEM_BALL_GFX) out.item = out.item || s
    else out.trainer = out.trainer || s
  }
  return out
}

export function extractPyramidTables(r: Reader, order: number[] | null, table: MapTable): PyramidTables | null {
  const group = table.groups[26]
  const floor = group?.[PYRAMID_MAPS.floor]
  if (!floor) return null
  const tmpl = readTemplates(r)
  const opt = tmpl && readOptions(r, tmpl.at)
  const pick = tmpl && readPickup(r, tmpl.at)
  const items = readPickupItems(r)
  const wild = readWild(r, order)
  const slots = readWildSlots(r)
  const hints = readHints(r)
  const groups = readTextGroups(r)
  if (!tmpl || !opt || !pick || items.length < 2 || !wild || !slots || !hints || !groups) return null
  // plans : mises en page qui suivent celle de l'étage ; personnages = ceux de la carte qui a cette mise en page
  const layoutId = r.u16(floor + 0x12)
  const allHeaders = table.groups.flat()
  const squares: PyramidSquare[] = []
  let scripts = { item: 0, trainer: 0 }
  for (let k = 0; k < NUM_SQUARES; k++) {
    const ptr = layoutPtrById(r, floor, layoutId + 1 + k)
    if (ptr === null) return null
    const blocks = Array.from({ length: 64 }, (_, i) => r.u16(r.off(r.u32(r.off(ptr) + 12)) + i * 2))
    const header = allHeaders.find((h) => r.u32(h) === ptr)
    if (header === undefined) return null
    squares.push({ blocks, objects: readObjects(r, header) })
    const s = objectScripts(r, header)
    scripts = { item: scripts.item || s.item, trainer: scripts.trainer || s.trainer }
  }
  // sortie : bloc dont le comportement est « case de la Pyramide » ; sol : le bloc juste avant
  const ids = [...new Set(squares.flatMap((s) => s.blocks.map((b) => b & 0x3ff)))].sort((a, b) => a - b)
  const meta = renderMap(r, floor, ids)?.meta
  const exitBlock = meta ? meta.ids.find((id, i) => (meta.beh[i] & 0xff) === EXIT_BEHAVIOR) : undefined
  if (exitBlock === undefined || !scripts.item || !scripts.trainer) return null
  const next = findNextFloorScript(r, scripts.trainer)
  const menu = findMenuScripts(r, scripts.trainer)
  if (next === null || !menu) return null
  return {
    templates: tmpl.list, options: opt.options, starts: opt.starts, pickSlots: pick.slots, pickStarts: pick.starts, pickPct: pick.pct, pick50: items[0], pickOpen: items[1],
    wild50: wild.a, wildOpen: wild.b, wildSlots: slots.slots, wildRates: slots.rates, hintTypes: hintTypes(r, hints.at),
    textGroups: groups, hintTexts: hints.texts, prizeShort: [], prizeLong: [], squares, exitBlock, floorBlock: exitBlock - 1,
    scripts: { next, trainer: scripts.trainer - 0x08000000, item: scripts.item - 0x08000000, retire: menu.retire },
    texts: menu.texts
  }
}

// « Se reposer » et « Abandonner » du menu de la Pyramide : le script des dresseurs (trainerbattle de type 9) montre un texte d'attente ; les deux
// questions de confirmation le suivent dans la ROM, et le script d'abandon (goto) est juste avant lui.
export function findMenuScripts(r: Reader, trainerPtr: number): { retire: number; texts: { rest: string; retire: string } } | null {
  const s = r.off(trainerPtr)
  if (r.u8(s) !== 0x5c || r.u8(s + 1) !== 9 || !r.isPtr(r.u32(s + 6))) return null
  const placeholder = r.off(r.u32(s + 6))
  if (r.u8(placeholder - 5) !== 0x05 || !r.isPtr(r.u32(placeholder - 4))) return null
  const after = (from: number): number => {
    let p = from
    while (p < r.rom.length && r.u8(p) !== 0xff) p++
    return p + 1
  }
  const rest = after(placeholder)
  const retire = after(rest)
  const a = decode(r, rest)
  const b = decode(r, retire)
  return a && b ? { retire: placeholder - 5, texts: { rest: a, retire: b } } : null
}

// Script « étage suivant » : suivi du script du saut au sommet (warp 8 octets + waitstate + end), puis de celui du combat des dresseurs. On remonte
// jusqu'à son début : un appel (call) suivi d'un setvar de VAR_0x8004, juste après le end du script d'avant.
export function findNextFloorScript(r: Reader, trainerPtr: number): number | null {
  const top = r.off(trainerPtr) - 10
  if (r.u8(top) !== 0x39 || r.u8(top + 8) !== 0x27 || r.u8(top + 9) !== 0x02 || r.u8(top - 1) !== 0x02) return null
  for (let s = top - 12; s > top - 200; s--) {
    if (r.u8(s) === 0x04 && r.isPtr(r.u32(s + 1)) && r.u8(s + 5) === 0x16 && r.u16(s + 6) === 0x8004 && (r.u8(s - 1) === 0x02 || r.u8(s - 1) === 0x03)) return s
  }
  return null
}
