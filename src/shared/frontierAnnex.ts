// Salles annexes de la Zone de Combat (Émeraude) : Maîtres des capacités, Salon des records, Parieur, Fan des séries, Fille des natures,
// Éleveur (potentiel). Partie pure ; les textes, les attaques et les variables viennent de la ROM du joueur
// (main/gbaAnnex.ts) ; l'état est dans la sauvegarde (save.tent, champs optionnels).
import type { TentState } from './battleTent'
import { EM_SPECIAL_ONLY } from './specialMap'

const emn = (n: number): number => EM_SPECIAL_ONLY + n

// Numéros Émeraude relus dans la ROM (fonction de la table gSpecials : variables et tables lues dans son code, voir romAnnex.test.ts)
export const AN_IV_RATER = emn(434) // BufferVarsForIVRater
export const AN_RANK_SHOW = emn(440) // ShowRankingHallRecordsWindow
export const AN_RANK_SCROLL = emn(441) // ScrollRankingHallRecordsWindow
export const AN_MANIAC = emn(442) // ShowFrontierManiacMessage
export const AN_NATURE = emn(454) // ShowNatureGirlMessage
export const AN_GAMBLER_LOOK = emn(468) // ShowFrontierGamblerLookingMessage
export const AN_GAMBLER_GO = emn(469) // ShowFrontierGamblerGoMessage
export const AN_TUTOR_NAME = emn(474) // BufferBattleFrontierTutorMoveName
export const AN_TUTOR_CLOSE = emn(475) // CloseBattleFrontierTutorWindow
export const AN_TUTOR_INDEX = emn(478) // GetBattleFrontierTutorMoveIndex
export const AN_MAP_NAME = emn(410) // ShowMapNamePopup : appelé par les étages et le sommet de la Pyramide seulement
export const AN_BP_SHOW = emn(455) // ShowBattlePointsWindow : solde de Points de Combat en haut à gauche pendant un achat
export const AN_BP_UPDATE = emn(456) // UpdateBattlePointsWindow
export const AN_BP_CLOSE = emn(457) // CloseBattlePointsWindow
export const AN_SPECIALS = [AN_BP_SHOW, AN_BP_UPDATE, AN_BP_CLOSE, AN_MAP_NAME, AN_IV_RATER, AN_RANK_SHOW, AN_RANK_SCROLL, AN_MANIAC, AN_NATURE, AN_GAMBLER_LOOK, AN_GAMBLER_GO, AN_TUTOR_NAME, AN_TUTOR_INDEX]
export const AN_NO_EFFECT: Record<number, string> = {
  [AN_TUTOR_CLOSE]: 'CloseBattleFrontierTutorWindow : fenêtre de description de l\'attaque seule (le menu défilant affiche déjà le prix)'
}

// Sous-appel interne : variables du Parieur lues dans la ROM (voir gbaAnnex.ts), pour l'hôte qui met l'état du pari à jour en fin de défi
export const AN_INFO = 0x7ff0

export interface AnnexData {
  bpUnit: string // abréviation des Points de Combat (texte de la ROM)
  tutor: { moves: number[][]; table: number[]; idVar: number; selVar: number } // [vendeur][10] attaques, table de tous les donneurs, variables du script
  hall: { heads: [string, string][]; levels: string[]; units: string[] } // [10] titre + ligne de précision ; [2] niveau 50 / ouvert ; [10] unité de la série
  maniac: { messages: string[][]; thresholds: number[][]; facilityVar: number } // [10][3] ; [10][2]
  nature: string[] // [25]
  floors: string[] // bandeau de la Pyramide : 7 étages puis le sommet (vide si la table n'est pas trouvée)
  gambler: { looking: string[]; go: string[]; challenges: number[]; vars: { challenge: number; set: number; mode: number; facility: number; state: number } }
}

export const RANK_HALL_COUNT = 10 // 0-2 Tour (simple, double, multi), 3 Dôme, 4 Palais, 5 Arène, 6 Usine, 7 Fosse, 8 Pyramide, 9 Tour en réseau
export const RANK_LINK = 9
export const STREAK_CAP = 9999

// Série la plus longue gardée par installation (champ optionnel des états, mis à jour par setStreak / setHallStreak)
export const bestOf = (cur: number[] | undefined, rec: number[] | undefined, k: number): number => Math.max(cur?.[k] ?? 0, rec?.[k] ?? 0)

