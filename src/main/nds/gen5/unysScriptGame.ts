// Ce que les scripts d'Unys lisent dans la ROM, gardé d'une zone à l'autre : scripts, textes, noms, dresseurs.
import { readText } from '../ndsText'
import { readNdsNames } from '../ndsNames'
import type { NdsRom } from '../ndsRom'
import { readGen5Scripts, type Gen5ScriptSet } from './gen5Scripts'
import { readGen5Text, type Gen5Line } from './gen5Text'
import { MESSAGE_STARTS, MESSAGE_TABLE, MESSAGE_TEXT, parseGen5Messages, readGen5Trainers, type Gen5Message, type Gen5Trainer } from './gen5Trainers'
import { readGen5Places, readGen5Zones, type Gen5Zone } from './gen5Zones'
import { medalNames } from './unysMedals'
import { TABLE } from './unysOpKit'
import { passwords, pocketNames, SYSTEM_TEXTS, typeNames } from './unysWords'

const NATURE_TEXT = 27 // les 25 natures, dans leur ordre
const SCRIPT_TEXTS = 'a/0/0/3'

export interface TextRef {
  archive: number // 3 : textes des scripts ; sinon textes du système
  file: number
}

interface Game {
  set: Gen5ScriptSet
  zones: Gen5Zone[]
  lines: (t: TextRef) => Gen5Line[]
  table: (n: number) => string[]
  trainers: () => { list: Gen5Trainer[]; messages: Gen5Message[][]; lines: Gen5Line[] }
}

export const once = <T>(make: () => T): (() => T) => {
  let got: T | undefined
  return () => (got ??= make())
}
const games = new WeakMap<NdsRom, Game>()

export function openScripts(rom: NdsRom): Game {
  let got = games.get(rom)
  if (got) return got
  const zones = readGen5Zones(rom)
  const files = new Map<string, Gen5Line[]>()
  const lines = (t: TextRef): Gen5Line[] => {
    const key = `${t.archive}/${t.file}`
    let l = files.get(key)
    if (!l) {
      const b = rom.narc(t.archive === 3 ? SCRIPT_TEXTS : SYSTEM_TEXTS)[t.file]
      files.set(key, (l = b ? readGen5Text(b) : []))
    }
    return l
  }
  const names = once(() => readNdsNames(rom))
  const tables: Record<number, () => string[]> = {
    [TABLE.items]: () => names().items,
    [TABLE.moves]: () => names().moves,
    [TABLE.species]: () => names().species,
    [TABLE.abilities]: () => names().abilities,
    [TABLE.natures]: once(() => readText(rom.narc('a/0/0/2')[NATURE_TEXT])),
    [TABLE.types]: once(() => typeNames(rom)),
    [TABLE.places]: once(() => {
      const places = readGen5Places(rom)
      return zones.map((z) => places[z.place] ?? '')
    }),
    [TABLE.pockets]: once(() => pocketNames(rom)),
    [TABLE.passwords]: once(() => passwords(rom)),
    [TABLE.medals]: once(() => medalNames(rom)),
    [TABLE.trainers]: () => readGen5Trainers(rom).names,
    [TABLE.classes]: () => readGen5Trainers(rom).classes
  }
  const trainers = once(() => {
    const list = readGen5Trainers(rom).trainers
    const said = readGen5Text(rom.narc(SYSTEM_TEXTS)[MESSAGE_TEXT])
    // les phrases sont relues avec leurs variables : la table ne garde ici que leur rang
    const messages = parseGen5Messages(list.length, rom.narc(MESSAGE_TABLE)[0], rom.narc(MESSAGE_STARTS)[0], said.map((_, i) => String(i)))
    return { list, messages, lines: said }
  })
  games.set(rom, (got = { set: readGen5Scripts(rom), zones, lines, table: (n) => tables[n](), trainers }))
  return got
}
