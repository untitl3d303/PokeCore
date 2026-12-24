// Style Palais de combat (Tente de combat de Vergazon) : les monstres choisissent seuls leur attaque. Chaque nature a, selon
// que le monstre a plus ou moins de la moitié de ses PV, une chance de jouer une attaque d'Attaque, de Défense ou de Soutien ;
// une attaque de ce groupe est ensuite tirée par l'IA. Table des chances lue dans la ROM (src/main/gbaPalace.ts).
import type { RentalMon, TentMon, TentState, TentTrainer } from './battleTent'
import { PARTY, TENT_STAGES } from './battleTent'

export const GROUP_ATTACK = 0
export const GROUP_DEFENSE = 1
export const GROUP_SUPPORT = 2

// Chances : [attaque, attaque+défense, attaque (PV bas), attaque+défense (PV bas)] pour chacune des 25 natures (ordre du jeu).
export type PalaceTable = number[][]

// Données du Palais de la tente : fiches propres à la tente de Vergazon et table des natures.
export interface PalaceData {
  mons: TentMon[]
  trainers: TentTrainer[]
  prize: number // objet de récompense (Vergazon : exécuté dans la ROM)
  table: PalaceTable
}

// Groupe d'une attaque (cibles de la 3e génération) : ciblée avec puissance = Attaque, sans puissance = Soutien,
// sur soi = Défense, champ adverse ou dépend d'autre chose = Soutien, le reste = Attaque.
export function moveGroup(target: string, basePower: number): number {
  switch (target) {
    case 'normal':
    case 'any':
    case 'adjacentFoe':
    case 'adjacentAllyOrSelf':
    case 'randomNormal':
    case 'allAdjacentFoes':
    case 'allAdjacent':
      return basePower === 0 ? GROUP_SUPPORT : GROUP_ATTACK
    case 'scripted':
    case 'foeSide':
      return GROUP_SUPPORT
    case 'self':
    case 'allySide':
    case 'allyTeam':
    case 'adjacentAlly':
      return GROUP_DEFENSE
    default:
      return GROUP_ATTACK
  }
}

export interface PalaceMove {
  group: number
  usable: boolean // pas de PP à zéro ni entrave
}

export interface PalaceChoice {
  index: number
  unable: boolean // choix hors du groupe de la nature : une fois sur deux le monstre n'arrive pas à l'utiliser
}

// Groupe tiré pour une nature : `low` = moins de la moitié des PV (et pas endormi).
export function pickGroup(row: number[], low: boolean, percent: number): number {
  const first = low ? 2 : 0
  for (let i = first; i < first + 2; i++) if (row[i] > percent) return i - first
  return GROUP_SUPPORT
}

// ChooseMoveAndTargetInBattlePalace : `pickIn` choisit parmi des indices d'attaques (l'IA) ; null = aucune attaque jouable.
// Quand le groupe tiré n'a aucune attaque jouable, comme dans le jeu : un seul groupe avec 2 attaques ou plus = tirage dans ce
// groupe, sinon tirage parmi toutes (le Soutien n'est jamais compté comme groupe « à plusieurs », défaut gardé).
export function choosePalaceMove(row: number[], low: boolean, moves: PalaceMove[], rng: () => number, pickIn: (candidates: number[]) => number): PalaceChoice | null {
  const group = pickGroup(row, low, Math.floor(rng() * 100))
  const inGroup = moves.map((m, i) => (m.group === group && m.usable ? i : -1)).filter((i) => i >= 0)
  if (inGroup.length > 0) return { index: pickIn(inGroup), unable: false }
  const usable = moves.map((m, i) => (m.usable ? i : -1)).filter((i) => i >= 0)
  if (usable.length === 0) return null
  const count = (g: number): number => usable.filter((i) => moves[i].group === g).length
  const multi = [count(GROUP_ATTACK) >= 2, count(GROUP_DEFENSE) >= 2].filter(Boolean).length
  let pool = usable
  if (multi === 1) pool = usable.filter((i) => moves[i].group === (count(GROUP_ATTACK) >= 2 ? GROUP_ATTACK : GROUP_DEFENSE))
  const index = pool[Math.floor(rng() * pool.length)]
  return { index, unable: Math.floor(rng() * 100) >= 50 }
}

// Numéros nationaux interdits à la Tente (gFrontierBannedSpecies : les 10 légendaires du jeu), vérifiés sur la ROM (test).
export const BANNED_NATIONAL = [150, 151, 249, 250, 251, 382, 383, 384, 385, 386]

export interface PartyEntry {
  species: string
  heldItem?: string
  egg?: number
}

// AppendIfValid : places admises, dans l'ordre de l'équipe (ni oeuf, ni monstre interdit, ni espèce ni objet tenu déjà pris).
export function eligibleSlots(party: PartyEntry[], banned: (species: string) => boolean, noItems = false): number[] { // noItems : Pyramide, aucun objet tenu
  const species = new Set<string>()
  const items = new Set<string>()
  const out: number[] = []
  party.forEach((m, i) => {
    if (m.egg !== undefined || banned(m.species) || (noItems && m.heldItem) || species.has(m.species) || (m.heldItem && items.has(m.heldItem))) return
    species.add(m.species)
    if (m.heldItem) items.add(m.heldItem)
    out.push(i)
  })
  return out
}

// Choix du joueur : `size` places différentes de l'équipe, parmi celles qui restent admises ensemble.
export function validPicks(party: PartyEntry[], picks: number[], size: number, banned: (species: string) => boolean, noItems = false): boolean {
  if (picks.length !== size || new Set(picks).size !== size || !picks.every((i) => Number.isInteger(i) && i >= 0 && i < party.length)) return false
  const chosen = picks.map((i) => party[i])
  return eligibleSlots(chosen, banned, noItems).length === size
}

// SetNextBattleTentOpponent + FillTentTrainerParty_ : dresseur pas encore rencontré dans ce défi, 3 monstres d'espèces différentes
// tirés dans sa liste.
export function generatePalaceOpponent(p: Pick<PalaceData, 'mons' | 'trainers'>, s: TentState, rng: () => number): void {
  let t = 0
  for (let guard = 0; guard < 10000; guard++) {
    t = Math.floor(rng() * p.trainers.length)
    if (!s.trainerIds.slice(0, s.battleNum).includes(t)) break
  }
  if (s.battleNum < TENT_STAGES - 1) s.trainerIds[s.battleNum] = t
  s.opponent = t
  const set = p.trainers[t].mons
  const foes: RentalMon[] = []
  for (let guard = 0; foes.length < PARTY && guard < 10000; guard++) {
    const id = set[Math.floor(rng() * set.length)]
    const m = p.mons[id]
    if (!m || foes.some((r) => p.mons[r.id].species === m.species)) continue
    foes.push({ id, ability: rng() < 0.5 ? 0 : 1, female: rng() < 0.5 })
  }
  s.foes = foes
}
