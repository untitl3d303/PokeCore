import { mkdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { savesDir } from './twin/playerDir'
import { withShared } from './twin/shared'
import type { StoredMon } from '@shared/mon'
import { syncSlot, type VaultFile, type VaultMonView } from '@shared/vault'
import type { GameNames } from '@shared/names'
import { gameDex } from './gameData'
import { speciesName } from './frNames'
import { formOf } from '@shared/unown'
import { teamMonView } from './teamView'
import { eggTeamView } from './eggView'

const vaultFile = (): string => join(savesDir(), 'vault.json')

async function readVault(): Promise<VaultFile> {
  try {
    const raw = JSON.parse(await readFile(vaultFile(), 'utf-8')) as VaultFile
    if (Array.isArray(raw.entries)) return raw
  } catch {
    // absent ou illisible : PC général vide
  }
  return { entries: [] }
}

async function writeVault(file: VaultFile): Promise<void> {
  await mkdir(savesDir(), { recursive: true })
  await writeFile(vaultFile(), JSON.stringify(file), 'utf-8')
}

// Recopie les monstres d'une sauvegarde dans le PC général.
export async function vaultSyncSlot(slotId: string, trainerName: string, mons: StoredMon[]): Promise<void> {
  await withShared(vaultFile(), async () => {
    const file = await readVault()
    syncSlot(file, slotId, trainerName, mons)
    await writeVault(file)
  })
}

export const vaultEntries = async (): Promise<VaultFile['entries']> => (await readVault()).entries

export async function vaultView(names: GameNames | null, liveSlots: Set<string>): Promise<VaultMonView[]> {
  const file = await readVault()
  const out: VaultMonView[] = []
  for (const { mon, slotId, trainerName } of file.entries) {
    const sp = gameDex.species.get(mon.species)
    if (!sp.exists) continue
    const egg = mon.egg !== undefined ? eggTeamView(mon) : null // oeuf : espèce cachée
    out.push({
      uid: mon.uid,
      name: egg?.name ?? mon.nickname ?? speciesName(names, mon.species) ?? mon.species,
      species: egg?.species ?? speciesName(names, mon.species) ?? mon.species,
      dex: egg?.dex ?? sp.num,
      form: egg ? undefined : formOf(sp.num, mon),
      level: mon.level,
      shiny: !egg && mon.shiny,
      illegit: mon.illegit === true,
      detail: teamMonView(mon, names) ?? undefined,
      trainer: trainerName,
      orphan: !liveSlots.has(slotId)
    })
  }
  return out.sort((a, b) => a.dex - b.dex || b.level - a.level)
}
