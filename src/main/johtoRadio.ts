// Radio de Johto : quelles chaînes s'entendent, ce que dit l'émission, et l'air en cours pour les rencontres.
import { itemFromDs } from '@shared/sinnohItems'
import { radioShowAt, radioMusicOf, SHOW, type RadioArea, type RadioMusic, type RadioOpen, type RadioShowData } from '@shared/johtoRadio'
import type { JohtoRadioAsk } from '@shared/johtoScenes'
import type { SaveData } from '@shared/mon'
import { sinnohZone } from '@shared/sinnoh'
import { sinnohFlag, SINNOH_BADGE } from '@shared/sinnohFlags'
import { SINNOH_CLEAR } from '@shared/sinnohRun/story'
import type { WildTables } from '@shared/wild'
import type { ZoneHeader } from './nds/gen4/gen4Maps'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { readGen4Names } from './nds/gen4/gen4Names'
import { openGen4Sound } from './nds/gen4/gen4Sound'
import { readGen4Text } from './nds/gen4/gen4Text'
import { hgssKantoZones } from './nds/hgss/hgssMaps'
import { hgssWildPath, parseHgssWild } from './nds/hgss/hgssWild'
import { radioArt, radioTables, radioTexts } from './nds/hgss/johtoRadioRom'
import type { NdsRom } from './nds/ndsRom'
import { itemKey } from './storyOps'
import { johtoSwarmToday, swarmOn } from './johtoSwarm'

/** Air entendu en ce moment (dit par la fenêtre) ; perdu à la fermeture du jeu, comme sur la console. */
let playing: RadioMusic | null = null
export const radioPlaying = (): RadioMusic | null => playing
export const setRadioPlaying = (m: RadioMusic | null): void => void (playing = m)

interface Data {
  zones: ZoneHeader[]
  kanto: boolean[]
  texts: NonNullable<ReturnType<typeof radioTexts>>
  tables: NonNullable<ReturnType<typeof radioTables>>
  names: ReturnType<typeof readGen4Names>
  sound: (name: string) => number
  gameboy: string[]
}
let cache: { rom: NdsRom; data: Data | null } | null = null

function data(rom: NdsRom): Data | null {
  if (cache?.rom === rom) return cache.data
  const texts = radioTexts(rom)
  const tables = texts && radioTables(rom, texts)
  const s = openGen4Sound(rom)
  const d = texts && tables ? {
    zones: readZoneHeaders(rom), kanto: hgssKantoZones(rom), texts, tables, names: readGen4Names(rom),
    sound: (name: string) => s?.id(name) ?? -1,
    gameboy: (s?.names ?? []).filter((n) => /^SEQ_GS_P_(?!VS_|WIN)/.test(n ?? ''))
  } : null
  cache = { rom, data: d }
  return d
}

const has = (save: SaveData, flag: number): boolean => save.story.flags.includes(sinnohFlag(flag))
const badges = (save: SaveData): number => save.story.flags.filter((f) => f >= SINNOH_BADGE && f < SINNOH_BADGE + 16).length

/** La ville de ce nom interne a-t-elle été visitée ? */
const been = (d: Data, save: SaveData, name: string): boolean => d.zones.some((z) => z.name === name && !!save.visitedZones?.includes(z.place)) // la partie retient des lieux, pas des zones

/** Choix du cadran : lieu puis histoire, dans l'ordre du jeu. */
function areaOf(d: Data, save: SaveData, zone: number): RadioArea {
  const name = d.zones[zone]?.name ?? ''
  if (!d.zones[zone]?.radio) return 'silence'
  if (/^D24R02(05|11|17|18)$/.test(name) || name === 'D24R0216') return 'alph'
  if (d.kanto[zone]) return !has(save, 0x118) ? 'silence' : has(save, 0x11f) ? 'expn' : 'kanto'
  if (/^(T28|T29|R43|D35R)/.test(name) && !has(save, 0xca)) return 'mahogany'
  const takeover = save.story.vars[0x4077] ?? 0
  return takeover >= 2 && takeover <= 4 ? 'rocket' : 'johto'
}

export const radioArea = (rom: NdsRom, save: SaveData, zone: number): RadioArea => {
  const d = data(rom)
  return d ? areaOf(d, save, zone) : 'silence'
}

