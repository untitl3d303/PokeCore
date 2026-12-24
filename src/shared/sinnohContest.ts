// Concours de Sinnoh : types communs, inscription, choix des adversaires et des juges, épreuve visuelle.
// Catégories : 0 sang-froid, 1 beauté, 2 grâce, 3 intelligence, 4 robustesse. Rangs : 0 à 3.
// Hasard toujours reçu en paramètre : un entier de 0 à 65535.
export type Rng = () => number
export type ContestType = 0 | 1 | 2 | 3 | 4
export type ContestRank = 0 | 1 | 2 | 3

export interface ContestLooks { cool: number; beauty: number; cute: number; smart: number; tough: number; sheen: number }

export interface Placed { id: number; x: number; y: number; priority: number }

export interface ContestOpponent {
  species: number // numéro national
  nickname: number // rangs dans la banque des noms d'adversaires
  trainer: number
  gfx: number // apparence du dresseur sur la carte
  moves: number[] // numéros DS
  cond: ContestLooks
  rank: number
  types: boolean[] // une case par catégorie
  only: 'visual-dance-acting' | 'practice' | null // réservé aux épreuves seules ou à l'entraînement
  story: number // 0 toujours, 1 avant la fin seulement, 2 après, 3 après et l'un d'eux forcément
  gender: number
  skill: number // 0 à 3
  fame: number
  outfits: number[] // habillage à porter, un rang par thème
}

export interface ContestJudge { name: number; flags: number[]; rank: number } // flags : 0 jamais, 1 habituel, 2 ou plus : juge spécial

export interface ContestEntrant { egg?: boolean; fainted?: boolean; ribbons?: number[]; moves?: number }

/** null = peut s'inscrire ; il faut le ruban du rang précédent dans la même catégorie, et deux attaques. */
export function entryRefusal(m: ContestEntrant, type: ContestType, rank: ContestRank): 'egg' | 'fainted' | 'moves' | 'rank' | null {
  if (m.egg) return 'egg'
  if (m.fainted) return 'fainted'
  if (m.moves !== undefined && m.moves < 2) return 'moves'
  return (m.ribbons?.[type] ?? 0) < rank ? 'rank' : null
}

const draw = <T>(list: T[], rng: Rng): T => list.splice(rng() % list.length, 1)[0]

/** Les trois adversaires d'un concours officiel (rangs dans la liste de la ROM). `postgame` = Ligue vaincue et Dex national. */
export function pickOpponents(all: ContestOpponent[], type: ContestType, rank: ContestRank, postgame: boolean, rng: Rng, only: ContestOpponent['only'] = null): number[] {
  const pool: number[] = []
  all.forEach((o, i) => {
    if (o.rank !== rank || !o.types[type] || o.only !== only) return
    if (postgame ? o.story === 1 : o.story >= 2) return
    pool.push(i)
  })
  const forced = pool.filter((i) => all[i].story === 3)
  const special = forced.length ? forced[rng() % forced.length] : null
  const rest = pool.filter((i) => all[i].story !== 3)
  const out: number[] = []
  while (out.length < 3 && rest.length) out.push(draw(rest, rng))
  if (special !== null) out[rng() % out.length] = special
  return out
}

/** Trois juges : deux habituels aux bouts, le juge spécial au milieu (rangs dans la liste de la ROM). */
export function pickJudges(all: ContestJudge[], type: ContestType, rank: ContestRank, rng: Rng): [number, number, number] {
  const usual: number[] = []
  const special: number[] = []
  all.forEach((j, i) => {
    if (j.rank !== rank || !j.flags[type]) return
    ;(j.flags[type] > 1 ? special : usual).push(i)
  })
  return [usual[0], special[rng() % special.length], usual[1]]
}

// Thèmes de l'habillage (0 à 11) ouverts à chaque rang.
const THEMES = [[2, 3, 4], [2, 3, 4, 0, 1, 5], [2, 3, 4, 0, 1, 5, 6, 7, 8], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]]
export const pickTheme = (rank: ContestRank, rng: Rng): number => THEMES[rank][rng() % THEMES[rank].length]

// ---- Épreuve visuelle ----
// Foulards (numéros d'objets DS : rouge, bleu, rose, vert, jaune) : +10 % dans leur catégorie, +5 % dans les voisines.
const SCARF: Record<number, number[]> = { 260: [110, 105, 100, 100, 105], 261: [105, 110, 105, 100, 100], 262: [100, 105, 110, 105, 100], 263: [100, 100, 105, 110, 105], 264: [105, 100, 100, 105, 110] }
const KEYS = ['cool', 'beauty', 'cute', 'smart', 'tough'] as const

/** Note des qualités : la principale, plus la moitié des deux voisines et du lustre, fois le foulard. */
export function conditionScore(c: ContestLooks, type: ContestType, heldDsItem = 0): number {
  const side = c[KEYS[(type + 4) % 5]] + c[KEYS[(type + 1) % 5]] + c.sheen
  return Math.floor(((c[KEYS[type]] + Math.floor(side / 2)) * (SCARF[heldDsItem]?.[type] ?? 100)) / 100)
}

/** Note de l'habillage : somme des valeurs des accessoires posés (20 au plus) pour le thème. */
export const dressScore = (placed: { id: number }[], themeValues: ArrayLike<number>): number =>
  placed.slice(0, 20).reduce((s, p) => s + (themeValues[p.id] ?? 0), 0)

const LOOK_STEPS = [[10, 20, 30, 40, 50, 60, 70, 80], [90, 110, 130, 150, 170, 190, 210, 230], [170, 200, 230, 260, 290, 320, 350, 380], [320, 360, 400, 440, 480, 520, 560, 600]]
const DRESS_STEPS = [[3, 5, 8], [5, 10, 15], [7, 15, 23], [10, 20, 30]]

/** Étoiles des qualités : 0 à 8. */
export const lookStars = (score: number, rank: ContestRank): number => LOOK_STEPS[rank].filter((s) => score >= s).length
/** Étoiles de l'habillage : 0 sans rien, sinon 1 à 4. */
export const dressStars = (score: number, rank: ContestRank): number => (score ? 1 + DRESS_STEPS[rank].filter((s) => score > s).length : 0)
/** Note brute de l'épreuve visuelle. */
export const visualScore = (looks: number, dress: number, rank: ContestRank): number => lookStars(looks, rank) + dressStars(dress, rank)
