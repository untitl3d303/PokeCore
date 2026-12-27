// Scripts de 5e génération (archive a/0/5/6) : un fichier par zone (départs, commandes, mouvements) et une table de scripts
// de carte par zone. Départs : distances u32 comptées après chaque mot, fin 0xFD13. Les tailles viennent de gen5ScriptTables.
import type { NdsRom } from '../ndsRom'
import { parseMapScripts, readGen5Events } from './gen5Events'
import { PLUGIN_FIRST, readScriptTables, type CommandSet, type ScriptCommand, type ScriptPlugin, type ScriptTables } from './gen5ScriptTables'
import { readGen5Zones } from './gen5Zones'

export const GEN5_SCRIPTS = 'a/0/5/6'
const ENTRIES_END = 0xfd13
const MOVE_END = 0xfe
const FLOOR_WORDS = 5 // table d'ascenseur : fiches de cinq mots, jusqu'à 0xFFFF
const FLOORS_END = 0xffff
// Saut (31) et appel (32) conditionnels : pris quand la comparaison (25, 26) est vraie ; la condition 255 du saut
// dépile et saute si la valeur n'est PAS 1 (lu dans le code du jeu).
const START_GLOBAL = [27, 28] // lancer un script commun, sans attendre ou en attendant

export interface Gen5Cmd {
  at: number
  id: number
  args: number[] // une distance est rendue en position dans le fichier
  next: number
  shape: ScriptCommand
}

export type Gen5Move = [action: number, count: number]

export interface Gen5ScriptFile {
  entries: number[]
  headerEnd: number
  commands: ReadonlyMap<number, Gen5Cmd>
  moves: ReadonlyMap<number, Gen5Move[]>
  tables: ReadonlyMap<number, number[][]> // données d'ascenseur
  unreached: number // commandes qu'aucun départ n'atteint
  errors: string[]
  unknown: { at: number; bytes: number[] }[] // octets sans explication
}

const u16 = (b: Buffer, o: number): number => b.readUInt16LE(o)

/** Départs d'un fichier de scripts et fin de leur liste ; null si le fichier n'a pas cette forme. */
export function gen5ScriptHeader(b: Buffer): { entries: number[]; end: number } | null {
  const entries: number[] = []
  let first = b.length
  for (let o = 0; o + 2 <= b.length; o += 4) {
    if (u16(b, o) === ENTRIES_END) return { entries, end: o + 2 }
    if (entries.length && o === first) return { entries, end: o } // sans marque de fin
    if (o + 4 > b.length) return null
    const at = o + 4 + b.readInt32LE(o)
    if (at < 0 || at >= b.length) return null
    entries.push(at)
    first = Math.min(first, at)
  }
  return null
}

type Lookup = (id: number, state: number) => ScriptCommand | undefined

const lookupOf = (base: CommandSet, plugin?: ScriptPlugin): Lookup => (id, state) =>
  id < PLUGIN_FIRST ? base.get(id) : (plugin?.variants.get(state) ?? plugin?.commands)?.get(id)

function readCmd(b: Buffer, at: number, find: Lookup, state: number): Gen5Cmd | null {
  if (at + 2 > b.length) return null
  const id = u16(b, at)
  const shape = find(id, state)
  if (!shape || at + 2 + shape.size > b.length) return null
  const args: number[] = []
  let o = at + 2
  for (const [i, kind] of shape.args.entries()) {
    const n = kind === 'u8' ? 1 : kind === 'u32' ? 4 : 2
    if (shape.refs.some((r) => r.arg === i)) {
      const to = o + 4 + b.readInt32LE(o)
      if (to < 0 || to >= b.length) return null
      args.push(to)
    } else args.push(b.readUIntLE(o, n))
    o += n
  }
  return { at, id, args, next: o, shape }
}

function readMoves(b: Buffer, at: number, end = b.length): Gen5Move[] | null {
  const out: Gen5Move[] = []
  for (let o = at; o + 4 <= end; o += 4) {
    if (u16(b, o) === MOVE_END) return out
    out.push([u16(b, o), u16(b, o + 2)])
  }
  return null
}

