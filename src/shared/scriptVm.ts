import type { Redirect } from './sinnohTurnback'
import { decodeMovements, type Dir, type MoveAct } from './movement'
import { ROM_BASE, type IrInstr, type ScriptIR } from './scriptIr'
import { fillDs, newDsState, runDsOp } from './sinnohOps'
import { agreePlayer, pronounOf } from './pronoun'
import { genderSite } from './pronounBranch'
import { isSinnohLocalFlag, SINNOH_HIGH_LOCAL_VARS } from './sinnohFlags'
import { isUnysLocalFlag } from './unysFlags'
import type { NpcSpots } from './npcSpots'
import type { RotArrows, RotSpots } from './rotatingTiles'
import type { RotGateSpots } from './rotatingGate'
import { EM_CABLE_CAR } from './hoennScenes'
import { CREATE_EVENT_MON } from './eventIslands'
import { ticketGift } from './eventTickets'
import { EM_LATI_BATTLE, emRoomKey } from './emIslands'
import { isPartyPick, LoopGuard, PARTY_CANCEL, VAR_PARTY_SLOT } from './scriptGuards'
import { GAME_CLEAR_SPECIAL } from './ending'
import { IS_NATIONAL_DEX } from './kantoPostgame'
import { EM_BLENDER_RECORDS } from './blenderSpecials'
import { HAS_BERRY, JOIN_GROUP, LEAD_GROUP, LINKUP_END, WIRELESS, reachesSpecial } from './berryPowder'
import { recordsText } from './blenderRecords'
import { EM_WALDA_NAMING, ENABLE_NATIONAL_DEX } from './specialCoverage'
import { CAMERA_SPECIALS, EM_LEGENDARY_BATTLE, EM_STORE_PLAYER_COORDS } from './hoennScenes'
import { COMPARE, DEFAULT_SIZE_RECORD, SIZE_HOLDER_KEY, EM_LOTAD_COMPARE, EM_LOTAD_INFO, EM_SEEDOT_COMPARE, EM_SEEDOT_INFO, LOTAD, SEEDOT, SIZE_SPECIALS, SIZE_VAR, formatSize } from './sizeRecord'
import { ROCK_SMASH_WILD } from './stateSpecials'
import { sysIds, type SysIds } from './gameProfile'
import { BIRCH_RATING_SPECIAL, OAK_RATING_SPECIAL } from './daycare'
import { dailyReset, todayNumber } from './dailyFlags'
import { withWords } from './lang/words'
import type { RematchState } from './emRematch'
import { KANTO_SIZE_SPECIALS, kantoSize } from './kantoSize'
import { FACING_DIRECTION, SET_HIDDEN_ITEM_FLAG } from './kantoServices'
import { FAN_TRY_GAIN, KANTO_FAN_SPECIALS, kantoFanSpecial } from './kantoFanClub'
import { LEAGUE_SPECIALS, leagueSpecial } from './leagueSpecials'
import { EM_START_REGI_BATTLE } from './postLeague'
import { CH, LINK_REFUSED, LINKUP_FAILED, MAX_LINK_PLAYERS, PARTY_NOTHING_CHOSEN } from './contestHall'

// Drapeaux et variables de l'histoire (sauvegardés). Les variables 0x8000 et plus sont temporaires.
export interface ScriptState {
  flags: number[]
  vars: Record<number, number>
  beaten?: Record<number, number> // heure (ms) de la dernière victoire par dresseur : réglage « Dresseurs reset »
  lilycove?: import('./lilycoveLady').LilycoveState // Émeraude : dame du Centre de Nénucrique du jour et son état ; absent dans les anciennes parties
  rematch?: RematchState // Émeraude : revanches en attente, pas comptés, appels (shared/emRematch) ; absent dans les anciennes parties
  rotSpots?: RotSpots // Émeraude : statues déplacées par les flèches tournantes de la carte du moment (shared/rotatingTiles)
  rotGates?: RotGateSpots // Émeraude : portes tournantes de la carte du moment (shared/rotatingGate)
  npcSpots?: NpcSpots // jeux DS : personnages de la carte du moment bougés par un script (shared/npcSpots) ; absent dans les anciennes parties
  savedMusic?: number // musique retenue par un script (Rouge Feu, Émeraude) : joue à la place de celle de la carte jusqu'au prochain changement de carte
}

// Comme ClearTempFieldEventData du jeu à chaque changement de carte : drapeaux 0x00-0x1F et variables 0x4000-0x400F remis à zéro
// (ex. « premier verrou levé » de l'Arène de Carmin, qui se retire en sortant).
export function clearTempFieldData(state: ScriptState): void {
  state.flags = state.flags.filter((f) => f >= 0x20 && !isSinnohLocalFlag(f) && !isUnysLocalFlag(f))
  for (let v = SINNOH_HIGH_LOCAL_VARS[0]; v <= SINNOH_HIGH_LOCAL_VARS[1]; v++) delete state.vars[v] // Sinnoh : suite des variables locales
  for (let v = 0x4000; v < 0x4010; v++) delete state.vars[v]
}

/** Sinnoh : fiche d'un personnage (position, sens, mouvement de sa prochaine apparition) ou simple visibilité. */
export interface ObjectHome {
  x?: number
  y?: number
  dir?: Dir
  movement?: number
  visible?: boolean
  veil?: boolean // Johto : pas dessiné, mais toujours là
}

// Changement d'un objet de la carte demandé par un script de chargement (la scène n'existe pas encore) : rejoué à sa création.
export type StageOp =
  | { k: 'show'; id: number; on: boolean; gfx?: number }
  | { k: 'pos'; id: number; x: number; y: number }
  | { k: 'warp'; index: number; x: number; y: number }
  | { k: 'doors'; from: { x: number; y: number }; to: Redirect }
  | { k: 'home'; id: number; home: ObjectHome }
  | { k: 'turn'; target: number; dir: Dir }
  | { k: 'movement'; id: number; type: number }
  | { k: 'flag'; flag: number; on: boolean }
  | { k: 'meta'; x: number; y: number; id: number; imp: boolean; attr?: number; coll?: number }
  | { k: 'vobject'; id: number; gfx: number; x: number; y: number; dir: Dir } // createvobject : figurant immobile (public des salles de concours)

export const VOBJ_BASE = 10000 // numéro d'objet des figurants (createvobject) : VOBJ_BASE + numéro du script

export const VAR_RESULT = 0x800d
const VAR_LAST_TALKED = 0x800f // objet à qui l'on parle
const FLAG_SPECIAL_WILD = 0x807 // FLAG_SYS_SPECIAL_WILD_BATTLE : posé par le script autour d'un combat contre un monstre fixe (vu sur la ROM : setflag 2055)
const OUTCOME_CAUGHT = 7
export const VAR_BASE = 0x4000 // en dessous : une valeur ; à partir de là : un numéro de variable
export const VAR_TEMP = 0x8000 // à partir de là : variable temporaire (non sauvegardée)
export const STD_FIND_ITEM = 1 // script standard « trouver un objet » : objet dans 0x8000, quantité dans 0x8001 (vérifié sur la ROM FR)

export function emptyScriptState(): ScriptState {
  return { flags: [], vars: {} }
}

