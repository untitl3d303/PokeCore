// Zone de Combat d'Émeraude, Tour de Combat : règles pures (tirage des dresseurs, équipes adverses, Points de Combat, Anabel).
// Données lues dans la ROM par structure (src/main/gbaFrontier.ts -> battle-frontier.json) ; état dans save.tent.tower.
import { EM_SPECIAL_ONLY } from './specialMap'
import type { RentalMon, TentMon, TentState, TentTrainer } from './battleTent'
import type { PyramidTables } from './frontierPyramid'
import type { FactoryTables } from './frontierFactory'
import type { PikeTables } from './frontierPike'
import type { MultiState } from './towerMulti'

export const STAGES = 7 // FRONTIER_STAGES_PER_CHALLENGE
export const LVL_50 = 0
export const LVL_OPEN = 1
export const LEVEL_50 = 50 // FRONTIER_MAX_LEVEL_50
export const LEVEL_OPEN_MIN = 60 // FRONTIER_MIN_LEVEL_OPEN
export const HIGH_TIER_FROM = 849 // FRONTIER_MONS_HIGH_TIER : fiches au-delà, niveau ouvert seulement
export const MAX_POINTS = 9999
export const MAX_STREAK = 9999
export const FACILITY_TOWER = 0
export const SPECIAL_BATTLE_TOWER = 0 // DoSpecialTrainerBattle : combat de la Tour de Combat
export const SET_DATA = 2 // CallFrontierUtilFunc : frontier_set
export const FACILITIES = 7
export const MODES = 4 // simple, double, multi, multi en réseau
export const FACILITY_CLASS_ANABEL = 0x4c // FACILITY_CLASS_SALON_MAIDEN_ANABEL (index des tableaux classe -> dresseur)
export const FLAG_SYS_TOWER_SILVER = 0x860 + 0x64 // + 2 par installation : argent puis or
export const FLAG_SYS_FRONTIER_PASS = 0x860 + 0x72
export const VAR_FRONTIER_BATTLE_MODE = 0x40ce
export const VAR_FRONTIER_FACILITY = 0x40cf
export const BRAIN_NOT_READY = 0
export const BRAIN_SILVER = 1
export const BRAIN_GOLD = 2
export const BRAIN_STREAK = 3
export const BRAIN_STREAK_LONG = 4
export const FIELD_OUTCOME = 5 // FRONTIER_DATA_BATTLE_OUTCOME
export const FIELD_RECORD_DISABLED = 6
export const FIELD_HEARD_BRAIN = 7

export interface BrainMon {
  species: number // numéro national
  item: number
  iv: number
  nature: number
  evs: number[] // PV, Att, Déf, Vit, Att.Spé, Déf.Spé
  moves: number[]
}
export interface FrontierData {
  mons: TentMon[] // 882 fiches
  trainers: TentTrainer[] // 300 dresseurs
  ranges: number[][] // 8 tranches de dresseurs par série (début, fin), puis les 8 des derniers combats
  hardRanges: number[][]
  bp: number[] // Points de Combat : lignes de 28 octets [installation 7][mode 4], une ligne par série
  streaks: number[][] // [installation] = [argent, or, pas, décalage] : séries où le maître apparaît
  brainMons: BrainMon[][] // Tour : [symbole 0 argent, 1 or][3 monstres]
  brainGfx: number // image du maître de la Tour (Anabel) en salle de combat
  brain: { cls: number; pic: number; name: string } // classe et image de combat (nom lu dans la table des dresseurs)
  // Palais, Arène (et les autres installations) : absents d'un ancien fichier du cache, relus dans la ROM alors
  brainTeams?: BrainMon[][][] // [installation][0 argent, 1 or][3 monstres]
  brainGfxAll?: number[] // image de personnage du maître de chaque installation
  brains?: { cls: number; pic: number; name: string }[] // classe, image de combat et nom du maître de chaque installation
  pike?: PikeTables // Fosse de Combat : monstres sauvages, personnages, indices, soins avant la Reine (absent d'un ancien fichier : relu dans la ROM)
  pyramid?: PyramidTables // Pyramide de Combat : modèles d'étage, plans, objets, monstres sauvages, indices (absent d'un ancien fichier : relu dans la ROM)
  partnerTexts?: Record<number, string[]> // combat multi : [classe] = salut, 1er monstre, 2e monstre, accord, refus (absent d'un ancien fichier : relu)
  factory?: FactoryTables // Usine de combat : tranches de fiches, IV, styles de combat (absent d'un ancien fichier : relu dans la ROM)
}

