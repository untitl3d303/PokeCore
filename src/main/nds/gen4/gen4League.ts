// Ligue et arènes retrouvées dans les scripts : qui se bat pour quel badge, et quels drapeaux le hall de la Ligue
// remet à zéro (Conseil 4 de nouveau à battre).
import { sinnohFlag } from '../../../shared/sinnohFlags'
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'
import { readHgssCommand } from '../hgss/hgssScripts'
import { ARCHIVES, readZoneHeaders } from './gen4Maps'
import { CMD_CALL, CMD_END, CMD_GOTO, CMD_MOVE, CMD_RETURN, jumpTarget, readCommand, scriptEntries, type Command } from './gen4Scripts'
import { readDsTrainers } from './gen4TrainerData'

const SET_FLAG = 0x1e
const CLEAR_FLAG = 0x1f
const BATTLE = 0xe5
const GIVE_BADGE = 0x15c
const SET_TRAINER = 0x23

type Read = (b: Buffer, at: number) => Command | null

export interface League {
  leaders: number[] // numéro de dresseur du Champion de chaque badge (0 à 7 ; HeartGold : 8 à 15 = Kanto)
  elite: number[] // dresseurs du Conseil 4
  champion: number[] // Maître
  reset: number[] // drapeaux du hall : positif = à poser, négatif = à effacer
}

/** Commandes atteintes depuis un départ (sauts suivis). */
function reached(b: Buffer, start: number, read: Read): Command[] {
  const out: Command[] = []
  const todo = [start]
  const seen = new Set<number>()
  while (todo.length) {
    let at = todo.pop()!
    while (!seen.has(at)) {
      const c = read(b, at)
      if (!c) break
      seen.add(at)
      out.push(c)
      const to = jumpTarget(c)
      if (to !== null && c.cmd !== CMD_MOVE) todo.push(to)
      if (c.cmd === CMD_END || c.cmd === CMD_GOTO || c.cmd === CMD_RETURN) break
      at = c.next
    }
  }
  return out
}

/** Suite de drapeaux posés / effacés en tête d'un script (aucune condition). */
function flagPrefix(b: Buffer, start: number, read: Read): number[] {
  const out: number[] = []
  for (let c = read(b, start); c && c.cmd !== CMD_CALL && (c.cmd === SET_FLAG || c.cmd === CLEAR_FLAG); c = read(b, c.next)) {
    out.push(c.cmd === SET_FLAG ? sinnohFlag(c.args[0]) : -sinnohFlag(c.args[0]))
  }
  return out
}

const cache = new WeakMap<NdsRom, League>()

export function readLeague(rom: NdsRom): League {
  let got = cache.get(rom)
  if (got) return got
  const data = readDsTrainers(rom)
  const read = isHgss(rom) ? readHgssCommand : readCommand
  const ofClass = (name: string): number[] => data.trainers.filter((t) => t.party.length > 0 && data.classes[t.cls] === name).map((t) => t.id)
  const w = dsWord(rom)
  const elite = ofClass(w('Conseil 4', 'Elite Four'))
  const champion = ofClass(w('Maître', 'Champion'))
  const leader = w('Champion', 'Leader')
  const files = rom.narc(ARCHIVES.scripts)
  const leaders: number[] = []
  const beaten = new Set<number>() // drapeaux posés après une victoire sur le Conseil 4
  const prefixes: number[][] = []
  const unbadged = new Set<number>() // Champions battus dans un script qui règle leur arène sans donner de badge
  for (const n of new Set(readZoneHeaders(rom).map((z) => z.scripts))) {
    for (const start of (files[n] && scriptEntries(files[n])) ?? []) {
      const list = reached(files[n], start, read)
      const battle = list.find((c) => c.cmd === BATTLE && c.args[0] < 0x4000)
      const badge = list.find((c) => c.cmd === GIVE_BADGE)
      if (battle && badge) {
        leaders[badge.args[0]] = battle.args[0]
      } else if (battle && data.classes[data.trainers[battle.args[0]]?.cls] === leader && list.some((c) => c.cmd === SET_TRAINER)) unbadged.add(battle.args[0])
      if (battle && elite.includes(battle.args[0])) for (const c of list) if (c.cmd === SET_FLAG) beaten.add(sinnohFlag(c.args[0]))
      const prefix = flagPrefix(files[n], start, read)
      if (prefix.length) prefixes.push(prefix)
    }
  }
  const reset = (beaten.size && prefixes.find((p) => [...beaten].every((f) => p.includes(-f)))) || []
  // HeartGold : un des badges de Johto est remis hors de l'arène ; il revient au seul Champion resté sans badge
  const missing = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => leaders[i] === undefined)
  const alone = [...unbadged].filter((t) => !leaders.includes(t))
  if (missing.length === 1 && alone.length === 1) {
    leaders[missing[0]] = alone[0]
  }
  got = { leaders, elite, champion, reset }
  cache.set(rom, got)
  return got
}
