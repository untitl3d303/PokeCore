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
import type { WatchPrefs } from '@shared/sinnohWatchAppState'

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

const theme = async (): Promise<number> => (await loadSave()).watchPrefs?.color ?? 0
export const sinnohWatch = async (): Promise<WatchArt | null> => {
  if (!here()) return null
  const color = await theme()
  return read((rom) => gen4Watch(rom, color))
}
export const sinnohWatchIcon = async (key: number): Promise<Img | null> => {
  if (!here() || !Number.isInteger(key) || key < 0) return null
  const color = await theme()
  return read((rom) => gen4WatchIcon(rom, ...watchKeyParts(key), color))
}

export async function sinnohWatchData(at: SaveLocation | null): Promise<WatchData> {
  if (!here()) return EMPTY_WATCH_DATA
  const save = await loadSave()
  const field = await read((rom) => watchFieldOf(rom, save, at))
  return { ...EMPTY_WATCH_DATA, ...(await watchDataOf(save)), ...field, prefs: save.watchPrefs ?? {} }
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

/** Couleur, jours cochés et dessin : gardés dans la partie. */
export async function sinnohWatchPrefs(patch: WatchPrefs): Promise<void> {
  if (!here() || !patch) return
  const save = await loadSave()
  const next: WatchPrefs = { ...save.watchPrefs }
  if (Number.isInteger(patch.color) && patch.color! >= 0 && patch.color! < 8) next.color = patch.color
  if (Array.isArray(patch.marks)) next.marks = patch.marks.filter((m) => typeof m === 'string' && /^\d{1,2}-\d{1,2}$/.test(m)).slice(0, 400)
  if (typeof patch.dots === 'string' && /^[0-3]{480}$/.test(patch.dots)) next.dots = patch.dots
  save.watchPrefs = next
  await writeSave(save)
}