export interface TowerState {
  streaks: number[] // [mode * 2 + niveau] série de victoires
  active: number // bits : série en cours (mode * 2 + niveau)
  outcome: number // résultat du dernier combat (1 gagné, 2 perdu)
  heardBrain: number
  bp: number // Points de Combat
  records?: number[] // plus longue série par [mode * 2 + niveau] (Salon des records ; absent des anciennes parties)
  brain?: boolean // le prochain adversaire est le maître de la Tour
  brainSymbol?: number // 0 équipe d'argent, 1 équipe d'or
  mode: number // 0 simple, 1 double, 2 multi (partenaire de l'ordinateur), 3 multi à deux joueurs
  multi?: MultiState
  link?: { name: string; gender: 0 | 1; team: import('./mon').StoredMon[]; authority: boolean } // mode 3 : l'ami du défi en cours
  orphan?: boolean // mode 3 : l'ami a disparu, la série de celui qui reste n'est pas cassée
  recordMates?: string[] // mode 3 : avec qui le record a été fait [niveau]
}
export const newTower = (): TowerState => ({ streaks: [0, 0, 0, 0, 0, 0, 0, 0], active: 0, outcome: 0, heardBrain: 0, bp: 0, mode: 0 })

const slot = (mode: number, lvl: number): number => Math.min(3, Math.max(0, mode)) * 2 + (lvl ? 1 : 0)
export const towerOf = (s: TentState): TowerState => (s.tower ??= newTower())
export const streakOf = (t: TowerState, mode: number, lvl: number): number => t.streaks[slot(mode, lvl)] ?? 0
export function setStreak(t: TowerState, mode: number, lvl: number, v: number): void {
  const k = slot(mode, lvl)
  const n = Math.max(0, Math.min(MAX_STREAK, v))
  t.streaks[k] = n
  if (n > 0) (t.records ??= [])[k] = Math.max(t.records?.[k] ?? 0, n) // plus longue série jamais faite (Salon des records)
}
export const isActive = (t: TowerState, mode: number, lvl: number): boolean => (t.active & (1 << slot(mode, lvl))) !== 0
export function setActive(t: TowerState, mode: number, lvl: number, on: boolean): void {
  t.active = on ? t.active | (1 << slot(mode, lvl)) : t.active & ~(1 << slot(mode, lvl))
}

// Contexte du jeu rangé dans VAR_0x8004 pour le processus principal (mode, installation, symboles) : le reste est lu à l'hôte.
// talked : VAR_LAST_TALKED (objet ramassé, dresseur de la Pyramide)
export const packArg = (v4: number, mode: number, facility: number, symbols: number, talked = 0): number => (v4 & 0xff) | (((mode + 1) & 15) << 8) | (((facility + 1) & 15) << 12) | ((symbols & 3) << 16) | ((talked & 0xff) << 20)
export function unpackArg(v: number): { v4: number; mode: number; facility: number; symbols: number; talked: number } {
  return { v4: v & 0xff, mode: ((v >> 8) & 15) - 1, facility: ((v >> 12) & 15) - 1, symbols: (v >> 16) & 3, talked: (v >> 20) & 0xff }
}

