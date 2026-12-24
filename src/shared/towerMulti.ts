// Tour de Combat, combat multi avec un partenaire joué par l'ordinateur (mode 2) : règles pures. 6 candidats tirés selon la série
// (classes toutes différentes), 2 monstres chacun ; le partenaire accepté, 7 paires d'adversaires sont tirées d'avance.
import type { RentalMon } from './battleTent'
import { HIGH_TIER_FROM, LVL_50, STAGES, scaledTrainerId, type FrontierData } from './frontier'

export const MODE_MULTI = 2 // FRONTIER_MODE_MULTIS
export const MULTI_PARTY = 2 // monstres de chaque dresseur
export const PARTNER_CANDIDATES = 6
export const TOWER_LOAD_PARTNERS = 10 // CallBattleTowerFunc : tower_loadpartners
export const TOWER_PARTNER_MSG = 11 // tower_dopartnermsg (VAR_0x8005 : message, VAR_LAST_TALKED : candidat)
export const TOWER_PARTNER_GFX = 14 // tower_setpartnergfx
export const PARTNER_MSG = { INTRO: 0, MON1: 1, MON2: 2, ACCEPT: 3, REJECT: 4 }
export const FIRST_CANDIDATE_ID = 2 // numéro d'objet du 1er candidat dans la salle des partenaires

export interface MultiPartner {
  trainer: number // indice dans la table des dresseurs
  mons: RentalMon[]
}
export interface MultiState {
  cands: MultiPartner[]
  partner?: MultiPartner
  foeB?: number // second adversaire du combat en cours (le premier est tent.opponent)
}

type Data = Pick<FrontierData, 'mons' | 'trainers' | 'ranges' | 'hardRanges'>
const rental = (id: number, rng: () => number): RentalMon => ({ id, ability: rng() < 0.5 ? 0 : 1, female: rng() < 0.5 })

// `count` fiches de l'ensemble du dresseur, sans les espèces (ni les objets) déjà pris.
function draw(d: Data, trainer: number, lvl: number, species: Set<number>, items: Set<number>, rng: () => number): RentalMon[] {
  const set = d.trainers[trainer]?.mons ?? []
  const out: RentalMon[] = []
  for (let guard = 0; out.length < MULTI_PARTY && set.length > 0 && guard < 10000; guard++) {
    const id = set[Math.floor(rng() * set.length)]
    const m = d.mons[id]
    if (!m || (lvl === LVL_50 && id > HIGH_TIER_FROM) || species.has(m.species) || (m.item !== 0 && items.has(m.item))) continue
    species.add(m.species)
    items.add(m.item)
    out.push(rental(id, rng))
  }
  return out
}

// LoadMultiPartnerCandidatesData : `own` = espèces des 2 monstres du joueur, jamais proposées.
export function loadCandidates(d: Data, lvl: number, streak: number, own: number[], rng: () => number): MultiPartner[] {
  const out: MultiPartner[] = []
  const species = new Set(own)
  for (let guard = 0; out.length < PARTNER_CANDIDATES && guard < 10000; guard++) {
    const trainer = scaledTrainerId(d, Math.floor(streak / STAGES), 0, rng)
    if (out.some((c) => c.trainer === trainer || d.trainers[c.trainer].cls === d.trainers[trainer].cls)) continue
    // comme le jeu : le 2e monstre n'a pas le même objet que le précédent
    out.push({ trainer, mons: draw(d, trainer, lvl, species, new Set(), rng) })
  }
  return out
}

// Les 14 adversaires du défi (2 par combat), tirés quand le partenaire accepte : tous différents, jamais le partenaire.
export function multiOpponents(d: Data, partner: number, streak: number, rng: () => number): number[] {
  const out: number[] = []
  for (let guard = 0; out.length < STAGES * 2 && guard < 100000; guard++) {
    const id = scaledTrainerId(d, Math.floor(streak / STAGES), Math.floor(out.length / 2), rng)
    if (id !== partner && !out.includes(id)) out.push(id)
  }
  return out
}

// FillTrainerParty(A, 0, 2) puis (B, 3, 2) : ni espèce ni objet en double sur les 4.
export function multiFoes(d: Data, a: number, b: number, lvl: number, rng: () => number): RentalMon[] {
  const species = new Set<number>()
  const items = new Set<number>()
  return [...draw(d, a, lvl, species, items, rng), ...draw(d, b, lvl, species, items, rng)]
}
