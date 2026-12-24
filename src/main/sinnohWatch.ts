// Montre de Sinnoh demandée par la fenêtre : images de la ROM et pas du podomètre.
import type { Img } from '@shared/dsImg'
import type { SaveLocation } from '@shared/mon'
import { clampMark } from '@shared/sinnohWatchMap'
import { hasSinnohWatch } from '@shared/sinnohRun/story'
import type { WatchArt } from '@shared/sinnohWatch'
import { EMPTY_WATCH_DATA, watchKeyParts, type WatchData } from '@shared/sinnohWatchArt'
import { gen4Watch, gen4WatchIcon } from './nds/gen4/gen4Watch'
import { loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { isJohto, isSinnoh } from './sinnohPlay'
import { watchDataOf } from './sinnohWatchData'
import { watchFieldOf } from './sinnohWatchMap'

const here = (): boolean => isSinnoh() && !isJohto()

async function read<T>(from: (rom: NonNullable<Awaited<ReturnType<typeof platinumRom>>>) => T): Promise<T | null> {
  const rom = here() ? await platinumRom() : null
  if (!rom) return null
  try {
    return from(rom)
  } catch (e) {
    console.error('montre de Sinnoh :', e)
    return null
  }
}

export const sinnohWatch = (): Promise<WatchArt | null> => read(gen4Watch)
export const sinnohWatchIcon = (key: number): Promise<Img | null> => read((rom) => (Number.isInteger(key) && key >= 0 ? gen4WatchIcon(rom, ...watchKeyParts(key)) : null))

export async function sinnohWatchData(at: SaveLocation | null): Promise<WatchData> {
  if (!here()) return EMPTY_WATCH_DATA
  const save = await loadSave()
  const field = await read((rom) => watchFieldOf(rom, save, at))
  return { ...EMPTY_WATCH_DATA, ...(await watchDataOf(save)), ...field }
}

/** Repères de la carte, gardés dans la partie. */
export async function sinnohWatchMarks(marks: WatchData['marks']): Promise<void> {
  if (!here() || !Array.isArray(marks) || marks.length > 6) return
  const save = await loadSave()
  save.watchMarks = marks.map((m) => clampMark({ x: Number(m?.x) || 0, y: Number(m?.y) || 0 }))
  await writeSave(save)
}

/** Pas faits depuis que la montre est reçue, ou depuis la dernière remise à zéro. */
export async function sinnohWatchSteps(reset: boolean): Promise<number> {
  const save = await loadSave()
  const all = save.steps ?? 0
  if (!here() || !hasSinnohWatch(save.story?.flags ?? [])) return 0
  if (reset || save.watchFrom === undefined) {
    save.watchFrom = all
    await writeSave(save)
  }
  return Math.max(0, all - (save.watchFrom ?? all))
}