// Ce que le moteur demande à l'application (affichage, attente, etc.).
export interface VmHost {
  message: (text: string) => Promise<void> // affiche le texte et attend que le joueur l'ait lu
  yesNo: () => Promise<boolean>
  delay: (frames: number) => Promise<void>
  facePlayer: () => void
  lock: () => void
  release: () => void
  // renvoie la valeur pour specialvar ; arg = variable 0x8004 (ex. case d'équipe) ; ctx : variables et tampons {STR1..3} + gStringVar4 (indice 3)
  special: (id: number, arg?: number, ctx?: SpecialCtx) => Promise<number>
  sys?: SysIds // drapeaux/variables système du jeu de la partie (absent = Rouge Feu)
  unsupported?: (op: string) => void
  ds?: (op: string, ...args: unknown[]) => Promise<number> // Sinnoh : demandes propres aux scripts DS (renderer game/sinnohHost)
  knowsSpecial?: (id: number) => boolean // vrai = l'hôte gère vraiment ce special (menu, écran...) ; absent = on suppose que oui
  // --- scènes (tous facultatifs : un hôte de test peut les ignorer) ---
  showText?: (text: string) => Promise<void> // affiche le texte, résolu quand tout est écrit (message + waitmessage)
  waitButton?: () => Promise<void> // attend une touche puis ferme la boîte (waitbuttonpress)
  closeText?: () => void // ferme la boîte (closemessage)
  waitSound?: (kind: 'se' | 'fanfare' | 'cry') => Promise<void> // waitse / waitfanfare / waitmoncry : résolu à la fin du son
  moveObject?: (target: number, acts: MoveAct[]) => void // applymovement (255 = joueur) : démarre sans attendre
  waitMovement?: (target: number) => Promise<void> // waitmovement (0 = tous)
  petOut?: () => Promise<boolean> // Johto : une créature suit le joueur ici
  showObject?: (localId: number, visible: boolean) => void // addobject / removeobject
  setObjectPos?: (localId: number, x: number, y: number) => void
  setWarpDests?: (from: { x: number; y: number }, to: Redirect) => void // Grotte Retour : portes redirigées, celle près de `from` ramène en arrière
  setWarpPos?: (index: number, x: number, y: number) => void // Sinnoh : déplace une porte de la carte
  setSignPos?: (index: number, x: number, y: number) => void // Sinnoh : déplace un panneau
  setObjectHome?: (localId: number, home: ObjectHome) => void
  turnObject?: (target: number, dir: Dir) => void
  warp?: (w: { kind: string; group: number; map: number; warpId: number; x: number; y: number }) => Promise<void>
  ending?: () => Promise<void> // special 272 GameClear : Panthéon + générique (le script reprend après)
  cableCarScene?: (towardRoute: boolean) => Promise<boolean> // scène du trajet (décors, cabine, musique de la ROM) ; false = pas jouée (cache ancien, erreur) : fondu simple
  cableCar?: (towardRoute: boolean) => Promise<{ group: number; map: number; x: number; y: number } | null> // special CableCar (Émeraude 155) : trajet du téléphérique, rend la gare d'arrivée
  ferry?: (port: number) => Promise<{ group: number; map: number; x: number; y: number } | null> // special 379 : port d'arrivée du bateau
  setDynamicWarp?: (w:{ group: number; map: number; warpId: number; x: number; y: number }) => void // sortie d'ascenseur
  pause?: (ms: number) => Promise<void> // attente (trajet du téléphérique)
  fade?:(mode: number, ticks?: number) => Promise<void> // fadescreen (ticks : durée de la ROM DS, 30 par seconde)
  door?: (open: boolean, x: number, y: number) => Promise<void>
  wildBattle?: (species: number, level: number, heldItem: number, legendary: boolean, noCatch?: boolean) => Promise<number> // combat sauvage scripté ; renvoie 1 gagné, 4 fuite, 7 capturé
  rockSmash?: () => Promise<boolean> // special RockSmashWildEncounter : true = un monstre sauvage sortait du rocher (combat joué)
  decorMart?: (list: number) => Promise<void> // martdecoration : boutique de décorations (adresse de la liste dans la ROM)
  rotatingTiles?: (op: 'move' | 'turn', color: number, arrows: RotArrows | undefined) => Promise<void> // Maison Piège 7 : personnages sur flèches avancent d'une case (move), puis pivotent (turn)
  setMetatile?: (x: number, y: number, id: number, impassable: boolean) => void // setmetatile (x, y en cases de la carte)
  setLayout?: (layoutId: number) => void // setmaplayoutindex : autre mise en page de la carte (Route 111 sans Tour Mirage)
  diveWarp?: (group: number, map: number, x: number, y: number) => void // setdivewarp
  holeWarp?: (group: number, map: number) => void // setholewarp
  stepCallback?: (id: number) => void // setstepcallback (Émeraude : sols fendus, cendre...)
  flash?: (op: 'set' | 'animate', level: number) => Promise<void> | void // setflashlevel n (immédiat), animateflash n (cercle animé, attendu)
  weather?: (op: 'set' | 'do' | 'reset', n: number) => void // setweather n (choisie), doweather (affichée), resetweather (celle de la carte)
  sound?: (kind: 'se' | 'bgm' | 'fanfare' | 'fadeout' | 'fadein' | 'default' | 'save', id: number) => void // fadeout/fadein : volume seulement (la chanson continue) ; default = musique de la carte ; save = musique retenue (0 : oubliée)
  cry?: (species: number, mode: number) => void // playmoncry : espèce au numéro interne de la ROM
  musicFade?: (volume: number, frames: number, fromZero: boolean, seq?: number) => Promise<void> // DS : fondu (volume 0..127), résolu à la fin ; seq : volume de cette musique
  textColor?: (n: number) => void
  today?: () => number // numéro du jour (tests) ; absent = date du PC
  story?: (op: string, args: number[]) => Promise<number> // givemon, additem... : agit sur la partie et renvoie VAR_RESULT
  name?: (kind: 'species' | 'item' | 'move' | 'partymon' | 'box' | 'decoration', id: number, quantity?: number) => Promise<string> // noms lus dans la ROM
  monPic?: (species: number) => void // showmonpic (0 = hidemonpic)
  nationalOf?: (internal: number) => number // numéro d'espèce des scripts (interne ROM) -> numéro national du reste du jeu
  trainerSight?: (trainerId: number) => void // le dresseur vous repère : musique de rencontre
  trainerBattle?: (trainerId: number, second?: number, canLose?: boolean) => Promise<boolean> // combat de dresseur ; vrai = victoire ; second = 2e dresseur (combat double à deux adversaires) ; canLose = la défaite ne renvoie pas au Centre
  hillBattle?: () => Promise<boolean> // Butte d'entraînement (trainerbattle de type 12) : texte, combat, suite ; faux = défi perdu, le script s'arrête
  pyramidBattle?: () => Promise<number | null | undefined> // Pyramide de Combat (trainerbattle de type 9) : undefined = pas dans la Pyramide (combat normal, le rival à Kanto) ; null = gagné (ou déjà battu) ; sinon script à suivre (défi perdu)
  pairWith?: (trainerId: number) => number[] | null // Émeraude : arguments du trainerbattle de l'autre dresseur qui voit le joueur en même temps (null = combat seul)
  canDouble?: () => Promise<boolean> // au moins 2 monstres en forme (combat double) ; absent = on suppose que oui
  rematch?: (trainerId: number, type: number, flags: Set<number>) => number // réglage « Dresseurs reset » : dresseur à affronter (0 = pas de revanche)
  vsRematch?: (trainerId: number, flags: Set<number>) => number // trainerbattle de revanche (type 5/7, Cherche VS) : dresseur à affronter, 0 = pas prêt
  trainerBeaten?: (trainerId: number, flags: Set<number>, rematch?: boolean) => void // victoire contre un dresseur (heure retenue pour la revanche, Match Call) ; flags = drapeaux du script en cours
  flagChanged?: (flag: number, on: boolean) => void // un PNJ dont le drapeau est posé disparaît, effacé il apparaît
  setObjectMovement?: (id: number, type: number) => void // setobjectmovementtype
  objectFlag?: (localId: number) => number // drapeau « caché » de l'objet de la carte courante (0 = aucun)
  choose?: (options: string[], cancelable: boolean) => Promise<number> // multichoice : indice choisi, -1 si annulé
  mart?: (items: number[]) => Promise<void> // boutique : ouvre la boutique, résolu à sa fermeture
  camera?: { spawn: () => void; move: (acts: MoveAct[]) => void; wait: () => Promise<void>; remove: () => void } // objet camera des scripts (127) : la vue glisse sans le joueur
  playerPos?: () => { x: number; y: number } | undefined // getplayerxy : case du joueur sur la carte
  facing?: () => number // GetPlayerFacingDirection : 1 bas, 2 haut, 3 gauche, 4 droite
  gender?: () => number // 0 = garçon, 1 = fille (checkplayergender)
  pronoun?: () => number // phrases qui parlent du joueur : 0 = il, 1 = elle (absent = comme gender)
  fieldEffect?: (id: number, args: number[]) => Promise<void> // dofieldeffect (Coupe, Éclate-Roc, Force...) ; args = setfieldeffectargument
  slotMachine?: (luck: number) => Promise<void> // playslotmachine : la partie se joue, résolu à la sortie (jetons gardés)
  // Concours (Émeraude) : choisir le monstre (case d'équipe, 255 = personne), jouer le concours, montrer les résultats, afficher le tableau n
  contest?: (op: 'choose' | 'start' | 'results' | 'painting', arg?: number) => Promise<number>
  contestName?: (category: number) => Promise<string> // buffercontestname : nom du concours (lu dans la ROM)
  vobject?: (op: 'create' | 'turn', id: number, gfx: number, x: number, y: number, dir: Dir) => void // objets virtuels (public de la salle des concours)
}

