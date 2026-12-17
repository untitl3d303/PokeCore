import { Dex } from '@pkmn/dex'

// Génération des règles : tout (attaques, stats, types, learnsets, simulateur) vient de monstre Showdown
// à cette génération. Pour passer à une génération supérieure, on change seulement cette valeur.
export const GEN = 3
export const gameDex = Dex.forGen(GEN)
export const battleFormat = `gen${GEN}customgame`
export const doublesFormat = `gen${GEN}doublescustomgame` // combats doubles (dresseurs « double » de la ROM)

export const LAST_GEN = 5 // dernières espèces et attaques connues (celles de la ROM DS) ; les règles de combat restent celles de GEN

// Générations cochées dans le Random de la partie active (null = partie sans Random). Branché par saveStore.
let playGens: () => number[] | null = () => null
export function setPlayGens(f: () => number[] | null): void {
  playGens = f
}

// Génération 4 ou 5 cochée : toutes les espèces apprennent leurs attaques de la 5e génération.
export function modernRules(): boolean {
  return (playGens() ?? []).some((g) => g > GEN)
}

// Une évolution existe si sa génération est cochée. Une espèce garde toujours celles de sa génération ou d'avant.
export function evolutionAllowed(from: { gen: number }, to: { gen: number }): boolean {
  if (to.gen > LAST_GEN) return false
  const gens = playGens()
  return to.gen <= from.gen || (gens ? gens.includes(to.gen) : to.gen <= GEN)
}

// Codes de Showdown qui comptent pour cette espèce : L = niveau, M = CT/CS, E = oeuf, T = maître des capacités.
function sourcePrefixes(species: string, kind: 'L' | 'M' | 'E' | 'T'): string[] {
  if (!modernRules() && gameDex.species.get(species).gen <= GEN) return [`${GEN}${kind}`]
  return kind === 'L' ? [`${LAST_GEN}L`] : [`3${kind}`, `4${kind}`, `5${kind}`]
}

export async function learnsBy(species: string, moveId: string, kind: 'L' | 'M' | 'E' | 'T'): Promise<boolean> {
  const prefixes = sourcePrefixes(species, kind)
  const data = await gameDex.learnsets.get(species)
  return (data.learnset?.[moveId] ?? []).some((s) => prefixes.some((p) => s.startsWith(p)))
}

// Attaques apprises par montée de niveau, avec tous leurs niveaux (ordre de Showdown).
export async function levelMoves(species: string): Promise<{ move: string; levels: number[] }[]> {
  const [prefix] = sourcePrefixes(species, 'L')
  const data = await gameDex.learnsets.get(species)
  const out: { move: string; levels: number[] }[] = []
  for (const [move, sources] of Object.entries(data.learnset ?? {})) {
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
  learned.sort((a, b) => a.level - b.level)
  return learned.slice(-4).map((x) => x.move)
}

// Attaques qu'un monstre apprend exactement à ce niveau (montée de niveau).
export async function movesLearnedAt(species: string, level: number): Promise<string[]> {
  return (await levelMoves(species)).filter((m) => m.levels.includes(level)).map((m) => m.move)
}

// Attaques qu'un monstre de ce niveau peut connaître légalement : par niveau (jusqu'au sien), CT/CS et maîtres des capacités.
export async function legalMoves(species: string, level: number): Promise<string[]> {
  const out = new Set((await levelMoves(species)).filter((m) => m.levels.some((l) => l <= level)).map((m) => m.move))
  const prefixes = [...sourcePrefixes(species, 'M'), ...sourcePrefixes(species, 'T')]
  const data = await gameDex.learnsets.get(species)
  for (const [move, sources] of Object.entries(data.learnset ?? {})) if (sources.some((s) => prefixes.some((p) => s.startsWith(p)))) out.add(move)
  return [...out].filter((m) => gameDex.moves.get(m).exists)
}
