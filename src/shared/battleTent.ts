// Tente de combat de Poivressel (Émeraude) : défi façon Usine de combat. On loue 3 monstres parmi 6 tirés au hasard,
// 3 combats de suite contre des dresseurs de la tente (niveau 30), échange possible avec un monstre du dresseur battu,
// objet en récompense. Données lues dans la ROM (src/main/gbaBattleTent.ts -> battle-tent.json) ; logique pure ici,
// specials traités par le processus principal (src/main/battleTent.ts) et l'hôte (GameView : écrans, combat).
import { DOME, EM_BATTLE_DOME } from './frontierDome'
import { EM_SPECIAL_ONLY } from './specialMap'
import type { StoredMon } from './mon'
import type { PalaceData } from './palace'
import type { TowerState } from './frontier'
import type { HallKey, HallState } from './frontierHalls'

const em = (n: number): number => EM_SPECIAL_ONLY + n

// Specials d'Émeraude (numéros de gSpecials vérifiés FR/USA) ; la sous-fonction est dans VAR_0x8004.
export const EM_FRONTIER_UTIL = em(234) // CallFrontierUtilFunc
export const EM_SPECIAL_TRAINER_BATTLE = em(239) // DoSpecialTrainerBattle (VAR_0x8004 = type de combat spécial)
export const EM_BATTLE_FACTORY = em(241) // CallBattleFactoryFunction
export const EM_VERDANTURF_TENT = em(245) // CallVerdanturfTentFunction (sert aussi à battletent_getopponentintro)
export const EM_FALLARBOR_TENT = em(246) // CallFallarborTentFunction (Autéquia : Arène de combat)
export const EM_SLATEPORT_TENT = em(247) // CallSlateportTentFunction
export const EM_BATTLE_TOWER = em(235) // CallBattleTowerFunc (tower_setopponent : dresseur suivant, aussi pour les tentes)
export const EM_CHOOSE_PARTY = em(248) // ChoosePartyForBattleFrontier : écran « choisir N monstres »
export const EM_SAVE_GAME = em(96) // SaveGame (Common_EventScript_SaveGame) : VAR_RESULT = 1 si sauvé
export const TENT_SPECIALS = [EM_FRONTIER_UTIL, EM_SPECIAL_TRAINER_BATTLE, EM_BATTLE_FACTORY, EM_VERDANTURF_TENT, EM_FALLARBOR_TENT, EM_SLATEPORT_TENT, EM_BATTLE_TOWER, EM_CHOOSE_PARTY]

export const SPECIAL_BATTLE_FACTORY = 6 // DoSpecialTrainerBattle : combat de l'Usine (et de la Tente de Poivressel)
export const SPECIAL_BATTLE_PALACE = 4 // DoSpecialTrainerBattle : combat du Palais (et de la Tente de Vergazon)
export const SPECIAL_BATTLE_ARENA = 5 // DoSpecialTrainerBattle : combat de l'Arène (et de la Tente d'Autéquia)
export const TOWER_SET_OPPONENT = 3 // CallBattleTowerFunc : dresseur suivant (tower_setopponent)
export const FRONTIER_CHECK_INELIGIBLE = 15 // CallFrontierUtilFunc : pas assez de monstres admis ?
export const FRONTIER_SOFT_RESET = 4 // CallFrontierUtilFunc : DoSoftReset (« sauvegarder et quitter » pendant le défi)
export const TENT_SELECT = 6 // CallSlateportTentFunction : écran de location (3 parmi 6)
export const TENT_SWAP = 7 // CallSlateportTentFunction : écran d'échange
export const FACTORY_OPPONENT_GFX = 11 // CallBattleFactoryFunction : image du dresseur adverse -> VAR_OBJ_GFX_ID_0
export const VAR_OBJ_GFX_ID_0 = 0x4010
export const VAR_TEMP_CHALLENGE_STATUS = 0x4000 // VAR_TEMP_0
export const TENT_STAGES = 3 // TENT_STAGES_PER_CHALLENGE
export const TENT_LEVEL = 30 // TENT_MIN_LEVEL : niveau des monstres loués et adverses
export const PARTY = 3 // FRONTIER_PARTY_SIZE
export const TENT_TRAINER_B = 0x10001 // combat multi de la Tour : second adversaire (image)
export const TENT_PARTNER = 0x10002 // et partenaire (image de face, comme le jeu)
export const TENT_TRAINER = 0x10000 // numéro de dresseur réservé au combat de la tente (trainerStart, image, musique)

