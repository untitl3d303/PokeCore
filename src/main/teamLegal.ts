// Anti-triche PvP : une équipe reçue d'un autre joueur doit pouvoir exister dans une partie normale.
// Vérifié par l'hôte (l'autorité) avant le combat : stats possibles, talent, nature, objet, attaques apprenables.
import { isMegaKey } from '@shared/mega'
import { showdownItem } from '@shared/heldItems'
import { Dex, toID } from '@pkmn/dex'
import type { StoredMon } from '@shared/mon'
import { GEN, gameDex, homeGen, LAST_GEN, modernLastGen, modernRules, regionDex } from './gameData'

const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const
const EV_TOTAL = 510

export interface TeamProblem {
  mon: string // surnom ou espèce
  why: string // raison courte (français simple : affichée telle quelle)
}

// Espèces et attaques récentes : seulement si la partie de l'hôte a les générations 4 ou 5.
const maxGen = (): number => (modernRules() ? modernLastGen() : homeGen())

// Options de vérification : génération des règles (défaut : celle de la partie) ; talents cachés permis (éditeur de l'Arène).
export interface LegalOpts {
  gen?: number
  hidden?: boolean
}
type GameDex = typeof gameDex
const dexOf = (gen: number | undefined): GameDex => (gen === undefined ? regionDex : Dex.forGen(Math.min(LAST_GEN, Math.max(GEN, gen))))
// Données hors jeux officiels (CAP, Let's Go...) : jamais acceptées.
const OFF_GAME = new Set(['CAP', 'LGPE', 'Custom', 'Pokestar', 'Gigantamax'])

// Toutes les attaques que l'espèce ou ses pré-évolutions peuvent connaître (niveau, CT, tuteur, oeuf, événement).
// Une source de learnset (« 3L5 », « 3M », « 2E »...) compte si elle vient d'une génération <= gen.
export async function learnable(speciesName: string, gen: number): Promise<Set<string> | 'any'> {
  const fromOldGen = (src: string): boolean => Number(src[0]) <= gen
  const out = new Set<string>()
  // 6e et 7e : lues dans les données de leur génération, quelle que soit la partie
  const dex = gen >= 6 ? (Dex.forGen(Math.min(LAST_GEN, gen)) as unknown as GameDex) : gameDex
  let sp = dex.species.get(speciesName)
  for (let guard = 0; sp.exists && guard < 4; guard++) {
    if (sp.id === 'smeargle') return 'any' // Gribouille copie n'importe quelle attaque
    let data = await dex.learnsets.get(sp.id)
    if (!data.learnset && sp.baseSpecies !== sp.name) data = await dex.learnsets.get(toID(sp.baseSpecies))
    for (const [move, sources] of Object.entries(data.learnset ?? {})) if (sources.some(fromOldGen)) out.add(move)
    if (!sp.prevo) break
    sp = dex.species.get(sp.prevo)
  }
  return out
}

// Objet tenu : jeton ROM « item:N » (numéro d'objet gen 3) ou nom connu du simulateur.
const validItem = (key: string, dex: GameDex, gen: number): boolean => {
  if (isMegaKey(key)) return gen >= 6 && !!showdownItem(key)
  const rom = /^item:(\d{1,3})$/.exec(key)
  if (rom) return Number(rom[1]) >= 1 && Number(rom[1]) <= 376
  const it = dex.items.get(key)
  return it.exists && it.gen <= gen && !OFF_GAME.has(it.isNonstandard ?? '')
}

export async function monProblems(m: StoredMon, opts: LegalOpts = {}): Promise<string[]> {
  const why: string[] = []
  const dex = dexOf(opts.gen)
  const gen = opts.gen ?? maxGen()
  const sp = dex.species.get(m.species)
  if (!sp.exists || sp.gen > gen || OFF_GAME.has(sp.isNonstandard ?? '')) return ['espèce inconnue']
  if (!Number.isInteger(m.level) || m.level < 1 || m.level > 100) why.push(`niveau ${m.level}`)
  if (STAT_KEYS.some((k) => !Number.isInteger(m.ivs[k]) || m.ivs[k] < 0 || m.ivs[k] > 31)) why.push('IV impossibles')
  if (STAT_KEYS.some((k) => !Number.isInteger(m.evs[k]) || m.evs[k] < 0 || m.evs[k] > 255)) why.push('EV impossibles')
  else if (STAT_KEYS.reduce((t, k) => t + m.evs[k], 0) > EV_TOTAL) why.push(`EV > ${EV_TOTAL}`)
  if (!dex.natures.get(m.nature).exists) why.push('nature inconnue')
  const abilities = [sp.abilities[0], sp.abilities[1], opts.hidden && gen >= 5 ? sp.abilities.H : undefined].filter(Boolean).map((a) => toID(a))
  if (!abilities.includes(toID(m.ability))) why.push(`talent ${m.ability}`)
  if (m.heldItem && !validItem(m.heldItem, dex, gen)) why.push(`objet ${m.heldItem}`)
  const ids = m.moves.map((mv) => toID(mv))
  if (new Set(ids).size !== ids.length) why.push('attaque en double')
  const can = await learnable(m.species, gen)
  for (const mv of m.moves) {
    const move = dex.moves.get(mv)
    if (!move.exists || move.gen > gen || OFF_GAME.has(move.isNonstandard ?? '')) why.push(`attaque ${mv}`)
    else if (can !== 'any' && !can.has(move.id)) why.push(`attaque ${move.name}`)
  }
  return why
}

// Problèmes de toute l'équipe (vide = équipe honnête).
export async function teamProblems(team: StoredMon[], opts?: LegalOpts): Promise<TeamProblem[]> {
  const out: TeamProblem[] = []
  for (const m of team) {
    const why = await monProblems(m, opts)
    if (why.length > 0) out.push({ mon: m.nickname || m.species, why: why.join(', ') })
  }
  return out
}
