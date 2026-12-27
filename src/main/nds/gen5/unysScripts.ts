// Scripts d'une zone d'Unys traduits au format du moteur (shared/scriptVm), bloc par bloc (un bloc par départ ou cible
// de saut). Commande pas encore faisable : arrêt « u_stop », qui rend la partie comme avant le script, et comptée.
import { pronounAsked } from './unysGenderSites'
import { ROM_BASE, type IrInstr, type ScriptIR } from '../../../shared/scriptIr'
import { UNYS_COMBAT, UNYS_LOST, unysStopName } from '../../../shared/unysState'
import type { NdsRom } from '../ndsRom'
import { readGen5HiddenItems } from './gen5HiddenItems'
import { PLUGIN_FIRST } from './gen5ScriptTables'
import { readGen5Events } from './gen5Events'
import { unysCorner, unysLanding, unysRailLanding, unysRailSpots } from './unysLanding'
import type { CityContext, OpContext } from './unysOpKit'
import { seasonFoes } from './unysSeasonFoe'
import { stadiumTrainers } from './unysStadium'
import { readUnysCup } from './unysCup'
import { readUnysPwt } from './unysPwtData'
import { readUnysSubway } from './unysSubwayData'
import { readUnysTree } from './unysTreeData'
import { actContext } from './unysActContext'
import { shopLists } from './unysOpsShop'
import { CALL_RIVAL, CALL_TEXTS, callNames, readUnysCall } from './unysCalls'
import { medalCount } from './unysMedals'
import { unysReservedFor } from './unysReserve'
import { once, openScripts, type TextRef } from './unysScriptGame'
import { OWN_TEXTS, SKIPPED, translateUnys } from './unysScriptOps'
import { unysFlag, unysVar, UNYS_RESERVED } from '../../../shared/unysFlags'
import { unysLook } from '../../../shared/unysLooks'
import { unysDialogue, unysSign } from './unysText'
import { unysTrainerScript } from './unysTrainerScript'

// Fichiers virtuels : un script appelé (sa fin rend la main), les départs (u_begin) et les dresseurs sont à part.
const CALLED = 6000
const AGAIN = 3000 // script de carte rejoué après un combat (toujours appelé)
const ENTRIES = 12000
const TRAINERS = 18000
const RESERVED = 24000
const FOLLOW = 24001
const SIDE = 24002
// Adresses des textes, à partir de ROM_BASE : noms en dessous, fichiers de texte au-dessus (un rang de 0x10000 chacun).
const NAMES = 0x0fe00000
const PLAYER = 0x0fff0000
const TEXT_BASE = 0x10000000
const SYSTEM_BANK = 0x800
const SIGN_BANK = 0x1000
const TRAINER_BANK = 0x3000
// Dresseurs : 3000 + numéro, 5000 + numéro pour le second d'un duo ; phrase d'avant le combat (seul, puis chacun du duo).
const SINGLE = 3000
const SECOND = 5000
// Script commun qui donne un objet (0x8000 : objet, 0x8001 : nombre).
const GIVE_ITEM = 2816
// Objets cachés : 8000 + rang, drapeau 0xB04 + rang (posé par le script commun qui donne l'objet)
const HIDDEN = 8000
const HIDDEN_FLAG = 0xb04
const AFTER_FIGHT = 3 // moment d'un script de carte : le terrain revient après un combat
const COMBATS = new Set([133, 134, 148, 372, 663])
const PAIRING = [10535, 10536] // scripts communs qui prennent un partenaire et le rendent
const SCRIPT_NUMBERS = [0x8000, 0x8004] // variables où ils lisent un numéro de script

interface Block {
  file: number
  at: number
  texts: TextRef
  called: boolean
  again?: boolean // rejoué après un combat : une commande pas faite y est passée, pas arrêtée
}

export interface UnysScripts {
  ir: ScriptIR
  entry: (id: number) => number // numéro de script d'un habitant ou d'un panneau -> adresse ; 0 = rien
  called: (id: number) => number // le même, à appeler depuis un autre script ; 0 = rien
  follow: (script: number) => number // script d'arrivée : le partenaire suit, et répond par ce script
  reserved: { value: number; script: number }[] // scripts qu'une fiche « dès que le joueur est libre » doit pouvoir lancer
  created: Set<number> // modèles des personnages que ces scripts créent
  skipped: Map<number, number> // effet absent chez nous -> nombre de fois sauté
  missing: Map<string, number> // commande pas faite (« 71 », « 268@3 », « combat ») -> nombre d'arrêts écrits
}

