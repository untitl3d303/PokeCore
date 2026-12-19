// Revanches des dresseurs d'Émeraude et Match Call : règles du jeu (état gardé dans la sauvegarde, ScriptState.rematch).
// Données lues dans la ROM par src/main/gbaRematch.ts. Numéro de dresseur battu = drapeau 0x500 + numéro.

export interface RematchRow {
  ids: number[] // 2 à 5 équipes, de la 1re rencontre à la plus forte
  group: number
  num: number
}

export interface CallText {
  text: string
  vars: number[] // 0 = nom du dresseur, 1 = lieu, 2/3 = monstres, -1 = rien
}

export interface RematchData {
  rows: RematchRow[]
  names: Record<number, string> // nom de chaque dresseur par numéro
  calls: Record<number, CallText & { same?: CallText; diff?: CallText }> // par numéro du 1er dresseur
  leaders?: Record<number, string[]> // champions et Conseil : 4 textes (prépare, prépare après la Ligue, prêt, après la revanche), par 1er numéro
  lead?: Record<number, number> // espèce (n° national) du 1er monstre de chaque dresseur de départ : mot « monstre » des textes d'appel
}

// État gardé par joueur : revanche en attente par ligne de la table (numéro d'équipe à partir de 1, absent = aucune),
// pas comptés depuis la dernière revanche tirée, combats comptés pour les champions, heure de l'appel.
export interface RematchState {
  want: Record<number, number>
  steps: number
  wild: number
  trainers: number
  callMin?: number
  callSteps?: number
}

export const REGISTERED_FLAG_START = 0x15c // TRAINER_REGISTERED_FLAGS_START
export const HAS_MATCH_CALL_FLAG = 0x12f
export const TRAINER_FLAG = 0x500
export const SPECIAL_START = 64 // 1re ligne spéciale (Marc du Chemin Victoire) : avant = dresseurs ordinaires
export const ELITE_START = 73 // 1re ligne du Conseil des 4
export const WALLY_ROW = 64
export const WALLY_FLAG = 0x7e // FLAG_DEFEATED_WALLY_VICTORY_ROAD
export const BADGE_FLAGS = [0x867, 0x868, 0x869, 0x86a, 0x86b, 0x86c, 0x86d, 0x86e]
export const GAME_CLEAR_FLAG = 0x864
export const WATTSON_REMATCH_FLAG = 0x5b // FLAG_WATTSON_REMATCH_AVAILABLE
export const STEP_MAX = 255
export const SYMBOL_WANTS = '!'

export const emptyState = (): RematchState => ({ want: {}, steps: 0, wild: 0, trainers: 0 })

// Lecture d'une sauvegarde : tout ce qui n'est pas un nombre propre est jeté (anciennes parties : état vide).
export function cleanRematch(v: unknown): RematchState {
  const out = emptyState()
  if (!v || typeof v !== 'object') return out
  const o = v as Record<string, unknown>
  const num = (x: unknown, max: number): number => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max ? x : 0)
  out.steps = num(o.steps, STEP_MAX)
  out.wild = num(o.wild, 1e9)
  out.trainers = num(o.trainers, 1e9)
  if (typeof o.callMin === 'number' && Number.isFinite(o.callMin)) out.callMin = o.callMin
  out.callSteps = num(o.callSteps, 100)
  if (o.want && typeof o.want === 'object')
    for (const [k, w] of Object.entries(o.want as Record<string, unknown>)) {
      const i = Number(k)
      if (Number.isInteger(i) && i >= 0 && i < 100 && typeof w === 'number' && w >= 1 && w <= 5) out.want[i] = w
    }
  return out
}

export type Flags = ReadonlySet<number>
const fought = (f: Flags, id: number): boolean => f.has(TRAINER_FLAG + id)

export const rowOfFirst = (rows: RematchRow[], id: number): number => rows.findIndex((r) => r.ids[0] === id)
export const rowOfAny = (rows: RematchRow[], id: number): number => rows.findIndex((r) => r.ids.includes(id))

export function badgeCount(f: Flags): number {
  return BADGE_FLAGS.filter((b) => f.has(b)).length
}

// IsRematchForbidden : le Conseil des 4 jamais ; Marc du Chemin Victoire seulement battu une fois.
export function rematchForbidden(row: number, f: Flags): boolean {
  if (row >= ELITE_START) return true
  return row === WALLY_ROW && !f.has(WALLY_FLAG)
}

// SetRematchIdForTrainer : première équipe pas encore battue (à partir de la 2e) ; en attente jusque-là.
export function setRematch(st: RematchState, rows: RematchRow[], row: number, f: Flags): void {
  const ids = rows[row]?.ids
  if (!ids) return
  let i = 1
  for (; i < ids.length; i++) if (!fought(f, ids[i])) break
  st.want[row] = Math.min(i, 4) // l'indice de l'équipe à affronter (1 = la 2e)
}

