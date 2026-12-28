// Scripts des zones de Sinnoh traduits au format du moteur (shared/scriptVm).
import { ROM_BASE, type IrInstr, type ScriptIR } from '../../../shared/scriptIr'
import { SINNOH_TRAINER, sinnohFlag, sinnohVar } from '../../../shared/sinnohFlags'
import type { NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'
import { readHgssCommand } from '../hgss/hgssScripts'
import { hgssScriptRanges } from '../hgss/hgssStart'
import { stdMsgBanks } from '../hgss/hgssStdMsg'
import { friendPairs } from '../hgss/hgssFriendDemo'
import { ARCHIVES, readZoneHeaders, type ZoneHeader } from './gen4Maps'
import { Compiler, scriptPtr, type Sources } from './gen4ScriptCompile'
import { DW_CALL } from './gen4Distortion'
import { readLeague } from './gen4League'
import { findScriptRanges } from './gen4ScriptRanges'
import { readGen4Items } from './gen4Items'
import { itemToDs } from '../../../shared/sinnohItems'
import { SINNOH_HIDDEN } from '../../../shared/sinnohRun/items'
import { readZone } from './gen4Zone'
import { CMD_CALL, CMD_END, CMD_GOTO, CMD_RETURN, jumpTarget, readCommand, scriptEntries } from './gen4Scripts'
import { readGen4Text } from './gen4Text'
import { readDsTrainers } from './gen4TrainerData'
import { hgssCallBook } from '../hgss/hgssCallBook'
import { callTrainer } from '../hgss/hgssCallTrainer'

export interface ZoneScripts {
  ir: ScriptIR
  entry: (scriptId: number) => number // numéro de script d'un PNJ/panneau -> valeur de ObjectEvent.script ; 0 = rien
  berry?: (patch: number) => number // dialogue d'un plant de baies ; 0 = pas de plant
}

// Plages sans script à lancer (baies, objets par terre ou cachés) et combats de dresseur (à part)
const BERRIES = 2800
const SINGLE = 3000
const DOUBLE = 5000
const ITEMS = 7000
const HIDDEN = 8000 // objets cachés (panneaux)
const BERRY_AT = 9000 // numéro virtuel des scripts de cueillette
const AFTER_ITEMS = 8800
const NEW_GAME = 9600
const TRAINER_FILE = 2000 // numéro de fichier virtuel des scripts de dresseur
const CALL_FILE = 2001 // HeartGold : suites propres aux dresseurs du répertoire

// Phrases d'un dresseur (avant, défaite, après, « il faut deux monstres ») : seul, premier ou second d'un duo
const LINES = { single: [0, 1, 2], first: [3, 4, 5, 6], second: [7, 8, 9, 10] }

interface Game extends Sources {
  zones: ZoneHeader[]
  code: Buffer
}

const GAMES = new WeakMap<NdsRom, Game>()

// Table des messages de dresseur : (dresseur, type) par message ; la banque est celle qui a autant de lignes.
function trainerTexts(rom: NdsRom, texts: (b: number) => string[], banks: number): NonNullable<Sources['trainerText']> {
  const tbl = rom.narc('poketool/trmsg/trtbl.narc')[0]
  const found = Array.from({ length: banks }, (_, i) => i).filter((i) => rom.narc(ARCHIVES.text)[i].readUInt16LE(0) === tbl.length / 4)
  if (found.length !== 1) return () => null
  const index = new Map<number, number>()
  for (let i = 0; i < tbl.length / 4; i++) index.set(tbl.readUInt16LE(i * 4) * 256 + tbl.readUInt16LE(i * 4 + 2), i)
  return (trainer, types) => {
    for (const t of types) {
      const i = index.get(trainer * 256 + t)
      if (i !== undefined) return texts(found[0])[i] ?? null
    }
    return null
  }
}

function open(rom: NdsRom): Game {
  let game = GAMES.get(rom)
  if (game) return game
  const hgss = isHgss(rom)
  const header = rom.read(0x20, 0x10)
  const code = rom.read(header.readUInt32LE(0), header.readUInt32LE(12))
  const files = rom.narc(ARCHIVES.scripts)
  const raw = rom.narc(ARCHIVES.text)
  const cache = new Map<number, string[]>()
  const texts = (b: number): string[] => cache.get(b) ?? (cache.set(b, raw[b] ? readGen4Text(raw[b]) : []), cache.get(b)!)
  const zones = readZoneHeaders(rom)
  const origins = new Map<number, { x: number; z: number }>()
  game = {
    origin: (zone) => {
      let o = origins.get(zone)
      if (!o) {
        // une zone sans aucun bloc dans sa matrice (visée par un script jamais joué) reste à l'origine
        try {
          const m = readZone(rom, zones[zone])
          o = { x: m.originX, z: m.originZ }
        } catch (e) {
          console.error('[script] origine de la zone', zone, e)
          o = { x: 0, z: 0 }
        }
        origins.set(zone, o)
      }
      return o
    },
    items: () => ({ ...readGen4Items(rom), placeOf: (z) => zones[z]?.place ?? null }),
    read: hgss ? readHgssCommand : readCommand,
    stdMsg: hgss ? () => stdMsgBanks(rom, code) : undefined,
    friendPair: hgss ? friendPairs(rom, texts) : undefined,
    phoneRow: hgss
      ? (id) => {
          const book = hgssCallBook(rom)
          return book?.rematches.get(book.contacts[id]?.trainer ?? -1) ?? null
        }
      : undefined,
    version: rom.code.startsWith('IPG') ? 8 : 7,
    file: (n) => files[n],
    texts,
    ranges: hgss ? hgssScriptRanges(rom) : findScriptRanges(code),
    zones,
    code,
    trainerText: trainerTexts(rom, texts, raw.length),
    league: (trainer) => {
      const l = readLeague(rom)
      const mode = l.champion.includes(trainer) ? 2 : l.elite.includes(trainer) ? 1 : 0
      return mode ? [mode, ...l.reset] : []
    },
  }
  GAMES.set(rom, game)
  return game
}

// Platine : la question « garçon ou fille ? » choisit presque toujours ce que dit l'ami (l'autre héros) : l'apparence
// répond. Exception nommée : la zone dont les deux phrases parlent du joueur, où le pronom répond.
const PLAYER_TALK = new Set(['T07R0101'])

export function sinnohScripts(rom: NdsRom, zone: number, ids: number[]): ZoneScripts {
  const game = open(rom)
  const header = game.zones[zone]
  const compiler = new Compiler(game, zone, !isHgss(rom) && PLAYER_TALK.has(header.name))
  const entries = new Map<number, number>()

  const script = (file: number, index: number, bank: number, common: boolean): number => {
    const at = scriptEntries(game.file(file))?.[index]
    return at === undefined ? 0 : compiler.add({ file, at, bank, common })
  }

  // PNJ dresseur : trainerbattle du moteur (il voit le joueur), puis la phrase d'après quand il est déjà battu
  const trainer = (id: number): number => {
    const second = id >= DOUBLE
    const n = id - (second ? DOUBLE : SINGLE) + 1
    const t = readDsTrainers(rom).trainers[n]
    if (!t || t.party.length === 0) return 0
    const types = second ? LINES.second : t.double ? LINES.first : LINES.single
    const [intro, defeat, post, alone] = types.map((type) => compiler.trainerPtr(n, type) ?? 0)
    const at = scriptPtr(TRAINER_FILE, id)
    let done = scriptPtr(TRAINER_FILE, 0)
    // HeartGold : dresseur du répertoire (numéro, revanche, cadeau)
    const over = scriptPtr(CALL_FILE, 0)
    const call = isHgss(rom)
      ? callTrainer(rom, n, { text: (b, i) => compiler.text(b, i), trainer: (who, type) => compiler.trainerPtr(who, type), items: readGen4Items(rom).banks.items }, over)
      : null
    if (call) {
      compiler.ir.scripts[String(over - ROM_BASE)] = [['closemessage'], ['releaseall'], ['end']]
      done = scriptPtr(CALL_FILE, id)
    }
    const words = (p: number): [number, number] => [p & 0xffff, p >>> 16]
    // type 1 / 6 : après la victoire, le script saute à `done` (la DS ne dit rien de plus)
    const battle = t.double
      ? ['trainerbattle', 6, SINNOH_TRAINER + n, 0, ...words(intro), ...words(defeat), ...words(alone ?? 0), ...words(done)]
      : ['trainerbattle', 1, SINNOH_TRAINER + n, 0, ...words(intro), ...words(defeat), ...words(done)]
    compiler.ir.scripts[String(done - ROM_BASE)] = [...(call ? ([['lockall'], ...call.won, ['closemessage']] as IrInstr[]) : []), ['releaseall'], ['end']]
    const after: IrInstr[] = post ? [['message', post], ['waitbuttonpress']] : []
    compiler.ir.scripts[String(at - ROM_BASE)] = [battle as IrInstr, ['lockall'], ['faceplayer'], ...(call?.talk ?? []), ...after, ['releaseall'], ['end']]
    return at
  }

  const build = (id: number): number => {
    if (!header || id <= 0) return 0
    if (!isHgss(rom) && id >= DW_CALL && id < DW_CALL + 100) return script(header.scripts, id - DW_CALL - 1, header.texts, true) // Monde Distorsion : appelé
    if (id < 2000) return script(header.scripts, id - 1, header.texts, false)
    if (id >= BERRIES && id < SINGLE && !isHgss(rom)) return 0 // HeartGold : arbres à Noigrumes
    if (id >= SINGLE && id < ITEMS) return trainer(id)
    if (id >= HIDDEN && id < AFTER_ITEMS) return hidden(id)
    const range = game.ranges.find((r) => id >= r.from)
    return range ? script(range.file, id - range.from, range.bank, true) : 0
  }

  // Objet caché : sans effet une fois ramassé ; sinon le script commun lit objet, nombre et drapeau.
  function hidden(id: number): number {
    const found = readGen4Items(rom).hidden.get(id - HIDDEN)
    const range = game.ranges.find((r) => id >= r.from)
    const inner = found && range ? script(range.file, id - range.from, range.bank, false) : 0
    if (!found || !inner) return 0
    const flag = SINNOH_HIDDEN + id - HIDDEN
    const at = scriptPtr(TRAINER_FILE, id)
    const done = scriptPtr(TRAINER_FILE, 1)
    compiler.ir.scripts[String(done - ROM_BASE)] = [['end']]
    compiler.ir.scripts[String(at - ROM_BASE)] = [
      ['checkflag', flag], ['goto_if', 1, done],
      ['setvar', sinnohVar(0x8000), itemToDs(found.item)], ['setvar', sinnohVar(0x8001), found.qty], ['setvar', sinnohVar(0x8002), flag],
      ['goto', inner]
    ]
    return at
  }

  // Plant de baies : le dialogue du jeu (première entrée de son fichier), précédé du numéro de plant.
  const berry = (patch: number): number => {
    const range = game.ranges.find((r) => BERRIES >= r.from)
    const inner = !isHgss(rom) && range ? script(range.file, 0, range.bank, false) : 0
    if (!inner) return 0
    const at = scriptPtr(TRAINER_FILE, BERRY_AT + patch)
    compiler.ir.scripts[String(at - ROM_BASE)] = [['dsberryat', patch], ['goto', inner]]
    return at
  }

  for (const id of ids) if (!entries.has(id)) entries.set(id, build(id))
  return { ir: compiler.ir, entry: (id) => entries.get(id) ?? 0, berry }
}

/** Drapeaux et variables posés par le script de nouvelle partie de la ROM, déjà renumérotés. */
export function sinnohStartState(rom: NdsRom): { flags: number[]; vars: Record<number, number> } {
  const game = open(rom)
  const range = game.ranges.find((r) => r.from === NEW_GAME)
  const flags = new Set<number>()
  const vars: Record<number, number> = {}
  const buf = range ? game.file(range.file) : undefined
  let at = buf ? scriptEntries(buf)?.[0] : undefined
  const back: number[] = []
  // lecture seule des réglages : les autres commandes sont sautées ; une condition arrête tout (aucune dans ce script)
  for (let n = 0; n < 5000 && buf && at !== undefined; n++) {
    const c = game.read!(buf, at)
    if (!c || c.cmd === 0x1c || c.cmd === 0x1d) break
    const [a, b] = c.args
    if (c.cmd === 0x1e) flags.add(sinnohFlag(a))
    else if (c.cmd === 0x1f) flags.delete(sinnohFlag(a))
    else if (c.cmd === 0x28) vars[sinnohVar(a)] = b
    if (c.cmd === CMD_CALL) back.push(c.next)
    at = c.cmd === CMD_CALL || c.cmd === CMD_GOTO ? jumpTarget(c)! : c.cmd === CMD_RETURN ? back.pop() : c.cmd === CMD_END ? undefined : c.next
  }
  return { flags: [...flags].sort((p, q) => p - q), vars }
}