// Sous-fonctions atteintes par les scripts de la tente : gérées ; les autres viendront avec la Zone de Combat (B10)
// ou les autres tentes (B5). La sonde (romEmerald.test.ts) lit VAR_0x8004 posé juste avant chaque appel.
const ZONE = 'Zone de Combat (B10)'
export const TENT_SUBFUNCS: Record<number, { ok: number[]; later: string }> = {
  [EM_FRONTIER_UTIL]: { ok: [0, 1, 2, 3, FRONTIER_SOFT_RESET, 5, 7, 8, 9, 10, 11, 12, 13, FRONTIER_CHECK_INELIGIBLE, 17, 18, 19, 20, 21, 22], later: ZONE }, // 6, 14, 16, 20 : autres installations (5 : settrainers du Palais et de l'Arène, sans effet : une seule table de dresseurs)
  [EM_SLATEPORT_TENT]: { ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], later: ZONE },
  [EM_BATTLE_FACTORY]: { ok: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, FACTORY_OPPONENT_GFX, 12, 13, 14, 15, 16], later: 'Usine de combat' },
  [EM_VERDANTURF_TENT]: { ok: [0, 1, 2, 4, 5, 6, 7], later: 'Tente de combat de Vergazon (fonction jamais appelée)' },
  [EM_FALLARBOR_TENT]: { ok: [0, 1, 2, 3, 4, 5, 6], later: 'Tente de combat d\'Autéquia (fonction jamais appelée)' },
  [EM_BATTLE_TOWER]: { ok: [0, 1, 2, TOWER_SET_OPPONENT, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], later: 'Tour de combat' },
  [EM_SPECIAL_TRAINER_BATTLE]: { ok: [1, SPECIAL_BATTLE_FACTORY, SPECIAL_BATTLE_PALACE, SPECIAL_BATTLE_ARENA, 3, 7, 9], later: ZONE } // 3 : Dôme ; 7, 9 : combats de la Fosse (simple, double)
}

// 'ok' / 'later' pour un special de la tente selon VAR_0x8004 ; null si ce n'en est pas un.
export function tentSubCoverage(id: number, v8004: number): 'ok' | 'later' | null {
  const s = TENT_SUBFUNCS[id]
  if (!s) return null
  return s.ok.includes(v8004) ? 'ok' : 'later'
}

// Script qui donne l'image du dresseur adverse par un special (factory_setopponentgfx, salle de combat) :
// la carte doit précharger toutes les images possibles (objGfx), la variable n'est connue qu'au moment du combat.
export function setsOpponentGfx(code: [string, ...number[]][]): boolean {
  let v4 = -1
  for (const [op, a, b] of code) {
    if (op === 'setvar' && a === 0x8004) v4 = b
    else if (op === 'special' && ((a === EM_BATTLE_FACTORY && v4 === FACTORY_OPPONENT_GFX) || (a === EM_BATTLE_TOWER && v4 === TOWER_SET_OPPONENT) || (a === EM_BATTLE_TOWER && (v4 === 10 || v4 === 14)) || (a === EM_FRONTIER_UTIL && v4 === 22) || (a === EM_BATTLE_DOME && v4 === DOME.OPPONENT_GFX))) return true // 22 : image d'Anabel
  }
  return false
}

// Mot choisi d'une phrase de dresseur : texte de la ROM, attaque ou espèce (numéro national), null = case vide.
export type SpeechWord = string | { move: number } | { mon: number } | null

export interface TentMon {
  species: number // numéro national
  moves: number[] // numéros d'attaques
  item: number // numéro d'objet tenu (table gBattleFrontierHeldItems)
  evSpread: number // bits PV, Att, Déf, Vit, Att.Spé, Déf.Spé : 510 PE partagés
  nature: number // 0 à 24 (ordre du jeu)
}

export interface TentTrainer {
  cls: number // classe de la Zone de Combat (facility class)
  name: string
  before: SpeechWord[] // phrase d'avant combat (6 mots, 2 lignes)
  win: SpeechWord[] // quand le dresseur gagne
  lose: SpeechWord[] // quand il perd
  mons: number[] // indices dans la table des monstres
}

export interface TentData {
  mons: TentMon[]
  trainers: TentTrainer[]
  prize: number // objet de récompense (sSlateportTentRewards, lu par l'émulateur)
  trainerClass: number[] // classe Zone -> classe de dresseur (noms de battle-text.json)
  trainerPic: number[] // classe Zone -> image de dresseur (tp-N.png)
  objGfx: Record<number, number> // classe Zone -> image de personnage (VAR_OBJ_GFX_ID_0)
  texts?: TentTexts // textes de l'écran de location / d'échange (absents : textes de secours du jeu)
  palace?: PalaceData // tente de Vergazon (style Palais de combat)
  arena?: TentSet // tente d'Autéquia (style Arène de combat)
}