// le signe « N° » manque à la table commune des caractères
const lines = (...texts: string[]): string[] => texts.flatMap((t) => (t ?? '').replace(/\{\?1a4\}/g, '°').split(/[\n\r\f]+/)).filter((l) => l.trim())
/** Remplace les trous d'un texte ({code:case,...}) par les mots demandés. */
const fill = (t: string, words: string[]): string => (t ?? '').replace(/\{[0-9a-f]+:(\d+)[^}]*\}/g, (_, n) => words[Number(n)] ?? '')
const some = <T>(from: T[], n: number, rnd: () => number): T[] => {
  const left = [...from]
  return Array.from({ length: Math.min(n, left.length) }, () => left.splice(Math.floor(rnd() * left.length), 1)[0])
}
const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i)

/** Cinq endroits de la région avec une créature qu'on y croise. */
function sightings(d: Data, rom: NdsRom, zone: number, rnd: () => number): [string, string][] {
  const wild = rom.narc(hgssWildPath(rom))
  const found = d.zones.flatMap((z, i) => (d.kanto[i] === d.kanto[zone] && wild[z.wild] && z.place ? [z] : []))
  const out: [string, string][] = []
  for (const z of some(found, found.length, rnd)) {
    const place = d.names.places[z.place]
    if (!place || out.some((o) => o[0] === place)) continue
    const t = parseHgssWild(wild[z.wild], 'jour').tables
    const species = [t.land, t.water, t.rock, t.fish].flatMap((a) => a?.slots.map((s) => s.species) ?? []).filter((s) => s > 0 && d.names.species[s])
    if (species.length) out.push([place, d.names.species[species[Math.floor(rnd() * species.length)]]])
    if (out.length === 5) break
  }
  return out
}

/** Mot de passe de Buena du jour (même tirage que le script de la Tour Radio). */
function password(d: Data, rom: NdsRom, day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000)): string {
  const tower = d.zones.find((z) => z.name === 'D23R0102')
  const bank = tower && rom.narc('msgdata/pl_msg.narc')[tower.texts]
  return (bank && readGen4Text(bank)[40 + (day % 30)]) || '???'
}

/** Publicités permises ici : histoire, région et fréquence écoutée. */
function adsFor(d: Data, save: SaveData, zone: number, station: number): number[] {
  const open = [
    true, has(save, 0x6b), been(d, save, 'T27'), been(d, save, 'T24'), been(d, save, 'T26'),
    save.story.flags.includes(SINNOH_CLEAR), been(d, save, 'T06'), has(save, 0x118)
  ]
  const region = d.kanto[zone] ? 2 : 1
  return d.tables.ads.flatMap((a, i) => (open[a.cond] && a.regions & region && (a.channel === 255 || a.channel === station) ? [i] : []))
}

