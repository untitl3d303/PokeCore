// Affichage lisible d'un fichier de scripts, pour les enquêtes (outil tools/blanc2-script.mjs) : rien du jeu ne s'en sert.
import type { NdsRom } from '../ndsRom'
import { readNdsNames } from '../ndsNames'
import { readGen5Events, parseMapScripts, type Gen5Events } from './gen5Events'
import { gen5LineText, readGen5Text } from './gen5Text'
import { GEN5_SCRIPTS, readGen5Scripts, type Gen5Cmd } from './gen5Scripts'
import { readGen5Places, readGen5Zones, type Gen5Zone } from './gen5Zones'
import { readGen5Trainers } from './gen5Trainers'

const TEXTS = 'a/0/0/3'
const SYSTEM = 'a/0/0/2'
const OWN_TEXTS = 0x400 // « le fichier de textes du script »
const VARIABLES = 0x4000

/** Nom d'une commande et sens de ses paramètres (« message », « item »...), donnés par l'outil. */
export type CommandNames = (id: number, plugin: number) => { name: string; meanings?: (string | null)[] } | undefined

const where = (pos: Gen5Events['signs'][number]['pos']): string => (pos.rail ? `rail ${pos.component}:${pos.front}` : `${pos.x},${pos.z}`)
const hex = (v: number): string => v.toString(16).padStart(4, '0')

/** Qui lance chaque script d'une zone : numéro de script -> phrases. */
export function gen5Callers(rom: NdsRom, zone: Gen5Zone): Map<number, string[]> {
  const out = new Map<number, string[]>()
  const add = (script: number, who: string): void => void (script && out.set(script, [...(out.get(script) ?? []), who]))
  const e = readGen5Events(rom, zone)
  e.signs.forEach((s) => add(s.script, `panneau ${where(s.pos)}`))
  e.npcs.forEach((n) => add(n.script, `habitant ${n.id} (image ${n.model}${n.flag ? `, drapeau ${n.flag}` : ''}) ${where(n.pos)}`))
  e.triggers.forEach((t) => add(t.script, `déclencheur ${where(t.pos)} si v${hex(t.variable)}=${t.value}`))
  for (const s of e.initScripts) { // la même table que le fichier zone.initScripts de a/0/5/6
    if ('conditions' in s) s.conditions.forEach((c) => add(c.script, `carte, si v${hex(c.variable)}=${c.value}`))
    else add(s.script, `carte, moment ${s.type}`)
  }
  return out
}

export function dumpGen5Scripts(rom: NdsRom, file: number, names: CommandNames = () => undefined): string {
  const set = readGen5Scripts(rom)
  const f = set.file(file)
  if (!f) return `fichier ${file} : table de scripts de carte ${JSON.stringify(parseMapScripts(rom.narc(GEN5_SCRIPTS)[file]))}`
  const zones = readGen5Zones(rom).filter((z) => z.scripts === file)
  const common = set.tables.globals.find((g) => g.file === file)
  const texts = common ? { archive: common.textArchive === 3 ? TEXTS : SYSTEM, file: common.texts } : { archive: TEXTS, file: zones[0]?.texts ?? 0 }
  const cache = new Map<string, string[]>()
  const text = (archive: string, index: number, line: number): string | undefined => {
    const k = `${archive}/${index}`
    if (!cache.has(k)) cache.set(k, rom.narc(archive)[index] ? readGen5Text(rom.narc(archive)[index]).map(gen5LineText) : [])
    return cache.get(k)![line]
  }
  const trainers = readGen5Trainers(rom).names
  const places = readGen5Places(rom)
  const nds = readNdsNames(rom)
  const plugin = set.pluginOf(file)
  const targets = new Set([...f.commands.values()].flatMap((c) => c.shape.refs.map((r) => c.args[r.arg])))
  const all = readGen5Zones(rom)

  const value = (c: Gen5Cmd, i: number, meaning?: string | null): string => {
    const v = c.args[i]
    const kind = c.shape.args[i]
    if (c.shape.refs.some((r) => r.arg === i)) return `->${hex(v)}`
    if ((kind === 'any' || kind === 'var') && v >= VARIABLES && v < 0xc000) return `v${hex(v)}`
    const named =
      meaning === 'item' ? nds.items[v]
      : meaning === 'species' ? nds.species[v]
      : meaning === 'move' ? nds.moves[v]
      : meaning === 'trainer' ? trainers[v]
      : meaning === 'zone' ? all[v] && places[all[v].place]
      : undefined
    return named ? `${v}<${named}>` : String(v)
  }
  const line = (c: Gen5Cmd): string[] => {
    const info = names(c.id, plugin)
    const own = info?.meanings?.findIndex((m) => m === 'message_file') ?? -1
    const from = own >= 0 && c.args[own] !== OWN_TEXTS ? c.args[own] : null
    const out = [`  ${hex(c.at)}  ${info?.name ?? `commande_${c.id}`} ${c.args.map((_, i) => value(c, i, info?.meanings?.[i])).join(', ')}`.trimEnd()]
    c.args.forEach((v, i) => {
      if (info?.meanings?.[i] !== 'message' || (v >= VARIABLES && v < 0xc000)) return
      const t = from === null ? text(texts.archive, texts.file, v) : text(TEXTS, from, v)
      if (t !== undefined) out.push(`          « ${t.replace(/\n/g, ' / ')} »`)
    })
    for (const r of c.shape.refs) {
      const m = r.code ? undefined : f.moves.get(c.args[r.arg])
      if (m) out.push(`          mouvements ${m.map(([a, n]) => `${a}x${n}`).join(' ')}`)
    }
    return out
  }

  const callers = new Map<number, string[]>()
  for (const z of zones) for (const [s, who] of gen5Callers(rom, z)) callers.set(s, [...(callers.get(s) ?? []), ...who])
  const out = [`FICHIER ${file} : ${common ? `scripts communs ${common.first} à ${common.last}` : zones.map((z) => `zone ${z.id} ${places[z.place]}`).join(', ') || 'aucune zone'}, textes ${texts.file}${plugin ? `, module de lieu ${plugin}` : ''}`]
  const heads = new Map<number, string[]>()
  f.entries.forEach((at, i) => {
    const id = common ? common.first + i : i + 1
    heads.set(at, [...(heads.get(at) ?? []), `== script ${id}${callers.has(id) ? ` <- ${callers.get(id)!.join(' ; ')}` : ''}`])
  })
  let next = -1
  for (const c of [...f.commands.values()].sort((a, b) => a.at - b.at)) {
    if (heads.has(c.at)) out.push('', ...heads.get(c.at)!)
    else if (targets.has(c.at) || c.at !== next) out.push(` ${hex(c.at)}:`)
    out.push(...line(c))
    next = c.next
  }
  return out.join('\n') + '\n'
}