// Fiches propres à une tente : monstres, dresseurs, récompense (lue dans la ROM).
export interface TentSet {
  mons: TentMon[]
  trainers: TentTrainer[]
  prize: number
}

// Écran de location / d'échange de l'Usine de combat (src/main/gbaFactoryTexts.ts).
export interface TentTexts {
  title: string // « {#MON} DE LOCATION »
  pick: string[] // choisir le 1er / 2e / 3e
  rent: string
  confirm: string // « ces trois-là ? »
  yes: string
  no: string
  swapTitle: string
  swapMine: string // choisir le monstre à échanger
  swapTheirs: string // choisir le monstre à recevoir
  quitSwap: string
  accept: string // « accepter ce monstre ? »
  samePartyMon: string // même espèce déjà dans l'équipe
}

// Monstre loué : indice dans la table + ce que le jeu tire à la création (talent, sexe).
export interface RentalMon {
  id: number
  ability: 0 | 1
  female: boolean
  iv?: number // Usine de la Zone de Combat : IV fixes du monstre (Tente de Poivressel : absent = 0)
}

export interface TentState {
  status: number // FRONTIER_DATA_CHALLENGE_STATUS : 0, 1 en cours (sauvé avant), 2 en pause, 3 gagné, 4 perdu
  lvlMode: number
  battleNum: number
  paused: number
  offer: RentalMon[] // les 6 monstres proposés à la location
  team: RentalMon[] // les 3 monstres du joueur
  foes: RentalMon[] // équipe du prochain dresseur
  lastFoes: RentalMon[] // équipe du dresseur battu (échange)
  opponent: number // dresseur adverse (indice de la table)
  trainerIds: number[] // dresseurs déjà rencontrés dans ce défi
  prize: number // récompense en attente (0 = aucune)
  facility?: 'factory' | 'palace' | 'arena' | 'tower' | 'fpalace' | 'farena' | 'ffactory' | 'fpike' | 'fpyramid' | 'fdome' // fpalace, farena : Palais et Arène de la Zone de Combat ; tente en cours (Poivressel : monstres loués ; Vergazon, Autéquia : monstres du joueur)
  pickFacility?: number // installation dont on choisit l'équipe (Pyramide : seuls les monstres sans objet tenu)
  palacePrize?: number // récompense en attente à Vergazon
  arenaPrize?: number // récompense en attente à Autéquia
  tower?: TowerState // Tour de Combat de la Zone de Combat : séries, Points de Combat, Anabel (src/main/frontierTower.ts)
  halls?: Partial<Record<HallKey, HallState>> // Palais et Arène de la Zone de Combat : séries, prix, maître (src/shared/frontierHalls.ts) ; champ ajouté après la Tour : absent des anciennes parties
  run?: import('./frontierRun').ChallengeRun // Fosse : copies des 3 monstres du défi avec leurs PV, PP et statut (la vraie équipe ne change jamais)
  own?: StoredMon[] // Vergazon : copies des 3 monstres choisis (l'équipe du joueur ne change jamais)
  lobby?: { group: number; index: number; x: number; y: number } // retour à l'accueil (SetDynamicWarp de l'init)
}

// Écran de location / d'échange (renderer).
export interface TentMonView {
  name: string
  dexNum: number
  level: number
  item: string
  moves: string[]
  nature: string
}
export interface TentView {
  offer: TentMonView[] // location : les 6 proposés ; échange : mon équipe
  foes: TentMonView[] // échange : l'équipe du dresseur battu
  lose: string // phrase du prochain dresseur quand il perd (dite en fin de combat)
  multi?: boolean // Tour, combat multi : second adversaire (TENT_TRAINER_B)
  texts?: TentTexts
}

export function newTentState(): TentState {
  return { status: 0, lvlMode: 0, battleNum: 0, paused: 0, offer: [], team: [], foes: [], lastFoes: [], opponent: 0, trainerIds: [], prize: 0 }
}

