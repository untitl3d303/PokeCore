import { Dex } from '@pkmn/dex'

// Génération des règles : tout (attaques, stats, types, learnsets, simulateur) vient de monstre Showdown
// à cette génération. Pour passer à une génération supérieure, on change seulement cette valeur.
export const GEN = 3
export const gameDex = Dex.forGen(GEN)
export const battleFormat = `gen${GEN}customgame`
export const doublesFormat = `gen${GEN}doublescustomgame` // combats doubles (dresseurs « double » de la ROM)

// Les (au plus 4) dernières attaques apprises par niveau jusqu'au niveau donné, dans l'ordre d'apprentissage.
export async function levelUpMoves(species: string, level: number): Promise<string[]> {
  const data = await gameDex.learnsets.get(species)
  const prefix = `${GEN}L`
  const learned: { level: number; move: string }[] = []
  for (const [move, sources] of Object.entries(data.learnset ?? {})) {
    const levels = sources
      .filter((s) => s.startsWith(prefix))
      .map((s) => Number(s.slice(prefix.length)))
      .filter((l) => Number.isFinite(l) && l <= level)
    if (levels.length > 0) learned.push({ level: Math.min(...levels), move })
  }
  learned.sort((a, b) => a.level - b.level)
  return learned.slice(-4).map((x) => x.move)
}

// Attaques qu'un monstre apprend exactement à ce niveau (montée de niveau).
export async function movesLearnedAt(species: string, level: number): Promise<string[]> {
  const data = await gameDex.learnsets.get(species)
  const prefix = `${GEN}L`
  const out: string[] = []
  for (const [move, sources] of Object.entries(data.learnset ?? {})) {
    if (sources.some((s) => s === `${prefix}${level}`)) out.push(move)
  }
  return out
}