function readFloors(b: Buffer, at: number): number[][] | null {
  const out: number[][] = []
  for (let o = at; o + 2 <= b.length; o += FLOOR_WORDS * 2) {
    if (u16(b, o) === FLOORS_END) return out
    if (o + FLOOR_WORDS * 2 > b.length) return null
    out.push(Array.from({ length: FLOOR_WORDS }, (_, i) => u16(b, o + i * 2)))
  }
  return null
}

// Une suite que rien ne joue : petits nombres, et un vrai mouvement au début.
const plausible = (m: Gen5Move[]): boolean => m.every(([a, n]) => a < 0x100 && n < 0x100) && !(m.length > 1 && m[0][1] === 0)

class Walker {
  commands = new Map<number, Gen5Cmd>()
  moves = new Map<number, Gen5Move[]>()
  tables = new Map<number, number[][]>()
  errors: string[] = []
  used: Uint8Array

  constructor(private b: Buffer, private find: Lookup, private plugin?: ScriptPlugin) {
    this.used = new Uint8Array(b.length)
  }

  private take(from: number, to: number): void {
    this.used.fill(1, from, to)
  }

  /** Suit le script depuis ses départs. À l'essai (octets que rien n'atteint) : gardé seulement si tout se lit sans rien recouvrir. */
  follow(starts: number[], trial = false): boolean {
    const found = new Map<number, Gen5Cmd>()
    const data: [Gen5Cmd, number][] = []
    const taken = new Set<number>()
    const todo = starts.map((at) => ({ at, state: 0 }))
    while (todo.length) {
      let { at, state } = todo.pop()!
      while (!found.has(at) && !this.commands.has(at)) {
        const c = readCmd(this.b, at, this.find, state)
        const clash = c && trial && Array.from({ length: c.next - at }, (_, i) => at + i).some((o) => taken.has(o) || this.used[o])
        if (!c || clash) {
          if (trial) return false
          this.errors.push(`commande ${at + 2 <= this.b.length ? u16(this.b, at) : '?'} illisible à ${at.toString(16)}`)
          break
        }
        found.set(at, c)
        if (trial) for (let o = at; o < c.next; o++) taken.add(o)
        const swap = c.shape.swap
        if (swap) state = this.plugin?.variants.has(swap[1]) ? swap[1] : 0
        for (const r of c.shape.refs) {
          if (r.code) todo.push({ at: c.args[r.arg], state })
          else data.push([c, c.args[r.arg]])
        }
        if (!c.shape.next) break
        at = c.next
      }
    }
    if (trial && data.some(([, at]) => !readMoves(this.b, at) && !readFloors(this.b, at))) return false
    for (const [at, c] of found) {
      this.commands.set(at, c)
      this.take(at, c.next)
    }
    for (const [c, at] of data) {
      // Un personnage suit des mouvements ; l'autre commande à données est celle des étages d'un ascenseur.
      if (c.args.length > 1) {
        const m = readMoves(this.b, at)
        if (m) this.addMoves(at, m)
        else this.errors.push(`mouvements sans fin à ${at.toString(16)}`)
      } else {
        const t = readFloors(this.b, at)
        if (t) {
          this.tables.set(at, t)
          this.take(at, at + t.length * FLOOR_WORDS * 2 + 2)
        } else this.errors.push(`étages sans fin à ${at.toString(16)}`)
      }
    }
    return true
  }

  /** Commandes abandonnées, sans fin : suivies de ce qui est déjà lu ou de mouvements, après l'alignement. */
  tail(from: number, end: number): boolean {
    const found: Gen5Cmd[] = []
    let at = from
    const stops = (): boolean => {
      const even = (at + 3) & ~3
      if (at === end || this.isPadding([at, end])) return true
      if (even >= end || (even > at && !this.isPadding([at, even]))) return false
      const m = readMoves(this.b, even, end)
      return m !== null && plausible(m)
    }
    while (!stops()) {
      const c = readCmd(this.b, at, this.find, 0)
      if (!c || c.next > end || c.shape.refs.length) return false
      found.push(c)
      at = c.next
    }
    for (const c of found) {
      this.commands.set(c.at, c)
      this.take(c.at, c.next)
    }
    return found.length > 0
  }

