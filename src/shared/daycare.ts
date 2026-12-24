import { levelForExp, MAX_LEVEL } from './exp'
import type { StoredMon } from './mon'
import { EM_SPECIAL_ONLY } from './specialMap'
import { EM_BOX_ROOM } from './safari'
import { DELETER_SPECIALS, KANTO_DELETER_CHOOSE } from './moveDeleter'
import { HAS_ALL_KANTO } from './kantoSpecials'

// Pension (règles de la 3e génération) : 1 point d'expérience par pas, retrait à 100 + 100 par niveau gagné,
// oeuf possible tous les 256 pas si les deux monstres sont compatibles (groupes d'oeufs lus dans la ROM).

export interface DaycareSlot {
  mon: StoredMon
  steps: number // pas faits depuis le dépôt = expérience gagnée
}

export interface DaycareData {
  mons: DaycareSlot[] // Pension de l'Île Quatre : 2 places, oeufs
  route5?: DaycareSlot // Pension de la Route 5 : 1 place, pas d'oeuf
  egg?: boolean // un oeuf attend chez le vieux monsieur
  counter?: number // pas depuis le dernier essai d'oeuf (0 à 255)
}

// Phrases lues dans la ROM (gbaDaycare.ts).
export interface DaycareTexts {
  compat: string[] // 0 : s'entendent très bien (70 %), 1 : bien (50 %), 2 : pas trop (20 %), 3 : pas du tout (0 %)
  hatch?: string // « {STR1} vient de sortir de l'OEUF ! »
  nick?: string // « Voulez-vous donner un surnom au {STR1} nouveau-né ? »
}

export const EGG_GROUP_DITTO = 13
export const EGG_GROUP_UNDISCOVERED = 15
export const FLAG_PENDING_EGG = 0x266 // drapeau du jeu : un oeuf attend (le vieux monsieur change de place)
export const EGG_STEPS = 256 // un essai d'oeuf, et un cycle d'éclosion, tous les 256 pas
export const NO_CHOICE = 7 // 0x8004 quand le joueur annule le choix du monstre à déposer

// Specials traités par le processus principal (pension, taille de l'équipe, argent dans 0x8005, Parc Safari 205/206/304).
// Émeraude (numéros propres à Hoenn, vérifiés dans gSpecials FR/USA) : évaluation du dex par le Prof. Seko.
export const BIRCH_DEX_INFO = EM_SPECIAL_ONLY + 215 // ScriptGetDexInfo : 0x8005 vus / 0x8006 pris (Hoenn si 0x8004 = 0)
export const BIRCH_RATING_SPECIAL = EM_SPECIAL_ONLY + 216 // ShowDexRatingMessage : texte selon 0x8004 = nombre pris
// Monstre envoyé au PC (équipe pleine) et CT trouvée : numéros Rouge Feu (Émeraude ramené par specialMap).
export const PC_BOX_TO_SEND = 394 // GetPCBoxToSendMon : VAR_RESULT = boîte où est parti le dernier monstre
export const BOX_MON_NICKNAME = 358 // ChangeBoxMonNickname : surnom du dernier monstre envoyé au PC (écran de l'hôte)
export const TMHM_MOVE_NAME = 406 // BufferTMHMMoveName : 0x8004 = objet ; CT/CS -> {STR_VAR_2} = attaque, VAR_RESULT = 1
export const COUNT_ALIVE_NON_EGG = EM_SPECIAL_ONLY + 522 // CountPartyAliveNonEggMons (Émeraude) : monstres en forme, oeufs exclus (pension, Tente)
export const MAIN_SPECIALS = [...DELETER_SPECIALS, KANTO_DELETER_CHOOSE, 0, 131, 132, 133, COUNT_ALIVE_NON_EGG, 212, 213, BIRCH_DEX_INFO, BIRCH_RATING_SPECIAL, PC_BOX_TO_SEND, TMHM_MOVE_NAME, 181, 182, 183, 184, 185, 186, 187, 188, 189, 190, 191, 192, 197, 198, 374, 375, 376, 377, 378, 205, 206, 304, EM_BOX_ROOM, 159, 252, 253, 254, 255, HAS_ALL_KANTO]
// Specials sans écran exécutés tels quels dans la ROM (émulateur Thumb, src/main/romSpecials.ts) ; tournent aussi en silence.
// 347 = SetVermilionTrashCans (poubelles de l'Arène de Carmin).
// ROM_VAR_SPECIALS : écrivent une variable par GetVarPointer (EM214 InitBirchState : VAR_BIRCH_STATE = 0).
export const ROM_VAR_SPECIALS = [EM_SPECIAL_ONLY + 214, EM_SPECIAL_ONLY + 107] // + EM107 SetMauvilleOldManObjEventGfx : VAR_OBJ_GFX_ID_0 = barde
export const ROM_SPECIALS = [347, ...ROM_VAR_SPECIALS]
export const SHOW_STRING_VAR4 = 141 // ShowFieldMessageStringVar4 : affiche gStringVar4
// GetProfOaksRatingMessage : affiche l'évaluation du dex (0x8004 = nombre pris) ; le texte arrive dans le tampon 3.
export const OAK_RATING_SPECIAL = 213
export const HEAL_PARTY_SPECIAL = 0 // HealPlayerParty : PV, statut et PP de toute l'équipe (maman, lits, PNJ soigneurs)

