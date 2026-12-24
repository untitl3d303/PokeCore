// Sinnoh : tant qu'un personnage accompagne le joueur, les rencontres sauvages se jouent à deux contre deux
// (capture impossible). Le soin d'après combat est fait par BattleSession.
import { scaleLevel } from '@shared/difficulty'
import type { SaveData, StoredMon } from '@shared/mon'
import { countBadges } from '@shared/coop/levelCap'
import type { BattleSession } from './battle'
import { markSeen } from './captureSave'
import { boostedShinyOdds } from './coopState'
import { createWithMoves } from './dex'
import { getActiveRegion } from './romStore'
import { currentDifficulty, shinyOddsFor } from './runStore'
import { wildShinyOdds } from './shinyHunt'
import { sinnohWildAlly } from './sinnohPartner'
import { pickEncounter } from './wildStore'

export interface WildPlace {
  group: number
  index: number
  foe: StoredMon // le premier monstre sauvage, déjà tiré
  blocked?: boolean // combat scripté, prêté... : jamais à deux
  rate?: (species: string) => number | undefined
}

/** Monstres adverses du combat : le premier seul, ou deux (le partenaire est alors posé dans la session). */
export async function sinnohWildDouble(session: BattleSession, save: SaveData, at: WildPlace): Promise<StoredMon[]> {
  if (at.blocked || save.safari) return [at.foe]
  const ally = await sinnohWildAlly(save)
  if (!ally) return [at.foe]
  const enc = await pickEncounter(getActiveRegion(), at.group, at.index)
  if (!enc) return [at.foe]
  const badges = countBadges((f) => save.story.flags.includes(f), save.region)
  const level = scaleLevel(enc.level, currentDifficulty(), badges)
  const odds = boostedShinyOdds(wildShinyOdds(save, enc.species, shinyOddsFor(save.shinyOdds)))
  const second = await createWithMoves(enc.species, level, { growthRate: at.rate?.(enc.species), shinyOdds: odds, letter: enc.letter })
  if (!second) return [at.foe]
  markSeen(save, second.species, second)
  session.partner = ally
  return [at.foe, second]
}