/** `at` : zone où ces scripts seront joués, si ce n'est pas la leur (partenaire emmené ailleurs). */
export function unysScripts(rom: NdsRom, zone: number, ids: number[], at = zone): UnysScripts {
  const game = openScripts(rom)
  const header = game.zones[zone]
  const ir: ScriptIR = { scripts: {}, texts: {}, std: [] }
  ir.texts[String(PLAYER)] = '{PLAYER}'
  ir.texts[String(PLAYER + 1)] = '{RIVAL}'
  const missing = new Map<string, number>()
  const skipped = new Map<number, number>()
  const created = new Set<number>()
  const reserved = new Set<number>()
  const later: number[] = [] // scripts de partenaires : traduits après, ils peuvent s'appeler entre eux
  const corner = unysCorner(rom, at)
  const begin: IrInstr = ['u_begin', at, corner?.x ?? 0, corner?.z ?? 0]
  const todo: Block[] = []
  const done = new Set<number>()

  const keyOf = (b: Block): number => (b.file + (b.called ? CALLED : 0) + (b.again ? AGAIN : 0)) * 0x10000 + b.at
  const queue = (b: Block): number => {
    const key = keyOf(b)
    if (!done.has(key)) {
      done.add(key)
      todo.push(b)
    }
    return ROM_BASE + key
  }
  const put = (key: number, code: IrInstr[]): number => {
    ir.scripts[String(key)] = code
    return ROM_BASE + key
  }
  const stop = (code: number): IrInstr => {
    const name = unysStopName(code)
    missing.set(name, (missing.get(name) ?? 0) + 1)
    return ['u_stop', code]
  }

  const textKey = (t: TextRef, sign: boolean): number => TEXT_BASE + ((sign ? SIGN_BANK : 0) + (t.archive === 3 ? 0 : SYSTEM_BANK) + t.file) * 0x10000
  const addText = (t: TextRef, i: number, sign: boolean): number => {
    const key = textKey(t, sign) + i
    const line = game.lines(t)[i]
    if (line) ir.texts[String(key)] ??= sign ? unysSign(line) : unysDialogue(line)
    return ROM_BASE + key
  }
  const addName = (table: number, i: number | null): number => {
    const base = NAMES + table * 0x1000
    const list = game.table(table)
    for (const n of i === null ? list.keys() : [i]) ir.texts[String(base + n)] = list[n] ?? '...'
    return ROM_BASE + base
  }

  // Script lancé par son numéro (commun ou de la zone) ; null s'il n'existe pas ou mène à un dresseur.
  const locate = (id: number, texts: TextRef, called: boolean): Block | null => {
    const trainer = id >= SINGLE && id < SECOND + 1000 && id - (id >= SECOND ? SECOND : SINGLE) < game.trainers().list.length
    const to = trainer ? null : game.set.find(id, header.scripts)
    const at = to ? game.set.file(to.file)?.entries[to.entry] : undefined
    if (!to || at === undefined) return null
    const own = to.texts === undefined ? { archive: 3, file: header.texts } : { archive: to.textArchive!, file: to.texts }
    return { file: to.file, at, texts: to.file === header.scripts ? texts : own, called }
  }

  const startOf = (b: Block): number => (ENTRIES + b.file) * 0x10000 + b.at
  /** Scripts qu'un partenaire de cette zone peut prendre : les numéros donnés aux deux scripts communs du partenaire. */
  const partners = once((): number[] => {
    const cmds = [...(game.set.file(header.scripts)?.commands.values() ?? [])]
    if (!cmds.some((c) => (c.id === 27 || c.id === 28) && PAIRING.includes(c.args[0]))) return []
    const numbers = cmds.filter((c) => (c.id === 40 || c.id === 42) && SCRIPT_NUMBERS.includes(c.args[0])).map((c) => c.args[1])
    return [...new Set(numbers)].flatMap((id) => {
      const b = id < 0x4000 ? locate(id, { archive: 3, file: header.texts }, false) : null
      if (!b) return []
      later.push(id)
      return [id, ROM_BASE + startOf(b)]
    })
  })

  // Phrase d'un dresseur à un moment donné : son adresse, 0 s'il n'en a pas.
  const foeKey = TEXT_BASE + TRAINER_BANK * 0x10000
  const foeText = (n: number, kind: number): number => {
    const { messages, lines } = game.trainers()
    const said = messages[n]?.find((m) => m.kind === kind)
    const line = said && lines[Number(said.text)]
    if (!line) return 0
    const key = foeKey + n * 32 + kind
    ir.texts[String(key)] ??= unysDialogue(line)
    return ROM_BASE + key
  }
  const trainerTexts = once((): number => {
    game.trainers().messages.forEach((list, n) => list.forEach((m) => foeText(n, m.kind)))
    return ROM_BASE + foeKey
  })

  /** Script que la carte rejoue quand on revient d'un combat ; ses variables à lui n'effacent pas celles du script en cours. */
  const again = once((): IrInstr[] => {
    const s = header && at === zone ? readGen5Events(rom, header).initScripts.find((m) => m.type === AFTER_FIGHT) : undefined
    const to = s && 'script' in s ? locate(s.script, { archive: 3, file: header.texts }, true) : null
    return to ? [['u_keep'], ['call', queue({ ...to, again: true })], ['u_back']] : []
  })

  /** Phrases d'un appel vidéo, précédées du nom de qui parle. */
  const callLines = (n: number): { at: number; face: number; length: number }[] | null =>
    readUnysCall(rom, n)?.map(({ face, who, text }) => {
      const key = textKey({ archive: 2, file: CALL_TEXTS + n }, false) + text
      const name = who === CALL_RIVAL ? '{RIVAL}' : unysDialogue(game.lines({ archive: 2, file: callNames(rom) })[who] ?? []).trim()
      const line = game.lines({ archive: 2, file: CALL_TEXTS + n })[text]
      if (line) ir.texts[String(key)] ??= unysDialogue(name ? [{ kind: 'text', text: `${name}: ` }, ...line] : line)
      return { at: ROM_BASE + key, face, length: (line ?? []).reduce((s, p) => s + (p.kind === 'text' ? p.text.length : 0), 0) }
    }) ?? null

  const extra: { value: number; script: number }[] = []
  let sides = 0
  const city: CityContext = {
    side: (code, value) => {
      const script = put(SIDE * 0x10000 + sides++, code)
      if (value !== undefined) extra.push({ value, script })
      return script
    },
    foe: (script) => {
      later.push(script)
      return ROM_BASE + TRAINERS * 0x10000 + (script >= SECOND ? (script - SECOND) * 4 + 2 : (script - SINGLE) * 4)
    },
    stadium: once(() => stadiumTrainers(rom)),
    cup: () => readUnysCup(rom),
    pwt: () => readUnysPwt(rom),
    subway: () => readUnysSubway(rom),
    seasons: () => seasonFoes(rom),
    tree: () => readUnysTree(rom)
  }

  const block = (b: Block): void => {
    const out: IrInstr[] = []
    const file = game.set.file(b.file)
    const ref = (n: number): TextRef => (n === OWN_TEXTS ? b.texts : { archive: 3, file: n })
    const context: OpContext = {
      push: (...ins) => void out.push(...ins),
      city,
      floors: file?.tables,
      pronounAsked: (at) => pronounAsked(game.set, game.zones, b.file, at),
      jump: (at) => queue({ ...b, at }),
      common: (script) => {
        const to = locate(script, { archive: 3, file: header.texts }, true)
        return to && queue({ ...to, again: b.again })
      },
      text: (n, line, sign = false, system = false) => addText(system ? { archive: 2, file: n } : ref(n), line, sign),
      wholeText: (n, sign = false) => {
        game.lines(ref(n)).forEach((_, i) => addText(ref(n), i, sign))
        return ROM_BASE + textKey(ref(n), sign)
      },
      name: addName,
      trainerTexts,
      shops: () => shopLists(rom),
      player: ROM_BASE + PLAYER,
      rival: ROM_BASE + PLAYER + 1,
      called: b.called,
      zone: at,
      call: callLines,
      medals: (kind) => medalCount(rom, kind),
      plugin: game.set.pluginOf(b.file),
      textFile: b.texts.file,
      zoneTexts: header.texts,
      moves: (at) => file?.moves.get(at),
      place: (to, x, z) => unysLanding(rom, to, x, z),
      railPlace: (to, component, front, side) => unysRailLanding(rom, to, component, front, side),
      railSpots: () => unysRailSpots(rom, at),
      npc: (rank) => readGen5Events(rom, header).npcs[rank]?.id ?? null,
      look: (model) => (created.add(model), unysLook(model)),
      reserve: (script) => void reserved.add(script),
      partners,
      ...actContext(rom, header)
    }
    for (let at = b.at; ; ) {
      const c = file?.commands.get(at)
      const flow = c ? translateUnys(c, context) : 'stop'
      if (c && SKIPPED.has(c.id)) skipped.set(c.id, (skipped.get(c.id) ?? 0) + 1)
      if (flow === 'next' && c && COMBATS.has(c.id) && !b.again) out.push(...again())
      if (flow === 'stop' && b.again) out.push(['return'])
      else if (flow === 'stop') out.push(stop(!c ? UNYS_LOST : COMBATS.has(c.id) ? UNYS_COMBAT : c.id >= PLUGIN_FIRST ? game.set.pluginOf(b.file) * 100000 + c.id : c.id))
      if (flow !== 'next' || !c?.shape.next) break
      at = c.next
    }
    put(keyOf(b), out)
  }

  const give = (item: number): IrInstr[] | null => {
    const to = locate(GIVE_ITEM, { archive: 3, file: header.texts }, true)
    return to && [['setvar', unysVar(0x8000), item], ['setvar', unysVar(0x8001), 1], ['call', queue(to)]]
  }
  const trainer = (id: number): number => {
    const second = id >= SECOND
    const n = id - (second ? SECOND : SINGLE)
    const info = game.trainers().list[n]
    if (!info.party.length) return 0
    const start = unysTrainerScript({ n, second, info, at: TRAINERS * 0x10000 + n * 4 + (second ? 2 : 0), begin, text: (kind) => foeText(n, kind), give, put })
    while (todo.length) block(todo.pop()!)
    return start
  }

  // Objet caché : passé s'il est pris ; celui qui revient porte son rang (shared/unysDaily)
  const hiddenGuard = (rank: number): IrInstr => {
    const flag = unysFlag(HIDDEN_FLAG + rank)
    return readGen5HiddenItems(rom)[rank]?.respawns ? ['u_once', flag, rank] : ['u_once', flag]
  }

  const build = (id: number): number => {
    if (!header || id <= 0) return 0
    if ((id >= SINGLE && id < SINGLE + 1000) || (id >= SECOND && id < SECOND + 1000)) {
      if (id - (id >= SECOND ? SECOND : SINGLE) < game.trainers().list.length) return trainer(id)
    }
    const b = locate(id, { archive: 3, file: header.texts }, false)
    if (!b) return 0
    const start = queue(b)
    while (todo.length) block(todo.pop()!)
    const guard = id >= HIDDEN && id < HIDDEN + 800 ? [hiddenGuard(id - HIDDEN)] : []
    return put(startOf(b), [begin, ...guard, ['goto', start]])
  }

  const entries = new Map<number, number>()
  const entry = (id: number): number => {
    let at = entries.get(id)
    if (at === undefined) entries.set(id, (at = build(id)))
    return at
  }
  const called = (id: number): number => {
    const b = header ? locate(id, { archive: 3, file: header.texts }, true) : null
    const to = b ? queue(b) : 0
    while (todo.length) block(todo.pop()!)
    return to
  }
  /** Ceux qu'une autre zone peut réserver avant d'y amener le joueur : tous ceux de cette zone ; et les communs réservés ici. */
  const own = header && at === zone ? (game.set.file(header.scripts)?.entries ?? []).map((_, i) => i + 1) : []
  ids.forEach(entry)
  for (const script of at === zone ? unysReservedFor(rom, zone) : []) reserved.add(script)
  const first = [...own, ...reserved].flatMap((value) => {
    const run = entry(value)
    return run ? [{ value, script: put(RESERVED * 0x10000 + value, [['setvar', UNYS_RESERVED, 0], ['goto', run]]) }] : []
  })
  while (later.length) entry(later.pop()!)
  const follow = (script: number): number => put(FOLLOW * 0x10000 + (script & 0xffff), [begin, ['u_follow', script], ['end']])
  return { ir, entry, called, follow, reserved: [...first, ...extra], created, skipped, missing }
}
