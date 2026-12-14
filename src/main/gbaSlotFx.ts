// Effets du meuble de la machine à sous lus dans la ROM, après l'écran exécuté à l'émulateur (gbaSlotMachineGfx) :
// - boutons STOP : table de 3 fonctions (enfoncer, attendre, relâcher) d'une tâche ; enfoncer puis relâcher sont exécutées
//   pour chaque rouleau (data[15]) et leurs écritures de grille (2, RAM, 2, case) donnent cases et tuiles ;
// - compteur Pikachu : état 0 de la tâche principale exécuté (16 cases vides écrites) ; tuile pleine = l'autre valeur du
//   couple de la table {pleine, vide} (3 couples, écart 0x30) citée par le code ;
// - lignes misées : table de 5 couleurs de palette (0x40..0x4F), suivie des lignes par mise (3 x 2) et du nombre par mise ;
//   couleurs allumées = table de 5 pointeurs suivie de celle des couleurs éteintes (pointeurs dans la palette du meuble) ;
// - lumières du haut : table de 3 palettes ROM à 0x20 d'écart (la table de 4 = Poké Ball qui brille, écran numérique).
import type { SlotFxMeta } from '@shared/slotMachine'
import type { CodeCluster } from '@shared/romCluster'
import type { Reader } from './gbaMaps'
import { isRom } from './gbaSpriteKit'
import type { SetupRun } from './gbaSlotMachineGfx'

const TASK = 0x03007000 // tâche factice en IWRAM (data[] à +8)

function gridWrites(run: SetupRun, mapTarget: number, from: number): { cell: number; tile: number }[] {
  return run.recs
    .slice(from)
    .filter((k) => k.target === mapTarget && k.a[0] === 2 && k.a[2] === 2 && k.a[3] < 0x400)
    .map((k) => ({ cell: k.a[3], tile: k.v }))
}

// exécute f(tâche) ; la mémoire est rendue telle quelle après (un essai ne doit rien casser pour le suivant)
function callTask(run: SetupRun, f: number, data15: number): void {
  const ew = run.mem.ewram.slice()
  const iw = run.mem.iwram.slice()
  for (let i = 0; i < 40; i++) run.mem.w8(TASK + i, 0)
  run.mem.w16(TASK + 8 + 15 * 2, data15)
  run.cpu.call(f | 1, [TASK, 0], 100000)
  run.mem.ewram.set(ew)
  run.mem.iwram.set(iw)
}

export function readSlotFx(r: Reader, cl: CodeCluster, states: number[], run: SetupRun, mapTarget: number, menuPal: number): SlotFxMeta | null {
  const sorted = [...cl.data].sort((a, b) => a - b)
  // boutons STOP
  let buttons: SlotFxMeta['buttons'] | null = null
  for (const fns of cl.tables.values()) {
    if (fns.length !== 3 || buttons) continue
    const list: SlotFxMeta['buttons'] = []
    for (let reel = 0; reel < 3; reel++) {
      let n = run.recs.length
      callTask(run, fns[0], reel)
      const down = gridWrites(run, mapTarget, n)
      n = run.recs.length
      callTask(run, fns[2], reel)
      const up = gridWrites(run, mapTarget, n)
      if (down.length !== 4 || up.length !== 4 || down.some((d, i) => d.cell !== up[i].cell)) break
      list.push({ cells: down.map((d) => d.cell), pressed: down.map((d) => d.tile), normal: up.map((u) => u.tile) })
    }
    if (list.length === 3 && new Set(list.map((b) => b.cells[0])).size === 3) buttons = list
  }
  // compteur Pikachu
  const n0 = run.recs.length
  callTask(run, states[0], 0)
  const cells = gridWrites(run, mapTarget, n0)
  const pairs = sorted
    .map((p) => Array.from({ length: 6 }, (_, i) => r.u16(r.off(p) + i * 2)))
    .find((h) => [0, 2, 4].every((i) => h[i] - h[i + 1] === 0x30 && h[i] < 0x200))
  if (!buttons || cells.length !== 16 || !pairs) return null
  const fullOf = (empty: number): number | null => {
    for (let i = 0; i < 6; i += 2) if (pairs[i + 1] === empty) return pairs[i]
    return null
  }
  const filled = cells.map((c) => fullOf(c.tile))
  if (filled.some((f) => f === null)) return null
  // lignes misées
  let lines: SlotFxMeta['lines'] | null = null
  for (const p of sorted) {
    const o = r.off(p)
    const offs = Array.from({ length: 5 }, (_, i) => r.u8(o + i))
    if (!offs.every((v) => v >= 0x40 && v < 0x50) || new Set(offs).size !== 5) continue
    const bet = [0, 1, 2].map((b) => Array.from({ length: r.u8(o + 11 + b) }, (_, k) => r.u8(o + 5 + b * 2 + k)))
    if (!bet.flat().every((v) => v < 5) || bet.some((b) => b.length < 1 || b.length > 2)) continue
    const ptrs = (q: number): number[] => Array.from({ length: 5 }, (_, i) => r.u32(r.off(q) + i * 4))
    const darkAt = sorted.find((q) => ptrs(q).every((v) => v >= menuPal && v < menuPal + 0xa0))
    const litAt = darkAt === undefined ? undefined : sorted.filter((q) => q < darkAt && ptrs(q).every((v) => isRom(r, v))).pop()
    if (darkAt === undefined || litAt === undefined) continue
    lines = { offsets: offs, bet, lit: ptrs(litAt).map((v) => r.u16(r.off(v)) & 0x7fff), dark: ptrs(darkAt).map((v) => r.u16(r.off(v)) & 0x7fff) }
    break
  }
  // lumières du haut du meuble
  let lights: number[][] | null = null
  for (const p of sorted) {
    const o = r.off(p)
    const v = [0, 1, 2, 3].map((i) => r.u32(o + i * 4))
    if (!v.slice(0, 3).every((x, i) => isRom(r, x) && x === v[0] + i * 0x20) || (isRom(r, v[3]) && v[3] !== 0 && Math.abs(v[3] - v[0]) < 0x100)) continue
    lights = v.slice(0, 3).map((x) => Array.from({ length: 16 }, (_, i) => r.u16(r.off(x) + i * 2) & 0x7fff))
    break
  }
  if (!lines || !lights) return null
  return { buttons, pika: { cells: cells.map((c) => c.cell), empty: cells.map((c) => c.tile), filled: filled as number[] }, lines, lights }
}
