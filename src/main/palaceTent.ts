// Tente de combat de Vergazon (style Palais de combat) côté processus principal : choix des 3 monstres du joueur (copies :
// l'équipe ne change jamais), admission des monstres, dresseur suivant. Données : battle-tent.json (champ palace).
import type { SaveData, StoredMon } from '@shared/mon'
import type { TentData, TentState } from '@shared/battleTent'
import { FACILITY_PYRAMID } from '@shared/frontierPyramid'
import { BANNED_NATIONAL, eligibleSlots, generatePalaceOpponent, validPicks } from '@shared/palace'
import { PARTY } from '@shared/battleTent'
import { gameDex } from './gameData'
import { computeStats } from './dex'
import { loadGameNames } from './frNames'

const bannedSpecies = (species: string): boolean => BANNED_NATIONAL.includes(gameDex.species.get(species).num)

// CheckPartyIneligibility : moins de 3 monstres admis ? Noms des légendaires déjà capturés qui ne sont pas admis (texte du jeu).
export async function checkIneligible(save: SaveData, need = PARTY, noItems = false): Promise<{ bad: boolean; names: string }> {
  const ok = eligibleSlots(save.party, bannedSpecies, noItems)
  if (ok.length >= need) return { bad: false, names: '' }
  const names = await loadGameNames()
  const caught = BANNED_NATIONAL.filter((n) => save.dex.caught.includes(n)).map((n) => names?.species[n] ?? '').filter(Boolean)
  return { bad: true, names: caught.join(', ') }
}

// Copie d'un monstre pour le défi : PV et PP pleins, statut guéri (HealPlayerParty entre les combats).
export function healedCopy(m: StoredMon, uid: string): StoredMon {
  const c: StoredMon = { ...m, uid, status: undefined, pp: undefined }
  c.currentHp = computeStats(c)?.hp ?? m.currentHp
  return c
}

// Écran « choisir 3 monstres » : les places choisies (ordre du choix) deviennent l'équipe du défi.
export function pickOwn(s: TentState, save: SaveData, picks: number[]): boolean {
  if (picks.length < 2 || picks.length > PARTY + 1 || !validPicks(save.party, picks, picks.length, bannedSpecies, s.pickFacility === FACILITY_PYRAMID)) return false // 3 monstres ; 4 au double de la Tour, 2 au combat multi
  s.own = picks.map((i, k) => healedCopy(save.party[i], `tent-${k}`))
  return true
}

// Dresseur suivant (tower_setopponent) : tiré dans la table de Vergazon ou d'Autéquia ; renvoie l'image de personnage ou null.
export function nextPalaceOpponent(d: TentData, s: TentState, rng: () => number): number | null {
  const set = s.facility === 'arena' ? d.arena : d.palace
  if (!set) return null
  generatePalaceOpponent(set, s, rng)
  return d.objGfx[set.trainers[s.opponent]?.cls] ?? 0
}

// Niveau des monstres adverses : celui du plus haut monstre choisi, 30 au moins (SetTentPtrsGetLevel).
export function foeLevel(own: StoredMon[], min: number): number {
  return Math.max(min, ...own.map((m) => m.level))
}
