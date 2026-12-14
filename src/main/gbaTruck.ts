import type { TruckInfo } from '@shared/truckScene'
import { functionStart, thumbCalls, type ThumbCall } from '@shared/romScan'
import type { Reader } from './gbaMaps'
import { findMapTable } from './gbaMaps'
import { readMapEvents } from './gbaEvents'
import { buildTable, decodeGraph } from './gbaScripts'
import { findStartMap } from './gbaNewGame'

// Camion de déménagement d'Émeraude (carte de départ, trouvée par findStartMap) : ce que la scène d'arrivée lit dans
// la ROM. Tout est retrouvé par structure, rien en dur :
// - porte : le script de chargement de la carte pose 3 blocs « lumière » (setmetatile) ; le code de la scène
//   (ExecuteTruckSequence) pose d'abord aux MÊMES cases (+7, bord de la grille du jeu) les blocs de porte fermée,
//   puis lance la tâche de la scène (CreateTask) ;
// - sons : la tâche appelle 4 fois la même fonction (PlaySE) avec un numéro fixe (roule, freine, décharge, porte) ;
// - sous-tâches lancées par la tâche : la 1re bouge les 3 cartons (numéro local fixe en r0), la 2e lit la table
//   du freinage (pointeur du pool, longueur = la comparaison la plus grande de la fonction).
// Vérifié (ROM FR) : scène 0x80FB124, tâche 0x80FAFB0, sons 49-52, table 0x8592C78 (19 valeurs).
const GRID = 7 // MAP_OFFSET : la grille du jeu a 7 cases de bord autour de la carte

const BASE = 0x08000000
const isThumb = (r: Reader, v: number | null): v is number => v !== null && (v & 1) === 1 && v >= BASE && v < BASE + r.rom.length

interface Door {
  x: number
  y: number
  open: number
}

// Code de la scène : fonction qui pose les blocs aux cases de la porte puis crée la tâche.
function findSequence(r: Reader, door: Door[]): { closed: number[]; task: number } | null {
  const a = 0x2000 | (door[0].x + GRID) // mov r0, #x
  const b = 0x2100 | (door[0].y + GRID) // mov r1, #y
  for (let o = 0; o + 4 <= r.rom.length; o += 2) {
    if (r.u16(o) !== a || r.u16(o + 2) !== b) continue
    const start = functionStart(r.rom, BASE + o)
    if (start === null) continue
    const { calls } = thumbCalls(r.rom, start)
    const k = calls.findIndex((c) => c.at > BASE + o)
    if (k < 0) continue
    const set = calls[k].target
    const sets = calls.slice(k, k + door.length)
    const ok = sets.length === door.length && sets.every((c, i) => c.target === set && c.args[0] === door[i].x + GRID && c.args[1] === door[i].y + GRID && c.args[2] !== null)
    if (!ok) continue
    const task = calls.slice(k + door.length).find((c) => isThumb(r, c.args[0]))
    if (!task) continue
    return { closed: sets.map((c) => (c.args[2] as number) & 0x3ff), task: task.args[0] as number }
  }
  return null
}

// Fonction appelée exactement n fois avec un r0 fixe : ses valeurs de r0, dans l'ordre.
function constArgCalls(calls: ThumbCall[], n: number): number[] | null {
  const by = new Map<number, number[]>()
  for (const c of calls) {
    if (c.args[0] === null) continue
    by.set(c.target, [...(by.get(c.target) ?? []), c.args[0]])
  }
  for (const [t, vals] of by) if (vals.length === n && calls.filter((c) => c.target === t).length === n) return vals
  return null
}

export function findTruck(r: Reader): { group: number; index: number; info: TruckInfo } | null {
  const start = findStartMap(r)
  const table = findMapTable(r)
  if (!start || !table) return null
  const header = table.groups[start.group][start.index]
  const ev = readMapEvents(r, header)
  if (!ev.scripts.load || !r.isPtr(ev.scripts.load)) return null
  const ops = [...decodeGraph(r, buildTable('emerald'), [r.off(ev.scripts.load)]).scripts.values()].flat()
  const door: Door[] = ops.filter((o) => o.op === 'setmetatile').map((o) => ({ x: o.args[0], y: o.args[1], open: o.args[2] & 0x3ff }))
  if (door.length === 0) return null
  const seq = findSequence(r, door)
  if (!seq) return null

  const main = thumbCalls(r.rom, seq.task)
  const ses = constArgCalls(main.calls, 4)
  const subs = main.calls.filter((c) => isThumb(r, c.args[0])).map((c) => c.args[0] as number)
  if (!ses || subs.length < 2) return null
  const boxes = constArgCalls(thumbCalls(r.rom, subs[0]).calls, 3)
  if (!boxes) return null

  // table du freinage : seul pointeur de données (ROM, pair) chargé par la 2e sous-tâche
  const brake = subs[1] & ~1
  let camX: number[] | null = null
  const { cmps } = thumbCalls(r.rom, brake)
  const len = Math.max(0, ...cmps)
  for (let o = brake - BASE; o < brake - BASE + 0x100 && !camX; o += 2) {
    const h = r.u16(o)
    if (h >> 11 !== 0x09) continue
    const v = r.u32(((o + 4) & ~3) + (h & 255) * 4)
    if (v & 1 || !r.isPtr(v)) continue
    const vals = Array.from({ length: len }, (_, i) => (r.u8(r.off(v) + i) << 24) >> 24)
    if (vals.length > 0 && vals.every((x) => Math.abs(x) <= 4) && vals[vals.length - 1] === 0) camX = vals
  }
  if (!camX) return null

  const intro = ev.coords.find((c) => c.value === 0 && c.trigger !== 0)
  if (!intro) return null
  const info: TruckInfo = {
    door: door.map((d, i) => ({ ...d, closed: seq.closed[i] })),
    se: { move: ses[0], stop: ses[1], unload: ses[2], door: ses[3] },
    boxes,
    camX,
    introVar: intro.trigger
  }
  return { group: start.group, index: start.index, info }
}
