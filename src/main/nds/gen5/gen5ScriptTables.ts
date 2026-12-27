// Commandes des scripts de 5e génération : table du module de terrain, modules propres à certains lieux (numéros 1000 et
// plus) et scripts communs (numéros 2000 et plus). Tables retrouvées par leur forme, tailles déduites du code.
import type { NdsRom } from '../ndsRom'
import { CodeMemory, holds, overlaps, readGen5Modules, type CodeModule } from './gen5Code'
import { readCommandShape, type CommandShape } from './gen5CommandArgs'

export const PLUGIN_FIRST = 1000
const MIN_COMMANDS = 500
const NONE = 0xffffffff
const PLUGIN_ROW = 20
const GLOBAL_ROW = 10
const PUSH = 0xb5 // début habituel d'une fonction : elle range ses registres

export interface ScriptCommand extends CommandShape {
  id: number
  swap?: [from: number, to: number] // module remplacé par un autre : les commandes du lieu changent
}
export type CommandSet = ReadonlyMap<number, ScriptCommand>

export interface ScriptPlugin {
  overlays: number[]
  zones: number[]
  commands: CommandSet
  variants: ReadonlyMap<number, CommandSet> // selon le module mis à la place d'un autre
}

export interface GlobalScripts {
  first: number
  last: number
  file: number
  textArchive: number // 3 : a/0/0/3
  texts: number
}

export interface ScriptTables {
  base: CommandSet
  plugins: ReadonlyMap<number, ScriptPlugin> // à partir de 1
  globals: GlobalScripts[]
}

/** La table des commandes : deux fonctions vides d'affilée, puis des centaines d'adresses de code ou de zéros ; longueur juste avant. */
export function findCommandTable(m: CodeModule, isCode: (address: number) => boolean): { at: number; count: number }[] {
  const out: { at: number; count: number }[] = []
  const d = m.data
  const ok = (o: number): boolean => {
    const v = d.readUInt32LE(o)
    return v === 0 || ((v & 1) === 1 && isCode(v))
  }
  for (let o = 0; o + 12 <= d.length; o += 4) {
    const a = d.readUInt32LE(o)
    if (!(a & 1) || !holds(m, a) || d.readUInt32LE(o + 4) !== a + 4 || a - 1 - m.base + 8 > d.length) continue
    const code = d.subarray(a - 1 - m.base)
    if (code.readUInt32LE(0) !== 0x47702000 || code.readUInt32LE(4) !== 0x47702000) continue // « rien à faire »
    let n = 2
    while (o + n * 4 + 4 <= d.length && ok(o + n * 4)) n++
    if (n >= MIN_COMMANDS) out.push({ at: o, count: n })
  }
  return out
}

/** Modules présents en même temps que le terrain : pour chaque adresse visée, celui où elle commence une fonction. */
function loadedWith(first: CodeModule[], overlays: CodeModule[], targets: number[]): CodeModule[] {
  const loaded = [...first]
  let left = targets.map((t) => t & ~1).filter((t) => !loaded.some((m) => holds(m, t)))
  while (left.length) {
    let best: CodeModule | null = null
    let score = 0
    for (const m of overlays) {
      if (loaded.some((l) => overlaps(l, m))) continue
      const n = left.filter((t) => holds(m, t) && m.data[t - m.base + 1] === PUSH).length
      if (n > score) [best, score] = [m, n]
    }
    if (!best) throw new Error(`commandes sans module : ${left.length}`)
    const picked = best
    loaded.push(picked)
    left = left.filter((t) => !holds(picked, t))
  }
  return loaded
}

const row32 = (b: Buffer, o: number, n: number): number[] => Array.from({ length: n }, (_, i) => b.readUInt32LE(o + i * 4))

interface PluginRow { table: number; zones: number[]; overlays: number[] }

/** Fiches de 20 octets : table des commandes, zones, nombre de zones, module, second module ; la fiche 0 est vide. */
export function findPluginRows(field: CodeModule, overlays: CodeModule[], zoneCount: number): PluginRow[][] {
  const b = field.data
  const parse = (o: number): PluginRow | null => {
    if (o + PLUGIN_ROW > b.length) return null
    const [table, zones, count, one, two] = row32(b, o, 5)
    const m = overlays[one]
    if (!m || !holds(m, table) || !count || count > 64 || !holds(field, zones) || (two !== NONE && !overlays[two])) return null
    const list = Array.from({ length: count }, (_, i) => b.readUInt16LE(zones - field.base + i * 2))
    return list.some((z) => z >= zoneCount) ? null : { table, zones: list, overlays: two === NONE ? [one] : [one, two] }
  }
  const out: PluginRow[][] = []
  for (let o = 0; o + PLUGIN_ROW <= b.length; o += 4) {
    const rows: PluginRow[] = []
    for (let p = parse(o); p; p = parse(o + rows.length * PLUGIN_ROW)) rows.push(p)
    if (rows.length < 8) continue
    out.push(rows)
    o += rows.length * PLUGIN_ROW - 4
  }
  return out
}

