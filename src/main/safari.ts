// Parc Safari côté processus principal : specials de l'entrée (205 / 206 / 304), pas restants, données de la ROM.
import { readFile } from 'fs/promises'
import { join } from 'path'
import { findFreeSlot } from '@shared/pcStorage'
import type { SpecialResult } from '@shared/daycare'
import { BOX_ROOM, EM_BOX_ROOM, SAFARI_BALLS, SAFARI_ENTER, SAFARI_EXIT, SAFARI_STEPS } from '@shared/safari'
import { feederAt, feederInRange, feederNature, placeFeeder, tickFeeders, type Pokeblock } from '@shared/safariEm'
import { SAFARI_TEXT_FALLBACK, type SafariData, type SafariTexts } from '@shared/safariData'
import type { SaveData } from '@shared/mon'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { loadSave, writeSave } from './saveStore'

export const SAFARI_SPECIALS = [SAFARI_ENTER, SAFARI_EXIT, BOX_ROOM, EM_BOX_ROOM]

// 205 EnterSafariMode : 30 balls, 600 pas ; 206 ExitSafariMode : fin ; 304 : vrai s'il reste une place dans le PC.
export async function safariSpecial(id: number): Promise<SpecialResult | null> {
  if (!SAFARI_SPECIALS.includes(id)) return null
  const save = await loadSave()
  if (id === BOX_ROOM || id === EM_BOX_ROOM) return { result: findFreeSlot(save.pc) ? 1 : 0 }
  // Hoenn : balles et pas lus dans la ROM (EnterSafariMode), mangeoires effacées ; Kanto : 30 balls, 600 pas
  const em = id === SAFARI_ENTER ? (await loadSafariData())?.em : undefined
  save.safari = id === SAFARI_ENTER ? { balls: em?.balls ?? SAFARI_BALLS, steps: em?.steps ?? SAFARI_STEPS, ...(em ? { feeders: [] } : {}) } : undefined
  await writeSave(save)
  return { result: 0 }
}

// Un pas dans le Parc (0x80A10B8) : vrai quand le dernier pas vient d'être fait (le script « temps écoulé » suit).
export function safariStep(save: SaveData): boolean {
  const s = save.safari
  if (!s || s.steps <= 0) return false
  s.steps--
  return s.steps === 0
}

let cached: { sha1: string; data: SafariData | null } | null = null

export async function loadSafariData(): Promise<SafariData | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (cached?.sha1 === rom.sha1) return cached.data
  let data: SafariData | null = null
  try {
    data = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'safari.json'), 'utf-8')) as SafariData
  } catch {
    data = null
  }
  cached = { sha1: rom.sha1, data }
  return data
}

export async function loadSafariTexts(): Promise<SafariTexts> {
  return { ...SAFARI_TEXT_FALLBACK, ...((await loadSafariData())?.texts ?? {}) }
}

// --- Mangeoires de Hoenn (état en mémoire du jeu, ici gardé dans la partie de Safari en cours) ---

// GetPokeblockFeederInFront : rang de la mangeoire sur la case devant le joueur (-1 = aucune) et le mot du jeu pour {STR_VAR_1}.
export async function feederInFront(map: number, x: number, y: number): Promise<{ index: number; name: string }> {
  const save = await loadSave()
  const index = feederAt(save.safari?.feeders ?? [], map, x, y)
  return { index, name: (await loadSafariData())?.em?.menu[1] ?? '' }
}

// Blocs du Coffret (liste vide tant que le mixeur et les concours ne sont pas jouables).
export async function safariBlocks(): Promise<Pokeblock[]> {
  return (await loadSave()).pokeblocks ?? []
}

// OpenPokeblockCaseOnFeeder : le bloc `slot` du Coffret est posé devant le joueur. -1 = annulé (rien de posé, rien de perdu).
export async function feederPlace(map: number, x: number, y: number, slot: number): Promise<{ index: number; name: string }> {
  const save = await loadSave()
  const block = save.pokeblocks?.[slot]
  if (!block || !save.safari?.feeders || !placeFeeder(save.safari.feeders, map, x, y, block)) return { index: -1, name: '' }
  save.pokeblocks!.splice(slot, 1)
  await writeSave(save)
  return { index: save.safari.feeders.length - 1, name: (await loadSafariData())?.em?.menu[1] ?? '' }
}

// Nature imposée à un monstre du Parc par une mangeoire à portée (null = tirage normal) ; `map` = numéro de carte, (x, y) = joueur.
export function feederWildNature(save: SaveData, map: number, x: number, y: number, rng: () => number = Math.random): number | null {
  const f = feederInRange(save.safari?.feeders ?? [], map, x, y)
  return f ? feederNature(f.block, rng) : null
}
