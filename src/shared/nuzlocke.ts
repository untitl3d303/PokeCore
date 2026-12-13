// Réglages du Nuzlocke : règles de base modifiables + règles optionnelles cochables.
// S'appliquent à tout le salon coop (copiées dans les règles de la partie).
import { tr } from './lang/tr'

export interface NuzlockeRules {
  // --- Règles de base (cochées par défaut) ---
  deathOnKo: boolean // K.O. = mort, plus utilisable
  firstEncounter: boolean // seule la 1re rencontre de chaque zone peut être capturée
  afterBalls: boolean // les zones visitées avant d'avoir des Balls ne comptent pas
  nicknames: boolean // surnom demandé à chaque capture
  // --- Règles optionnelles ---
  hmException: boolean // capture exceptionnelle d'un monstre pour une CS (rangé au PC ensuite)
  keepDeadInPc: boolean // les morts vont au PC (cimetière) au lieu d'être relâchés
  shinyClause: boolean // un Shiny peut toujours être capturé, même si la zone est prise
  dupesClause: boolean // espèce (ou famille) déjà capturée : nouvelle rencontre autorisée
  dupesLimit: number // nombre de nouvelles rencontres permises par zone (0 = illimité)
  setMode: boolean // pas de changement après avoir mis K.O. un monstre adverse
  noHealItems: boolean // objets de soin interdits
  wipeIsGameOver: boolean // équipe entière K.O. = partie perdue
  noLegendaries: boolean // légendaires interdits
  pinwheelClause: boolean // chaque carte compte comme une zone (sous-zones séparées)
  noExpShare: boolean // pas de Multi Exp
  releaseStarter: boolean // relâcher le starter après la 1re capture
  noHeldItems: boolean // pas d'objet tenu
  noMasterBall: boolean // Master Ball interdite
  noCenters: boolean // Centres de soins interdits (soins par objets seulement)
  ballLimit: number // Balls achetables au total (0 = sans limite)
  notepadClause: boolean // jamais de monstre au PC : pas de capture équipe pleine
  noEvolution: boolean // pas d'évolution
  noFly: boolean // Vol interdit
  noRepel: boolean // Repousses interdites
  monotype: boolean // une seule espèce capturable de toute la partie
  revives: number // secondes chances (0-3) : ressusciter un mort
  soulLink: boolean // coop : captures d'une même zone liées entre joueurs (soulLink.ts)
  rareCandies: boolean // mode Super Bonbon : 999 Super Bonbons dès le début (le niveau maximum reste conseillé)
}

export const DEFAULT_NUZLOCKE: NuzlockeRules = {
  deathOnKo: true,
  firstEncounter: true,
  afterBalls: true,
  nicknames: false,
  hmException: false,
  keepDeadInPc: false,
  shinyClause: false,
  dupesClause: false,
  dupesLimit: 0,
  setMode: false,
  noHealItems: false,
  wipeIsGameOver: false,
  noLegendaries: false,
  pinwheelClause: false,
  noExpShare: false,
  releaseStarter: false,
  noHeldItems: false,
  noMasterBall: false,
  noCenters: false,
  ballLimit: 0,
  notepadClause: false,
  noEvolution: false,
  noFly: false,
  noRepel: false,
  monotype: false,
  revives: 0,
  soulLink: false,
  rareCandies: false
}

const NUMBERS: Record<string, [number, number]> = { dupesLimit: [0, 20], ballLimit: [0, 999], revives: [0, 3] }

export function cleanNuzlocke(v: unknown): NuzlockeRules {
  const out: NuzlockeRules = { ...DEFAULT_NUZLOCKE }
  if (!v || typeof v !== 'object') return out
  const r = v as Record<string, unknown>
  const o = out as unknown as Record<string, unknown>
  for (const k of Object.keys(DEFAULT_NUZLOCKE)) {
    const lim = NUMBERS[k]
    if (lim) {
      const n = r[k]
      if (typeof n === 'number' && Number.isFinite(n)) o[k] = Math.max(lim[0], Math.min(lim[1], Math.round(n)))
    } else if (typeof r[k] === 'boolean') o[k] = r[k]
  }
  return out
}

