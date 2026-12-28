// Appels de Johto : ce que dit le correspondant, avec les phrases de sa banque, et ce que l'appel change dans la partie.
import { sinnohZone } from '../shared/sinnoh'
import { SINNOH_BADGE, sinnohFlag } from '../shared/sinnohFlags'
import { phoneFlag } from '../shared/johtoGear'
import {
  callPages, callTime, giftFlag, giftVar, pickHeader, ROCKETS_FLAG, seekFlag,
  type CallContext, type JohtoCall
} from '../shared/johtoCall'
import { tr } from '../shared/lang/tr'
import type { NdsRom } from './nds/ndsRom'
import { readZoneHeaders, type ZoneHeader } from './nds/gen4/gen4Maps'
import { readGen4Names } from './nds/gen4/gen4Names'
import { readDsTrainers } from './nds/gen4/gen4TrainerData'
import { hgssWildPath, parseHgssWild } from './nds/hgss/hgssWild'
import { hgssCallBook, type CallBook, type CallContact } from './nds/hgss/hgssCallBook'
import { phonePortrait } from './nds/hgss/hgssPhone'

const TRAINER = 0
const MOM = 1
const LEADER = 12
const MOM_HELLO = 7 // suivi d'un numéro selon le lieu (supposé)
const BERRY_FIRST = 149 // Baie Ceriz : « une des dix premières baies »
const ULTRA_BALL = 2
const POKE_BALL = 4
// effets d'une fiche d'appel
const FLAG_A = 1
const FLAG_B = 2
const REMATCH = 3
const ITEM = 4
const WORD = 5

export interface CallWho {
  name: string // nom du joueur
  girl: number // 0 ou 1
  now?: Date
  rnd?: () => number
}

const badges = (flags: Set<number>): number => Array.from({ length: 16 }, (_, i) => SINNOH_BADGE + i).filter((f) => flags.has(f)).length

/** Une créature de son équipe, puis une croisée près de chez lui. */
function species(rom: NdsRom, contact: CallContact, zone: ZoneHeader | undefined, time: number, rnd: () => number): [string, string] {
  try {
    const names = readGen4Names(rom).species
    const pick = <T>(list: T[]): T | undefined => list[Math.floor(rnd() * list.length)]
    const mine = pick(readDsTrainers(rom).trainers[contact.trainer]?.party ?? [])?.species ?? 19
    const file = zone ? rom.narc(hgssWildPath(rom))[zone.wild] : undefined
    const tables = file ? parseHgssWild(file, time === 0 ? 'matin' : time === 1 ? 'jour' : 'nuit').tables : null
    const near = pick((tables?.land ?? tables?.water)?.slots.map((s) => s.species).filter((s) => s > 0) ?? []) ?? 19
    return [names[mine] ?? '', names[near] ?? '']
  } catch {
    return ['', '']
  }
}

function place(rom: NdsRom, zone: ZoneHeader | undefined): string {
  try {
    return (zone && readGen4Names(rom).places[zone.place]) || ''
  } catch {
    return ''
  }
}

