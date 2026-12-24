import type { StoredMon } from './mon'
import type { TeamMonView } from './team'

// PC général du lanceur : copie de tous les monstres de toutes les sauvegardes.
// Supprimer une sauvegarde ne retire PAS ses monstres d'ici (ils deviennent « orphelins »).
export interface VaultEntry {
  mon: StoredMon
  slotId: string // sauvegarde d'origine (peut ne plus exister)
  trainerName: string
}

export interface VaultFile {
  entries: VaultEntry[]
}

// Ce que voit le lanceur (noms déjà traduits côté principal).
export interface VaultMonView {
  uid: string
  name: string
  species: string
  dex: number
  form?: number // Zarbi : lettre
  level: number
  shiny: boolean
  illegit: boolean // créé ou modifié par le menu dev
  detail?: TeamMonView // fiche complète : stats, IV, EV, attaques...
  trainer: string // dresseur de la sauvegarde d'origine
  orphan: boolean // sauvegarde d'origine supprimée
}

// Met à jour les entrées d'UNE sauvegarde : ajoute/actualise ses monstres, retire ceux qui n'y sont plus (relâchés).
export function syncSlot(file: VaultFile, slotId: string, trainerName: string, mons: StoredMon[]): void {
  const uids = new Set(mons.map((m) => m.uid))
  file.entries = file.entries.filter((e) => e.slotId !== slotId || uids.has(e.mon.uid))
  for (const mon of mons) {
    const mine = file.entries.find((e) => e.mon.uid === mon.uid)
    if (mine) {
      mine.mon = structuredClone(mon)
      mine.slotId = slotId
      mine.trainerName = trainerName
    } else file.entries.push({ mon: structuredClone(mon), slotId, trainerName })
  }
}
