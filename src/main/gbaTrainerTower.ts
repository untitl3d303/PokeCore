// Tour des Dresseurs (Rouge Feu / Vert Feuille) lue dans la ROM, par structure :
// - 4 défis de 8 pointeurs vers des étages de 992 octets {id, 8, type, lot, 3 dresseurs de 328 octets (même fiche que la Butte), somme} ;
// - trois tables à la suite : images des dresseurs simples (4 octets), des duos (8 octets), musiques par classe (105 x 4) ;
// - fiches jouées à chaque étage (56 octets < 6), précédées des musiques (14), des lots (15) et des mises en page (8 x 3) ;
// - classes de la Zone de Combat : images puis classes de dresseur (150 + 150) ;
// - cartes : les 8 étages commencent leur script d'arrivée par « préparer l'étage » (special 404), l'accueil est la 2e porte du 1er.
// Aucune adresse en dur : tout est cherché dans la ROM.
import type { MapRef, TowerData, TowerFloor, TowerMaps, TowerTrainer } from '@shared/trainerTower'
import { CALL_TRAINER_TOWER, TOWER_FLOORS, TOWER_TYPES } from '@shared/trainerTower'
import { findMapTable, type MapTable, type Reader } from './gbaMaps'
import { readMapEvents } from './gbaEvents'
import { findDexOrder } from './gbaDexOrder'
import { findEasyChatTable } from './gbaEasyChat'
import { decode } from './gbaText'
import { readTrainer } from './gbaTrainerHill'
import { extractTrainers } from './gbaTrainers'

const TRAINER = 328
const CLASSES = 150
const DOUBLES = 10
const MUSICS = 105
const SONGS = 14
const PRIZES = 15
const HEADER_LAYOUT_ID = 0x12

export function findFloorTable(r: Reader): number {
  const type = (v: number): number => {
    if (!r.isPtr(v) || v & 3) return -1
    const o = r.off(v)
    return r.u8(o + 1) === TOWER_FLOORS && r.u8(o + 2) <= 2 && r.u8(o + 3) < PRIZES ? r.u8(o + 2) : -1
  }
  for (let a = 0; a + 128 <= r.rom.length; a += 4) {
    let ok = true
    for (let k = 0; k < TOWER_TYPES * TOWER_FLOORS && ok; k++) {
      const t = type(r.u32(a + k * 4))
      ok = t >= 0 && (k >= 3 * TOWER_FLOORS || t === Math.floor(k / TOWER_FLOORS)) // défi mixte : types mêlés
    }
    if (ok) return a
  }
  return -1
}

// Images des dresseurs et musiques par classe (trois tables contiguës).
function findLooks(r: Reader): Pick<TowerData, 'singles' | 'doubles' | 'encounter'> | null {
  const rom = r.rom
  const double = (q: number): boolean =>
    rom[q] > 0 && rom[q] < 152 && rom[q + 1] > 0 && rom[q + 1] < 152 && rom[q + 2] < CLASSES && rom[q + 3] <= 1 && rom[q + 4] <= 1 && !rom[q + 5] && !rom[q + 6] && !rom[q + 7]
  const music = (q: number): boolean => rom[q] < CLASSES && rom[q + 1] < SONGS && !rom[q + 2] && !rom[q + 3]
  const single = (q: number): boolean => rom[q] > 0 && rom[q] < 152 && rom[q + 1] > 0 && rom[q + 1] < CLASSES && rom[q + 2] <= 1 && !rom[q + 3]
  for (let p = 320; p + DOUBLES * 8 + MUSICS * 4 <= rom.length; p += 4) {
    const m = p + DOUBLES * 8
    let ok = true
    for (let i = 0; i < DOUBLES && ok; i++) ok = double(p + i * 8)
    for (let i = 0; i < MUSICS && ok; i++) ok = music(m + i * 4)
    if (!ok) continue
    let s = p
    while (single(s - 4)) s -= 4
    if (p - s < 80 * 4) continue
    return {
      singles: Array.from({ length: (p - s) / 4 }, (_, i) => ({ gfx: rom[s + i * 4], cls: rom[s + i * 4 + 1], female: rom[s + i * 4 + 2] === 1 })),
      doubles: Array.from({ length: DOUBLES }, (_, i) => {
        const q = p + i * 8
        return { gfx: [rom[q], rom[q + 1]] as [number, number], cls: rom[q + 2], female: [rom[q + 3] === 1, rom[q + 4] === 1] as [boolean, boolean] }
      }),
      encounter: Array.from({ length: MUSICS }, (_, i) => ({ cls: rom[m + i * 4], music: rom[m + i * 4 + 1] }))
    }
  }
  return null
}