type Loose = { streaks?: number[]; records?: number[]; pike?: { record?: number[] }; pyramid?: { record?: number[] } }
// Record du joueur pour une ligne du Salon : installation 0-9, niveau 0 = 50, 1 = ouvert.
export function playerRecord(s: TentState | undefined, hall: number, lvl: number): number {
  if (!s) return 0
  const l = lvl ? 1 : 0
  const halls = (s.halls ?? {}) as Record<string, Loose>
  const t = s.tower
  const best = (st: Loose | undefined, k: number): number => bestOf(st?.streaks, st?.records, k)
  let v = 0
  if (hall >= 0 && hall <= 2) v = best(t, hall * 2 + l)
  else if (hall === RANK_LINK) v = best(t, 6 + l) // Tour à deux joueurs
  else if (hall === 3) v = best(halls.dome, l) // tournois gagnés d'affilée, simple
  else if (hall === 4) v = best(halls.palace, l) // simple seulement (le double n'a pas de ligne)
  else if (hall === 5) v = best(halls.arena, l)
  else if (hall === 6) v = best(halls.factory, l)
  else if (hall === 7) v = Math.max(halls.pike?.pike?.record?.[l] ?? 0, best(halls.pike, l))
  else if (hall === 8) v = Math.max(...Object.values(halls).map((h) => h?.pyramid?.record?.[l] ?? 0), 0)
  return Math.max(0, Math.min(STREAK_CAP, v))
}

// {STR1} {STR2} {STR3} du texte de la ROM -> valeurs
export const fill = (text: string, vals: string[]): string => text.replace(/\{STR(\d)\}/g, (_m, n: string) => vals[Number(n) - 1] ?? '')

export interface RankPage { title: string; level: string; rows: { rank: string; name: string; value: string }[] }
// Page du Salon des records : trois lignes (1. 2. 3.), les records des autres joueurs n'existent pas (ClearRankingHallRecords à la nouvelle partie) :
// seul le joueur figure, à la 1re place.
export function rankPage(d: AnnexData['hall'], hall: number, lvl: number, name: string, streak: number, mate?: string): RankPage {
  const head = d.heads[hall] ?? ['', '']
  const rows = [1, 2, 3].map((n) => ({ rank: n + '.', name: '', value: '' }))
  if (streak > 0 && (hall !== RANK_LINK || mate)) {
    rows[0].name = hall === RANK_LINK ? `${name} & ${mate}` : name
    rows[0].value = fill(d.units[hall] ?? '', ['', String(streak).padStart(4, ' ')]).trim()
  }
  return { title: fill(head[1], [head[0]]), level: d.levels[lvl ? 1 : 0] ?? '', rows }
}

// Fan des séries : message selon la plus longue série (niveau 50 ou ouvert) de l'installation du jour
export function maniacLine(d: AnnexData['maniac'], facility: number, streak: number): string {
  const th = d.thresholds[facility] ?? [255, 255]
  let k = 0
  if ((th[0] ?? 255) < streak) {
    k = 1
    if ((th[1] ?? 255) < streak) k = 2
  }
  return d.messages[facility]?.[k] ?? ''
}
// Fan des séries : la série EN COURS (ou la dernière), pas le record, niveau 50 ou ouvert, simple seulement hors de la Tour.
// Lignes du fan = 0 tour simple, 1 double, 2 multi, 3 réseau, 4 dôme (pas encore jouable), 5 usine, 6 palais, 7 arène, 8 fosse, 9 pyramide
const MANIAC_HALL = ['', '', '', '', 'dome', 'factory', 'palace', 'arena', 'pike', 'pyramid']
export function maniacStreak(s: TentState | undefined, facility: number): number {
  const streaks = facility < 4 ? s?.tower?.streaks : (s?.halls as Record<string, Loose> | undefined)?.[MANIAC_HALL[facility] ?? '']?.streaks
  const k = facility < 4 ? facility * 2 : 0
  return Math.max(streaks?.[k] ?? 0, streaks?.[k + 1] ?? 0)
}

// Éleveur : somme des 6 potentiels, meilleur potentiel (indice dans l'ordre PV, Att, Déf, Vit, AtS, DéS) et sa valeur
export function ivBuffer(ivs: { hp: number; atk: number; def: number; spe: number; spa: number; spd: number }, coin: () => number): { sum: number; best: number; value: number } {
  const v = [ivs.hp, ivs.atk, ivs.def, ivs.spe, ivs.spa, ivs.spd]
  let best = 0
  for (let i = 1; i < 6; i++) {
    if (v[best] < v[i] || (v[best] === v[i] && (coin() & 1))) best = i
  }
  return { sum: v.reduce((a, b) => a + b, 0), best, value: v[best] }
}

// Parieur : en fin de défi, l'état du pari passe de 1 (mise posée) à 2 (gagné) ou 3 (perdu) si le défi en cours est celui parié.
export const GAMBLER_PLACED = 1
export function gamblerNext(state: number, setChallenge: number, challenges: number[], facility: number, mode: number, won: boolean): number {
  if (state !== GAMBLER_PLACED) return state
  if (challenges[setChallenge] !== ((facility << 8) + mode)) return state
  return won ? 2 : 3
}