  /** Alignement suivi de mouvements que rien ne joue. */
  beforeMoves(at: number, end: number): boolean {
    const even = (at + 3) & ~3
    if (even === at || even >= end || !this.isPadding([at, even])) return false
    const m = readMoves(this.b, even, end)
    return m !== null && plausible(m)
  }

  /** Commandes ou mouvements qui se recouvrent : signe d'une taille fausse. */
  overlaps(): number[] {
    const all = [...[...this.commands.values()].map((c) => [c.at, c.next]), ...[...this.moves].map(([at, m]) => [at, at + (m.length + 1) * 4])].sort((x, y) => x[0] - y[0] || x[1] - y[1])
    return all.filter(([at], i) => i > 0 && at < all[i - 1][1]).map(([at]) => at)
  }

  addMoves(at: number, m: Gen5Move[]): void {
    this.moves.set(at, m)
    this.take(at, at + (m.length + 1) * 4)
  }

  /** Suites d'octets jamais lus. */
  gaps(from: number): [number, number][] {
    const out: [number, number][] = []
    for (let o = from; o < this.b.length; o++) {
      if (this.used[o]) continue
      const start = o
      while (o < this.b.length && !this.used[o]) o++
      out.push([start, o])
    }
    return out
  }

  /** Alignement : un zéro jusqu'à une position paire ; sur 4 octets, des zéros, ou la commande vide n° 1 sur les deux derniers. */
  isPadding([from, to]: [number, number]): boolean {
    if (to - from === 1 && to % 2 === 0 && this.b[from] === 0) return true
    if (to - from >= 4 || (to % 4 !== 0 && to !== this.b.length)) return false
    const rest = [...this.b.subarray(from, to)]
    return rest.every((v, i) => v === 0 || (v === 1 && rest.length - i === 2))
  }
}

/** Lit un fichier de scripts en entier ; null si ce n'en est pas un. */
export function parseGen5Scripts(b: Buffer, tables: Pick<ScriptTables, 'base'>, plugin?: ScriptPlugin): Gen5ScriptFile | null {
  const header = gen5ScriptHeader(b)
  if (!header) return null
  const w = new Walker(b, lookupOf(tables.base, plugin), plugin)
  w.follow(header.entries)
  const reached = w.commands.size
  for (const c of w.commands.values()) if (c.shape.problems.length) w.errors.push(`commande ${c.id} mal comprise : ${c.shape.problems.join(', ')}`)
  for (const at of w.overlaps()) w.errors.push(`recouvrement à ${at.toString(16)}`)
  // Le reste : du code abandonné par ses auteurs, des mouvements jamais joués, ou des zéros d'alignement.
  for (const gap of w.gaps(header.end)) {
    let at = gap[0]
    while (at < gap[1]) {
      if (w.used[at] || w.isPadding([at, gap[1]]) || w.beforeMoves(at, gap[1])) at++
      else {
        const m = at % 4 === 0 ? readMoves(b, at, gap[1]) : null
        if (m && plausible(m)) w.addMoves(at, m)
        else if (!w.follow([at], true) && !w.tail(at, gap[1])) at++
      }
    }
  }
  const unknown = w.gaps(header.end).filter((g) => !w.isPadding(g)).map(([from, to]) => ({ at: from, bytes: [...b.subarray(from, to)] }))
  return { entries: header.entries, headerEnd: header.end, commands: w.commands, moves: w.moves, tables: w.tables, unreached: w.commands.size - reached, errors: w.errors, unknown }
}

export interface Gen5ScriptSet {
  tables: ScriptTables
  pluginOf(file: number): number // 0 : aucun
  file(index: number): Gen5ScriptFile | null // null : table de scripts de carte
  /** Fichier et rang d'un script : au-dessus de 2000 commun, sinon dans le fichier de la zone. */
  find(script: number, zoneFile: number): { file: number; entry: number; texts?: number; textArchive?: number } | null
}

