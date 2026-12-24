// Concours de capture d'insectes (HeartGold) : règles pures (équipe confiée, note, classement, prix).
import type { StoredMon } from './mon'

export const BUG_BALLS = 20
export const BUG_MINUTES = 20
export const BUG_DAYS: readonly number[] = [2, 4, 6] // mardi, jeudi, samedi (0 = dimanche)
/** Zones : le Parc pendant le concours, et ses deux portes. */
export const BUG_ZONE = 487
export const BUG_GATES: readonly number[] = [102, 104]
export const BUG_PLAYER = 10 // rang du joueur parmi les concurrents (0 à 9 = personnages)
const PARTY = 6

export interface BugEncounter {
  species: number
  min: number
  max: number
  rate: number // tiré sur 100 : premier emplacement dont le seuil est atteint
  score: number // note de base de l'espèce
}

export interface BugEntry {
  national: number
  day: number
  species: number
  score: number
  spread: number
}

export interface BugRival {
  id: number
  species: number
  score: number
}

export interface BugRun {
  held: StoredMon[] // les monstres confiés à l'accueil, dans l'ordre
  lead: number // place du monstre emmené dans l'équipe d'origine
  balls: number
  start: number // temps de jeu (s) à l'inscription
  table: BugEncounter[]
  rivals: BugRival[]
  kept?: StoredMon // l'insecte gardé
  next?: StoredMon // capture qui attend la réponse « échanger ? »
  taken?: boolean // l'insecte gardé est déjà dans l'équipe (surnom en cours)
  result?: { ranking: number[]; placement: number; prize: number; score: number }
}

/** Partie : `run` = concours en cours ; `clean` = rendu hors script, drapeaux à effacer ; `done` = dernier jour joué. */
export interface JohtoBugSave {
  run?: BugRun
  clean?: boolean
  done?: number
}

/** Place du premier monstre en état de combattre (œufs exclus) ; -1 = aucun. */
export const bugLead = (party: readonly StoredMon[]): number => party.findIndex((m) => m.egg === undefined && m.currentHp > 0)

/** Sépare le monstre emmené des autres. */
export function splitParty(party: readonly StoredMon[], lead: number): { party: StoredMon[]; held: StoredMon[] } {
  return { party: [party[lead]], held: party.filter((_, i) => i !== lead) }
}

/**
 * Rend l'équipe : le monstre emmené reprend sa place, puis viennent les arrivés pendant le concours et l'insecte.
 * Au-delà de six : `over`, à ranger au PC. Rien n'est jamais jeté.
 */
export function joinParty(run: BugRun, party: readonly StoredMon[]): { party: StoredMon[]; over: StoredMon[] } {
  const all = [...run.held]
  if (party.length) all.splice(Math.min(run.lead, all.length), 0, party[0])
  all.push(...party.slice(1))
  if (run.kept && !run.taken) all.push(run.kept)
  return { party: all.slice(0, PARTY), over: all.slice(PARTY) }
}

const roll = (rng: () => number, n: number): number => Math.floor(rng() * n)

export function bugEncounter(table: readonly BugEncounter[], rng: () => number = Math.random): { species: number; level: number } {
  const at = roll(rng, 100)
  const s = table.find((e) => at >= e.rate) ?? table[table.length - 1]
  return { species: s.species, level: s.min + roll(rng, s.max - s.min + 1) }
}

/** Cinq personnages sur dix, chacun avec un insecte permis ce jour-là et sa note tirée autour de la moyenne. */
export function bugRivals(entries: readonly BugEntry[][], weekday: number, national: boolean, rng: () => number = Math.random): BugRival[] {
  const ids = entries.map((_, i) => i)
  return Array.from({ length: 5 }, () => {
    const id = ids.splice(roll(rng, ids.length), 1)[0]
    const fit = entries[id].filter((e) => (national || !e.national) && (e.day >= 7 || e.day === weekday))
    const e = fit[roll(rng, fit.length)]
    return { id, species: e.species, score: e.score + roll(rng, 2 * e.spread) - e.spread }
  })
}

/** Note du joueur : espèce, niveau, IV et PV restants (chacun sur 100). */
export function bugScore(mon: StoredMon | undefined, species: number, maxHp: number, table: readonly BugEncounter[]): number {
  const s = table.find((e) => e.species === species)
  if (!mon || !s) return 0
  const ivs = Object.values(mon.ivs).reduce((a, b) => a + b, 0)
  return s.score + Math.floor((Math.min(mon.level, s.max) * 100) / s.max) + Math.floor((ivs * 100) / 186) + Math.floor((Math.min(mon.currentHp, maxHp) * 100) / Math.max(1, maxHp))
}

/** Classement (meilleur d'abord ; à égalité le dernier inscrit passe devant, comme le jeu). Placement 3 = hors podium. */
export function bugRanking(scores: readonly number[]): { ranking: number[]; placement: number } {
  const ranking = scores.map((_, i) => i)
  for (let i = 0; i < ranking.length - 1; i++) {
    let best = i
    for (let j = i + 1; j < ranking.length; j++) if (scores[ranking[j]] >= scores[ranking[best]]) best = j
    ;[ranking[i], ranking[best]] = [ranking[best], ranking[i]]
  }
  const at = ranking.indexOf(scores.length - 1) // le joueur est le dernier inscrit
  return { ranking, placement: at >= 0 && at < 3 ? at : 3 }
}

/** Prix (numéro d'objet DS) : pierre d'évolution au premier, puis Pierre Stase, Baie Sitrus, Carapace Mue. */
export function bugPrize(placement: number, national: boolean, rng: () => number = Math.random): number {
  if (placement === 1) return 229
  if (placement === 2) return 158
  if (placement !== 0) return 295
  const r = national ? roll(rng, 10) : 0
  return r < 6 ? 80 + r : 107 + r - 6
}