// GetRematchTrainerId : l'équipe de revanche à affronter pour le dresseur de départ `first`.
export function rematchTeam(rows: RematchRow[], first: number, f: Flags): number {
  const row = rowOfFirst(rows, first)
  if (row < 0) return 0
  const ids = rows[row].ids
  for (let i = 1; i < ids.length; i++) if (!fought(f, ids[i])) return ids[i]
  return ids[ids.length - 1]
}

// IsFirstTrainerIdReadyForRematch ou 2e équipe déjà battue (ShouldTryRematchBattle, special 57).
export function shouldTryRematch(st: RematchState, rows: RematchRow[], first: number, f: Flags): boolean {
  const row = rowOfFirst(rows, first)
  if (row < 0) return false
  if (st.want[row]) return true
  return fought(f, rows[row].ids[1])
}

// IsTrainerReadyForRematch (special 58) : un des numéros de la ligne, en attente.
export function readyForRematch(st: RematchState, rows: RematchRow[], trainer: number): boolean {
  const row = rowOfAny(rows, trainer)
  return row >= 0 && !!st.want[row]
}

// ClearTrainerWantRematchState : fin d'une revanche.
export function clearWant(st: RematchState, rows: RematchRow[], trainer: number): void {
  const row = rowOfAny(rows, trainer)
  if (row >= 0) delete st.want[row]
}

// SetMatchCallRegisteredFlag (EM489) : numéro de dresseur de départ -> drapeau posé (undefined = inconnu).
export function registerFlag(rows: RematchRow[], first: number): number | undefined {
  const row = rowOfFirst(rows, first)
  return row < 0 ? undefined : REGISTERED_FLAG_START + row
}

export function isRegistered(rows: RematchRow[], first: number, f: Flags): boolean {
  const flag = registerFlag(rows, first)
  return flag !== undefined && f.has(flag)
}

// RegisterTrainerInMatchCall : après un combat, si le joueur a le Match Call, le dresseur est enregistré.
export function registerAfterBattle(rows: RematchRow[], first: number, flags: Set<number>): void {
  if (!flags.has(HAS_MATCH_CALL_FLAG)) return
  const flag = registerFlag(rows, first)
  if (flag !== undefined) flags.add(flag)
}

// IncrementRematchStepCounter : un pas, à partir de 5 badges.
export function addStep(st: RematchState, f: Flags): void {
  if (badgeCount(f) >= 5) st.steps = Math.min(STEP_MAX, st.steps + 1)
}

// TryUpdateRandomTrainerRematches : à l'arrivée sur une carte, quand le compteur est plein, 31 % par dresseur enregistré
// de la carte. rand() dans [0, 100). Renvoie vrai si quelqu'un attend (le compteur repart à 0).
export function updateRandomRematches(st: RematchState, rows: RematchRow[], group: number, num: number, f: Flags, rand: () => number): void {
  if (badgeCount(f) < 5 || st.steps < STEP_MAX) return
  let any = false
  for (let i = 0; i <= SPECIAL_START && i < rows.length; i++) {
    const r = rows[i]
    if (r.group !== group || r.num !== num || rematchForbidden(i, f)) continue
    if (st.want[i]) any = true
    else if (f.has(REGISTERED_FLAG_START + i) && rand() <= 30) {
      setRematch(st, rows, i, f)
      any = true
    }
  }
  if (any) st.steps = 0
}

export const someoneWantsIn = (st: RematchState, rows: RematchRow[], group: number, num: number): boolean =>
  rows.some((r, i) => r.group === group && r.num === num && !!st.want[i])

// GetRematchIndex : nombre d'équipes déjà battues de la ligne (0 à 5).
export function teamsBeaten(rows: RematchRow[], row: number, f: Flags): number {
  const ids = rows[row].ids
  for (let i = 0; i < 5; i++) if (!ids[i] || !fought(f, ids[i])) return i
  return 5
}

const GYM_AFTER = [65, 66, 67, 68, 69, 70, 71, 72] // Roxane, Bastien, Voltère, Adriane, Norman, Alizée, Lévy et Tanya, Juan
// UpdateGymLeaderRematch : après la Ligue, tous les 60 combats sauvages ou 20 combats de dresseurs, 31 % de chances.
export function updateGymRematch(st: RematchState, rows: RematchRow[], f: Flags, rand: () => number, wattsonOpen: boolean): void {
  if (!f.has(GAME_CLEAR_FLAG) || rand() > 30) return
  const list = (wattsonOpen ? GYM_AFTER : GYM_AFTER.filter((r) => r !== 67)).filter((r) => r < rows.length)
  const max = wattsonOpen ? 5 : 1
  const free = list.filter((r) => !st.want[r])
  if (!free.length) return
  const lowest = Math.min(5, ...free.map((r) => teamsBeaten(rows, r, f)))
  if (lowest > max) return
  const best = free.filter((r) => teamsBeaten(rows, r, f) === lowest)
  const pick = best[Math.floor((rand() / 100) * best.length) % best.length]
  st.want[pick] = Math.min(Math.max(lowest, 1), 4)
}

