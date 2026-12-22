// Après la Ligue. Émeraude : monstre errant (Latios / Latias ; Kanto : voir roamerKanto), météo anormale, dex de Hoenn complet, ferry de Nénucrique.
// Numéros de specials = index dans la table gSpecials de la ROM (vérifiés FR/USA) : EM_SPECIAL_ONLY + n, sauf InitRoamer
// qui a le même rôle à Rouge Feu (297, voir specialMap).
import { EM_SPECIAL_ONLY, specialFromEmerald } from './specialMap'
import { REGI_SPECIALS } from './regiPuzzles'
import type { StoredMon } from './mon'

const em = (n: number): number => EM_SPECIAL_ONLY + n
export const INIT_ROAMER = specialFromEmerald(299) // InitRoamer : VAR_0x8004 = 1 Latios, 0 Latias
export const EM_HAS_ALL_HOENN = em(337) // HasAllHoennMons : tout le dex de Hoenn (Jirachi et Deoxys exceptés) capturé
export const EM_CREATE_ABNORMAL_WEATHER = em(491) // CreateAbnormalWeatherEvent
export const EM_ABNORMAL_WEATHER_INFO = em(492) // GetAbnormalWeatherMapNameAndType : {STR_VAR_1} = route, VRAI = Kyogre
export const EM_FERRY_MENU = em(500) // ScriptMenu_CreateLilycoveSSTidalMultichoice
export const EM_FERRY_SELECTION = em(501) // GetLilycoveSSTidalSelection (le menu a déjà rangé le choix dans VAR_RESULT)
export const EM_START_REGI_BATTLE = specialFromEmerald(315) // StartRegiBattle : combat du setwildbattle, comme les autres légendaires

// Appels internes (pas des specials du jeu) : l'hôte parle au processus principal
export const ROAMER_API = { encounter: 0x1f00, move: 0x1f01, result: 0x1f02, mapName: 0x1f03 }
export const POST_LEAGUE_MAIN = [INIT_ROAMER, EM_HAS_ALL_HOENN, ...Object.values(ROAMER_API)]
// Gérés par l'hôte (renderer) : Régis, météo, ferry
export const POST_LEAGUE_HOST = [...REGI_SPECIALS, EM_CREATE_ABNORMAL_WEATHER, EM_ABNORMAL_WEATHER_INFO, EM_FERRY_MENU, INIT_ROAMER, EM_HAS_ALL_HOENN]
export const POST_LEAGUE_NO_EFFECT = [EM_FERRY_SELECTION]

// --- Monstre errant ---
export const LATIAS = 380
export const LATIOS = 381
export const ROAMER_LEVEL = 40
export const ROAMER_GROUP = 0 // il ne quitte jamais le groupe 0 (routes et villes)
export interface RoamerState {
  species: number // numéro national
  active: boolean
  map: number // carte du groupe 0 où il se trouve
  history: number[] // les 3 dernières cartes du joueur (la plus récente d'abord)
  level?: number // absent = ROAMER_LEVEL (Latios / Latias)
  group?: number // absent = ROAMER_GROUP
  mon?: StoredMon // Kanto : le monstre lui-même (PV et statut gardés)
}
// Zones : chaque ligne = une carte de départ puis les cartes voisines (lues dans la ROM, main/gbaRoamer) ; 0xff = vide
export const ROAMER_EMPTY = 0xff
export type RoamerSets = number[][]
const pick = (n: number, rnd: () => number): number => Math.floor(rnd() * n)

