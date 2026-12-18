// Specials propres à Hoenn traités par le processus principal (ils lisent l'équipe ou le cache de la ROM).
import { readFile } from 'fs/promises'
import { join } from 'path'
import { starterOf } from '@shared/ending'
import { EM_STARTER_IN_PARTY } from '@shared/specialCoverage'
import type { SpecialResult } from '@shared/daycare'
import type { StarterChooseMeta } from '@shared/starterChoose'
import { gameDex } from './gameData'
import { cacheDirFor } from './mapCache'
import { activeRom } from './romStore'
import { loadSave, writeSave } from './saveStore'
import { partySpecial } from './partySpecials'
import { EM_SWAP_REGISTERED_BIKE } from '@shared/mauville'
import { swappedBikeKey } from '@shared/bike'
import { EM_RESET_HEAL_DEWFORD, TRAINER_ID_DIGIT } from '@shared/hoennScenes'
import { deleterSpecial } from './moveDeleter'
import { DEWFORD_SPECIALS, newTrend, trendSpecial, type EasyChatWords } from '@shared/dewfordTrend'

// EM304 IsStarterInParty : 1 si le starter choisi (v8004 = VAR_STARTER_MON, posé par l'hôte) est dans l'équipe
// (un oeuf ne compte pas : la ROM compare MON_DATA_SPECIES_OR_EGG). Starters : table de la ROM (starter-choose.json).
async function starterInParty(choice: number): Promise<number> {
  const rom = await activeRom()
  if (!rom) return 0
  try {
    const meta = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'starter-choose.json'), 'utf-8')) as StarterChooseMeta
    const starter = starterOf(meta.starters, choice)
    const save = await loadSave()
    return save.party.some((p) => !p.egg && gameDex.species.get(p.species).num === starter) ? 1 : 0
  } catch {
    return 0
  }
}

// Phrase à la mode de Myokara (EM129-132) : tirée à la 1re lecture et gardée dans la sauvegarde.
async function dewfordSpecial(id: number): Promise<SpecialResult> {
  const rom = await activeRom()
  let words: EasyChatWords = {}
  try {
    if (rom) words = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'easychat.json'), 'utf-8')) as EasyChatWords
  } catch {
    // pas de mots : phrase vide
  }
  const save = await loadSave()
  if (!save.dewfordTrend) {
    save.dewfordTrend = newTrend(words)
    await writeSave(save)
  }
  return trendSpecial(id, save.dewfordTrend, words)
}

// EM133 SwapRegisteredBike (Rydel) : l'objet enregistré passe d'un vélo à l'autre ; nos raccourcis 1-0 suivent.
async function swapRegisteredBike(): Promise<SpecialResult> {
  const save = await loadSave()
  save.quickItem = swappedBikeKey(save.quickItem)
  if (save.hotbar) save.hotbar = save.hotbar.map((k) => (k ? (swappedBikeKey(k) ?? null) : k))
  await writeSave(save)
  return { result: 0 }
}

// EM520 ResetHealLocationFromDewford : si le dernier lieu de soin est Myokara (groupe 0, carte 11), il redevient Clémenti
// (groupe 0, carte 0) ; numéros de lieu = position dans la table de la ROM + 1 (main/gbaHeal).
async function resetHealFromDewford(): Promise<SpecialResult> {
  const rom = await activeRom()
  if (!rom) return { result: 0 }
  try {
    const heal = (JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'heal.json'), 'utf-8')) as { heal: { group: number; map: number }[] }).heal
    const at = (g: number, m: number): number => heal.findIndex((h) => h.group === g && h.map === m) + 1
    const save = await loadSave()
    if (at(0, 11) > 0 && at(0, 0) > 0 && save.respawn === at(0, 11)) {
      save.respawn = at(0, 0)
      await writeSave(save)
    }
  } catch {
    // pas de table de lieux : rien à corriger
  }
  return { result: 0 }
}

// GetPlayerTrainerIdOnesDigit : le numéro de dresseur n'existe pas chez nous, il est tiré une fois et gardé dans la sauvegarde.
async function trainerIdDigit(): Promise<SpecialResult> {
  const save = await loadSave()
  if (save.trainerId === undefined) {
    save.trainerId = Math.floor(Math.random() * 65536)
    await writeSave(save)
  }
  return { result: save.trainerId % 10 }
}

export async function hoennSpecial(id: number, v8004: number, v8005 = 0): Promise<SpecialResult | null> {
  const deleter = await deleterSpecial(id, v8004, v8005) // marchand d'oubli de Nénucrique
  if (deleter) return deleter
  if (id === TRAINER_ID_DIGIT) return trainerIdDigit()
  if (id === EM_RESET_HEAL_DEWFORD) return resetHealFromDewford()
  if (id === EM_SWAP_REGISTERED_BIKE) return swapRegisteredBike()
  if (id === EM_STARTER_IN_PARTY) return { result: await starterInParty(v8004) }
  if (DEWFORD_SPECIALS.includes(id)) return dewfordSpecial(id)
  return partySpecial(id, v8004) // Notateur, ruban d'effort, Fan Club : monstre de l'équipe
}
