import { Dex } from '@pkmn/dex'
import { isSinnoh, isUnys } from './sinnohPlay'

// Génération des régions GBA. Les règles (attaques, objets, simulateur) viennent de Showdown à la génération de la
// région jouée : 3e à Kanto et Hoenn, 4e à Sinnoh et Johto (rulesGen). La région change sans relancer l'appli :
// gameDex relit donc la génération à chaque accès, ne rien garder de lui d'une partie à l'autre si cela en dépend.
export const GEN = 3
export const gbaDex = Dex.forGen(GEN) // toujours la 3e : duels entre joueurs, IA des ROM GBA
export const battleFormat = `gen${GEN}customgame` // duels entre joueurs
export const rulesGen = (): 3 | 4 | 5 => (isUnys() ? 5 : isSinnoh() ? 4 : GEN)
export const gameDex: typeof gbaDex = new Proxy(gbaDex, { get: (_, key) => Reflect.get(Dex.forGen(rulesGen()), key) })
/** Format du simulateur pour un combat contre la partie (sauvage ou dresseur). */
export const regionFormat = (doubles: boolean): string => `gen${rulesGen()}${doubles ? 'doubles' : ''}customgame${rulesGen() === 5 ? '@@@!Team Preview' : ''}` // 5e : pas d'aperçu d'équipe avant le combat

export const LAST_GEN = 5 // dernières espèces et attaques connues (celles de la ROM DS) ; les règles restent celles de rulesGen

// Générations cochées dans le Random de la partie active (null = partie sans Random). Branché par saveStore.
let playGens: () => number[] | null = () => null
export function setPlayGens(f: () => number[] | null): void {
  playGens = f
}

// Génération 4 ou 5 cochée : toutes les espèces apprennent leurs attaques de la 5e génération.
export function modernRules(): boolean {
  return (playGens() ?? []).some((g) => g > GEN)
}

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
export const homeGen = (): number => rulesGen()

// Une évolution existe si sa génération est cochée. Une espèce garde toujours celles de sa génération ou d'avant.
export function evolutionAllowed(from: { gen: number }, to: { gen: number }): boolean {
  if (to.gen > LAST_GEN) return false
  const gens = playGens()
  return to.gen <= from.gen || (gens ? gens.includes(to.gen) : to.gen <= homeGen())
}

// Codes de Showdown qui comptent pour cette espèce : L = niveau, M = CT/CS, E = oeuf, T = maître des capacités.
function sourcePrefixes(species: string, kind: 'L' | 'M' | 'E' | 'T'): string[] {
  if (isUnys()) return [`${LAST_GEN}${kind}`]
  if (!modernRules() && gameDex.species.get(species).gen <= GEN) return [`${GEN}${kind}`]
  return kind === 'L' ? [`${LAST_GEN}L`] : [`3${kind}`, `4${kind}`, `5${kind}`]
}

// Apprentissages de l'espèce et codes qui comptent pour chacun des genres demandés.
async function learnsetOf(species: string, kinds: ('L' | 'M' | 'E' | 'T')[]): Promise<{ learnset: Learnset; prefixes: string[] }> {
  const native = (await unysLearnsets(species)) ?? (await nativeLearnsets(species))
  if (native) return { learnset: native, prefixes: kinds.map((k) => `${rulesGen()}${k}`) }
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
