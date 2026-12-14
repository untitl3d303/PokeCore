// Cherche VS (Rouge Feu / Vert Feuille) : la revanche du jeu d'origine.
// Table des revanches de la ROM (gbaVsSeeker.ts) : par ligne, 6 numéros de dresseur (0 = fin, 0xFFFF = sauté).
// Colonne 0 = le dresseur de la carte, colonnes suivantes = ses équipes de revanche, débloquées par l'histoire.
// Numéros vérifiés dans le code de la ROM FR (FieldUseFunc_VsSeeker, TryGetRematchTrainerIdGivenGameState, Task_VsSeeker).

export const VS_SEEKER_ITEM = 362
export const VS_CHARGE_STEPS = 100 // pas pour recharger la batterie (Sac), puis pour que les dresseurs se lassent d'attendre
export const VS_SE_BEEP = 94 // SE_CONTEST_MONS_TURN : deux bips pendant l'utilisation
export const VS_SE_FOUND = 21 // SE_PIN : au moins un dresseur veut sa revanche
const SKIP = 0xffff

// Drapeau à avoir pour la colonne n (1 : Cherche VS reçu, 2 : Céladopole, 3 : Parmanie, 4 : jeu fini, 5 : lien Rubis/Saphir).
export const VS_GATES = [0, 0x292, 0x896, 0x897, 0x82c, 0x844]

// Carte où l'objet marche : bourg (1), ville (2) ou route (3), sauf groupe 1 cartes 0, 97, 109, 121 (forêts, Mont Braise).
export function vsSeekerAllowed(mapType: number, group: number, index: number): boolean {
  if (mapType !== 1 && mapType !== 2 && mapType !== 3) return false
  return !(group === 1 && [0, 97, 109, 121].includes(index))
}

// Case du dresseur visible à l'écran : 7 cases à gauche/droite, 5 en haut/bas.
export function vsInRange(px: number, py: number, x: number, y: number): boolean {
  return Math.abs(x - px) <= 7 && Math.abs(y - py) <= 5
}

const rowOf = (rows: number[][], base: number): number[] | undefined => rows.find((r) => r[0] === base)

// GetNextAvailableRematchTrainer : colonne de la prochaine équipe pas encore battue (0 = pas de revanche).
export function nextRematchCol(rows: number[][], base: number, fought: (id: number) => boolean): number {
  const row = rowOf(rows, base)
  if (!row) return 0
  for (let j = 1; j < 6; j++) {
    const t = row[j] ?? 0
    if (t === 0) return j - 1
    if (t === SKIP || fought(t)) continue
    return j
  }
  return 5
}

// GetRematchTrainerId : numéro du dresseur à affronter ; une colonne pas encore débloquée recule d'un cran (comme la ROM).
export function rematchTrainerId(rows: number[][], base: number, fought: (id: number) => boolean, flag: (f: number) => boolean): number {
  const row = rowOf(rows, base)
  let j = nextRematchCol(rows, base, fought)
  if (!row || !j) return 0
  if (j >= 1 && j <= 5 && !flag(VS_GATES[j])) {
    let k = j
    j = 0
    while (--k > 0)
      if (row[k] !== SKIP) {
        j = k
        break
      }
  }
  return row[j]
}

// Le dresseur figure dans la table, à n'importe quelle colonne (LookupVsSeekerOpponentInArray).
export function inRematchTable(rows: number[][], id: number): boolean {
  return rows.some((r) => {
    for (const t of r) {
      if (t === 0) return false
      if (t === id) return true
    }
    return false
  })
}

// ShouldTryRematchBattle (special 57) : la ligne du dresseur existe et (il attend sa revanche ou il a déjà été battu).
export function shouldTryRematch(rows: number[][], base: number, waiting: boolean, fought: (id: number) => boolean): boolean {
  return !!rowOf(rows, base) && (waiting || fought(base))
}

export interface SeekerTrainer {
  localId: number
  base: number // numéro du dresseur (drapeau de son trainerbattle)
}
export type SeekerReply = 'unfought' | 'no' | 'yes'

// GetVsSeekerResponseInArea : réponse de chaque dresseur visible ; 70 % veulent leur revanche
// (deux objets du même dresseur répondent pareil). rand() dans [0, 100).
export function seekerReplies(trainers: SeekerTrainer[], rows: number[][], fought: (id: number) => boolean, rand: () => number): Map<number, SeekerReply> {
  const out = new Map<number, SeekerReply>()
  const byBase = new Map<number, SeekerReply>()
  for (const t of trainers) {
    if (!fought(t.base)) {
      out.set(t.localId, 'unfought')
      continue
    }
    if (!nextRematchCol(rows, t.base, fought)) {
      out.set(t.localId, 'no')
      continue
    }
    const roll = rand()
    const prev = byBase.get(t.base)
    const reply: SeekerReply = prev ?? (roll < 30 ? 'no' : 'yes')
    byBase.set(t.base, reply)
    out.set(t.localId, reply)
  }
  return out
}

// CanUseVsSeeker / GetRematchableTrainerLocalId : quelqu'un de visible n'a pas été battu ou a une revanche possible.
export function anyoneToSeek(trainers: SeekerTrainer[], rows: number[][], fought: (id: number) => boolean): boolean {
  return trainers.some((t) => !fought(t.base) || nextRematchCol(rows, t.base, fought) > 0)
}

// Données lues dans la ROM (cache vs-seeker.json).
export interface VsSeekerData {
  rows: number[][]
  texts: { battery: string; none: string; notReady: string } // {STR1} = pas restants
}
