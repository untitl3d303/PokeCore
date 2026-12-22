// Sinnoh : premier monstre (choix à trois quand l'équipe est vide) et lieu de retour après une défaite.
import type { SaveLocation } from '@shared/mon'
import { sinnohZone } from '@shared/sinnoh'
import { STARTER_VAR } from '@shared/sinnohRun/story'
import { addCaptured } from './captureSave'
import { createWithMoves, perfectShiny } from './dex'
import { loadGameNames, speciesName } from './frNames'
import { gameDex } from './gameData'
import { loadGrowth } from './growthStore'
import { isSinnohCenter, sinnohStarters } from './nds/gen4/gen4Wild'
import { randomStatic, speciesIdOf } from './randomizer'
import { getRun, shinyOddsFor } from './runStore'
import { loadSave, writeSave } from './saveStore'
import { noteShinyGift } from './shinyHunt'
import { platinumRom } from './sinnohData'
import { isSinnoh } from './sinnohPlay'

const LEVEL = 5
let giving = false // deux clics ou deux appels : un seul monstre

export async function sinnohStarter(pick?: number): Promise<string[] | null> {
  const save = await loadSave() // charge la partie, donc fixe la région
  if (!isSinnoh()) return null
  const rom = await platinumRom()
  if (!rom) return null
  if (save.party.length > 0 || save.lockedRules?.permadeath) return null // équipe morte (Mode K.O.) : partie perdue
  // pick -1 : les noms seuls, pour la scène de la Route 201. Sinon secours : la scène du choix est passée sans monstre.
  if (pick !== -1 && !save.story.vars[STARTER_VAR]) return null
  // Random : les mêmes remplacements que pour les starters des autres régions
  const ids = sinnohStarters(rom).map((n) => speciesIdOf(randomStatic(n)))
  if (ids.some((id) => !id)) return null
  const names = await loadGameNames()
  const labels = ids.map((id) => speciesName(names, id!) ?? gameDex.species.get(id!).name)
  if (pick === undefined) return labels
  const id = ids[pick]
  if (pick < 0) return labels
  if (!id || giving) return labels
  giving = true
  try {
    const growth = await loadGrowth()
    const mon = await createWithMoves(id, LEVEL, {
      originTrainer: save.trainerName,
      shinyOdds: shinyOddsFor(save.shinyOdds),
      growthRate: growth?.growthRate[gameDex.species.get(id).num]
    })
    const now = await loadSave()
    if (!mon || now.party.length > 0) return mon ? null : labels
    perfectShiny(mon, getRun().shinyPerfectIvs)
    addCaptured(now, mon, 'gift') // comme un monstre offert par un script
    noteShinyGift(now, mon)
    await writeSave(now)
    return null
  } finally {
    giving = false
  }
}

export async function sinnohHealed(at: SaveLocation): Promise<void> {
  if (!isSinnoh() || ![at?.group, at?.index, at?.x, at?.y].every((n) => Number.isInteger(n))) return
  const rom = await platinumRom()
  if (!rom || !isSinnohCenter(rom, sinnohZone(at.group, at.index))) return
  const save = await loadSave()
  save.sinnohRespawn = { group: at.group, index: at.index, x: at.x, y: at.y }
  await writeSave(save)
}