// Compteur de combats : renvoie vrai quand un multiple est atteint.
export function countBattle(st: RematchState, kind: 'wild' | 'trainer'): boolean {
  if (kind === 'wild') return ++st.wild % 60 === 0
  return ++st.trainers % 20 === 0
}

// Textes d'un appel : {STR1} = nom, {STR2} = lieu ; les monstres ne sont pas connus (remplacés par « ... »).
export function fillCall(c: CallText, trainerName: string, place: string, species = '...'): string {
  const val = (v: number): string => (v === 0 ? trainerName : v === 1 ? place : species)
  return c.text
    .replace(/\{STR1\}/g, val(c.vars[0]))
    .replace(/\{STR2\}/g, val(c.vars[1]))
    .replace(/\{STR3\}/g, val(c.vars[2]))
}

// Liste du PokéNav : dresseurs enregistrés (lignes ordinaires), avec « veut se battre ».
export interface ContactRow {
  row: number
  trainer: number // 1er numéro
  wants: boolean
}
export function contacts(st: RematchState, rows: RematchRow[], f: Flags): ContactRow[] {
  const out: ContactRow[] = []
  for (let i = 0; i < rows.length; i++) if (f.has(REGISTERED_FLAG_START + i)) out.push({ row: i, trainer: rows[i].ids[0], wants: !!st.want[i] })
  return out
}

// Un appel pendant la marche : tous les 10 pas, 10 min, 3 chances sur 10, dresseur enregistré tiré. Renvoie la ligne ou -1.
export function pickCaller(st: RematchState, rows: RematchRow[], f: Flags, rand: () => number): number {
  const reg: number[] = []
  for (let i = 0; i < SPECIAL_START && i < rows.length; i++) if (f.has(REGISTERED_FLAG_START + i)) reg.push(i)
  if (!reg.length) return -1
  return reg[Math.floor((rand() / 100) * reg.length) % reg.length]
}

// Donnée envoyée au renderer : table + textes + lieu de chaque ligne.
export interface RematchView extends RematchData {
  places: Record<number, string>
}

// Numéros des specials (Rouge Feu pour 57/58, Émeraude + EM_SPECIAL_ONLY pour les deux autres).
export const SP_SHOULD_TRY_REMATCH = 57
export const SP_READY_FOR_REMATCH = 58
export const SP_SET_REGISTERED = 0x1000 + 489
export const SP_IS_REGISTERED = 0x1000 + 497
export const REMATCH_SPECIALS = [SP_SHOULD_TRY_REMATCH, SP_READY_FOR_REMATCH, SP_SET_REGISTERED, SP_IS_REGISTERED]

// Texte de l'appel d'un dresseur enregistré (version simple : texte principal du dresseur ; demande de combat s'il attend).
// Champions et Conseil : un des 4 textes selon l'avancée (prépare / après la Ligue / prêt / après la revanche).
export function callMessage(data: RematchData, st: RematchState, f: Flags, row: number, here: { group: number; num: number } | null, place: string, species: string): string {
  const r = data.rows[row]
  if (!r) return ''
  const name = data.names[r.ids[0]] ?? ''
  if (row >= SPECIAL_START) {
    const t = data.leaders?.[r.ids[0]]
    if (!t?.length) return ''
    const beaten = teamsBeaten(data.rows, row, f)
    const i = st.want[row] ? 2 : f.has(GAME_CLEAR_FLAG) ? (beaten > 1 ? 3 : 1) : 0
    return fillCall({ text: t[Math.min(i, t.length - 1)], vars: [0, 1, 2] }, name, place, species)
  }
  const c = data.calls[r.ids[0]]
  if (!c) return ''
  const sameMap = !!here && here.group === r.group && here.num === r.num
  const pick = st.want[row] ? (sameMap ? c.same : c.diff) ?? c : c
  return fillCall(pick, name, place, species)
}

// TryStartMatchCall : tous les 10 pas, toutes les 10 minutes, 3 chances sur 10, dehors seulement, avec le Match Call.
// Renvoie la ligne du dresseur qui appelle, ou -1. rand() dans [0, 100).
export function walkCall(st: RematchState, rows: RematchRow[], f: Flags, nowMs: number, outdoor: boolean, rand: () => number): number {
  if (!f.has(HAS_MATCH_CALL_FLAG)) return -1
  st.callSteps = (st.callSteps ?? 0) + 1
  if (st.callSteps < 10) return -1
  st.callSteps = 0
  const min = Math.floor(nowMs / 60000)
  if (!(st.callMin === undefined || st.callMin > min || min - st.callMin > 9)) return -1
  st.callMin = min
  if (rand() >= 30 || !outdoor) return -1
  return pickCaller(st, rows, f, rand)
}