export interface SpecialCtx {
  vars: Record<number, number>
  buffers: string[]
  flags?: Set<number> // drapeaux à jour pendant le script (removeobject juste avant : rocher cassé...)
  trainer?: number // dernier dresseur d'un trainerbattle (gTrainerBattleOpponent_A : specials de revanche 57/58)
}

const FACING: Dir[] = ['down', 'down', 'up', 'left', 'right'] // codes des événements : 1 bas, 2 haut, 3 gauche, 4 droite

const MAX_STEPS = 200000
const MAX_MESSAGES = 60

// Conditions de goto_if : résultat de la comparaison 0 = plus petit, 1 = égal, 2 = plus grand.
function condition(cond: number, cmp: number): boolean {
  switch (cond) {
    case 0: return cmp === 0
    case 1: return cmp === 1
    case 2: return cmp === 2
    case 3: return cmp !== 2
    case 4: return cmp !== 0
    default: return cmp !== 1
  }
}

const cmpOf = (a: number, b: number): number => (a < b ? 0 : a === b ? 1 : 2)

interface Frame {
  script: string
  index: number
}

// Exécute le script qui commence au décalage `entry`. Modifie `state` (drapeaux et variables).
export async function runScript(ir: ScriptIR, entry: number, state: ScriptState, host: VmHost): Promise<void> {
  const flags = new Set(state.flags)
  const vars = state.vars
  const buffers: string[] = ['', '', '', ''] // {STR1}..{STR3}, puis gStringVar4 (texte préparé par un special)
  const locals: number[] = [0, 0, 0, 0]
  const words: number[] = [0, 0, 0, 0]
  let cmp = 1
  const ds = newDsState()
  // Changement de carte : la nouvelle carte lit les drapeaux posés juste avant (comme la ROM), puis ses scripts
  // de chargement ont le dernier mot (sans ça, la fin du script rétablissait les drapeaux temporaires 0x00-0x1F effacés).
  const warpTo = async (w: Parameters<NonNullable<VmHost['warp']>>[0]): Promise<void> => {
    state.flags = [...flags].sort((x, y) => x - y)
    await host.warp?.(w)
    flags.clear()
    for (const f of state.flags) flags.add(f)
  }
  const nat = (v: number): number => host.nationalOf?.(v) ?? v
  let wild: { species: number; level: number; item: number } | null = null
  // Combat sauvage scripté (setwildbattle + dowildbattle, special 312 des légendaires). Résultat dans VAR_RESULT comme le jeu :
  // 1 gagné, 4 fuite, 7 capturé. Sans hôte de combat : on compte une fuite (le monstre reste là).
  const startWild = async (legendary: boolean): Promise<void> => {
    const w = wild
    wild = null
    vars[VAR_RESULT] = w && host.wildBattle ? await host.wildBattle(w.species, w.level, w.item, legendary) : 4
    outcome = vars[VAR_RESULT]
    // Retour du combat : le jeu joue le script ON_RESUME de la carte tant que FLAG_SYS_SPECIAL_WILD_BATTLE est posé ;
    // pour les monstres fixes (Électhor, Ronflex, Mewtwo...) il retire l'objet parlé s'il a été capturé. Sans ça, il reste là.
    if (outcome === OUTCOME_CAUGHT && flags.has(host.sys?.ctrlObjDelete ?? FLAG_SPECIAL_WILD)) {
      caughtHere = true
      hideObject(vars[VAR_LAST_TALKED] ?? 0)
    }
  }
  // removeobject : cache l'objet et pose son drapeau « caché » (il ne revient pas au prochain chargement de la carte)
  const hideObject = (id: number): void => {
    host.showObject?.(id, false)
    const f = host.objectFlag?.(id) ?? 0
    if (f > 0) {
      flags.add(f)
      host.flagChanged?.(f, true)
    }
  }
  // special 342 (0x807F928, StartMarowakBattle, Tour de Lavanville 6e) : CheckBagHasItem(0x167 = SCOPE SYLPHE). Avec le Scope : combat contre
  // le monstre de setwildbattle, non capturable (type GHOST de la ROM) ; fin 0x807FC14 : VAR_RESULT = 0 si gagné, sinon 1 (le joueur
  // est repoussé). Sans le Scope : le SPECTRE n'est pas identifiable, on ne peut que fuir -> 1 sans combat.
  const MAROWAK_SPECIAL = 342
  const QUEST_LOG_STATE = 391 // GetQuestLogState (0x8110C24) : 2 = rediffusion du journal, jamais chez nous
  const SILPH_SCOPE = 0x167
  // Ligue, Fan Club, Pacifiville, ferry : variables et drapeaux seulement (shared/leagueSpecials)
  const leagueCall = (id: number): number | undefined => {
    const setFlag = (f: number, on: boolean): void => { if (on) flags.add(f); else flags.delete(f); host.flagChanged?.(f, on) }
    const kantoFan = id === FAN_TRY_GAIN && (host.sys ?? sysIds('firered')) !== sysIds('emerald')
    const r = (kantoFan ? undefined : leagueSpecial(id, { vars, setFlag }, vars[0x8004] ?? 0)) ?? kantoFanSpecial(id, { vars, setFlag, buffers, names: ir.fanNames ?? [] }, vars[0x8004] ?? 0) // Fan Club de Safrania
    if (r !== undefined) vars[VAR_RESULT] = r & 0xffff
    return r
  }
  const FERRY_SPECIAL = 379 // DoSeagallopFerryScene (0x8146C35)
  const marowakBattle = async (): Promise<void> => {
    const w = wild
    wild = null
    const scope = (await host.story?.('checkitem', [SILPH_SCOPE, 1])) === 1
    const r = w && scope && host.wildBattle ? await host.wildBattle(w.species, w.level, w.item, false, true) : 4
    outcome = r
    vars[VAR_RESULT] = r === 1 ? 0 : 1
  }
  // special 180 (0x80CA9C4) : renvoie l'octet « résultat du dernier combat » (ex. Ronflex : 1/4/5 -> il s'en va)
  const OUTCOME_SPECIAL = 180
  const CABLE_RIDE_MS = 3000
  const FACING_SPECIAL = 287 // GetPlayerFacingDirection (Émeraude 289)
  let outcome = 0
  let caughtHere = false // monstre fixe capturé pendant ce script
  let lastTrainer = 0 // gTrainerBattleOpponent_A
  let pendingWarp: { group: number; map: number; warpId: number; x: number; y: number } | null = null // setwarp : destination prise par le special du Hall des concours
  let messages = 0
  const fieldArgs: number[] = [] // gFieldEffectArguments
  const loop = new LoopGuard()
  // special géré par l'hôte : la réponse vient du joueur (menu) ; sinon, un écran « choisir un monstre » est annulé
  const known = (id: number): boolean => host.knowsSpecial?.(id) ?? true
  let cur: Frame = { script: String(entry), index: 0 }
  const stack: Frame[] = []
  // Apparence et pronom différents : la question va à l'un ou à l'autre selon ses branches (shared/pronounBranch) ;
  // quand c'est un autre personnage qui change (l'ami du héros dessiné), ses phrases sont accordées au pronom.
  let agreeTalk = false
  const askGender = (code: IrInstr[], asked: number, mayBePlayer = true): number => {
    const look = host.gender?.() === 1 ? 1 : 0
    const pronoun = pronounOf(host)
    if (pronoun === look) return look
    const { site, differ } = genderSite(ir, code, cur.index, asked)
    if (site === 'player' && mayBePlayer) return pronoun
    agreeTalk ||= differ
    return look
  }

  const getVar = (id: number): number => (id >= VAR_BASE ? vars[id] ?? 0 : id)
  const keepMusic = (song: number): void => {
    if (song > 0 && song < 0xffff) state.savedMusic = song
    else delete state.savedMusic
    host.sound?.('save', song)
  }
  const textAt = (ptr: number): string => ir.texts[String(ptr - ROM_BASE)] ?? ''
  const at = (ptr: number): Frame => ({ script: String(ptr - ROM_BASE), index: 0 })
  const call = (target: Frame): void => {
    stack.push({ script: cur.script, index: cur.index })
    cur = target
  }
  const std = (id: number): Frame | null => (ir.std[id] === undefined ? null : { script: String(ir.std[id]), index: 0 })

  try {
    // Célio après la quête (Norman après la Ligue à Émeraude) : les tickets d'abord, puis son dialogue (shared/eventTickets)
    const owns = async (op: string, item: number): Promise<boolean> => (await host.story?.(op, [item, 1])) === 1
    const gift = await ticketGift(ir, cur.script, flags, vars, (i) => owns('checkitem', i), (i) => owns('checkitemspace', i), (host.sys ?? sysIds('firered')) === sysIds('emerald'))
    if (gift) {
      ir = { ...ir, scripts: gift.scripts }
      stack.push(cur)
      cur = { script: gift.key, index: 0 }
    }
    for (let step = 0; step < MAX_STEPS; step++) {
      const code: IrInstr[] | undefined = ir.scripts[cur.script]
      const ins = code?.[cur.index]
      if (!ins) {
        const back = stack.pop()
        if (!back) return
        cur = back
        continue
      }
      cur.index++
      const [op, ...a] = ins
      switch (op) {
        case 'nop': case 'nop1': case 'waitstate': case 'waitmessage': case 'setmysteryeventstatus':
        // sans effet ici : destinations de warp mémorisées pour les câbles/trous, cadres de texte, compteur de jetons
        case 'setescapewarp':
        case 'drawbox': case 'drawboxtext': case 'erasebox': case 'op_d3':
        case 'op_c0': case 'op_c1': case 'op_c2':
        case 'setobjectsubpriority': case 'resetobjectsubpriority': // ordre d'affichage (bateau de M. Marcel) : nos sprites se trient seuls
        case 'incrementgamestat': // statistiques du jeu (baies plantées...) : pas gardées
        case 'op_ca': case 'op_cb': case 'op_c3': case 'op_c6': case 'execram': // style de boîte de texte (panneau / normal) : sans effet ici
        case 'setdivewarp': host.diveWarp?.(a[0], a[1], a[3], a[4]); break // destination de la plongée / remontée (setdivewarp, x y)
        case 'setholewarp': host.holeWarp?.(a[0], a[1]); break // destination des trous de la carte (warphole MAP_UNDEFINED)
        case 'setstepcallback': host.stepCallback?.(a[0]); break
        case 'setflashlevel': await host.flash?.('set', getVar(a[0])); break
        case 'animateflash': await host.flash?.('animate', a[0]); break
        case 'setweather': host.weather?.('set', getVar(a[0])); break
        case 'doweather': host.weather?.('do', 0); break
        case 'resetweather': host.weather?.('reset', 0); break
        case 'initrotatingtilepuzzle': case 'freerotatingtilepuzzle': break // flèches de la Maison Piège 7 (shared/rotatingTiles) : l'état vient du plateau
        case 'moverotatingtileobjects': await host.rotatingTiles?.('move', a[0], ir.rotArrows); break
        case 'turnrotatingtileobjects': await host.rotatingTiles?.('turn', 0, ir.rotArrows); break
        case 'waitdooranim': case 'waitfieldeffect':
        // Émeraude, pas encore joué ici : baies, ascenseurs, flèches tournantes (Arène d'Algatia), deux dresseurs qui voient le joueur
        case 'setberrytree': case 'addelevmenuitem': case 'showelevmenu': case 'op_74':
        case 'selectapproachingtrainer': case 'lockfortrainer': break
        // boutiques de décorations (marché de Poivressel, fleuriste) : rien à poser sans base secrète (B4), le vendeur salue seulement
        case 'martdecoration': case 'martdecoration2': await host.decorMart?.(a[0]); break // boutique de décorations : liste dans la ROM, achats dans l'inventaire de la base
        case 'dotimebasedevents': dailyReset(flags, vars, host.today?.() ?? todayNumber()); break // jour changé : drapeaux « du jour » effacés (Maître des baies...)
        case 'getpokenewsactive': vars[VAR_RESULT] = 0; break // Émeraude : aucune nouvelle de Poké-Infos en cours
        case 'buffertrainerclassname': case 'buffertrainername': buffers[a[0] % 3] = '...'; break
        case 'buffercontestname': buffers[a[0] % 3] = (await host.contestName?.(getVar(a[1]))) ?? '...'; break // nom du concours de la catégorie
        case 'dofieldeffect': await host.fieldEffect?.(a[0], fieldArgs.slice()); break // le script attend juste après (waitstate)
        case 'setfieldeffectargument': fieldArgs[a[0]] = getVar(a[1]); break // ex. 0 = case d'équipe du monstre (VAR_RESULT)
        case 'setdynamicwarp': host.setDynamicWarp?.({ group: a[0], map: a[1], warpId: a[2], x: a[3], y: a[4] }); break
        case 'waitse': await host.waitSound?.('se'); break
        case 'waitfanfare': await host.waitSound?.('fanfare'); break // le texte reste le temps de la fanfare
        case 'waitbuttonpress': await host.waitButton?.(); break
        case 'closemessage': case 'closebraillemessage': host.closeText?.(); break
        case 'getplayerxy': { // a = [variable de x, variable de y]
          const p = host.playerPos?.()
          if (p) {
            vars[a[0]] = p.x
            vars[a[1]] = p.y
          }
          break
        }
        case 'checkplayergender': vars[VAR_RESULT] = askGender(code, VAR_RESULT); break
        case 'dsgender': vars[a[0]] = askGender(code, a[0], a[1] === 1); break // a[1] : la question peut parler du joueur
        case 'op_c7': host.textColor?.(a[0]); break
        case 'playse': host.sound?.('se', a[0]); break
        case 'playfanfare': host.sound?.('fanfare', a[0]); break
        case 'savebgm': keepMusic(a[0]); break
        case 'playbgm':
          if (a[1] === 1) keepMusic(a[0])
          host.sound?.('bgm', a[0])
          break
        case 'dssound': host.sound?.((['se', 'fanfare', 'bgm'] as const)[a[0]], a[2] + getVar(a[1])); break // DS : numéro donné par une variable
        case 'fadeoutbgm': host.sound?.('fadeout', a[0]); break
        case 'fadeinbgm': host.sound?.('fadein', a[0]); break
        case 'fadenewbgm': host.sound?.('bgm', a[0]); break
        case 'fadedefaultbgm': host.sound?.('default', 0); break
        case 'dsfade': await host.musicFade?.(a[0], a[1], a[2] === 1, a[3]); break
        case 'applymovement': case 'applymovementat': {
          const bytes = ir.moves?.[String(a[1] - ROM_BASE)]
          const target = getVar(a[0]) // souvent VAR_LAST_TALKED (0x800F) : le PNJ à qui l'on parle
          if (bytes && host.sys?.camera !== undefined && target === host.sys.camera) host.camera?.move(decodeMovements(bytes))
          else if (bytes) host.moveObject?.(target === 0x7f ? 255 : target, decodeMovements(bytes))
          break
        }
        case 'waitmovement': case 'waitmovementat':
          if (host.sys?.camera !== undefined && getVar(a[0]) === host.sys.camera) await host.camera?.wait()
          else await host.waitMovement?.(getVar(a[0]) === 0x7f ? 255 : getVar(a[0]))
          break
        case 'addobject': case 'addobjectat': case 'showobjectat': host.showObject?.(getVar(a[0]), true); break
        case 'removeobject': case 'removeobjectat': hideObject(getVar(a[0])); break
        case 'hideobjectat':
          // Émeraude : simple mise à l'écart, sans drapeau (l'hôtesse du port revient à la visite suivante)
          if ((host.sys ?? sysIds('firered')) === sysIds('emerald')) host.showObject?.(getVar(a[0]), false)
          else hideObject(getVar(a[0]))
          break
        case 'setobjectmovementtype': host.setObjectMovement?.(a[0], a[1]); break
        case 'setobjectxy': case 'setobjectxyperm': host.setObjectPos?.(a[0], a[1], a[2]); break
        case 'turnobject': host.turnObject?.(a[0], FACING[a[1]] ?? 'down'); break
        case 'fadescreen': await host.fade?.(a[0], a[1]); break
        case 'fadescreenspeed': case 'fadescreenswapbuffers': await host.fade?.(a[0]); break
        case 'setmetatile': host.setMetatile?.(getVar(a[0]), getVar(a[1]), getVar(a[2]), getVar(a[3]) !== 0); break
        case 'opendoor': await host.door?.(true, a[0], a[1]); break
        case 'closedoor': await host.door?.(false, a[0], a[1]); break
        case 'setwildbattle': wild = { species: nat(getVar(a[0])), level: a[1], item: a[2] ?? 0 }; break // prépare un combat sauvage scripté (a = [espèce, niveau, objet tenu])
        case 'dowildbattle': loop.decision(); await startWild(false); break
        case 'setworldmapflag': flags.add(a[0]); host.flagChanged?.(a[0], true); break // marque la zone comme visitée sur la carte de la ville
        case 'bufferleadmonspeciesname': buffers[a[0] % 3] = (await host.name?.('partymon', 0)) ?? '...'; break
        case 'warp': case 'warpsilent': case 'warpdoor': case 'warphole': case 'warpteleport': case 'warpteleport2': case 'warpmossdeepgym': case 'warpwhitefade': case 'warpstay': {
          const hole = op === 'warphole'
          const p = hole ? host.playerPos?.() : undefined // trou : même case à l'étage du dessous
          await warpTo({ kind: op, group: a[0], map: a[1], warpId: hole ? 255 : a[2], x: hole ? (p?.x ?? 0) : getVar(a[3]), y: hole ? (p?.y ?? 0) : getVar(a[4]) })
          if (op === 'warpstay') break // Sinnoh : le script continue sur la nouvelle carte
          return // le script s'arrête avec le changement de carte
        }
        case 'end': case 'killscript': case 'gotoram':
          return
        case 'return': {
          const back = stack.pop()
          if (!back) return
          cur = back
          break
        }
        case 'call': call(at(a[0])); break
        case 'goto': cur = at(a[0]); break
        case 'goto_if': if (condition(a[0], cmp)) cur = at(a[1]); break
        case 'call_if': if (condition(a[0], cmp)) call(at(a[1])); break
        case 'callstd': {
          const f = std(a[0])
          // Random : l'objet de la Ball au sol peut changer (avant le texte, qui affiche son nom)
          if (f && a[0] === STD_FIND_ITEM && vars[VAR_TEMP]) {
            const n = await host.story?.('finditem', [Number(cur.script), vars[VAR_TEMP]])
            if (n && n > 0) vars[VAR_TEMP] = n
          }
          if (f) call(f)
          break
        }
        case 'gotostd': { const f = std(a[0]); if (!f) return; cur = f; break }
        case 'callstd_if': { const f = std(a[1]); if (f && condition(a[0], cmp)) call(f); break }
        case 'gotostd_if': { const f = std(a[1]); if (f && condition(a[0], cmp)) cur = f; break }
        case 'loadword': words[a[0] & 3] = a[1]; break
        case 'loadbyte': locals[a[0] & 3] = a[1]; break
        case 'copylocal': locals[a[0] & 3] = locals[a[1] & 3]; break
        case 'setvar':
          vars[a[0]] = a[1]
          // Ho-Oh (Roc Nombril) : le script ne désigne l'objet qu'après le combat (le jeu le retire au retour sur la carte)
          if (a[0] === VAR_LAST_TALKED && caughtHere) hideObject(a[1])
          break
        case 'addvar': vars[a[0]] = ((vars[a[0]] ?? 0) + a[1]) & 0xffff; break
        case 'subvar': vars[a[0]] = ((vars[a[0]] ?? 0) - a[1]) & 0xffff; break
        case 'copyvar': case 'setorcopyvar': vars[a[0]] = getVar(a[1]); break
        case 'compare_var_to_value': cmp = cmpOf(getVar(a[0]), a[1]); break
        case 'compare_var_to_var': cmp = cmpOf(getVar(a[0]), getVar(a[1])); break
        case 'compare_local_to_value': cmp = cmpOf(locals[a[0] & 3], a[1]); break
        case 'compare_local_to_local': cmp = cmpOf(locals[a[0] & 3], locals[a[1] & 3]); break
        case 'setflag': flags.add(a[0]); host.flagChanged?.(a[0], true); break
        case 'clearflag': flags.delete(a[0]); host.flagChanged?.(a[0], false); break
        case 'checkflag': cmp = flags.has(a[0]) ? 1 : 0; break
        case 'delay': await host.delay(a[0]); break
        case 'lock': case 'lockall': host.lock(); break
        case 'release': case 'releaseall': host.release(); break
        case 'faceplayer': host.facePlayer(); break
        case 'showmonpic': host.monPic?.(nat(getVar(a[0]))); break
        case 'hidemonpic': host.monPic?.(0); break
        case 'setwarp': pendingWarp = { group: a[0], map: a[1], warpId: a[2], x: a[3], y: a[4] }; break
        case 'showcontestpainting': await host.contest?.('painting', a[0]); break // tableau d'un concours : cadre, légende et effet de peinture
        case 'choosecontestmon': vars[0x8004] = (await host.contest?.('choose')) ?? PARTY_NOTHING_CHOSEN; break
        case 'startcontest': await host.contest?.('start'); break
        case 'showcontestresults': await host.contest?.('results'); break
        case 'contestlinktransfer': vars[0x8004] = 2; break // concours en réseau : jamais atteint sans lien (erreur de transmission)
        case 'createvobject': host.vobject?.('create', a[1], a[0], getVar(a[2]), getVar(a[3]), FACING[a[5]] ?? 'down'); break
        case 'turnvobject': host.vobject?.('turn', a[0], 0, 0, 0, FACING[a[1]] ?? 'down'); break // tourne le figurant (a[0] = numéro du script)
        case 'trainerbattle': {
          if (a[0] === 12 && host.hillBattle) {
            if (await host.hillBattle()) break
            return
          }
          if (a[0] === 9 && host.pyramidBattle) {
            const lost = await host.pyramidBattle()
            if (lost !== undefined) {
              if (lost !== null) cur = at(lost)
              break
            }
          }
          // a = [type, numéro du dresseur, 0, ...pointeurs en deux demi-mots]
          const ptr = (i: number): number => ((a[i] | (a[i + 1] << 16)) >>> 0)
          const id = a[1]
          // type 9 (combats du rival) : pas d'intro ; texte de victoire du joueur puis texte de sa défaite (le script continue quand même)
          const intro = a[0] === 3 || a[0] === 9 ? 0 : ptr(3)
          const defeat = a[0] === 3 || a[0] === 9 ? ptr(3) : ptr(5)
          const cont = a[0] === 1 || a[0] === 2 ? ptr(7) : a[0] === 6 || a[0] === 8 ? ptr(9) : 0 // 6/8 : doubles (après « il faut deux monstres »)
          lastTrainer = id
          // combats doubles (types 4, 6, 7, 8) : moins de 2 monstres en forme = texte « il faut deux monstres » (3e texte), le script s'arrête
          const dbl = a[0] === 4 || a[0] === 6 || a[0] === 7 || a[0] === 8
          const refuseDouble = async (): Promise<boolean> => {
            if (!dbl || !host.canDouble || (await host.canDouble())) return false
            await (host.showText ?? host.message)(textAt(ptr(7)))
            await host.waitButton?.()
            return true
          }
          // revanche : « Dresseurs reset » (dresseur battu depuis 6 h) ou Cherche VS (type 5/7 : la ROM a choisi l'équipe plus forte)
          const vsType = a[0] === 5 || a[0] === 7
          const rid = !flags.has(0x500 + id) ? 0 : vsType ? (host.vsRematch?.(id, flags) ?? 0) : (host.rematch?.(id, a[0], flags) ?? 0)
          if (rid) {
            if (await refuseDouble()) return
            // intro, combat, texte de défaite puis fin du script (comme une revanche de la ROM : pas de suite ni de cadeau)
            loop.decision()
            host.trainerSight?.(rid) // PlayTrainerEncounterMusic
            const rIntro = a[0] === 3 || a[0] === 9 ? 0 : ptr(3)
            if (rIntro) {
              await (host.showText ?? host.message)(textAt(rIntro))
              await host.waitButton?.()
            }
            const rWon = host.trainerBattle ? await host.trainerBattle(rid) : true
            if (!rWon) return
            flags.add(0x500 + rid)
            host.trainerBeaten?.(id, flags, true)
            if (defeat) {
              await (host.showText ?? host.message)(textAt(defeat))
              await host.waitButton?.()
            }
            return
          }
          if (!flags.has(0x500 + id)) {
            if (await refuseDouble()) return
            loop.decision()
            host.trainerSight?.(id)
            if (intro) {
              await (host.showText ?? host.message)(textAt(intro))
              await host.waitButton?.()
            }
            // deux dresseurs simples vus ensemble : l'intro du 2e, puis un seul combat contre les deux
            const b = dbl ? null : (host.pairWith?.(id) ?? null)
            const ptrB = (i: number): number => ((b![i] | (b![i + 1] << 16)) >>> 0)
            if (b && b[0] !== 3 && b[0] !== 9 && ptrB(3)) {
              await (host.showText ?? host.message)(textAt(ptrB(3)))
              await host.waitButton?.()
            }
            // rival avec soin après (a[2], bit 0 : le labo) : la défaite ne renvoie pas au Centre, le script continue et soigne
            const canLose = a[0] === 9 && (a[2] & 1) !== 0
            const won = !host.trainerBattle ? true : await (canLose ? host.trainerBattle(id, undefined, true) : host.trainerBattle(id, b ? b[1] : undefined))
            if (!won) {
              if (a[0] !== 9) return // défaite : le script s'arrête
              await (host.showText ?? host.message)(textAt(ptr(5))) // le rival gagne : l'histoire continue
              await host.waitButton?.()
              break
            }
            flags.add(0x500 + id)
            host.trainerBeaten?.(id, flags)
            if (b) {
              flags.add(0x500 + b[1]) // les deux dresseurs sont battus : aucun des deux ne relance le combat
              host.trainerBeaten?.(b[1], flags)
            }
            if (defeat) {
              await (host.showText ?? host.message)(textAt(defeat))
              await host.waitButton?.()
            }
            const defeatB = b ? ptrB(b[0] === 3 || b[0] === 9 ? 3 : 5) : 0
            if (defeatB) {
              await (host.showText ?? host.message)(textAt(defeatB))
              await host.waitButton?.()
            }
            if (cont) cur = at(cont) // script de victoire : seulement juste après le combat (déjà battu = on continue après la commande, comme la ROM)
          }
          break
        }
        case 'checktrainerflag': cmp = flags.has(0x500 + getVar(a[0])) ? 1 : 0; break
        case 'settrainerflag': flags.add(0x500 + getVar(a[0])); break
        case 'cleartrainerflag': flags.delete(0x500 + getVar(a[0])); break
        case 'givemon': vars[VAR_RESULT] = (await host.story?.('givemon', [nat(getVar(a[0])), a[1], a[2]])) ?? 0; break
        case 'giveegg': vars[VAR_RESULT] = (await host.story?.('giveegg', [nat(getVar(a[0]))])) ?? 0; break
        case 'gotobeatenscript': return // rien à enchaîner : ShouldTryGetTrainerScript ne rend jamais 1 (un seul dresseur à la fois)
        case 'additem': case 'removeitem': case 'checkitem': case 'checkitemspace': case 'addpcitem': case 'checkpcitem':
          vars[VAR_RESULT] = (await host.story?.(op, [getVar(a[0]), getVar(a[1])])) ?? 1
          break
        case 'checkitemtype': vars[VAR_RESULT] = (await host.story?.('checkitemtype', [getVar(a[0])])) ?? 1; break
        case 'op_c6': // bufferboxname : nom de la boîte du PC (variable 16 bits) dans le tampon a[0]
          buffers[a[0] % 3] = (await host.name?.('box', getVar(a[1] | ((a[2] ?? 0) << 8)))) ?? '...'
          break
        case 'bufferstdstring': buffers[a[0] % 3] = ir.stdStrings?.[getVar(a[1])] ?? ''; break
        case 'op_d4': { // nom de l'objet (variable 16 bits) dans le tampon a[0]
          const item = getVar(a[1] | ((a[2] ?? 0) << 8))
          buffers[a[0] % 3] = (await host.name?.('item', item)) ?? '...'
          break
        }
        case 'bufferitemnameplural': buffers[a[0] % 3] = (await host.name?.('item', getVar(a[1]), getVar(a[2] ?? 1))) ?? '...'; break // Émeraude : a = [tampon, objet, quantité]
        case 'adddecoration': vars[VAR_RESULT] = (await host.story?.('adddecoration', [getVar(a[0])])) ?? 0; break
        case 'bufferdecorationname': buffers[a[0] % 3] = (await host.name?.('decoration', getVar(a[1]))) ?? '...'; break
        case 'hidemoneybox': case 'showmoneybox': case 'updatemoneybox':
        case 'copyobjectxytoperm': break
        case 'playmoncry': host.cry?.(getVar(a[0]), getVar(a[1])); break
        case 'waitmoncry': await host.waitSound?.('cry'); break
        case 'setmaplayoutindex': host.setLayout?.(getVar(a[0])); break
        case 'random': vars[VAR_RESULT] = Math.floor(Math.random() * Math.max(1, a[0])); break
        case 'setrespawn': await host.story?.('setrespawn', [a[0]]); break
        case 'addmoney': case 'removemoney': await host.story?.(op, [a[0]]); break
        case 'checkmoney': vars[VAR_RESULT] = (await host.story?.('checkmoney', [a[0]])) ?? 1; break
        // jetons (salle de jeux) : checkcoins VAR (u16 en 2 octets), add/removecoins VAR_RESULT = 0 si fait, 1 sinon (scrcmd du jeu)
        case 'checkcoins': vars[a[0] | (a[1] << 8)] = (await host.story?.('checkcoins', [])) ?? 0; break
        case 'addcoins': case 'removecoins': vars[VAR_RESULT] = (await host.story?.(op, [getVar(a[0] | (a[1] << 8))])) ?? 1; break
        // décorations (bases secrètes, B4c) : pas encore de PC de décorations -> « pas de place » / « pas à toi », rien n'est payé
        case 'checkdecor': vars[VAR_RESULT] = (await host.story?.('checkdecor', [getVar(a[0])])) ?? 0; break
        case 'testdecoration': vars[VAR_RESULT] = 1; break // place dans l'inventaire : toujours
        case 'playslotmachine': await host.slotMachine?.(getVar(a[0])); break // machine à sous : chance de la machine (VAR_RESULT de GetSlotMachineId)
        case 'multichoice': case 'multichoicedefault': case 'multichoicegrid': {
          const opts = ir.multi?.[String(a[2])]
          const ignoreB = op === 'multichoicedefault' ? a[4] : a[3]
          loop.decision()
          const idx = opts && host.choose ? await host.choose(opts, !ignoreB) : opts ? 0 : 127
          vars[VAR_RESULT] = idx < 0 ? 127 : idx
          break
        }
        case 'mart': loop.decision(); await host.mart?.(ir.marts?.[String(a[0] - ROM_BASE)] ?? []); break
        case 'getpartysize': vars[VAR_RESULT] = (await host.story?.('getpartysize', [])) ?? 1; break
        case 'checkpartymove': vars[VAR_RESULT] = (await host.story?.('checkpartymove', [a[0]])) ?? 0; break
        case 'bufferspeciesname': buffers[a[0] % 3] = (await host.name?.('species', nat(getVar(a[1])))) ?? '...'; break
        case 'bufferitemname': buffers[a[0] % 3] = (await host.name?.('item', getVar(a[1]))) ?? '...'; break
        case 'buffermovename': buffers[a[0] % 3] = (await host.name?.('move', getVar(a[1]))) ?? '...'; break
        case 'bufferpartymonnick': buffers[a[0] % 3] = (await host.name?.('partymon', getVar(a[1]))) ?? '...'; break
        case 'buffernumberstring': buffers[a[0] % 3] = String(getVar(a[1])); break
        case 'bufferstring': buffers[a[0] % 3] = textAt(a[1]); break
        case 'message': case 'messageautoscroll': case 'messageinstant': case 'pokenavcall': case 'braillemessage': {
          // braille (Chambre scellée, Régis ; Îles Sevii : Grotte à Points, porte de l'Île 6) : texte relu en lettres à l'extraction
          // garde-fou : un script qui montre des dizaines de messages d'affilée boucle (menu d'une commande special non gérée)
          if (++messages > MAX_MESSAGES) {
            host.unsupported?.('LOOP')
            return
          }
          const ptr = a[0] === 0 ? words[0] : a[0]
          // sans attente, le même texte repart aussitôt en question (M. Marco) : la console n'en montre qu'un
          const [then, std2] = [code[cur.index], code[cur.index + 1]]
          if (then?.[0] === 'loadword' && then[1] === 0 && then[2] === ptr && std2?.[0] === 'callstd') break
          if (loop.shown(ptr, `${flags.size}|${cmp}|${JSON.stringify(vars)}|${buffers.join('|')}`)) {
            host.unsupported?.('LOOP') // même message, aucune décision du joueur entre-temps : le script tourne en rond
            return
          }
          // texte en RAM (msgbox gStringVar4, Tente de combat) : celui que le special précédent a préparé
          const text = withWords(fillDs(ptr >>> 24 === 2 ? buffers[3] : textAt(ptr), ds).replace(/\{STR([1-3])\}/g, (_m, n: string) => buffers[Number(n) - 1]))
          const said = agreeTalk ? agreePlayer(text, pronounOf(host)) : text
          if (host.showText) await host.showText(said)
          else await host.message(said)
          break
        }
        case 'yesnobox': loop.decision(); vars[VAR_RESULT] = (await host.yesNo()) ? 1 : 0; break
        case 'special':
          if (known(a[0])) loop.decision()
          if (a[0] === 312 || a[0] === EM_LEGENDARY_BATTLE || a[0] === EM_START_REGI_BATTLE || a[0] === EM_LATI_BATTLE) await startWild(true)
          else if (a[0] === CREATE_EVENT_MON) {
            wild = { species: nat(vars[0x8004] ?? 0), level: vars[0x8005] ?? 0, item: vars[0x8006] ?? 0 } // seteventmon des îles d'événement
          }
          else if (CAMERA_SPECIALS.spawn.includes(a[0])) host.camera?.spawn()
          else if (CAMERA_SPECIALS.remove.includes(a[0])) host.camera?.remove()
          else if (SIZE_SPECIALS.includes(a[0])) {
            // records de taille de la maison d'Atalanopolis : le record est dans une variable de script (départ 0x8000), tailles calculées par le principal
            const sp = a[0] === EM_SEEDOT_INFO || a[0] === EM_SEEDOT_COMPARE ? SEEDOT : LOTAD
            const rec = vars[SIZE_VAR[sp]] || DEFAULT_SIZE_RECORD
            const sizeOf = async (hash: number): Promise<number> => (await host.story?.('sizeof', [sp, hash])) ?? 0
            if (a[0] === EM_SEEDOT_INFO || a[0] === EM_LOTAD_INFO) {
              buffers[0] = (await host.name?.('species', nat(sp))) ?? '...'
              buffers[1] = rec === DEFAULT_SIZE_RECORD ? (ir.stdStrings?.[SIZE_HOLDER_KEY] ?? '???') : '{PLAYER}' // détenteur du record
              buffers[2] = formatSize(await sizeOf(rec), '.')
            } else {
              const slot = vars[VAR_RESULT] ?? PARTY_NOTHING_CHOSEN
              const r = slot === PARTY_NOTHING_CHOSEN ? COMPARE.none : ((await host.story?.('monsize', [slot, sp])) ?? COMPARE.wrongSpecies)
              if (r === COMPARE.none || r === COMPARE.wrongSpecies) vars[VAR_RESULT] = r
              else {
                const hash = r & 0xffff
                const size = await sizeOf(hash)
                buffers[1] = formatSize(size, '.')
                if (size <= (await sizeOf(rec))) vars[VAR_RESULT] = COMPARE.smaller
                else {
                  vars[SIZE_VAR[sp]] = hash
                  vars[VAR_RESULT] = COMPARE.larger
                }
              }
            }
          }
          else if (KANTO_SIZE_SPECIALS.includes(a[0]))
            await kantoSize(a[0], { vars, buffers, story: async (s, args) => (await host.story?.(s, args)) ?? 0, speciesName: async (n) => (await host.name?.('species', n)) ?? '...' })
          else if (a[0] === SET_HIDDEN_ITEM_FLAG && (host.sys ?? sysIds('firered')) === sysIds('firered')) {
            // SetHiddenItemFlag : drapeau VAR_0x8004 (objets cachés, portes à carte de la Sylphe)
            flags.add(vars[0x8004] ?? 0)
            host.flagChanged?.(vars[0x8004] ?? 0, true)
          }
          else if (a[0] === EM_STORE_PLAYER_COORDS) {
            const p = host.playerPos?.()
            vars[0x8004] = p?.x ?? 0
            vars[0x8005] = p?.y ?? 0
          }
          else if (a[0] === MAROWAK_SPECIAL) await marowakBattle()
          else if (a[0] === EM_BLENDER_RECORDS) {
            // records de vitesse du mixeur : tableau montré en message (la touche le ferme, comme la fenêtre du jeu)
            const rec = await Promise.all([0, 1, 2].map((k) => host.story?.('blenderrecord', [k]) ?? Promise.resolve(0)))
            await (host.showText ?? host.message)(recordsText(rec))
          }
          else if (a[0] === GAME_CLEAR_SPECIAL) {
            // GameClear : drapeaux « jeu fini » posés par la ROM, puis Panthéon et générique (l'hôte ramène le joueur chez lui)
            for (const f of (host.sys ?? sysIds('firered')).gameClear) {
              flags.add(f)
              host.flagChanged?.(f, true)
            }
            state.flags = [...flags].sort((x, y) => x - y)
            await host.ending?.()
          }
          else if (a[0] === ENABLE_NATIONAL_DEX) {
            // EnableNational{#Dex} (special 367) : le jeu pose le drapeau « dex national » (numéro propre à chaque moteur)
            const f = (host.sys ?? sysIds('firered')).nationalDex
            flags.add(f)
            host.flagChanged?.(f, true)
          }
          else if (a[0] === ROCK_SMASH_WILD) vars[VAR_RESULT] = host.rockSmash && (await host.rockSmash()) ? 1 : 0 // rocher cassé : combat sauvage joué, puis TRUE
          else if (a[0] === CH.hallWarp) {
            // DoContestHallWarp : la salle du concours choisie par setwarp, le script s'arrête avec le changement de carte
            if (pendingWarp) {
              await warpTo({ kind: 'warp', group: pendingWarp.group, map: pendingWarp.map, warpId: pendingWarp.warpId, x: pendingWarp.x, y: pendingWarp.y })
              return
            }
          }
          else if (a[0] === LEAD_GROUP || a[0] === JOIN_GROUP) {
            // guichet sans câble : le Croque-Baies se joue ici (écran de l'hôte), puis le script se termine
            await host.special(a[0], vars[0x8004] ?? 0, { vars, buffers, flags, trainer: lastTrainer })
            vars[VAR_RESULT] = LINKUP_END
          }
          else if (LINK_REFUSED.includes(a[0])) vars[VAR_RESULT] = LINKUP_FAILED // concours en réseau sans lien : la ROM annule proprement
          else if (a[0] === CH.multiplayerId) vars[VAR_RESULT] = MAX_LINK_PLAYERS // GetContestMultiplayerId : pas de lien
          else if (a[0] === CH.rand) vars[VAR_RESULT] = Math.floor(Math.random() * Math.max(1, vars[VAR_RESULT] ?? 1)) // GenerateContestRand : hasard modulo VAR_RESULT
          else if (a[0] === EM_WALDA_NAMING) vars[0x8004] = 2 // pas d'écran de saisie : « je trouverai ma propre phrase » (sortie prévue par la ROM)
          else if (a[0] === QUEST_LOG_STATE) vars[VAR_RESULT] = 0 // pas de rediffusion du journal : le script continue normalement
          else if (a[0] === EM_CABLE_CAR) {
            // CableCar : fondu au noir pendant le trajet, puis arrivée à la gare d'en face (VAR_0x8004 non nul = vers la Route 112)
            const dest = await host.cableCar?.((vars[0x8004] ?? 0) !== 0)
            if (dest) {
              let shown = false
              try {
                shown = (await host.cableCarScene?.((vars[0x8004] ?? 0) !== 0)) === true
              } catch {
                shown = false // la scène ne doit jamais bloquer le trajet
              }
              if (!shown) {
                await host.fade?.(1)
                await host.pause?.(CABLE_RIDE_MS)
              }
              await warpTo({ kind: 'cablecar', group: dest.group, map: dest.map, warpId: 255, x: dest.x, y: dest.y })
              return
            }
          }
          else if (a[0] === FERRY_SPECIAL) {
            // DoSeagallopFerryScene : le bateau part avec le joueur vers le port VAR_0x8006 (table ROM), le script s'arrête là
            const dest = await host.ferry?.(vars[0x8006] ?? 0)
            if (dest) {
              await warpTo({ kind: 'ferry', group: dest.group, map: dest.map, warpId: 255, x: dest.x, y: dest.y })
              return
            }
          }
          else if (LEAGUE_SPECIALS.includes(a[0]) || KANTO_FAN_SPECIALS.includes(a[0])) leagueCall(a[0])
          else if (a[0] === 141 && buffers[3]) {
            // ShowFieldMessageStringVar4 : affiche le texte préparé par le special précédent (ex. 185, entente à la pension)
            await (host.showText ?? host.message)(buffers[3])
            buffers[3] = ''
          } else {
            await host.special(a[0], vars[0x8004] ?? 0, { vars, buffers, flags, trainer: lastTrainer })
            if ((a[0] === OAK_RATING_SPECIAL || a[0] === BIRCH_RATING_SPECIAL) && buffers[3]) {
              // GetProfOaksRatingMessage affiche lui-même l'évaluation du dex (texte ROM choisi par l'hôte)
              await (host.showText ?? host.message)(buffers[3])
              buffers[3] = ''
            }
          }
          // écran de choix d'un monstre que l'hôte n'a pas : « annulé », sinon le script repart avec une case au hasard (ou boucle)
          if (!known(a[0]) && code && isPartyPick(code, cur.index - 1)) vars[VAR_PARTY_SLOT] = PARTY_CANCEL
          break
        case 'specialvar':
          // adaptateur sans fil : « branché » seulement au guichet du Coin Direct (avec le Pot Poudre), pour atteindre le Croque-Baies
          if (a[1] === WIRELESS && !reachesSpecial(ir, cur.script, cur.index, HAS_BERRY)) { vars[a[0]] = 0; break }
          if (a[1] === OUTCOME_SPECIAL) { vars[a[0]] = outcome; break }
          if (a[1] === FACING_SPECIAL || a[1] === FACING_DIRECTION) { vars[a[0]] = host.facing?.() ?? 1; break }
          if (a[1] === IS_NATIONAL_DEX) { vars[a[0]] = flags.has((host.sys ?? sysIds('firered')).nationalDex) ? 1 : 0; break }
          if (LEAGUE_SPECIALS.includes(a[1]) || KANTO_FAN_SPECIALS.includes(a[1])) { vars[a[0]] = (leagueCall(a[1]) ?? 0) & 0xffff; break }
          { const key = emRoomKey(a[1], vars, flags); if (key !== undefined) { vars[a[0]] = key; break } }
          if (known(a[1])) loop.decision(); vars[a[0]] = (await host.special(a[1], vars[0x8004] ?? 0, { vars, buffers, flags, trainer: lastTrainer })) & 0xffff; break
        default: {
          const show = async (t: string): Promise<void> => {
            const text = withWords(fillDs(t, ds))
            await (host.showText ?? host.message)(agreeTalk ? agreePlayer(text, pronounOf(host)) : text)
          }
          const done = await runDsOp(op, a, { vars, host, state: ds, flags, textAt, show, decision: () => loop.decision(), warp: warpTo })
          if (done === 'end') return
          if (!done) host.unsupported?.(op)
        }
      }
    }
    host.unsupported?.('MAX_STEPS') // le script boucle : on le coupe plutôt que de geler le jeu
  } finally {
    state.flags = [...flags].sort((x, y) => x - y)
  }
}