/** Fiches de 10 octets : premier et dernier numéro, fichier, archive et fichier de textes ; tranches en ordre décroissant. */
export function findGlobalRows(b: Buffer, files: number, texts: number): GlobalScripts[][] {
  const parse = (o: number): GlobalScripts | null => {
    if (o + GLOBAL_ROW > b.length) return null
    const [first, last, file, textArchive, text] = [0, 2, 4, 6, 8].map((k) => b.readUInt16LE(o + k))
    return first >= 2000 && first <= last && last < 0x4000 && file > 0 && file < files && textArchive < 16 && text < texts ? { first, last, file, textArchive, texts: text } : null
  }
  const out: GlobalScripts[][] = []
  for (let o = 0; o + GLOBAL_ROW <= b.length; o += 2) {
    const rows: GlobalScripts[] = []
    for (let p = parse(o); p && (!rows.length || p.last < rows[rows.length - 1].first); p = parse(o + rows.length * GLOBAL_ROW)) rows.push(p)
    if (rows.length < 20) continue
    out.push(rows)
    o += rows.length * GLOBAL_ROW - 2
  }
  return out
}

function only<T>(found: T[], what: string): T {
  if (found.length !== 1) throw new Error(`${what} : ${found.length} candidats au lieu d'un`)
  return found[0]
}

const cache = new WeakMap<NdsRom, ScriptTables>()

export function readScriptTables(rom: NdsRom): ScriptTables {
  let got = cache.get(rom)
  if (got) return got
  const { main, overlays } = readGen5Modules(rom)
  const isCode = (v: number): boolean => holds(main, v) || overlays.some((m) => holds(m, v))
  const { field, at, count } = only(overlays.flatMap((m) => findCommandTable(m, isCode).map((t) => ({ field: m, ...t }))), 'table des commandes')
  const handlers = row32(field.data, at, count)
  const loaded = loadedWith([main, field], overlays, handlers.filter((h) => h))
  const swaps = (shape: CommandShape): ScriptCommand['swap'] => {
    // Un module retiré, puis un autre chargé au même endroit.
    for (const [fnA, a] of shape.calls) for (const [fnB, b] of shape.calls)
      if (fnA !== fnB && a !== b && overlays[a] && overlays[b] && overlays[a].base === overlays[b].base && !loaded.some((l) => overlaps(l, overlays[a]))) return [a, b]
    return undefined
  }
  const read = (list: [number, number][], modules: CodeModule[]): Map<number, ScriptCommand> => {
    const mem = new CodeMemory(modules)
    return new Map(list.filter(([, h]) => h && mem.has(h & ~1)).map(([id, h]) => [id, { id, ...readCommandShape(mem, h) }]))
  }
  const base = read(handlers.map((h, id) => [id, h]), loaded)
  const zoneCount = rom.narc('a/0/1/2')[0].length / 48
  const rows = only(findPluginRows(field, overlays, zoneCount), 'modules de lieu')
  const pluginModules = new Set(rows.flatMap((r) => r.overlays))
  for (const c of base.values()) {
    const swap = c.calls.length ? swaps(c) : undefined
    if (swap && swap.some((id) => pluginModules.has(id))) c.swap = swap
  }
  const plugins = new Map<number, ScriptPlugin>()
  rows.forEach((row, i) => {
    const first = overlays[row.overlays[0]]
    const list: [number, number][] = []
    for (let o = row.table - first.base, id = PLUGIN_FIRST; o + 4 <= first.data.length && first.data.readUInt32LE(o) !== NONE; o += 4) list.push([id++, first.data.readUInt32LE(o)])
    const withModules = (ids: number[]): CommandSet => read(list, [...ids.map((n) => overlays[n]), ...loaded])
    const variants = new Map<number, CommandSet>()
    for (const c of base.values())
      if (c.swap && row.overlays.includes(c.swap[0])) variants.set(c.swap[1], withModules(row.overlays.map((n) => (n === c.swap![0] ? c.swap![1] : n))))
    plugins.set(i + 1, { overlays: row.overlays, zones: row.zones, commands: withModules(row.overlays), variants })
  })
  const globals = only(findGlobalRows(field.data, rom.narc('a/0/5/6').length, rom.narc('a/0/0/3').length), 'scripts communs')
  cache.set(rom, (got = { base, plugins, globals }))
  return got
}