// GetFrontierTrainerFixedIvs : 3 par tranche de 20 dresseurs jusqu'à 199, 21 de 200 à 219, 31 ensuite.
export function fixedIv(trainerId: number): number {
  if (trainerId < 100) return 3
  if (trainerId < 200) return 6 + Math.floor((trainerId - 100) / 20) * 3
  return trainerId < 220 ? 21 : 31
}

const between = (lo: number, hi: number, rng: () => number): number => lo + Math.floor(rng() * (hi - lo + 1))
// GetRandomScaledFrontierTrainerId : la tranche monte avec le numéro de série, dernier combat = tranche difficile.
export function scaledTrainerId(d: Pick<FrontierData, 'ranges' | 'hardRanges'>, challengeNum: number, battleNum: number, rng: () => number): number {
  const n = Math.min(7, challengeNum)
  const r = challengeNum <= 7 && battleNum === STAGES - 1 ? d.hardRanges[n] : d.ranges[n]
  return between(r[0], r[1], rng)
}

const rental = (id: number, rng: () => number): RentalMon => ({ id, ability: rng() < 0.5 ? 0 : 1, female: rng() < 0.5 })

// SetNextFacilityOpponent (simple, double) : dresseur pas encore rencontré dans cette série, puis son équipe de `count` monstres
// (ni espèce ni objet tenu en double, pas de fiche « haut niveau » au niveau 50).
export function pickTowerOpponent(d: FrontierData, s: TentState, lvl: number, count: number, rng: () => number): void {
  const t = towerOf(s)
  pickFacilityOpponent(d, s, lvl, count, streakOf(t, t.mode, lvl), rng)
  t.brain = false
}
// `streak` : série en cours de l'installation (le numéro de défi, donc la tranche de dresseurs, en dépend).
export function pickFacilityOpponent(d: FrontierData, s: TentState, lvl: number, count: number, streak: number, rng: () => number): void {
  const challengeNum = Math.floor(streak / STAGES)
  let id = 0
  for (let guard = 0; guard < 10000; guard++) {
    id = scaledTrainerId(d, challengeNum, s.battleNum, rng)
    if (!s.trainerIds.slice(0, s.battleNum).includes(id)) break
  }
  if (s.battleNum + 1 < STAGES) s.trainerIds[s.battleNum] = id
  s.opponent = id
  s.foes = pickTrainerMons(d, id, lvl, count, rng)
}
// Monstres d'un dresseur de la Zone : `count` fiches de son ensemble (ni espèce ni objet tenu en double, pas de fiche « haut niveau » au niveau 50).
export function pickTrainerMons(d: Pick<FrontierData, 'mons' | 'trainers'>, id: number, lvl: number, count: number, rng: () => number): RentalMon[] {
  const set = d.trainers[id]?.mons ?? []
  const foes: RentalMon[] = []
  for (let guard = 0; foes.length < count && set.length > 0 && guard < 10000; guard++) {
    const monId = set[Math.floor(rng() * set.length)]
    const m = d.mons[monId]
    if (!m || (lvl === LVL_50 && monId > HIGH_TIER_FROM)) continue
    if (foes.some((r) => d.mons[r.id].species === m.species || (m.item !== 0 && d.mons[r.id].item === m.item))) continue
    foes.push(rental(monId, rng))
  }
  return foes
}

// GiveBattlePoints : table [série][installation][mode], dernière ligne répétée ; Anabel : 10 de plus.
export function battlePoints(d: Pick<FrontierData, 'bp'>, streak: number, facility: number, mode: number, brain: boolean): number {
  const rows = Math.floor(d.bp.length / (FACILITIES * 4))
  if (rows === 0) return 0
  const n = Math.min(rows - 1, Math.max(0, Math.floor(streak / STAGES) - 1))
  return (d.bp[n * FACILITIES * 4 + facility * 4 + mode] ?? 0) + (brain ? 10 : 0)
}