export function newRoamer(latios: boolean, sets: RoamerSets, rnd: () => number = Math.random): RoamerState {
  return { species: latios ? LATIOS : LATIAS, active: true, map: sets[pick(sets.length, rnd)][0], history: [] }
}
// RoamerMoveToOtherLocationSet : une autre zone de départ au hasard
export function roamerOtherSet(r: RoamerState, sets: RoamerSets, rnd: () => number = Math.random): void {
  if (new Set(sets.map((s) => s[0])).size < 2) return
  const others = sets.map((x) => x[0]).filter((m) => m !== r.map)
  r.map = others[pick(others.length, rnd)]
}
// RoamerMove (à chaque changement de carte du joueur) : 1 fois sur 16 une autre zone, sinon un voisin de sa zone
export function roamerMove(r: RoamerState, sets: RoamerSets, rnd: () => number = Math.random): void {
  if (pick(16, rnd) === 0) return roamerOtherSet(r, sets, rnd)
  if (!r.active) return
  const set = sets.find((s) => s[0] === r.map)
  if (!set) return
  const options = set.slice(1).filter((m) => m !== ROAMER_EMPTY && m !== r.history[2])
  if (options.length > 0) r.map = options[pick(options.length, rnd)]
}
export function roamerHere(r: RoamerState | undefined, group: number, map: number): boolean {
  return !!r && r.active && group === (r.group ?? ROAMER_GROUP) && map === r.map
}
// Le joueur change de carte : la plus récente d'abord, 3 gardées
export function roamerNoteMap(r: RoamerState, map: number): void {
  r.history = [map, ...r.history].slice(0, 3)
}

// --- Météo anormale ---
export const VAR_ABNORMAL_LOCATION = 0x4037
export const VAR_ABNORMAL_STEPS = 0x4038
export const FLAG_DEFEATED_KYOGRE = 0x1be
export const FLAG_DEFEATED_GROUDON = 0x1bf
export const TERRA_START = 1 // lieux 1-8 : Groudon (Grotte Terra), 9-16 : Kyogre (Grotte Marine)
export const MARINE_START = 9
const LOCATIONS = 8
// Carte (groupe 0) de chaque lieu : routes 114, 115, 116, 118, puis 105, 125, 127, 129
export const ABNORMAL_MAPS = [29, 29, 30, 30, 31, 31, 33, 33, 20, 20, 40, 40, 42, 42, 44, 44]
export const ABNORMAL_MAX_STEPS = 999

export function createAbnormalWeather(kyogreDone: boolean, groudonDone: boolean, rnd: () => number = Math.random): number {
  const terra = (): number => TERRA_START + pick(LOCATIONS, rnd)
  const marine = (): number => MARINE_START + pick(LOCATIONS, rnd)
  if (kyogreDone) return terra()
  if (groudonDone) return marine()
  return rnd() < 0.5 ? terra() : marine()
}
export function abnormalInfo(location: number): { map: number; kyogre: boolean } | null {
  if (location < 1 || location > ABNORMAL_MAPS.length) return null
  return { map: ABNORMAL_MAPS[location - 1], kyogre: location >= MARINE_START }
}
// Un pas de plus (AbnormalWeatherHasExpired) : au bout de 1000 pas la météo est finie. true = elle vient de finir.
export function abnormalStep(vars: Record<number, number>): boolean {
  if ((vars[VAR_ABNORMAL_LOCATION] ?? 0) === 0) return false
  const steps = (vars[VAR_ABNORMAL_STEPS] ?? 0) + 1
  if (steps > ABNORMAL_MAX_STEPS) {
    vars[VAR_ABNORMAL_STEPS] = 0
    vars[VAR_ABNORMAL_LOCATION] = 0
    return true
  }
  vars[VAR_ABNORMAL_STEPS] = steps
  return false
}

// --- Ferry de Nénucrique (S.S. Marée) ---
// Choix rangés dans VAR_RESULT : 0 Poivressel, 1 Zone de Combat, 6 quitter (les îles lointaines demandent des billets d'évènement).
export const FERRY_SLATEPORT = 0
export const FERRY_FRONTIER = 1
export const FERRY_EXIT = 6
export const FLAG_MET_SCOTT_SS_TIDAL = 0x1d0
export function ferryChoices(metScott: boolean): number[] {
  return metScott ? [FERRY_SLATEPORT, FERRY_FRONTIER, FERRY_EXIT] : [FERRY_SLATEPORT, FERRY_EXIT]
}
// Zone de Combat : carte d'arrivée du ferry (groupe 26, Extérieur Ouest) ; le menu ne la propose que si la carte est dans le cache
export const FRONTIER_MAP = { group: 26, index: 4 }
export const SLATEPORT_HARBOR = { group: 9, index: 9 }
