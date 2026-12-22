// Cherche VS : données de la ROM (cache vs-seeker.json), batterie (pas comptés dans la sauvegarde), cartes où il marche.
// Le reste (dresseurs visibles, réponses, revanches) est côté carte : renderer game/vsSeekerField.ts.
import { readFile } from 'fs/promises'
import { join } from 'path'
import type { BattleBgMeta } from '@shared/battleBg'
import { VS_CHARGE_STEPS, VS_SEEKER_ITEM, vsSeekerAllowed, type VsSeekerData } from '@shared/vsSeeker'
import type { SaveData } from '@shared/mon'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { loadSave, writeSave } from './saveStore'
import { isSinnoh } from './sinnohPlay'

const ITEM_KEY = `item:${VS_SEEKER_ITEM}`
let cached: { sha1: string; data: VsSeekerData | null; types: Record<string, number> } | null = null

async function load(): Promise<{ data: VsSeekerData | null; types: Record<string, number> } | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (cached?.sha1 === rom.sha1) return cached
  const dir = cacheDirFor(rom.sha1)
  let data: VsSeekerData | null = null
  const types: Record<string, number> = {}
  try {
    data = JSON.parse(await readFile(join(dir, 'vs-seeker.json'), 'utf-8')) as VsSeekerData
  } catch {
    data = null // Émeraude, ou ROM illisible : pas de Cherche VS
  }
  try {
    const meta = JSON.parse(await readFile(join(dir, 'battle-bg.json'), 'utf-8')) as BattleBgMeta
    for (const [k, v] of Object.entries(meta.maps)) types[k] = v.type ?? 0
  } catch {
    // pas de types de carte : l'objet ne marche nulle part
  }
  cached = { sha1: rom.sha1, data, types }
  return cached
}

export async function vsSeekerData(): Promise<VsSeekerData | null> {
  return (await load())?.data ?? null
}

// Un pas : la batterie se recharge tant que l'objet est dans le Sac (UpdateVsSeekerStepCounter). Vrai = sauvegarde à écrire.
export function vsSeekerStep(save: SaveData): boolean {
  const n = save.vsSeekerSteps ?? 0
  if ((save.items[ITEM_KEY] ?? 0) < 1 || n >= VS_CHARGE_STEPS) return false
  save.vsSeekerSteps = n + 1
  return true
}

// Utilisation depuis le Sac : 'notHere' (grotte, forêt, bâtiment...), 'battery' (left = pas qui manquent) ou 'ready'.
export async function vsSeekerCheck(group: number, index: number): Promise<{ status: 'notHere' | 'battery' | 'ready'; left: number }> {
  const save = await loadSave()
  const sinnoh = isSinnoh() // pas de table de revanche : partout, les dresseurs déjà battus
  if (sinnoh && (save.items[ITEM_KEY] ?? 0) < 1) return { status: 'notHere', left: 0 }
  const c = sinnoh ? null : await load()
  if (!sinnoh && (!c?.data || (save.items[ITEM_KEY] ?? 0) < 1 || !vsSeekerAllowed(c.types[`${group}-${index}`] ?? 0, group, index))) return { status: 'notHere', left: 0 }
  const left = VS_CHARGE_STEPS - (save.vsSeekerSteps ?? 0)
  return left > 0 ? { status: 'battery', left } : { status: 'ready', left: 0 }
}

// Batterie vidée après une utilisation réussie (VsSeekerResetInBagStepCounter).
export async function vsSeekerDrain(): Promise<void> {
  const save = await loadSave()
  save.vsSeekerSteps = 0
  await writeSave(save)
}
