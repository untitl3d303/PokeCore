import { Dex } from '@pkmn/dex'
import { Dex as SimDex } from '@pkmn/sim'
import { GEN_ENDS } from '@shared/randomizer/options'
import { isSinnoh, isUnys } from './sinnohPlay'

// Génération des régions GBA. Les règles (attaques, objets, simulateur) viennent de Showdown à la génération de la
// région jouée : 3e à Kanto et Hoenn, 4e à Sinnoh et Johto (regionGen), ou la 7e partout avec la règle de partie
// « Ultra-Soleil » (rulesGen). La région change sans relancer l'appli : gameDex relit donc la génération à chaque
// accès, ne rien garder de lui d'une partie à l'autre si cela en dépend. regionDex : ce qui n'est pas du combat
// (tirages du Random, évolutions, oeufs) ne suit que le jeu joué.
export const GEN = 3
export const gbaDex = Dex.forGen(GEN) // toujours la 3e : duels entre joueurs, IA des ROM GBA
export const battleFormat = `gen${GEN}customgame` // duels entre joueurs
export const ULTRA_GEN = 7
export const regionGen = (): 3 | 4 | 5 => (isUnys() ? 5 : isSinnoh() ? 4 : GEN)
// La partie active a choisi Ultra-Soleil (et la ROM est là). Branché par saveStore.
let ultraRules: () => boolean = () => false
export function setUltraRules(f: () => boolean): void {
  ultraRules = f
}
let held = false // lieu aux règles fixes, combat triple ou rotatif : règles du jeu
export function holdGameRules(on: boolean): void {
  held = on
}
export const rulesGen = (): 3 | 4 | 5 | 7 => (!held && ultraRules() ? ULTRA_GEN : regionGen())
export const gameDex: typeof gbaDex = new Proxy(gbaDex, { get: (_, key) => Reflect.get(Dex.forGen(rulesGen()), key) })
export const regionDex: typeof gbaDex = new Proxy(gbaDex, { get: (_, key) => Reflect.get(Dex.forGen(regionGen()), key) })
// Type Fée (6e génération) : le simulateur l'a déjà en règles de 3e à 5e, sauf la résistance de l'Acier. Posée seulement
// quand la 6 ou la 7 est cochée, retirée sinon.
export function applyFairyChart(): void {
  const on = modernGens(6)
  for (const dex of [Dex, SimDex])
    for (const g of [3, 4, 5] as const) (dex.forGen(g).types.get('steel').damageTaken as Record<string, number>).Fairy = on ? 2 : 0
}
/** Format du simulateur pour un combat contre la partie (sauvage ou dresseur). */
export const regionFormat = (doubles: boolean): string => (applyFairyChart(), `gen${rulesGen()}${doubles ? 'doubles' : ''}customgame${rulesGen() >= 5 ? '@@@!Team Preview' : ''}`) // 5e et plus : pas d'aperçu d'équipe avant le combat

/** dernière génération d'espèces connues (5, ou 7 avec Ultra-Soleil) */
export const LAST_GEN = GEN_ENDS.length
const MOVES_GEN = 5 // attaques par niveau des générations 4 et 5 cochées : celles de Blanc 2
// celles des générations 6 et 7 : Ultra-Soleil
const movesGen = (species: string): number => (rulesGen() === ULTRA_GEN || gameDex.species.get(species).gen > MOVES_GEN ? ULTRA_GEN : MOVES_GEN)

// Générations cochées dans le Random de la partie active (null = partie sans Random). Branché par saveStore.
let playGens: () => number[] | null = () => null
export function setPlayGens(f: () => number[] | null): void {
  playGens = f
}

// Génération 4 ou 5 cochée : toutes les espèces apprennent leurs attaques de la 5e génération.
export function modernRules(): boolean {
  return (playGens() ?? []).some((g) => g > GEN)
}

const modernGens = (from: number): boolean => (playGens() ?? []).some((g) => g >= from)

/** dernière génération d'espèces permise quand les règles modernes s'appliquent : 5, ou la plus haute cochée */
export const modernLastGen = (): number => Math.max(MOVES_GEN, ...(playGens() ?? []))

/** Cette génération est cochée dans le Random de la partie. */
export const playsGen = (gen: number): boolean => (playGens() ?? []).includes(gen)

export type Learnset = Record<string, string[]>
// Apprentissages de la région jouée lus dans sa ROM (Sinnoh, source/sinnohLearn.ts) ; null = ceux du simulateur.
let unysLearnsets: (species: string) => Promise<Learnset | null> = async () => null // Unys (main/unysLearn)
export function setUnysLearnsets(f: (species: string) => Promise<Learnset | null>): void {
  unysLearnsets = f
}
let nativeLearnsets: (species: string) => Promise<Learnset | null> = async () => null
export function setNativeLearnsets(f: (species: string) => Promise<Learnset | null>): void {
  nativeLearnsets = f
}