const cache = new WeakMap<NdsRom, Gen5ScriptSet>()

export function readGen5Scripts(rom: NdsRom): Gen5ScriptSet {
  let got = cache.get(rom)
  if (got) return got
  const tables = readScriptTables(rom)
  const files = rom.narc(GEN5_SCRIPTS)
  const zones = readGen5Zones(rom)
  const { plugins, globals } = tables
  const pluginOfZone = new Map([...plugins].flatMap(([n, p]) => p.zones.map((z) => [z, n] as const)))
  const isTable = new Set(zones.map((z) => z.initScripts))
  const byIndex = (index: number, plugin: number): Gen5ScriptFile | null =>
    isTable.has(index) && parseMapScripts(files[index]) ? null : parseGen5Scripts(files[index], tables, plugins.get(plugin))
  const find: Gen5ScriptSet['find'] = (script, zoneFile) => {
    if (script <= 0) return null
    const g = globals.find((x) => script >= x.first && script <= x.last)
    if (g) return { file: g.file, entry: script - g.first, texts: g.texts, textArchive: g.textArchive }
    return script < 2000 ? { file: zoneFile, entry: script - 1 } : null
  }

  // Module d'un fichier : celui des zones qui l'emploient, sinon des zones qui lancent ses scripts, sinon le seul qui le lit.
  // Choisi à la première demande du fichier : tout lire d'avance prenait plus d'une seconde.
  const one = (s?: Set<number>): number | undefined => (s?.size === 1 ? [...s][0] : undefined)
  let usage: { used: Map<number, Set<number>>; started: Map<number, Set<number>> } | null = null
  const survey = (): NonNullable<typeof usage> => {
    if (usage) return usage
    const note = (into: Map<number, Set<number>>, file: number, n: number): void => void into.set(file, (into.get(file) ?? new Set()).add(n))
    const used = new Map<number, Set<number>>()
    const started = new Map<number, Set<number>>()
    for (const z of zones) {
      const n = pluginOfZone.get(z.id) ?? 0
      if (!n) continue
      note(used, z.scripts, n)
      const ids = (parseMapScripts(files[z.initScripts]) ?? []).flatMap((s) => ('conditions' in s ? s.conditions.map((c) => c.script) : [s.script]))
      const events = readGen5Events(rom, z)
      for (const e of [...events.signs, ...events.npcs, ...events.triggers]) ids.push(e.script)
      const own = byIndex(z.scripts, n)
      for (const c of own?.commands.values() ?? []) if (START_GLOBAL.includes(c.id)) ids.push(c.args[0])
      for (const id of ids) {
        const to = find(id, z.scripts)
        if (to && to.file !== z.scripts) note(started, to.file, n)
      }
    }
    return (usage = { used, started })
  }
  const chosen = new Map<number, number>()
  const pick = (i: number): number => {
    const { used, started } = survey()
    const own = one(used.get(i))
    if (own) return own
    if (!byIndex(i, 0)?.errors.length) return 0 // aucune commande de lieu
    const from = one(started.get(i))
    if (from) return from
    const fits = [...plugins.keys()].map((n) => ({ n, f: byIndex(i, n)! })).filter(({ f }) => !f.errors.length)
    const least = Math.min(...fits.map(({ f }) => f.unknown.reduce((s, g) => s + g.bytes.length, 0)))
    const best = fits.filter(({ f }) => f.unknown.reduce((s, g) => s + g.bytes.length, 0) === least)
    return best.length === 1 ? best[0].n : 0
  }
  const pluginOf = (i: number): number => {
    let n = chosen.get(i)
    if (n === undefined) chosen.set(i, (n = pick(i)))
    return n
  }
  const parsed = new Map<number, Gen5ScriptFile | null>()
  got = {
    tables,
    pluginOf,
    file: (i) => {
      if (!parsed.has(i)) parsed.set(i, byIndex(i, pluginOf(i)))
      return parsed.get(i)!
    },
    find
  }
  cache.set(rom, got)
  return got
}