/** null = correspondant illisible. `incoming` : c'est lui qui appelle. */
export function johtoCallTalk(rom: NdsRom, id: number, incoming: boolean, ctx: CallContext, who: CallWho): JohtoCall | null {
  const book = hgssCallBook(rom)
  const contact = book?.contacts[id]
  if (!book || !contact) return null
  const rnd = who.rnd ?? Math.random
  const now = who.now ?? new Date()
  const time = callTime(now.getHours())
  const zones = readZoneHeaders(rom)
  const zoneId = sinnohZone(ctx.group, ctx.index)
  const here = zones[zoneId]
  const flags = new Set(ctx.flags)
  const out: JohtoCall = { name: contact.name, art: phonePortrait(rom, contact), pages: [], set: [], clear: [], vars: {} }
  if (!incoming && here?.calls && !here.calls.out) return { ...out, pages: [tr('Pas de réseau ici.', 'No signal here.')] }

  const lines = book.data.lines(contact.bank)
  const buffers: string[] = []
  buffers[0] = who.name
  buffers[1] = contact.name
  buffers[2] = place(rom, here)
  buffers[3] = place(rom, zones[contact.map])
  ;[buffers[10], buffers[11]] = species(rom, contact, zones[contact.map], time, rnd)
  const say = (raw: string | undefined): void => void out.pages.push(...callPages(raw ?? '', buffers))
  const line = (i: number): void => say(lines[i])

  if (contact.type === LEADER) {
    if (incoming) {
      line(10)
      line(flags.has(seekFlag(id)) ? 11 : 12 + Math.floor(rnd() * 3))
    } else if (contact.map === zoneId) line(1)
    else {
      line(2)
      if (badges(flags) < 16) line(3)
      else if (flags.has(seekFlag(id))) line(9)
      else if (now.getDay() !== contact.weekday || time !== contact.timeOfDay) line(4)
      else {
        line(5)
        out.ask = { yes: callPages(lines[6] ?? '', buffers), no: callPages(lines[7] ?? '', buffers), set: [seekFlag(id)] }
      }
    }
    return out
  }

  if (contact.type === MOM && !incoming && contact.map !== zoneId) {
    line(MOM_HELLO + (here?.calls?.mom ?? 0))
    return out
  }

  const local = !incoming && contact.map === zoneId
  let script: number | null = local ? contact.localScript : null
  let kind = 0
  if (!local && contact.type === TRAINER && book.headers) {
    const at = id * 16 + (incoming ? 8 : 0)
    const picked = pickHeader(book.headers.slice(at, at + 8), {
      seeking: flags.has(seekFlag(id)),
      gift: flags.has(giftFlag(id)),
      rockets: flags.has(ROCKETS_FLAG),
      day: now.getDay(),
      time,
      weekday: contact.weekday,
      timeOfDay: contact.timeOfDay,
      rematch: (s) => book.data.defs[s]?.kind === REMATCH,
      rnd
    })
    if (picked) {
      script = picked.script
      kind = picked.scriptType
    }
  }
  const def = script === null ? undefined : book.data.defs[script]
  if (!def || (!def.msgs[0] && !def.msgs[1])) {
    if (incoming) return null
    say(plainLine(lines, contact.id, who.girl))
    return out
  }
  effects(book, contact, def, flags, out, lines, buffers, rnd)
  const greet = contact.greet !== 255 ? book.greetings?.[contact.greet] : undefined
  if (greet) say(book.data.lines(book.greetBank)[greet[time * 2 + (incoming ? 6 : 0) + who.girl]])
  const [m0, m1] = def.msgs
  if (kind === 2) {
    const n = Math.floor(rnd() * 11)
    line(m0 === m1 ? m0 + n : who.girl ? m1 + n * 2 + 1 : m0 + n * 2)
  } else line(who.girl ? m1 : m0)
  return out.pages.length ? out : null
}

// Salut d'un correspondant sans répliques de dresseur (Orme, Chen, Léo...) : ses choix propres ne sont pas faits.
function plainLine(lines: string[], id: number, girl: number): string {
  const fixed: Record<number, number> = { 0: 7, 1: 1 + girl, 2: 3 }
  const at = fixed[id]
  if (at !== undefined && lines[at]) return lines[at]
  return lines.slice(1).find((l) => !/\{(?!10[13]:)[0-9a-f]+:/.test(l)) ?? lines[1] ?? ''
}

function effects(
  book: CallBook, contact: CallContact, def: CallBook['data']['defs'][number], flags: Set<number>,
  out: JohtoCall, lines: string[], buffers: string[], rnd: () => number
): void {
  const id = book.contacts.indexOf(contact)
  if (def.kind === REMATCH) out.set.push(seekFlag(id))
  else if (def.kind === ITEM && !flags.has(giftFlag(id))) {
    let item = def.value
    if (item === BERRY_FIRST) item += Math.floor(rnd() * 10)
    else if (item === POKE_BALL) item = ULTRA_BALL + Math.floor(rnd() * 3)
    out.set.push(giftFlag(id))
    out.vars[giftVar(id)] = item
  } else if (def.kind === FLAG_A || def.kind === FLAG_B) (def.param ? out.set : out.clear).push(sinnohFlag(def.value))
  else if (def.kind === WORD && def.param > 0) buffers[4] = callPages(lines[def.value + Math.floor(rnd() * def.param)] ?? '', buffers).join(' ')
}

/** Qui appelle : parmi les numéros enregistrés, dresseurs et Champions d'une autre carte. null = personne. */
export function johtoCallPick(rom: NdsRom, ctx: CallContext, skip: number[], rnd: () => number = Math.random): number | null {
  const book = hgssCallBook(rom)
  const zoneId = sinnohZone(ctx.group, ctx.index)
  const here = readZoneHeaders(rom)[zoneId]
  if (!book || !here?.calls?.in) return null
  const flags = new Set(ctx.flags)
  const r = Math.floor(rnd() * 1000)
  const rarity = r < 500 ? 0 : r < 800 ? 1 : 2
  const list = book.contacts
    .map((c, id) => ({ c, id }))
    .filter(({ c, id }) => flags.has(phoneFlag(id)) && c.rarity === rarity && (c.type === TRAINER || c.type === LEADER) && c.map !== zoneId)
  const fresh = list.filter(({ id }) => !skip.includes(id))
  const from = fresh.length ? fresh : list
  return from.length ? from[Math.floor(rnd() * from.length)].id : null
}