// Fiches jouées par étage, et les trois tables qui les précèdent.
function findRules(r: Reader): Pick<TowerData, 'idx' | 'songs' | 'prizes' | 'layouts'> | null {
  const rom = r.rom
  for (let p = 160; p + 56 <= rom.length; p += 2) {
    let ok = true
    for (let i = 0; i < 56 && ok; i++) ok = rom[p + i] < 6
    for (let k = 0; k < 8 && ok; k++) ok = rom[p + k * 2] !== rom[p + k * 2 + 1] && rom[p + 16 + k * 2] !== rom[p + 17 + k * 2] && new Set([rom[p + 32 + k * 3], rom[p + 33 + k * 3], rom[p + 34 + k * 3]]).size === 3
    if (!ok) continue
    const u16s = (at: number, n: number): number[] => Array.from({ length: n }, (_, i) => r.u16(at + i * 2))
    const songs = u16s(p - SONGS * 2, SONGS)
    const prizes = u16s(p - SONGS * 2 - PRIZES * 2, PRIZES)
    const lay = u16s(p - SONGS * 2 - PRIZES * 2 - TOWER_FLOORS * 6, TOWER_FLOORS * 3)
    if (!songs.every((s) => s >= 256 && s < 400) || !prizes.every((i) => i > 0 && i < 377) || new Set(lay).size !== lay.length || !lay.every((l) => l > 0 && l < 512)) continue
    const rows = (at: number, n: number): number[][] => Array.from({ length: TOWER_FLOORS }, (_, f) => Array.from({ length: n }, (_, i) => rom[at + f * n + i]))
    return {
      songs,
      prizes,
      layouts: Array.from({ length: TOWER_FLOORS }, (_, f) => lay.slice(f * 3, f * 3 + 3)),
      idx: { single: rows(p, 2), double: rows(p + 16, 2), knockout: rows(p + 32, 3) }
    }
  }
  return null
}

// Images et classes de dresseur des classes de la Zone de Combat : les couples des dresseurs de la Tour doivent exister.
function findClassTables(r: Reader, used: number[]): { trainerPic: number[]; trainerClass: number[] } | null {
  const trainers = extractTrainers(r)
  if (!trainers) return null
  const pairs = new Set(trainers.map((t) => t.cls * 256 + t.pic))
  const rom = r.rom
  let best = 0
  let at = -1
  let gap = CLASSES
  for (const n of [CLASSES, CLASSES + 2]) {
    for (let p = 0; p + n + CLASSES <= rom.length; p += 4) {
      let miss = 0
      for (let k = 0; k < used.length && miss <= 2; k++) if (!pairs.has(rom[p + n + used[k]] * 256 + rom[p + used[k]])) miss++
      if (miss > 2) continue
      let m = 0
      const pics = new Set<number>()
      for (let c = 0; c < CLASSES; c++) {
        if (pairs.has(rom[p + n + c] * 256 + rom[p + c])) m++
        pics.add(rom[p + c])
      }
      if (pics.size > CLASSES / 2 && m > best) [best, at, gap] = [m, p, n]
    }
  }
  return at < 0 ? null : { trainerPic: [...rom.subarray(at, at + CLASSES)], trainerClass: [...rom.subarray(at + gap, at + gap + CLASSES)] }
}

