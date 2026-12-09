// Parc Safari côté processus principal : specials de l'entrée (205 / 206 / 304), pas restants, données de la ROM.
import { readFile } from 'fs/promises'
import { join } from 'path'
import { findFreeSlot } from '@shared/pcStorage'
import type { SpecialResult } from '@shared/daycare'
import { BOX_ROOM, SAFARI_BALLS, SAFARI_ENTER, SAFARI_EXIT, SAFARI_STEPS } from '@shared/safari'
import { SAFARI_TEXT_FALLBACK, type SafariData, type SafariTexts } from '@shared/safariData'
import type { SaveData } from '@shared/mon'
import { cacheDirFor } from './mapCache'
import { listRoms } from './romStore'
import { loadSave, writeSave } from './saveStore'

export const SAFARI_SPECIALS = [SAFARI_ENTER, SAFARI_EXIT, BOX_ROOM]

// 205 EnterSafariMode : 30 balls, 600 pas ; 206 ExitSafariMode : fin ; 304 : vrai s'il reste une place dans le PC.
export async function safariSpecial(id: number): Promise<SpecialResult | null> {
  if (!SAFARI_SPECIALS.includes(id)) return null
  const save = await loadSave()
  if (id === BOX_ROOM) return { result: findFreeSlot(save.pc) ? 1 : 0 }
  save.safari = id === SAFARI_ENTER ? { balls: SAFARI_BALLS, steps: SAFARI_STEPS } : undefined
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
  const rom = (await listRoms()).kanto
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