/** Dernière génération présente dans la région jouée, sans Random : Sinnoh a la 4e. */
export const homeGen = (): number => regionGen()

// Une évolution existe si sa génération est cochée. Une espèce garde toujours celles de sa génération ou d'avant.
export function evolutionAllowed(from: { gen: number }, to: { gen: number }): boolean {
  if (to.gen > LAST_GEN) return false
  const gens = playGens()
  return to.gen <= from.gen || (gens ? gens.includes(to.gen) : to.gen <= homeGen())
}

// Codes de Showdown qui comptent pour cette espèce : L = niveau, M = CT/CS, E = oeuf, T = maître des capacités.
function sourcePrefixes(species: string, kind: 'L' | 'M' | 'E' | 'T'): string[] {
  const gen = gameDex.species.get(species).gen
  // Ultra-Soleil : ses attaques par niveau ; CT, oeufs et maîtres du jeu joué restent permis
  if (rulesGen() === ULTRA_GEN) return kind === 'L' ? ['7L'] : [...new Set([`${regionGen()}${kind}`, `6${kind}`, `7${kind}`])]
  if (gen > MOVES_GEN) return kind === 'L' ? ['7L'] : [`6${kind}`, `7${kind}`]
  if (isUnys()) return [`${MOVES_GEN}${kind}`]
  if (!modernRules() && gen <= GEN) return [`${GEN}${kind}`]
  return kind === 'L' ? [`${MOVES_GEN}L`] : [`3${kind}`, `4${kind}`, `5${kind}`]
}

// Apprentissages de l'espèce et codes qui comptent pour chacun des genres demandés.
async function learnsetOf(species: string, kinds: ('L' | 'M' | 'E' | 'T')[]): Promise<{ learnset: Learnset; prefixes: string[] }> {
  const native = (await unysLearnsets(species)) ?? (await nativeLearnsets(species))
  if (native && movesGen(species) === MOVES_GEN) return { learnset: native, prefixes: kinds.map((k) => `${regionGen()}${k}`) }
  const data = await gameDex.learnsets.get(species)
  return { learnset: (data.learnset ?? {}) as Learnset, prefixes: kinds.flatMap((k) => sourcePrefixes(species, k)) }
}

export async function learnsBy(species: string, moveId: string, kind: 'L' | 'M' | 'E' | 'T'): Promise<boolean> {
  const { learnset, prefixes } = await learnsetOf(species, [kind])
  return (learnset[moveId] ?? []).some((s) => prefixes.some((p) => s.startsWith(p)))
}

// Attaques apprises par montée de niveau, avec tous leurs niveaux (ordre de Showdown).
export async function levelMoves(species: string): Promise<{ move: string; levels: number[] }[]> {
  const { learnset, prefixes: [prefix] } = await learnsetOf(species, ['L'])
  const out: { move: string; levels: number[] }[] = []
  for (const [move, sources] of Object.entries(learnset)) {
    const levels = sources
      .filter((s) => s.startsWith(prefix))
      .map((s) => Number(s.slice(prefix.length)))
      .filter((l) => Number.isFinite(l))
    if (levels.length > 0) out.push({ move, levels })
  }
  return out
}

// Les (au plus 4) dernières attaques apprises par niveau jusqu'au niveau donné, dans l'ordre d'apprentissage.
export async function levelUpMoves(species: string, level: number): Promise<string[]> {
  const learned: { level: number; move: string }[] = []
  for (const { move, levels } of await levelMoves(species)) {
    const known = levels.filter((l) => l <= level)
    if (known.length > 0) learned.push({ level: Math.min(...known), move })
  }
  learned.sort((a, b) => a.level - b.level) // à niveau égal : l'ordre de la table
  return learned.slice(-4).map((x) => x.move)
}

// Attaques qu'un monstre apprend exactement à ce niveau (montée de niveau).
export async function movesLearnedAt(species: string, level: number): Promise<string[]> {
  return (await levelMoves(species)).filter((m) => m.levels.includes(level)).map((m) => m.move)
}

// Attaques qu'un monstre de ce niveau peut connaître légalement : par niveau (jusqu'au sien), CT/CS et maîtres des capacités.
export async function legalMoves(species: string, level: number): Promise<string[]> {
  const out = new Set((await levelMoves(species)).filter((m) => m.levels.some((l) => l <= level)).map((m) => m.move))
  const { learnset, prefixes } = await learnsetOf(species, ['M', 'T'])
  for (const [move, sources] of Object.entries(learnset)) if (sources.some((s) => prefixes.some((p) => s.startsWith(p)))) out.add(move)
  return [...out].filter((m) => gameDex.moves.get(m).exists)
}