function warpsOf(r: Reader, header: number): MapRef[] {
  const evPtr = r.u32(header + 4)
  if (!r.isPtr(evPtr)) return []
  const ev = r.off(evPtr)
  const ptr = r.u32(ev + 8)
  if (!r.isPtr(ptr)) return []
  return Array.from({ length: r.u8(ev + 1) }, (_, i) => [r.u8(r.off(ptr) + i * 8 + 7), r.u8(r.off(ptr) + i * 8 + 6)] as MapRef)
}

// « setvar 0x8004, 0 ; special 404 » au début du script d'arrivée.
const INIT = Buffer.from([0x16, 0x04, 0x80, 0x00, 0x00, 0x25, CALL_TRAINER_TOWER & 0xff, CALL_TRAINER_TOWER >> 8])

// Script de l'écran du chronomètre : lockall, « préparer le temps », msgbox, releaseall, end.
export function findTimeText(r: Reader): string {
  const head = Buffer.from([0x69, 0x16, 0x04, 0x80, 0x0d, 0x00, 0x25, CALL_TRAINER_TOWER & 0xff, CALL_TRAINER_TOWER >> 8, 0x0f, 0x00])
  for (let p = r.rom.indexOf(head); p >= 0; p = r.rom.indexOf(head, p + 1)) {
    const text = r.u32(p + head.length)
    if (r.isPtr(text) && r.u8(p + head.length + 4) === 0x09) return decode(r, r.off(text), true) ?? ''
  }
  return ''
}

export function findTowerMaps(r: Reader, table: MapTable, layouts: number[][]): { maps: TowerMaps; headers: number[] } | null {
  const floors: { ref: MapRef; header: number }[] = []
  table.groups.forEach((group, g) =>
    group.forEach((header, i) => {
      const p = readMapEvents(r, header).scripts.transition
      if (!p || !r.isPtr(p) || !r.rom.subarray(r.off(p), r.off(p) + INIT.length).equals(INIT)) return
      const k = layouts.findIndex((l) => l[0] === r.u16(header + HEADER_LAYOUT_ID))
      if (k >= 0) floors[k] = { ref: [g, i], header }
    })
  )
  if (floors.filter(Boolean).length !== TOWER_FLOORS || floors.length !== TOWER_FLOORS) return null
  const g = floors[0].ref[0]
  const lobby = warpsOf(r, floors[0].header)[1]
  if (!lobby || lobby[0] !== g) return null
  const inside = new Set([lobby[1], ...floors.map((f) => f.ref[1])])
  for (const i of inside) for (const w of warpsOf(r, table.groups[g][i])) if (w[0] === g && w[1] < table.groups[g].length) inside.add(w[1])
  return { maps: { lobby, floors: floors.map((f) => f.ref), inside: [...inside].sort((a, b) => a - b) }, headers: floors.map((f) => f.header) }
}

export function extractTrainerTower(r: Reader, table: MapTable | null = findMapTable(r)): TowerData | null {
  const at = findFloorTable(r)
  if (at < 0 || !table) return null
  const ec = findEasyChatTable(r)
  const order = findDexOrder(r)
  const floors: TowerFloor[][] = []
  for (let t = 0; t < TOWER_TYPES; t++) {
    const row: TowerFloor[] = []
    for (let f = 0; f < TOWER_FLOORS; f++) {
      const o = r.off(r.u32(at + (t * TOWER_FLOORS + f) * 4))
      const trainers = [0, 1, 2].map((i) => readTrainer(r, o + 4 + i * TRAINER, ec, order, { classes: CLASSES }) as TowerTrainer | null)
      if (trainers.some((x) => !x)) return null
      row.push({ type: r.u8(o + 2), prize: r.u8(o + 3), trainers: trainers as TowerTrainer[] })
    }
    floors.push(row)
  }
  const looks = findLooks(r)
  const rules = findRules(r)
  if (!looks || !rules) return null
  const used = [...new Set(floors.flat().flatMap((f) => f.trainers.filter((t) => t.mons.some(Boolean)).map((t) => t.cls)))]
  const classes = findClassTables(r, used)
  const where = findTowerMaps(r, table, rules.layouts)
  if (!classes || !where) return null
  return { floors, ...looks, ...rules, ...classes, maps: where.maps, headers: where.headers, timeText: findTimeText(r) }
}