export function radioShow(rom: NdsRom, save: SaveData, zone: number, station: number, o: { ads?: boolean; last?: number } = {}, now = new Date(), rnd: () => number = Math.random): RadioShowData | null {
  const d = data(rom)
  if (!d) return null
  const t = d.texts
  const pick = (n: number): number => Math.floor(rnd() * n)
  const make = (bank: string[], host: string, said: string[], seq: string | null, more: Partial<RadioShowData> = {}): RadioShowData => {
    const music = seq === null ? -1 : d.sound(seq)
    return { title: bank[0] ?? '', host, lines: lines(...said), music, effect: seq ? radioMusicOf(seq) : null, ...more }
  }
  const jingle = (text: string): RadioShowData['jingle'] => ({ lines: lines(text), music: d.sound('SEQ_GS_RADIO_JINGLE') })
  if (o.ads) {
    const ok = adsFor(d, save, zone, station)
    return make(t.ads, '', [t.ads[2 + ok[pick(ok.length)]]], null)
  }
  switch (radioShowAt(station, now.getHours())) {
    case SHOW.music: {
      const day = now.getDay()
      const national = save.story.flags.includes(SINNOH_CLEAR)
      let msg = 3 + day
      let seq = ['SEQ_GS_RADIO_MARCH', 'SEQ_GS_RADIO_KOMORIUTA'][day === 2 || day === 4 || day === 6 ? 1 : 0]
      if (day === 3 && national) [msg, seq] = [10, 'SEQ_GS_RADIO_R_101']
      if (day === 4 && national) [msg, seq] = [11, 'SEQ_GS_RADIO_R_201']
      if (day === 0) {
        if ((save.items[itemKey(itemFromDs(502))] ?? 0) > 0 && d.gameboy.length) seq = d.gameboy[pick(d.gameboy.length)]
        else msg = 12
      }
      return make(t.music, t.music[1], [t.music[2], t.music[msg]], seq)
    }
    case SHOW.talk: {
      const step = (pick(3) + 1) * 2
      let [a, b] = [pick(13), pick(13)]
      const said = sightings(d, rom, zone, rnd).flatMap(([place, species]) => {
        const words = [place, species, t.talk[6 + a], t.talk[19 + b]]
        ;[a, b] = [(a + step) % 13, (b + step) % 13]
        return [fill(t.talk[4], words), fill(t.talk[5], words)]
      })
      // épidémie du jour, annoncée en tête d'émission (réplique 32 : supposé)
      const swarm = swarmOn(rom, save) ? johtoSwarmToday(rom, now.getTime()) : null
      const at = swarm && d.names.places[swarm.place]
      const news = swarm && at && t.talk[32] ? [fill(t.talk[32], [at, d.names.species[swarm.species]])] : []
      return make(t.talk, t.talk[1], [t.talk[2], ...news, ...said], 'SEQ_GS_OHKIDO_RABO', { jingle: jingle(t.talk[3]) })
    }
    case SHOW.search: {
      const n = badges(save)
      const open = [true, has(save, 0x7b), n >= 3, has(save, 0xc6), n >= 8, n >= 9, been(d, save, 'T06'), n >= 16]
      const list = range(d.tables.search.length).filter((i) => open[d.tables.search[i]])
      let k = pick(list.length)
      if (list[k] === o.last) k = (k + 1) % list.length
      return make(t.search, t.search[1], [t.search[2], t.search[4 + list[k]]], 'SEQ_GS_RADIO_VARIETY', { jingle: jingle(t.search[3]) })
    }
    case SHOW.drama: {
      const n = t.drama.length - 4
      let k = pick(n)
      if (k === o.last) k = (k + 1) % n
      return make(t.drama, t.drama[1], [t.drama[2], t.drama[4 + k]], 'SEQ_GS_RADIO_VARIETY', { jingle: jingle(t.drama[3]) })
    }
    case SHOW.buena: {
      const card = (save.items[itemKey(itemFromDs(472))] ?? 0) > 0
      const said = fill(t.buena[card ? 4 : 5], [password(d, rom)])
      return make(t.buena, t.buena[1], [t.buena[2], said], 'SEQ_GS_AIKOTOBA', { jingle: jingle(t.buena[3]), heard: card })
    }
    case SHOW.profiles:
      return make(t.profiles, t.profiles[1], [t.profiles[2], ...some(range(16), 3, rnd).map((i) => t.profiles[4 + i])], 'SEQ_GS_RADIO_TRAINER', { jingle: jingle(t.profiles[3]) })
    case SHOW.town: {
      const open = [true, been(d, save, 'T25'), been(d, save, 'T28'), been(d, save, 'T30'), been(d, save, 'T06')]
      const list = range(d.tables.town.length).filter((i) => open[d.tables.town[i]])
      return make(t.town, t.town[1], [t.town[2], ...some(list, 3, rnd).map((i) => t.town[4 + i])], 'SEQ_GS_RADIO_PT', { jingle: jingle(t.town[3]) })
    }
    case SHOW.flute: return make(t.flute, '', [], 'SEQ_GS_HUE')
    case SHOW.unown: return make(t.unown, '', [], 'SEQ_GS_RADIO_UNKNOWN')
    case SHOW.rocket: return make(t.rocket, t.rocket[1], [t.rocket[2]], 'SEQ_GS_SENKYO_R')
    default: return make(t.signal, '', [], 'SEQ_GS_KAIDENPA')
  }
}

/** Sons de Hoenn ou de Sinnoh : les emplacements 3 à 6 des hautes herbes changent d'espèce. */
export function radioWild(rom: NdsRom, zone: number, tables: WildTables | undefined): WildTables | undefined {
  if ((playing !== 'hoenn' && playing !== 'sinnoh') || !tables?.land) return tables
  const file = rom.narc(hgssWildPath(rom))[readZoneHeaders(rom)[zone]?.wild ?? -1]
  if (!file) return tables
  const [a, b] = parseHgssWild(file, 'jour').radio[playing]
  const species = [a, a, b, b]
  const slots = tables.land.slots.map((s, i) => (i >= 2 && i < 6 && species[i - 2] ? { ...s, species: species[i - 2] } : s))
  return { ...tables, land: { ...tables.land, slots } }
}

export function johtoRadio(rom: NdsRom, save: SaveData, ask: JohtoRadioAsk): RadioOpen | RadioShowData | null {
  if (ask.what === 'on') return void setRadioPlaying(ask.music), null
  const d = data(rom)
  if (!d) return null
  const zone = sinnohZone(ask.group, ask.index)
  if (ask.what === 'show') return radioShow(rom, save, zone, ask.station, ask)
  const art = radioArt(rom, save.intro?.gender === 1 ? 1 : 0)
  return art && { area: areaOf(d, save, zone), hits: d.tables.hits, art }
}