// ---------------------------------------------------------------------------
// État du Nuzlocke dans la sauvegarde (zones, doublons, secondes chances...) et logique pure.

export type ZoneState = 'caught' | 'failed'

export interface NuzlockeState {
  zones: Record<string, ZoneState> // zone -> 1re rencontre capturée ou ratée
  dupesUsed: Record<string, number> // zone -> rencontres en double déjà ignorées
  hmZones: string[] // zones où l'exception CS a déjà servi
  revivesLeft: number // secondes chances restantes
  speciesLock?: string // monotype : famille de la 1re espèce capturée
  ballsBought: number // Balls achetées (limite d'achat)
  starterReleased?: boolean
  gameOver?: boolean // partie perdue
}

export function newNuzlockeState(rules: NuzlockeRules | null): NuzlockeState {
  return { zones: {}, dupesUsed: {}, hmZones: [], revivesLeft: rules?.revives ?? 0, ballsBought: 0 }
}

// Remet d'aplomb un état lu dans une sauvegarde (champs absents ou abîmés).
export function cleanNuzlockeState(v: unknown, rules: NuzlockeRules | null): NuzlockeState {
  const out = newNuzlockeState(rules)
  if (!v || typeof v !== 'object') return out
  const r = v as Partial<NuzlockeState>
  if (r.zones && typeof r.zones === 'object') out.zones = { ...r.zones }
  if (r.dupesUsed && typeof r.dupesUsed === 'object') out.dupesUsed = { ...r.dupesUsed }
  if (Array.isArray(r.hmZones)) out.hmZones = r.hmZones.filter((z) => typeof z === 'string')
  if (typeof r.revivesLeft === 'number') out.revivesLeft = Math.max(0, r.revivesLeft)
  if (typeof r.speciesLock === 'string') out.speciesLock = r.speciesLock
  if (typeof r.ballsBought === 'number') out.ballsBought = Math.max(0, r.ballsBought)
  if (r.starterReleased) out.starterReleased = true
  if (r.gameOver) out.gameOver = true
  return out
}

// Légendaires des générations 1 à 3 (identifiants Showdown) : donnée de jeu, pas une adresse ROM.
export const LEGENDARIES = new Set([
  'articuno', 'zapdos', 'moltres', 'mewtwo', 'mew',
  'raikou', 'entei', 'suicune', 'lugia', 'hooh', 'celebi',
  'regirock', 'regice', 'registeel', 'latias', 'latios', 'kyogre', 'groudon', 'rayquaza', 'jirachi', 'deoxys'
])

export interface EncounterInput {
  zone: string // clé de la zone (section de carte, ou carte si clause des sous-zones)
  family: string // famille d'évolution de l'espèce rencontrée (espèce de base)
  shiny: boolean
  hasBalls: boolean // le joueur a au moins une Ball dans le sac
  ownedFamilies: ReadonlySet<string> // familles déjà capturées dans la partie
  learnsHm?: boolean // l'espèce peut apprendre une CS (exception CS)
}

export interface EncounterCheck {
  counts: boolean // cette rencontre « consomme » la zone (capturée ou ratée à la fin du combat)
  canCatch: boolean
  dupe: boolean // rencontre en double ignorée : la zone reste libre
  hm: boolean // capture permise par l'exception CS
  reason: string // explication montrée au joueur ('' = rien à dire)
}

const free = (reason = ''): EncounterCheck => ({ counts: false, canCatch: true, dupe: false, hm: false, reason })

