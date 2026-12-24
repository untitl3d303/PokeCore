// Blocs du Parc Safari côté partie : pose et retrait, jours réels, appels de Baoba, rencontres débloquées, vue pour la fenêtre.
import { addDays, applyExtra, blockAt, familyTotals, footprint, levelCall, MAX_BLOCKS, newsLine, newTrainerId, unlockedObjects, WATER_FAMILY, type PlacedBlock } from '@shared/johtoBlocks'
import type { JohtoPark } from '@shared/johtoDecor'
import { CALL_PLAY_SECONDS, type JohtoSafariSave } from '@shared/johtoSafari'
import type { SaveData } from '@shared/mon'
import { sinnohFlag } from '@shared/sinnohFlags'
import { GAME_CLEAR_FLAG } from '@shared/sinnohRun/legends'
import { engineText } from './nds/gen4/gen4ScriptText'
import { readGen4Text } from './nds/gen4/gen4Text'
import { parseSafari, type SafariKind, type SafariSlot } from './nds/hgss/hgssContests'
import { johtoBlockImage, johtoBlockTables } from './nds/hgss/johtoBlocksRom'
import type { NdsRom } from './nds/ndsRom'

const VAR_BAOBA = 0x5057
const KINDS: readonly SafariKind[] = ['land', 'surf', 'old', 'good', 'super']
const CALL_BANK = 667
const AREA_BANK = 428
const BLOCK_BANK = 427
const BLOCK_NAMES = { bank: 430, first: 14 }

const bank = (rom: NdsRom, id: number): string[] => readGen4Text(rom.narc('msgdata/pl_msg.narc')[id])

/** Numéro de jour, à l'heure locale. */
export const localDay = (now = new Date()): number => Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000)

export const slotBlocks = (state: JohtoSafariSave, slot: number): PlacedBlock[] => state.blocks?.[slot] ?? []

/** Les six listes de Blocs, à modifier puis à remettre dans la partie. */
export const allBlocks = (state: JohtoSafariSave): PlacedBlock[][] => Array.from({ length: 6 }, (_, i) => [...slotBlocks(state, i)])

/** Rencontres d'une zone posée : les 10 emplacements de base, avec ceux que les Blocs débloquent. */
export function parkEncounters(rom: NdsRom, state: JohtoSafariSave, slot: number, way: SafariKind, time: number): SafariSlot[] {
  const area = state.areas[slot]
  const table = parseSafari(rom.narc('a/2/3/0')[area])[way]
  const totals = familyTotals(slotBlocks(state, slot), johtoBlockTables(rom).kinds, state.points?.[area] ?? 0)
  return applyExtra(table.base[time], table.extra[time], table.need, totals)
}

const snapshot = (rom: NdsRom, state: JohtoSafariSave): string[] =>
  state.areas.map((_, slot) => JSON.stringify(KINDS.map((way) => parkEncounters(rom, state, slot, way, 0))))

/** Compte les jours passés (au Parc, ils attendent la sortie) ; vrai = la partie a changé. */
export function parkDays(rom: NdsRom, state: JohtoSafariSave, today = localDay()): boolean {
  if (state.balls !== undefined || state.day === today) return false
  const days = state.day === undefined ? 0 : today - state.day
  state.day = today
  if (days <= 0 || !state.level) return true
  const before = snapshot(rom, state)
  state.points = addDays(state.points ?? [], state.areas, days)
  const after = snapshot(rom, state)
  const changed = [...new Set(state.areas.filter((_, slot) => before[slot] !== after[slot]))]
  if (changed.length) state.news = [...new Set([...(state.news ?? []), ...changed])] // pas encore annoncées comprises
  return true
}

/**
 * Jours puis appel de Baoba à dire (un à la fois) : seconde épreuve, nouveaux objets, rencontres changées.
 * `call` : le script est à jouer ; `changed` : la partie est à écrire.
 */
