// Après la lecture du dossier : remplir les cases vides. Une ROM déjà choisie et encore valide n'est jamais remplacée.
import { compareFound, type FolderReport, type FoundRom, type RomSlot } from '@shared/romFolder'
import { isWhite2Code, type RomImportResult } from '@shared/rom'
import { UNYS_PLAYABLE } from '@shared/unysGate'
import type { Region } from '@shared/game'

export interface SlotStore {
  /** Entrées retenues par région (roms.json), avec leur état. */
  regions: () => Promise<{ region: Region; status: string; sha1: string }[]>
  ds: () => Promise<{ status: string; code?: string }>
  importRom: (path: string) => Promise<RomImportResult>
  importDs: (path: string) => Promise<{ ok: boolean }>
  ultra: () => Promise<{ status: string; code?: string }>
  importUltra: (path: string) => Promise<{ ok: boolean }>
  importUnys: (path: string) => Promise<RomImportResult>
}

export async function applyFolder(report: FolderReport, lang: 'fr' | 'en', store: SlotStore): Promise<void> {
  const regions = await store.regions()
  const ds = await store.ds()
  // Candidates d'une case, la préférée d'abord : si l'une échoue, la suivante est essayée.
  const fill = async (list: FoundRom[], take: (path: string) => Promise<boolean>): Promise<void> => {
    for (const r of list) if (await take(r.path).catch(() => false)) return
  }
  const of = (slot: RomSlot, lost?: { sha1?: string; code?: string }): FoundRom[] => report.found.filter((r) => r.slot === slot).sort(compareFound(lang, lost))
  for (const slot of ['kanto', 'hoenn', 'sinnoh', 'johto'] as const) {
    const held = regions.find((e) => e.region === slot)
    if (held?.status === 'ok') continue
    await fill(of(slot, held), async (p) => (await store.importRom(p)).status === 'ok')
  }
  if (ds.status !== 'ok') await fill(of('ds', ds), async (p) => (await store.importDs(p)).ok)
  const ultra = await store.ultra()
  if (ultra.status !== 'ok') await fill(of('ultra', ultra), async (p) => (await store.importUltra(p)).ok)
  // Unys : sa région a sa propre case (Blanche 2 seulement).
  const unys = regions.find((e) => e.region === 'unys')
  if (UNYS_PLAYABLE && unys?.status !== 'ok') {
    await fill(
      of('ds', unys).filter((r) => isWhite2Code(r.gameCode)),
      async (p) => (await store.importUnys(p)).status === 'ok'
    )
  }
}