// FRONTIER_DATA_* (lecture / écriture par frontier_get / frontier_set)
export function frontierGet(s: TentState, field: number): number {
  if (field === 5) return s.tower?.outcome ?? 0 // FRONTIER_DATA_BATTLE_OUTCOME
  if (field === 6) return 1 // FRONTIER_DATA_RECORD_DISABLED : jamais d'enregistrement de combat chez nous
  if (field === 7) return s.tower?.heardBrain ?? 0 // FRONTIER_DATA_HEARD_BRAIN_SPEECH
  return [s.status, s.lvlMode, s.battleNum, s.paused][field] ?? 0
}
export function frontierSet(s: TentState, field: number, v: number): void {
  if (field === 0) s.status = v
  else if (field === 1) s.lvlMode = v
  else if (field === 2) s.battleNum = v
  else if (field === 3) s.paused = v
  else if (field === 5 || field === 7) {
    const t = (s.tower ??= { streaks: [0, 0, 0, 0, 0, 0, 0, 0], active: 0, outcome: 0, heardBrain: 0, bp: 0, mode: 0 })
    if (field === 5) t.outcome = v
    else t.heardBrain = v
  }
}

const rental = (id: number, rng: () => number): RentalMon => ({ id, ability: rng() < 0.5 ? 0 : 1, female: rng() < 0.5 })

// GenerateInitialRentalMons : 6 monstres, jamais deux fois la même fiche ni la même espèce ni le même objet tenu.
export function generateOffer(d: TentData, rng: () => number): RentalMon[] {
  const out: RentalMon[] = []
  for (let guard = 0; out.length < 6 && guard < 10000; guard++) {
    const id = Math.floor(rng() * d.mons.length)
    const m = d.mons[id]
    if (out.some((r) => r.id === id || d.mons[r.id].species === m.species || (m.item !== 0 && d.mons[r.id].item === m.item))) continue
    out.push(rental(id, rng))
  }
  return out
}

// GenerateOpponentMons : dresseur pas encore rencontré (au moins 9 monstres possibles), 3 monstres d'espèces absentes
// des monstres loués, sans espèce ni objet tenu en double.
export function generateOpponent(d: TentData, s: TentState, rng: () => number): void {
  let t = 0
  for (let guard = 0; guard < 10000; guard++) {
    t = Math.floor(rng() * d.trainers.length)
    if (!s.trainerIds.slice(0, s.battleNum).includes(t) && d.trainers[t].mons.length > 8) break
  }
  if (s.battleNum < TENT_STAGES - 1) s.trainerIds[s.battleNum] = t
  s.opponent = t
  const taken = new Set([...s.team, ...s.offer, ...s.lastFoes].map((r) => d.mons[r.id]?.species))
  const set = d.trainers[t].mons
  const foes: RentalMon[] = []
  for (let guard = 0; foes.length < PARTY && guard < 10000; guard++) {
    const id = set[Math.floor(rng() * set.length)]
    const m = d.mons[id]
    if (!m || taken.has(m.species)) continue
    if (foes.some((r) => d.mons[r.id].species === m.species || (m.item !== 0 && d.mons[r.id].item === m.item))) continue
    foes.push(rental(id, rng))
  }
  s.foes = foes
}

// Écran de location : les 3 choisis (indices dans l'offre, ordre du choix) deviennent l'équipe.
export function pickTeam(s: TentState, picks: number[]): boolean {
  const ok = picks.length === PARTY && new Set(picks).size === PARTY && picks.every((i) => Number.isInteger(i) && i >= 0 && i < s.offer.length)
  if (ok) s.team = picks.map((i) => s.offer[i])
  return ok
}

// Écran d'échange : un monstre de l'équipe contre un monstre du dresseur battu.
export function swapMon(s: TentState, mine: number, theirs: number): boolean {
  if (!s.team[mine] || !s.lastFoes[theirs]) return false
  s.team[mine] = s.lastFoes[theirs]
  return true
}

// PE d'une fiche : 510 partagés entre les statistiques marquées (255 au plus par statistique, octet du jeu).
export function spreadEvs(spread: number): number[] {
  const n = [0, 1, 2, 3, 4, 5].filter((b) => spread & (1 << b)).length
  const each = n ? Math.min(255, Math.floor(510 / n)) : 0
  return [0, 1, 2, 3, 4, 5].map((b) => (spread & (1 << b) ? each : 0))
}

// FrontierSpeechToString : 3 mots par ligne, 2 lignes, cases vides sautées.
export function speechText(words: SpeechWord[], move: (n: number) => string, mon: (n: number) => string): string {
  const word = (w: SpeechWord): string => (w === null ? '' : typeof w === 'string' ? w : 'move' in w ? move(w.move) : mon(w.mon))
  const line = (ws: SpeechWord[]): string => ws.map(word).filter((x) => x !== '').join(' ')
  return [line(words.slice(0, 3)), line(words.slice(3, 6))].filter((x) => x !== '').join('\n')
}