// Special 212 GetDexCount (0x80CA651) : 0x8004 = 0 -> dex régional (Kanto n° 1 à 151, Hoenn en Émeraude), sinon national.
// La ROM range les vus dans 0x8005, les capturés dans 0x8006 (l'assistant du Prof. Chen compare 0x8006).
// Émeraude : ScriptGetDexInfo (Prof. Seko) fait le même compte. regional = numéros nationaux du dex régional.
export function dexCount(dex: { seen: number[]; caught: number[] }, national: boolean, regional?: readonly number[]): { seen: number; caught: number } {
  const inRegion = regional ? new Set(regional) : null
  const ok = (n: number): boolean => n > 0 && (national || (inRegion ? inRegion.has(n) : n <= 151))
  return { seen: new Set(dex.seen.filter(ok)).size, caught: new Set(dex.caught.filter(ok)).size }
}

export function emptyDaycare(): DaycareData {
  return { mons: [] }
}

export interface ParentInfo {
  species: number // numéro d'espèce du jeu
  gender: 'M' | 'F' | 'N'
  trainer: string
  eggGroups: number[]
}

// Chances d'oeuf (en %) entre deux monstres : 0, 20, 50 ou 70 (GetDaycareCompatibilityScore).
export function compatibility(a: ParentInfo, b: ParentInfo): number {
  if (a.eggGroups.includes(EGG_GROUP_UNDISCOVERED) || b.eggGroups.includes(EGG_GROUP_UNDISCOVERED)) return 0
  const dittoA = a.eggGroups.includes(EGG_GROUP_DITTO)
  const dittoB = b.eggGroups.includes(EGG_GROUP_DITTO)
  if (dittoA && dittoB) return 0
  const sameTrainer = a.trainer === b.trainer
  if (dittoA || dittoB) return sameTrainer ? 20 : 50
  if (a.gender === b.gender || a.gender === 'N' || b.gender === 'N') return 0
  if (!a.eggGroups.some((g) => b.eggGroups.includes(g))) return 0
  if (a.species === b.species) return sameTrainer ? 50 : 70
  return sameTrainer ? 20 : 50
}

// Indice de la phrase de compatibilité (special 185).
export function compatIndex(score: number): number {
  return score >= 70 ? 0 : score >= 50 ? 1 : score >= 20 ? 2 : 3
}

// Niveau atteint après les pas faits à la pension.
export function levelAfter(slot: DaycareSlot, growthRate: number): number {
  return Math.min(MAX_LEVEL, Math.max(slot.mon.level, levelForExp(growthRate, slot.mon.exp + slot.steps)))
}

export function levelsGained(slot: DaycareSlot, growthRate: number): number {
  return levelAfter(slot, growthRate) - slot.mon.level
}

export function withdrawCost(levels: number): number {
  return 100 + 100 * levels
}

// Un pas du joueur : chaque monstre gardé gagne 1 point d'expérience ; tous les 256 pas, essai d'oeuf.
// `roll` = nombre aléatoire entre 0 et 100 (exclu). cycle = 256e pas (les oeufs de l'équipe avancent d'un cycle).
export function daycareStep(d: DaycareData, compat: number, roll: number, length = EGG_STEPS): { egg: boolean; cycle: boolean } {
  for (const s of d.mons) s.steps++
  if (d.route5) d.route5.steps++
  d.counter = ((d.counter ?? 0) + 1) % length
  if (d.counter !== 0) return { egg: false, cycle: false }
  if (d.egg || d.mons.length < 2 || roll >= compat) return { egg: false, cycle: true }
  d.egg = true
  return { egg: true, cycle: true }
}

// Attaque apprise à la pension avec 4 attaques déjà connues : la plus ancienne est oubliée (DaycareLearnMove).
export function pushMove(moves: string[], move: string): string[] {
  if (moves.includes(move)) return moves
  return moves.length < 4 ? [...moves, move] : [...moves.slice(1), move]
}

// IV de l'oeuf : 3 stats différentes héritées chacune d'un parent pris au hasard, les autres au hasard (FRLG).
export function inheritIvs<T extends Record<string, number>>(a: T, b: T, rand: () => number): T {
  const keys = Object.keys(a)
  const out = {} as Record<string, number>
  for (const k of keys) out[k] = Math.floor(rand() * 32)
  const pool = [...keys]
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const k = pool.splice(Math.floor(rand() * pool.length), 1)[0]
    out[k] = (rand() < 0.5 ? a : b)[k]
  }
  return out as T
}

// Réponse d'un special de la pension (main/daycare.ts).
export interface SpecialResult {
  result: number // valeur pour specialvar (VAR_RESULT ou autre)
  vars?: Record<number, number> // variables posées par le special (0x8005 = prix)
  chat?: import('./easyChat').ChatRequest // écran des mots choisis à ouvrir
  str?: Record<number, string> // 0..2 = {STR1}..{STR3}, 3 = gStringVar4 (affiché par le special 141)
  menu?: { options: string[]; values: number[]; cancel: number; target: number } // choix à faire par le joueur
  bag?: { pocket: number; cancel: number; target: number } // choix d'un objet dans le vrai Sac, bloqué sur une poche (annulé = cancel)
  pick?: { cancel: number; target: number; noEgg?: boolean } // choix d'un monstre dans l'écran Équipe (annulé = cancel)
  light?: number // Pyramide de Combat : rayon du cercle de lumière (pixels) après le special
  choose?: { labels: string[] } // Pyramide : objet à ôter (Sac plein) ; le special est rejoué avec VAR_0x8005 = choix + 1
}

export interface DaycareTick {
  eggReady?: boolean // un oeuf attend : le drapeau 0x266 est posé
  // un oeuf vient d'éclore : texte du jeu, espèce (cri, image), place dans l'équipe, proposition de surnom
  hatch?: { text: string; species: number; shiny: boolean; slot: number; name: string; nickText: string }
}

