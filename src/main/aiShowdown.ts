import type { AiData, AiMoveData } from '@shared/battleAiData'
import { gameDex, rulesGen, ULTRA_GEN } from './gameData'

// L'IA de la ROM garde ses scripts et ses numéros d'effet, mais la puissance, le type, la précision, les PP,
// la priorité des attaques et la table des types viennent de monstre Showdown (mêmes règles que le combat).

// Numéros de type du jeu (9 = « ??? », type de Malédiction en 3e génération).
export const TYPE_ID: Record<string, number> = {
  Normal: 0, Fighting: 1, Flying: 2, Poison: 3, Ground: 4, Rock: 5, Bug: 6, Ghost: 7, Steel: 8, '???': 9, Fire: 10, Water: 11, Grass: 12, Electric: 13, Psychic: 14, Ice: 15, Dragon: 16, Dark: 17
}

/** La Fée n'a de numéro qu'avec les règles d'Ultra-Soleil (18, hors de la table du jeu). */
export const typeId = (name: string): number | undefined => (name === 'Fairy' && rulesGen() === ULTRA_GEN ? 18 : TYPE_ID[name])

function showdownMove(rom: AiMoveData, num: number, byNum: Map<number, ReturnType<typeof gameDex.moves.get>>): AiMoveData {
  const m = byNum.get(num)
  if (!m || num === 0) return rom
  // puissance variable (Frappe Atlas, Retour, Relâche...) : Showdown met 0 ; on garde la valeur repère du jeu (1, ou 100 pour Relâche)
  const power = m.category === 'Status' ? 0 : m.basePower || rom.power || 1
  return {
    ...rom,
    power,
    type: typeId(m.type) ?? rom.type,
    // « ne rate jamais » (true chez Showdown) : le jeu écrit 0 (Météores) ou 100 (attaques sur soi) ; on garde son écriture
    accuracy: m.accuracy === true ? (rom.accuracy === 100 ? 100 : 0) : m.accuracy,
    pp: m.pp,
    priority: m.priority
  }
}

// Table des types de Showdown au format du jeu : [attaquant, défenseur, x10] pour chaque paire non neutre ;
// Normal/Combat contre Spectre à part (annulés par Clairvoyance).
function showdownTypes(): { types: number[][]; typesIgnoreGhost: number[][] } {
  const types: number[][] = []
  const typesIgnoreGhost: number[][] = []
  const mult = [10, 20, 5, 0] // damageTaken : 0 neutre, 1 super efficace, 2 pas très efficace, 3 immunisé
  for (const def of gameDex.types.all()) {
    const d = typeId(def.name)
    if (d === undefined || d === 9) continue
    for (const [atkName, code] of Object.entries(def.damageTaken)) {
      const a = typeId(atkName)
      if (a === undefined || a === 9 || code === 0) continue
      const row = [a, d, mult[code] ?? 10]
      if (d === TYPE_ID.Ghost && (a === TYPE_ID.Normal || a === TYPE_ID.Fighting)) typesIgnoreGhost.push(row)
      else types.push(row)
    }
  }
  return { types, typesIgnoreGhost }
}

export function withShowdownData(data: AiData): AiData {
  const byNum = new Map(gameDex.moves.all().map((m) => [m.num, m]))
  return { ...data, moves: data.moves.map((m, n) => showdownMove(m, n, byNum)), ...showdownTypes() }
}