// Règle de la 1re rencontre : cette rencontre sauvage peut-elle être capturée, et compte-t-elle pour la zone ?
export function checkEncounter(state: NuzlockeState, rules: NuzlockeRules, e: EncounterInput): EncounterCheck {
  if (!rules.firstEncounter) return free()
  if (rules.afterBalls && !e.hasBalls) return free() // pas encore de Ball : la zone ne compte pas
  if (rules.shinyClause && e.shiny) return free(tr('Shiny : capture toujours permise.', 'Shiny: catching is always allowed.'))
  if (state.zones[e.zone] !== undefined) {
    if (rules.hmException && e.learnsHm && !state.hmZones.includes(e.zone)) {
      return { counts: false, canCatch: true, dupe: false, hm: true, reason: tr('Exception CS : capture permise, mais ce {#Mon} ne pourra pas combattre.', 'HM exception: catching is allowed, but this {#Mon} will not be able to battle.') }
    }
    return { counts: false, canCatch: false, dupe: false, hm: false, reason: tr('Zone déjà prise : capture interdite par le Nuzlocke.', 'Area already used: catching is forbidden by the Nuzlocke.') }
  }
  if (rules.dupesClause && e.ownedFamilies.has(e.family)) {
    const used = state.dupesUsed[e.zone] ?? 0
    if (rules.dupesLimit === 0 || used < rules.dupesLimit) {
      return { counts: false, canCatch: false, dupe: true, hm: false, reason: tr('Espèce déjà capturée : la zone reste libre (clause des doublons).', 'Species already caught: the area stays free (Dupes Clause).') }
    }
  }
  return { counts: true, canCatch: true, dupe: false, hm: false, reason: '' }
}

// Fin d'un combat sauvage : la zone est prise (capture) ou perdue (fuite, K.O.) ; doublon compté.
export function settleEncounter(state: NuzlockeState, zone: string, check: EncounterCheck, caught: boolean): void {
  if (check.counts) state.zones[zone] = caught ? 'caught' : 'failed'
  if (check.dupe) state.dupesUsed[zone] = (state.dupesUsed[zone] ?? 0) + 1
  if (check.hm && caught && !state.hmZones.includes(zone)) state.hmZones.push(zone)
}

export interface CatchContext {
  ball: string
  species: string
  family: string
  partyFull: boolean
}

// Autres règles qui interdisent un lancer de balle (null = permis).
export function ballRefusal(state: NuzlockeState, rules: NuzlockeRules, c: CatchContext): string | null {
  if (rules.noMasterBall && c.ball === 'masterball') return tr('Master Ball interdite par le Nuzlocke.', 'Master Ball is forbidden by the Nuzlocke.')
  if (rules.noLegendaries && LEGENDARIES.has(c.species)) return tr('Légendaires interdits par le Nuzlocke.', 'Legendary {#Mon} are forbidden by the Nuzlocke.')
  if (rules.notepadClause && c.partyFull) return tr('Équipe pleine : capture interdite par le Nuzlocke.', 'Party full: catching is forbidden by the Nuzlocke.')
  if (rules.monotype && state.speciesLock && state.speciesLock !== c.family) return tr('Une seule espèce autorisée : capture interdite par le Nuzlocke.', 'Only one species allowed: catching is forbidden by the Nuzlocke.')
  return null
}

// Limite d'achat de Balls : combien on peut encore en acheter (Infinity = sans limite).
export function ballsLeftToBuy(state: NuzlockeState, rules: NuzlockeRules): number {
  return rules.ballLimit > 0 ? Math.max(0, rules.ballLimit - state.ballsBought) : Infinity
}

// Mort au K.O. : les monstres donnés quittent l'équipe. toPc = rangés au PC (cimetière), sinon relâchés.
// Rend les monstres morts (leur objet tenu retourne dans le sac).
export interface MortalMon {
  uid: string
  currentHp: number
  egg?: number
  dead?: true
  heldItem?: string
  status?: string
}
export function buryDead<M extends MortalMon>(party: M[], deadUids: ReadonlySet<string>, items: Record<string, number>, toPc: (m: M) => boolean): M[] {
  const dead: M[] = []
  for (let i = party.length - 1; i >= 0; i--) {
    const m = party[i]
    if (!deadUids.has(m.uid) || m.egg !== undefined) continue
    party.splice(i, 1)
    if (m.heldItem) items[m.heldItem] = (items[m.heldItem] ?? 0) + 1
    m.heldItem = undefined
    m.currentHp = 0
    m.status = undefined
    m.dead = true
    toPc(m)
    dead.unshift(m)
  }
  return dead
}

// Après des morts : équipe encore capable de combattre, vide (il faut aller au PC) ou partie perdue.
export function wipeOutcome(fighters: number, pcAlive: number, rules: NuzlockeRules | null): 'ok' | 'empty' | 'gameover' {
  if (fighters > 0) return 'ok'
  if (rules?.wipeIsGameOver) return 'gameover'
  return pcAlive > 0 ? 'empty' : 'gameover'
}