// GetFrontierBrainStatus : le maître apparaît à la série (35 ou 70 pour la Tour, +1 de décalage), seulement en combat simple.
export function brainStatus(d: Pick<FrontierData, 'streaks'>, facility: number, mode: number, streak: number, symbols: number): number {
  const a = d.streaks[facility]
  if (mode !== 0 || !a) return BRAIN_NOT_READY
  const w = streak + a[3]
  if (symbols < 2) return w === a[symbols] ? symbols + 1 : BRAIN_NOT_READY
  if (w === a[0]) return BRAIN_STREAK
  if (w === a[1] || (w > a[1] && (w - a[1]) % a[2] === 0)) return BRAIN_STREAK_LONG
  return BRAIN_NOT_READY
}
// GetFronterBrainSymbol : équipe d'argent ou d'or
export function brainSymbol(d: Pick<FrontierData, 'streaks'>, facility: number, streak: number, symbols: number): number {
  const a = d.streaks[facility]
  if (symbols !== 2 || !a) return Math.min(1, symbols)
  const w = streak + a[3]
  if (w === a[0]) return 0
  return w === a[1] || (w > a[1] && (w - a[1]) % a[2] === 0) ? 1 : 0
}
export const symbolFlag = (facility: number, gold: boolean): number => FLAG_SYS_TOWER_SILVER + facility * 2 + (gold ? 1 : 0)

// --- Specials de la Zone de Combat (index de gSpecials, vérifiés FR/USA : voir le test romFrontier) ---
const emn = (n: number): number => EM_SPECIAL_ONLY + n
export const EM_BP_GIVE = emn(458) // GiveFrontierBattlePoints : VAR_0x8004 points en plus
export const EM_BP_TAKE = emn(459) // TakeFrontierBattlePoints
export const EM_BP_GET = emn(460) // GetFrontierBattlePoints
export const EM_APPRENTICE = emn(407) // CallApprenticeFunction (aucun apprenti chez nous : le hall le cache)
export const APPRENTICE_SET_GFX = 23
export const FLAG_HIDE_APPRENTICE = 0x2bd
// gérés par les hôtes (renderer tentHost / main battleTent)
export const FRONTIER_SPECIALS = [EM_BP_GIVE, EM_BP_TAKE, EM_BP_GET, EM_APPRENTICE, emn(453), emn(505)] // 453, 505 : Tour à deux (shared/towerLink)

const NO_WINDOW = 'icône des lots du Coin des échanges : décor seul, pas dessiné'
export const FRONTIER_NO_EFFECT: Record<number, string> = {
  ...Object.fromEntries([461, 462].map((n) => [emn(n), NO_WINDOW])),
  [emn(432)]: 'OffsetCameraForBattle : décalage de caméra de quelques pixels en combat multi',
  [emn(406)]: 'CloseBattlePikeCurtain : rideau de l\'accueil de la Fosse (décor seul, pas animé)',
  [emn(340)]: 'TryHideBattleTowerReporter : pas de reporter',
  [emn(448)]: 'BufferBattleTowerElevatorFloors : affichage des étages de l\'ascenseur seul',
  [emn(494)]: 'SaveForBattleTowerLink : rien de plus que la sauvegarde déjà faite',
  [emn(526)]: 'TrySetBattleTowerLinkType : type de câble, sans objet',
  [emn(524)]: 'RemoveRecordsWindow : fenêtre des records seule',
  [emn(506)]: 'BattleTowerReconnectLink : le salon reste relié, rien à rouvrir'
}

// Bâtiments de la Zone pas encore jouables (aucun : le Dôme 18, le Palais 22, la Pyramide 25, l'Arène 28, l'Usine 31 et la Fosse 34 sont ouverts) : la porte reste fermée, avec un message.
const CLOSED_LOBBIES: number[] = []
export const isClosedFacility = (w: { group: number; index: number }): boolean => w.group === 26 && CLOSED_LOBBIES.includes(w.index)