export function parkCall(rom: NdsRom, save: SaveData, playSeconds: number): { call: boolean; changed: boolean } {
  const state = save.johtoSafari
  if (!state || state.balls !== undefined) return { call: false, changed: false }
  let changed = parkDays(rom, state)
  const step = save.story.vars[VAR_BAOBA] ?? 0
  const due = state.mark !== undefined && playSeconds - state.mark >= CALL_PLAY_SECONDS
  if (step === 3 && due) {
    delete state.mark
    state.call = { line: 4 }
    return { call: true, changed: true }
  }
  // Dex national : la partie de Johto ne le note pas à part, la Ligue vaincue l'accorde
  if (step >= 6 && (state.level ?? 0) < 4 && save.story.flags.includes(sinnohFlag(GAME_CLEAR_FLAG))) {
    if (state.mark === undefined) {
      state.mark = playSeconds
      changed = true
    } else if (due) {
      const next = levelCall(state.level ?? 0)
      state.level = next.level
      state.mark = playSeconds
      state.call = { line: next.line, level: true }
      return { call: true, changed: true }
    }
  }
  if (state.news) {
    state.call = { line: newsLine(state.news.length), news: state.news }
    delete state.news
    return { call: true, changed: true }
  }
  return { call: false, changed }
}

/** Les deux répliques (garçon, fille) de l'appel en attente, noms posés. */
export function callTexts(rom: NdsRom, save: SaveData): [string, string] {
  const state = save.johtoSafari
  const { line, news } = state?.call ?? { line: 4 }
  const names = bank(rom, AREA_BANK)
  const lines = bank(rom, CALL_BANK)
  const say = (raw: string): string =>
    engineText(raw.replace(/\{103[^}]*\}/g, save.trainerName).replace(/\{104:(\d+)[^}]*\}/g, (_m, n: string) => names[news?.[Number(n) - 10] ?? 0]))
  return [say(lines[line]), say(lines[line + 1])]
}

export function placeBlock(rom: NdsRom, save: SaveData, slot: number, object: number, x: number, z: number): boolean {
  const state = save.johtoSafari
  if (!state || state.balls === undefined || !(slot >= 0 && slot < 6)) return false
  const { kinds, unlock } = johtoBlockTables(rom)
  save.trainerId ??= newTrainerId() // le même numéro que les scripts de Hoenn : tiré une fois, gardé
  if (!unlockedObjects(unlock, save.trainerId, state.level ?? 0).includes(object)) return false
  const blocks = allBlocks(state)
  const placed = { object, x, z }
  if (blocks[slot].length >= MAX_BLOCKS) return false
  if (footprint(placed, kinds[object]).some(([px, pz]) => px < 0 || pz < 0 || px > 31 || pz > 31 || blockAt(blocks[slot], kinds, px, pz) >= 0)) return false
  blocks[slot].push(placed)
  state.blocks = blocks
  return true
}

export function removeBlock(save: SaveData, slot: number, index: number): boolean {
  const state = save.johtoSafari
  if (!state || state.balls === undefined || !slotBlocks(state, slot)[index]) return false
  const blocks = allBlocks(state)
  blocks[slot].splice(index, 1)
  state.blocks = blocks
  return true
}

/** Objets débloqués, Blocs posés, images et phrases, pour la fenêtre. */
export function parkView(rom: NdsRom, save: SaveData): JohtoPark | undefined {
  const state = save.johtoSafari
  if (!state || state.balls === undefined) return undefined
  const { kinds, unlock } = johtoBlockTables(rom)
  const girl = save.intro?.gender === 1
  const names = bank(rom, BLOCK_NAMES.bank)
  const name = (object: number): string => names[BLOCK_NAMES.first + object]
  const open = unlockedObjects(unlock, save.trainerId ?? 0, save.trainerId === undefined ? 0 : (state.level ?? 0))
  const blocks = allBlocks(state).flatMap((list, slot) =>
    list.map((b, index) => ({ slot, index, object: b.object, name: name(b.object), x: (slot % 3) * 32 + b.x, z: Math.floor(slot / 3) * 32 + b.z, w: kinds[b.object].w, h: kinds[b.object].h }))
  )
  const images: JohtoPark['images'] = {}
  for (const object of new Set([...open, ...blocks.map((b) => b.object)])) {
    const { image } = johtoBlockImage(rom, object, girl)
    if (image) images[object] = image
  }
  const lines = bank(rom, BLOCK_BANK)
  const say = (n: number): string => engineText(lines[n].replace(/\{108[^}]*\}/g, '{DS0}').replace(/\{200[^}]*\}/g, ''))
  return {
    objects: open.map((id) => ({ id, name: name(id), w: kinds[id].w, h: kinds[id].h, water: kinds[id].family === WATER_FAMILY })),
    blocks,
    images,
    counts: Array.from({ length: 6 }, (_, i) => slotBlocks(state, i).length),
    texts: { ask: say(4), placed: say(5), remove: say(6), removed: say(7), full: say(8), none: say(9), noRoom: say(10), back: bank(rom, 429)[4] }
  }
}
