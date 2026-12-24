// Petits services des Îles Sevii (Rouge Feu / Vert Feuille), logique pure : tuteur des attaques ultimes du Cap Falaise,
// demoiselle de la Résidence Superbe, poupées d'Olga. Numéros de la table gSpecials, vérifiés sur les 4 ROM (romSeviiSide.test).
export const CAPE_BRINK_MOVE = 419 // peut-on enseigner une attaque au 1er monstre ?
export const CAPE_BRINK_DONE = 420 // attaque apprise : drapeau posé, 1 = les trois sont données
export const RESORT_SAMPLE = 349 // monstre demandé et récompense
export const LORELEI_DOLLS = 441
export const DRAW_ICEFALL_CRACKS = 309 // Grotte de Glace : redessine la glace déjà fendue (hôte du renderer, shared/iceGym)

export const SEVII_SIDE_SPECIALS = [CAPE_BRINK_MOVE, CAPE_BRINK_DONE, RESORT_SAMPLE, LORELEI_DOLLS]

// Une entrée par starter : espèce finale, attaque, numéro de tuteur (VAR_0x8005) et drapeau « déjà donnée ».
export const ULTIMATE = [
  { species: 3, move: 338, tutor: 15, flag: 0x2de },
  { species: 6, move: 307, tutor: 16, flag: 0x2df },
  { species: 9, move: 308, tutor: 17, flag: 0x2e0 }
]
export const ultimateByTutor = (tutor: number): (typeof ULTIMATE)[number] | undefined => ULTIMATE.find((u) => u.tutor === tutor)

// Attaque enseignée : drapeau posé ; vrai quand les trois le sont.
export function ultimateDone(tutor: number, flags: Set<number>): boolean {
  const u = ultimateByTutor(tutor)
  if (u) flags.add(u.flag)
  return ULTIMATE.every((x) => flags.has(x.flag))
}

export const VAR_RESORT_STEPS = 0x4035
export const VAR_RESORT_MON = 0x4036
export const VAR_RESORT_REWARD = 0x403b
export const RESORT_PATIENCE = 250 // pas avant qu'elle se lasse
export const ITEM_LUXURY_BALL = 11

export function resortStep(vars: Record<number, number>): void {
  if (!vars[VAR_RESORT_MON]) return
  const n = (vars[VAR_RESORT_STEPS] ?? 0) + 1
  if (n >= RESORT_PATIENCE) {
    vars[VAR_RESORT_MON] = 0xffff
    vars[VAR_RESORT_STEPS] = 0
  } else vars[VAR_RESORT_STEPS] = n
}

// Tirage : un monstre parmi les demandables ; 30 % de chances d'une belle récompense, sinon une Luxe {#Ball}.
export function resortDraw(species: number[], rewards: number[], rand: () => number): { mon: number; reward: number } {
  const pick = <T>(list: T[]): T => list[Math.floor(rand() * list.length)]
  return { mon: pick(species) ?? 0, reward: rand() * 100 >= 30 || rewards.length === 0 ? ITEM_LUXURY_BALL : pick(rewards) }
}

// Ruines Tanoby : rien n'apparaît dans les 7 chambres tant que l'énigme des rochers du Canyon n'est pas résolue.
export const FLAG_TANOBY_OPEN = 0x849
export const TANOBY_KEY_MAP = { group: 2, index: 35 }
export const tanobyAsleep = (group: number, index: number, flags: number[]): boolean =>
  group === 2 && index >= 27 && index <= 33 && !flags.includes(FLAG_TANOBY_OPEN)

// Poupées d'Olga : une de plus tous les 25 sacres à la Ligue (drapeaux « cachée » à retirer).
export const LORELEI_DOLL_FLAG = 0xa5
export function loreleiDollFlags(hofClears: number): number[] {
  return Array.from({ length: Math.min(8, Math.floor(hofClears / 25)) }, (_, i) => LORELEI_DOLL_FLAG + i)
}
