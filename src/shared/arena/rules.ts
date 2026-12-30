// Règles d'une Arène (onglet Arène du lanceur) : choisies par celui qui la crée, envoyées à tous.
// Pur : utilisé par le lanceur, le réseau et le main (vérification des équipes).
import { GEN7_PLAYABLE } from '../gen7Gate'

export type ArenaFormat = 'single' | 'double' | 'multi' | 'cup4' | 'cup8' // multi = 2 joueurs contre 2 ; cup = tournoi
export type ArenaSource = 'caught' | 'build' // monstres capturés dans une partie, ou créés dans l'éditeur
export type ArenaLevel = 'as-is' | 50 | 100 // tel quel, ou tous ramenés à ce niveau pour le combat
export type ArenaTimer = 'none' | 'turn60' | 'total5' // aucun, 60 s par tour, 5 min par joueur

export interface ArenaClauses {
  sleep: boolean // un seul monstre adverse endormi à la fois (appliqué pendant le combat)
  species: boolean // pas deux fois la même espèce
  evasion: boolean // ni Reflet ni Lilliput
  ohko: boolean // ni Abîme, ni Guillotine, ni Empal'Korne, ni Glaciation
  item: boolean // pas deux fois le même objet tenu
}

export interface ArenaRules {
  format: ArenaFormat
  cupBattle: 'single' | 'double' // combats d'un tournoi
  bestOf: 1 | 3 // tournoi : une manche ou au meilleur des 3
  source: ArenaSource
  legitOnly: boolean // seulement des monstres capturés légitimes (voir legit.ts)
  banlist: boolean // bans de compétition (Uber de la génération des règles, objets et talents interdits)
  gens: number[] // générations d'espèces autorisées (1 à 7), triées
  level: ArenaLevel
  teamSize: number // monstres apportés (1 à 6)
  pick: number // monstres choisis pour le combat après l'aperçu (1 à teamSize)
  preview: boolean // aperçu des équipes avant le combat
  items: boolean // objets tenus autorisés
  clauses: ArenaClauses
  timer: ArenaTimer
}

/** 6 et 7 : montrées et jouées avec Ultra-Soleil seulement ; absentes si la porte est fermée */
export const ARENA_GENS = GEN7_PLAYABLE ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5]
export const MIN_RULE_GEN = 3 // les monstres du jeu ont talents, natures et objets : jamais de règles plus anciennes

// Bans et clauses retirés du panneau (choix du joueur, step 507) : toujours coupés, champs gardés pour le réseau.
export const DEFAULT_CLAUSES: ArenaClauses = { sleep: false, species: false, evasion: false, ohko: false, item: false }

export const DEFAULT_ARENA_RULES: ArenaRules = {
  format: 'single',
  cupBattle: 'single',
  bestOf: 1,
  source: 'caught',
  legitOnly: true,
  banlist: false,
  gens: [1, 2, 3, 4, 5],
  level: 50,
  teamSize: 6,
  pick: 6,
  preview: false,
  items: true,
  clauses: DEFAULT_CLAUSES,
  timer: 'turn60'
}

const FORMATS: ArenaFormat[] = ['single', 'double', 'multi', 'cup4', 'cup8']
const oneOf = <T>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d)
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d)
const int = (v: unknown, min: number, max: number, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : d

// Garde seulement des valeurs valides (règles reçues du réseau ou relues sur disque).
export function cleanArenaRules(v: unknown): ArenaRules {
  const r = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  const d = DEFAULT_ARENA_RULES
  const format = oneOf(r.format, FORMATS, d.format)
  const gens = Array.isArray(r.gens) ? ARENA_GENS.filter((g) => (r.gens as unknown[]).includes(g)) : [...d.gens]
  const teamSize = int(r.teamSize, 1, 6, format === 'multi' ? 3 : d.teamSize)
  return {
    format,
    cupBattle: oneOf(r.cupBattle, ['single', 'double'] as const, d.cupBattle),
    bestOf: oneOf(r.bestOf, [1, 3] as const, d.bestOf),
    source: oneOf(r.source, ['caught', 'build'] as const, d.source),
    legitOnly: bool(r.legitOnly, d.legitOnly),
    banlist: false,
    gens: gens.length > 0 ? gens : [...d.gens],
    level: oneOf(r.level, ['as-is', 50, 100] as const, d.level),
    teamSize,
    pick: int(r.pick, 1, teamSize, teamSize),
    preview: bool(r.preview, d.preview),
    items: bool(r.items, d.items),
    clauses: { ...DEFAULT_CLAUSES },
    timer: oneOf(r.timer, ['none', 'turn60', 'total5'] as const, d.timer)
  }
}

// Génération des règles de combat : la plus haute génération cochée (jamais moins que la 3e).
export function ruleGen(r: Pick<ArenaRules, 'gens'>): number {
  return Math.max(MIN_RULE_GEN, ...r.gens)
}

// Nombre de joueurs qui combattent en même temps (places de l'Arène).
export function seatsOf(format: ArenaFormat): number {
  return format === 'multi' ? 4 : format === 'cup4' ? 4 : format === 'cup8' ? 8 : 2
}

// Type de combat d'un match (le tournoi utilise cupBattle).
export function battleKind(r: Pick<ArenaRules, 'format' | 'cupBattle'>): 'single' | 'double' | 'multi' {
  if (r.format === 'multi') return 'multi'
  if (r.format === 'cup4' || r.format === 'cup8') return r.cupBattle
  return r.format
}
