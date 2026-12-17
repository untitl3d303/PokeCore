// Anti-triche PvP : une équipe reçue d'un autre joueur doit pouvoir exister dans une partie normale.
// Vérifié par l'hôte (l'autorité) avant le combat : stats possibles, talent, nature, objet, attaques apprenables.
import { toID } from '@pkmn/dex'
import type { StoredMon } from '@shared/mon'
import { GEN, gameDex, LAST_GEN, modernRules } from './gameData'

const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const
const EV_TOTAL = 510

export interface TeamProblem {
  mon: string // surnom ou espèce
  why: string // raison courte (français simple : affichée telle quelle)
}

// Espèces et attaques récentes : seulement si la partie de l'hôte a les générations 4 ou 5.
const maxGen = (): number => (modernRules() ? LAST_GEN : GEN)

// Une source de learnset (« 3L5 », « 3M », « 2E »...) compte si elle vient d'une génération <= celle du jeu.
const fromOldGen = (src: string): boolean => Number(src[0]) <= maxGen()

// Toutes les attaques que l'espèce ou ses pré-évolutions peuvent connaître (niveau, CT, tuteur, oeuf, événement).
async function learnable(speciesName: string): Promise<Set<string> | 'any'> {
  const out = new Set<string>()
  let sp = gameDex.species.get(speciesName)
  for (let guard = 0; sp.exists && guard < 4; guard++) {
    if (sp.id === 'smeargle') return 'any' // Gribouille copie n'importe quelle attaque
    let data = await gameDex.learnsets.get(sp.id)
    if (!data.learnset && sp.baseSpecies !== sp.name) data = await gameDex.learnsets.get(toID(sp.baseSpecies))
    for (const [move, sources] of Object.entries(data.learnset ?? {})) if (sources.some(fromOldGen)) out.add(move)
    if (!sp.prevo) break
    sp = gameDex.species.get(sp.prevo)
  }
  return out
}

// Objet tenu : jeton ROM « item:N » (numéro d'objet gen 3) ou nom connu du simulateur.
const validItem = (key: string): boolean => {
  const rom = /^item:(\d{1,3})$/.exec(key)
  return rom ? Number(rom[1]) >= 1 && Number(rom[1]) <= 376 : gameDex.items.get(key).exists
}

export async function monProblems(m: StoredMon): Promise<string[]> {
  const why: string[] = []
  const sp = gameDex.species.get(m.species)
  if (!sp.exists || sp.gen > maxGen()) return ['espèce inconnue']
  if (!Number.isInteger(m.level) || m.level < 1 || m.level > 100) why.push(`niveau ${m.level}`)
  if (STAT_KEYS.some((k) => !Number.isInteger(m.ivs[k]) || m.ivs[k] < 0 || m.ivs[k] > 31)) why.push('IV impossibles')
  if (STAT_KEYS.some((k) => !Number.isInteger(m.evs[k]) || m.evs[k] < 0 || m.evs[k] > 255)) why.push('EV impossibles')
  else if (STAT_KEYS.reduce((t, k) => t + m.evs[k], 0) > EV_TOTAL) why.push(`EV > ${EV_TOTAL}`)
  if (!gameDex.natures.get(m.nature).exists) why.push('nature inconnue')
  const abilities = [sp.abilities[0], sp.abilities[1]].filter(Boolean).map((a) => toID(a))
  if (!abilities.includes(toID(m.ability))) why.push(`talent ${m.ability}`)
  if (m.heldItem && !validItem(m.heldItem)) why.push(`objet ${m.heldItem}`)
  const ids = m.moves.map((mv) => toID(mv))
  if (new Set(ids).size !== ids.length) why.push('attaque en double')
  const can = await learnable(m.species)
  for (const mv of m.moves) {
    const move = gameDex.moves.get(mv)
    if (!move.exists || move.gen > maxGen()) why.push(`attaque ${mv}`)
    else if (can !== 'any' && !can.has(move.id)) why.push(`attaque ${move.name}`)
  }
  return why
}

// Problèmes de toute l'équipe (vide = équipe honnête).
export async function teamProblems(team: StoredMon[]): Promise<TeamProblem[]> {
  const out: TeamProblem[] = []
  for (const m of team) {
    const why = await monProblems(m)
    if (why.length > 0) out.push({ mon: m.nickname || m.species, why: why.join(', ') })
  }
  return out
}
