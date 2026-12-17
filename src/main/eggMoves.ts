import { pushMove } from '@shared/daycare'
import { learnsBy, levelUpMoves } from './gameData'

// Attaques d'un oeuf (BuildEggMoveset de la 3e génération), dans l'ordre du jeu :
// 1. celles du niveau 5 de l'espèce ; 2. les attaques « oeuf » que le père connaît ;
// 3. les CT/CS que le père connaît et que l'enfant peut apprendre ; 4. les attaques que le père et la mère connaissent
//    tous les deux et que l'espèce apprend par niveau. Avec 4 attaques déjà connues, la plus ancienne est oubliée.
// Ce que l'espèce peut apprendre vient de Showdown (comme le reste du projet) : 3E = oeuf, 3M = CT/CS, 3L = niveau.
export async function buildEggMoves(id: string, father: string[], mother: string[]): Promise<string[]> {
  let moves = await levelUpMoves(id, 5)
  for (const mv of father) if (await learnsBy(id, mv, 'E')) moves = pushMove(moves, mv)
  for (const mv of father) if (await learnsBy(id, mv, 'M')) moves = pushMove(moves, mv)
  for (const mv of father) if (mother.includes(mv) && (await learnsBy(id, mv, 'L'))) moves = pushMove(moves, mv)
  return moves
}
