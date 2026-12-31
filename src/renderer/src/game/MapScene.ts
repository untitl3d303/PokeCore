import { addPaddedSheet } from './paddedSheet'
import { rockTexture } from './rockFx'
import { EM_FISH_GFX } from '@shared/fishing'
import { takeVoyageCarry, type VoyageCarry, type VoyageReq } from './voyage'
import { berryFrame, berrySpriteId, type TreesView, type TreeView } from '@shared/berryTree'
import { plantPatchOf } from '@shared/sinnohBerries'
import { SinnohPlants } from './sinnohPlants'
import { beginMapTextures, mapTexture } from './mapTextures'
import { dropHitch } from './fpsControl'
import Phaser from 'phaser'
import { rescueSpawn } from '@shared/spawnRescue'
import { BLOB_KEY, SURF_HOP, SurfBlob } from './surfBlob'
import { CUT_TREE_ANIM, FIELD_POSE_ANIM, FIELD_POSE_GFX, ROCK_SMASH_ANIM, type BlobDir } from '@shared/fieldFx'
import { TILE_ANIM_MS, type Direction, type MapConnection, type ObjectEvent, type ViewBox, type WarpEvent } from '@shared/maps'
import type { Spawn, TransitionRequest } from '@shared/transition'
import { getBindings, isPaused, isRunHeld, runKeyPressed } from './controls'
import { onInputReset } from '../input/inputReset'
import { EMOTE_GLYPHS } from './emoteGlyphs'
import { playDsPc, type DsPcHandle } from './dsPcFx'
import { DoorFx } from './doorFx'
import { startSinnohAnim } from './sinnohAnimLayer'
import { johtoCostumeOn, johtoFloorStops, startJohtoDecor } from './johtoDecor'
import { bumpJohtoWall } from './johtoWalls'
import { stepJohtoArrow } from './sinnohHost/johtoProps'
import { rideEscalator } from './johtoEscalator'
import type { SinnohAnim } from '@shared/sinnohAnim'
import { playLavaPopOut, playLavaWarp } from './lavaFx'
import { decorSpriteSpots, onDecorSpriteChange } from './decorSprites'
import { matAt, runMat, runSandOrnament, type MatHost } from './secretBaseMatFx'
import { playSparkle } from './secretBaseSparkle'
import { LAVA_GEYSER, LAVA_HOLE } from '@shared/lavaFx'
import { playHealFx } from './healFx'
import type { HealFxMeta } from '@shared/healAnim'
import { FOLLOW_MOVEMENT } from '@shared/sinnohLooks'
import type { ObjectHome } from '@shared/scriptVm'
import { TICK_MS, type DoorInfo } from '@shared/doorAnim'
import { PC_FLASH_STATES, PC_FLASH_TICKS, pcBlocks, pcFlashBlock, pcPairs, pcScriptTile, type PcEffect } from '@shared/pcAnim'
import { advance, closeDialog, closeScriptDialog, getDialogState, isDialogOpen, openDialog, openDialogAuto, showDialogNow } from './dialogBus'
import { runFishing } from './fishingRun'
import { ARROW_WARP, SPIN_STOP, spinDir } from '@shared/spinTiles'
import { diveKind, forcedSlide, ICE, isWaterfall, underwaterCollision, waterfallBlocksStep, type SlideKind } from '@shared/dive'
import { rotatedFacing, rotatingMoves, type Dir as RotDir, type RotArrows } from '@shared/rotatingTiles'
import { FALL_WARP, STRENGTH_BUTTON, doorEnterable, isStepWarp } from '@shared/warpTiles'
import { moveIntent, newTurnState, releaseTurn, TURN_HOLD_MS } from '@shared/turnInPlace'
import { latestDirection, pushKey, removeKey } from '@shared/heldDirection'
const TELEPORT_TILES = [0x67, EM_ONLY | 0x0e] // comportements : dalle d'Aqua, dalle de l'arene d'Algatia (shared/gameProfile)
// Comportement de case -> départ animé de l'arène de Vermilava (numéros d'Émeraude : geyser 41 = EM_ONLY | 0x29, trou 104 = 0x68).
let lavaArrival = false // le départ en geyser vient de se faire : la carte suivante montre la sortie du nuage
function lavaKind(tile: number): 'geyser' | 'hole' | null {
  if (tile === (EM_ONLY | LAVA_GEYSER)) return 'geyser'
  return tile === LAVA_HOLE ? 'hole' : null
}
const SPIN_TURN = ['down', 'left', 'up', 'right'] as const
import { castRefusal, fishShift, type FishTexts, type Rod } from '@shared/fishing'
import { FishClock } from '@shared/fishClock'
import { DS_FISH_SHEET, DS_NOTICE_SHEET, dsFishShift, NOTICE_HOP, type DsFishInfo } from '@shared/fishingDs'

import type { MoveAct } from '@shared/movement'
import { playRayquazaScene } from './raySceneFx'
import { playCableCar, type CableCarData } from './cableCarFx'
import { VOBJ_BASE, type StageOp } from '@shared/scriptVm'
import type { TruckInfo } from '@shared/truckScene'
import { redirectWarps, type Redirect } from '@shared/sinnohTurnback'
import { startTruck } from './truckRun'
import { NURSE_GRAPHICS } from '@shared/nurse'
import { NURSE_BOW_FRAME } from '@shared/nurse'
import { mewStep } from '@shared/mewHide'
import { unysWildReset, unysWildStep } from '@shared/unysWild'
import { behaviorOfAttr, fluteFromRate, terrainOfAttr, newWildStepState, resetWildStep, wildMissed, wildStarted, wildStep, type WildKind } from '@shared/wild'
import { elevationAt, elevationBlocks, lastElevation, nextElevation, spriteDepth, startElevation, surfStep } from '@shared/elevation'
import { wallBlocks } from '@shared/tileWalls'
import { audio } from '../audio'
import { GhostLayer } from './ghosts'
import { attachStepFx, type StepFx } from './stepFxHost'
import { WeatherFx, flashRadii } from './weatherFx'
import { RotGateFx, type RotGatePayload } from './rotGateFx'
import { swapTile } from '@shared/tileSwap'
import type { RotGatePuzzle } from '@shared/rotatingGate'
import { FALLBACK_RADII, clampLevel, defaultFlashLevel, flashSpeed, flashUsedLevel, radiusOf, stepRadius } from '@shared/flash'
import { Follower } from './follower'
import { PARTNER_OBJ } from '@shared/johtoFollower'
import type { NpcSpot } from '@shared/npcSpots'
import { parkedNpcs } from '@shared/parkedNpcs'
import { centeredBounds, getRenderScale, setupMapCamera } from './gameScale'
import { openBounds } from './cameraBounds'
import { getMapRegion, getPlayRegion, type SceneryView } from './neighbors'
import { inUnys } from './unysTalk'
import { unysCast, unysSpotCell, unysSpotClear, unysSpotHere } from './unysSpots'
import { attachUnysField, unysRailKey, type SceneFocus } from './unysFieldScene'
import { ownsCell, pickNeighbor } from '@shared/mapFrame'
import { hasLift, liftAlong, liftAtFeet } from '@shared/lift'
import { liftOf, raise, nudge } from './liftSprite'
import { darknessRects } from './darkness'
import { startDayLight } from './dayLightFx'
import { startSharpDecor } from './sharpDecorLayer'
import { ensureAvatarTexture, mySkin } from './avatarTexture'
import type { PlayerState } from '@shared/coop/presence'
import { bikeRefusal, BIKE_TEXT, DS_RAMP, DS_SLOPE } from '@shared/bike'
import { ACRO_BIKE_SHEET, ACRO_BIKE_SHEET_GIRL, ACRO_SHEET_FRAMES, type BikeKind } from '@shared/bike'
import { ACRO_ARC, ACRO_FRAMES, acroAnimFrame, acroDecide, acroHistory, acroResolve, colOfBehavior, COL, isAcroOnlyTile, isBumpySlope, newAcroState, type AcroAnim, type AcroDo } from '@shared/acroBike'
import { EM_MUDDY_SLOPE, EM_ONLY } from '@shared/gameProfile'
import type { MapData } from '@shared/maps'
import { SinnohGym, type GymRide, type SinnohGymMap } from './sinnohGym'
import { MarshTram } from './marshTram'
import { GymLamps, LAMP_VEIL } from './gymLamps'
import { DsLift } from './dsLift'
import { drawVilla } from './villaRoom'
import { PLAYER_REACH } from '@shared/gymLamp'
import { DistortionScene, type DistortionState } from './distortionScene'
import { JohtoDenScene } from './johtoDenScene'
import { DS_WHIRLPOOL, whirlpoolSlide } from '@shared/johtoField'
import { slideIceBlock } from '@shared/johtoGymIce'
import { dsRoadText, onDsRoad, onRoadTile } from './dsRoad'
import { DS_BIKE_BRIDGE, DS_SURF_UNDER, DS_RAMP_EAST, DS_RAMP_WEST, climbsToward, isClimb } from '@shared/sinnohField'
import { canRun, gaitOf, GBA_FRAME_MS, poseFrame, stepMs, stepPose, type Gait } from '@shared/gait'
import { atMachTopSpeed, bikeBump, bikeGirl, bikeKind, dsBikeStep, dsFullSpeed, inHighGear, isCycling, machCoasting, machStep, machStop, setCycling, setHighGear } from './bikeState'
import { tr } from '@shared/lang/tr'
import { DEV_FAST_RATE, getDevMove } from '../dev/devMove'
import { afterStep, behaviorOf, flipsWalk, frameFor, nextAction, nextDelayMs, oppositeOf, startRun, withinRange, type NpcBehavior, type NpcRun } from '@shared/npcMove'
import { npcAlpha } from '@shared/npcMove'

const TILE = 16
const FLAT_DEPTH = 0.00002 // posé au sol : sur le décor et ses images animées, sous tout le monde
const STEP_MS = stepMs('walk') // 16 images GBA par case (ROM), PNJ compris
const LEDGE_DIRS: Direction[] = ['right', 'left', 'up', 'down'] // corniches 1 à 4
// Dernière sortie prise par un trou (chute) : les Îles Écume lancent alors leur courant (voir GameView).
let holeArrival = false
export function takeHoleArrival(): boolean {
  const was = holeArrival
  holeArrival = false
  return was
}
// Surf : reste actif d'une carte à l'autre (jusqu'à ce qu'on pose le pied sur la terre ferme).
let surfing = false
export function isSurfing(): boolean {
  return surfing
}
export function resetSurf(): void {
  surfing = false
  diving = false
}
// Sous l'eau (carte du fond) : planche du plongeur, ni Vélo ni Surf.
let diving = false
export function isDiving(): boolean {
  return diving
}
// Flash (shared/flash.ts) : niveau d'obscurité de la carte, rayons lus dans la ROM. Flash utilisé reste actif jusqu'à ce
// qu'on quitte les grottes sombres (comme le drapeau du jeu). Niveau posé à l'entrée de la carte (avant ses scripts),
// changé par setflashlevel (immédiat) ou animateflash (cercle animé, arène de Myokara).
let flash = false
let flashLevel = 0
let pyramidLight: number | null = null // Pyramide de Combat : rayon imposé (pixels), à la place des niveaux de Flash
export function setPyramidLight(r: number | null): void {
  pyramidLight = r
}
let flashAnim: { level: number; done: () => void } | null = null
let ownRadii: number[] | null = null // Unys : rayons du lieu ; là, Flash éclaire plus loin sans tout montrer
const radii = (): number[] => ownRadii ?? flashRadii() ?? FALLBACK_RADII
export function isFlashOn(): boolean {
  return flash
}
// Utilisation de Flash (menu de l'équipe) : cercle agrandi jusqu'au niveau du jeu (0 Rouge Feu, 1 Émeraude).
export function setFlash(on: boolean): void {
  flash = on
  if (on) void animateFlashLevel(flashUsedLevel(radii()))
}
// Entrée sur une carte, avant ses scripts (SetDefaultFlashLevel du jeu).
export function enterMapFlash(cave: boolean, own?: number[], kept?: boolean): void {
  ownRadii = (cave && own) || null
  if (kept !== undefined) flash = kept // Unys : la partie dit si Flash est encore actif
  if (!cave) flash = false
  flashAnim?.done()
  flashAnim = null
  flashLevel = defaultFlashLevel(radii(), cave, flash)
}
export function setFlashLevel(n: number): void {
  flashLevel = clampLevel(radii(), n)
}
export function animateFlashLevel(n: number): Promise<void> {
  flashAnim?.done()
  return new Promise((done) => {
    flashAnim = { level: clampLevel(radii(), n), done }
  })
}
// Carte sombre (niveau d'obscurité non nul) : sert au choix de la transition de combat, comme le jeu.
export function isDarkUnlit(): boolean {
  return flashLevel > 0
}
const FADE_MS = 160
const ENTER = 13
const F3 = 114
const ARROWS: Record<Direction, number> = { up: 38, down: 40, left: 37, right: 39 }
const FACING: Record<Direction, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0]
}

interface Npc {
  o: ObjectEvent
  sprite: Phaser.GameObjects.Sprite
  behavior: NpcBehavior
  home: { x: number; y: number }
  facing: Direction
  frames: number
  berry?: TreeView // arbre à baies : baie et stade courants
  moving: boolean
  stepFlip?: boolean
  pendingFace?: boolean // faceplayer reçu pendant un pas
  carried?: boolean // bateau venu de la carte de départ (trajet scripté) : numéro d'objet d'ailleurs
  rest?: MoveAct[] // marche scriptée arrêtée au bord de la carte (bateau) : la suite se joue sur la carte voisine
  run: NpcRun // motif de déplacement (allers-retours, séquences, rotation)
  nextAt: number
  z: number // hauteur précédente (previousElevation) : au-dessus ou sous le pont
  park?: { x: number; y: number } // case où il est rangé en attendant son script : pas dessiné là (shared/parkedNpcs)
}

// Une scène scriptée peut déplacer, cacher ou montrer n'importe quel objet : le joueur porte le numéro 255.
export const PLAYER_ID = 255

export interface SpriteImage {
  image: HTMLImageElement
  width: number
  height: number
  frames: number
  still?: boolean // objet inanimé : image 0 quelle que soit la direction
  drop?: number // pixels sous les pieds (Unys, décor à plat)
  flat?: boolean // posé au sol : sous les personnages
}

// Carte reliée par une « connexion » (bord de carte) : dessinée autour de la nôtre, praticable ; on y passe sans coupure.
// Horloge globale des décors animés : commune à toutes les cartes et à toutes les scènes.
const CLOCK_START = performance.now()

export interface NeighborView {
  group: number
  index: number
  ox: number // coin haut-gauche dans les cases de la carte actuelle (peut être négatif)
  oy: number
  width: number
  height: number
  collision: number[]
  ledges?: number[]
  elevations?: number[]
  wildAttr?: number[]
  reflect?: import('@shared/stepFxRules').ReflectMask
  blocked: Set<number> // cases occupées par un PNJ fixe (y * largeur + x)
  objects: ObjectEvent[] // PNJ de la voisine (dessinés immobiles, à leur case de départ)
  berry?: TreesView // arbres à baies de la voisine (Émeraude) : baie et stade par arbre
  owned?: number[] // cases du cadre qui sont bien à elle (MapData.owned)
  lift?: number[] // relief (MapData.lift / liftOver)
  liftOver?: number[]
  sprites: Record<number, SpriteImage>
  image: HTMLImageElement
  topImage: HTMLImageElement | null
  anim?: { image: HTMLImageElement; cells: { x: number; y: number }[]; phases: number; cols: number; slot?: number[]; tickMs?: number } | null // décor animé de la voisine
}

// Passage invisible d'une carte à l'autre (franchir un bord relié) : pas de fondu, direction gardée.
let seamless = false
let carryFacing: Direction | null = null
let carryZ = 3 // hauteur précédente gardée au passage d'un bord (carte en relief seulement)
let carryFlip = false
let carryStep = 0 // temps en trop du pas qui a passé le bord, donné au premier pas sur la nouvelle carte
// Défilement de la caméra au moment du passage (repère de la nouvelle carte) : la nouvelle scène part de la même vue
// et glisse vers la sienne si ses bornes diffèrent (sinon l'image saute d'un coup au changement de scène).
let carryScroll: { x: number; y: number } | null = null
const CAM_GLIDE_MS = 250
let holdNext = false // Sinnoh : un script est en train de changer de carte

export function isSeamlessPending(): boolean {
  return seamless
}

// Pas en cours vers la carte voisine : la nouvelle carte se prépare pendant ce pas et ne remplace l'ancienne qu'à son arrivée.
let borderStep: Promise<void> | null = null
export function waitBorderStep(): Promise<void> {
  return borderStep ?? Promise.resolve()
}

// Touches maintenues, gardées d'une carte à l'autre : la nouvelle scène sait tout de suite que B (course) et la flèche sont
// encore appuyées (sinon seule la dernière touche se répète et la course s'arrête au passage d'un bord).
const heldKeys = new Set<number>()
const keyOrder: number[] = [] // ordre de pression des touches (la direction la plus récente gagne)
let keysTracked = false
function trackKeys(): void {
  if (keysTracked) return
  keysTracked = true
  window.addEventListener('keydown', (e) => {
    if (isPaused()) return
    heldKeys.add(e.keyCode)
    pushKey(keyOrder, e.keyCode)
    if (!e.repeat && bikeKind() !== 'ds') runKeyPressed(e.keyCode) // Maj : bascule marche / course (à vélo : braquet)
  })
  window.addEventListener('keyup', (e) => {
    heldKeys.delete(e.keyCode)
    removeKey(keyOrder, e.keyCode)
  })
  // fenêtre quittée / reprise (Alt+Tab), menu ouvert ou fermé : plus aucune touche « coincée » (src/renderer/src/input/inputReset.ts)
  onInputReset(() => {
    heldKeys.clear()
    keyOrder.length = 0
  })
}

export interface MapSceneData {
  neighbors?: NeighborView[]
  owned?: number[] // 0 = case du cadre qui appartient à une voisine (comme hors de la carte)
  lift?: number[] // pixels dont les personnages sont affichés plus haut, par case
  liftOver?: number[] // idem pour qui passe au-dessus d'un pont
  view?: ViewBox // partie dessinée d'un intérieur : bornes de la caméra
  scenery?: SceneryView[] // décor autour de la carte (images seulement)
  daylight?: import('@shared/daylight').Daylight
  sinnohAnim?: SinnohAnim // Sinnoh : eau, fleurs, cascades en mouvement
  sharp?: { group: number; index: number } // carte DS : décor net à demander par pièces (sharpDecorLayer)
  johtoDecor?: import('@shared/johtoDecor').JohtoDecor // Johto : retouches de décor des arènes
  johtoState?: () => import('./johtoDecor').DecorState | null | undefined
  image: HTMLImageElement
  width: number
  height: number
  collision: number[]
  ledges?: number[]
  elevations?: number[] // hauteur de chaque case (plateaux de grotte, ponts) ; absent = aucune contrainte
  walls?: number[] // bords à sens unique (liserés de plateau), codes de @shared/tileWalls
  wildAttr?: number[] // par case : comportement | type de rencontre << 9 (1 terre, 2 eau), attributs ROM
  wildRates?: { land?: number; water?: number } // taux des tables sauvages de la carte
  unysWild?: import('@shared/unysWild').UnysClimbs // Unys : chance de rencontre, pas à pas
  reflect?: import('@shared/stepFxRules').ReflectMask // cases qui reflètent : pixels où le reflet se voit
  dark?: boolean
  bikeOk?: boolean // vélo permis sur cette carte (en-tête ROM) ; absent = permis
  bikeRoad?: number[] // Platine : cases de la Piste Cyclable
  counters?: number[]
  tide?: true // HeartGold : terrain qui change selon le jour (Lac Colère)
  headbuttTrees?: number[] // HeartGold : cases des arbres à Coup d'Boule
  pcs: { x: number; y: number; id?: number }[]
  pcFx?: PcEffect | null // blocs éteint / allumé du PC par lieu (ROM, cache pcEffect.json)
  warps: WarpEvent[]
  connections: MapConnection[]
  objects: ObjectEvent[]
  sprites: Record<number, SpriteImage>
  berryTrees?: TreesView // arbres à baies (Émeraude) : états au chargement de la carte
  surfBlobDirs?: BlobDir[] // monture de Surf (image par direction)
  spawn?: Spawn
  onPc?: () => void
  onPcClosed?: () => void
  onNurse?: () => void
  topImage?: HTMLImageElement | null // décor par-dessus le joueur (toits, cimes d'arbres)
  borderImage?: HTMLImageElement | null // blocs de bordure de la ROM, répétés hors de la carte (sinon fond noir)
  anim?: { image: HTMLImageElement; cells: { x: number; y: number }[]; phases: number; cols: number; slot?: number[]; tickMs?: number } | null // décor animé
  blocks?: number[] // blocs d'origine de la carte (bases secrètes : tapis et ballons)
  meta?: { image: HTMLImageElement; ids: number[]; coll: number[]; beh?: number[] } | null // blocs que les scripts peuvent poser (setmetatile)
  doors?: { info: DoorInfo; image: HTMLImageElement } | null // portes animées (ROM)
  stageOps?: StageOp[] // positions et apparitions décidées par les scripts de chargement de la carte
  onVoyage?: (v: VoyageReq) => Promise<void> // trajet scripté qui sort de la carte : carte d'arrivée, puis rend la main (absent = on s'arrête au bord)
  emerald?: boolean // moteur d'Émeraude
  warpArrival?: boolean // arrivée par une vraie porte (warp) : sur une porte sans animation, un pas vers le sud
  truck?: TruckInfo // camion de départ d'Émeraude (cartons décalés, scène d'arrivée)
  playTruck?: boolean // première arrivée : jouer la scène du camion
  flags?: number[] // drapeaux posés : un PNJ dont le drapeau est posé n'est pas là
  onSign?: (x: number, y: number, facing: Direction) => Promise<boolean> // panneau devant le joueur
  dsUnder?: boolean
  onGreet?: (name: string) => void // Souterrain : ami salué face à face
  onWall?: (x: number, y: number) => void // Souterrain : radar et fouille, face à un mur
  onMoved?: (x: number, y: number, facing: Direction, run?: boolean) => void // case atteinte (réseau coop : position des joueurs, allure)
  runShoes?: () => boolean // drapeau 0x82F : Chaussures de course reçues
  runOk?: boolean // en-tête de carte : course permise (absent = permise)
  onStep?: (x: number, y: number) => Promise<boolean> // case déclencheur sous les pieds
  onFrame?: () => Promise<boolean> // script de carte « à chaque image »
  // réponses immédiates (sans attendre) : faut-il lancer onStep / onFrame ? Sinon le joueur s'arrête une image à chaque pas
  hasStepScript?: (x: number, y: number) => boolean
  onPush?: (x: number, y: number, dir: Direction) => (() => Promise<boolean>) | null
  stepWeather?: (x: number, y: number) => void // case météo (Émeraude) : change la météo sans arrêter le joueur
  stepBehavior?: (behavior: number, x: number, y: number) => void // comportement de la case atteinte (sols fendus d'Émeraude)
  hasFrameScript?: () => boolean
  gates?: { pay: RotGatePayload; puzzle: RotGatePuzzle; orient: number[]; onTurn: (orient: number[]) => void } | null // portes tournantes (arène de Cimetronelle, Émeraude)
  canSpot?: (o: ObjectEvent) => Promise<boolean> // un dresseur qui te voit : vrai s'il n'a pas encore été battu
  canPair?: (a: ObjectEvent, b: ObjectEvent) => Promise<boolean> // Émeraude : deux dresseurs simples qui te voient ensemble = un seul combat double
  onTalk?: (o: ObjectEvent, facePlayer: () => void, pair?: ObjectEvent) => Promise<boolean> // lance le vrai script du PNJ (pair : 2e dresseur du combat à deux adversaires) ; faux = rien à jouer
  onTransition: (req: TransitionRequest) => Promise<(() => void) | null>
  fish?: (rod: Rod, roll: boolean) => Promise<{ ok: boolean; texts: FishTexts; ds?: DsFishInfo }> // pêche : l'eau a-t-elle des monstres ; roll = tirer celui qui mord
  onEncounter?: (where: { kind: WildKind; grass: boolean; beh?: number }) => void // grass : hautes herbes sous le joueur (décor de combat)
  unysSpot?: (x: number, y: number) => Promise<boolean> // Unys : le joueur arrive sur une tache
  repelTick?: () => Promise<boolean> // décompte d'un pas de Repousse ; true tant que l'effet dure
  encounterRate?: () => number // multiplicateur des rencontres (Flûte Noire 0,5 / Blanche 1,5)
  repelAllows?: (kind: WildKind) => Promise<boolean> // tire la rencontre ; false : le Repousse l'empêche (ou table vide)
  underwater?: boolean // carte du fond (plongée)
  diveTo?: { group: number; index: number }
  emergeTo?: { group: number; index: number }
  askDive?: (kind: 'dive' | 'emerge', x: number, y: number, sure?: boolean) => Promise<TransitionRequest | null> // question + destination ; null = on reste
  askWaterfall?: () => Promise<boolean> // face à une cascade en Surf : propose CASCADE
  askWhirlpool?: () => Promise<boolean> // Johto : face à un tourbillon en Surf : propose SIPHON
  askHeadbutt?: (x: number, y: number) => Promise<void> // Johto : face à un arbre de `headbuttTrees`
  askClimb?: () => Promise<boolean> // Sinnoh : face à un mur rocheux : propose ESCALADE
  dsGym?: MapData['dsGym'] // Sinnoh : mécanisme d'arène (rempli par la carte)
  dsLift?: MapData['dsLift'] // Platine : plateforme élévatrice
  liftMemo?: { get: () => number | undefined; set: (memo: number) => void } // salle et étage de son dernier arrêt
  dsVilla?: MapData['dsVilla'] // Sinnoh : meubles de la villa
  iceBlocks?: MapData['iceBlocks'] // Johto : blocs de glace à pousser
  dsFollow?: number // Johto : la créature suit-elle ici
  boulderHoles?: MapData['boulderHoles'] // Johto : trous à rochers
  gymClock?: () => number // Sinnoh : heure de l'horloge de Vestigion
  gymWater?: { get: () => number | undefined; set: (level: number) => void } // Sinnoh : niveau d'eau de Verchamps
  dsMarsh?: MapData['dsMarsh'] // Platine : tramway du Grand Marais, télé, jumelles
  tramStop?: () => number // arrêt où attend le tramway
  gymWon?: () => boolean // Sinnoh : badge d'Unionpolis obtenu (ses salles sont moins noires)
  dsBike?: 'gears' | 'fast' // vélo des jeux DS : deux braquets (Sinnoh) ou le grand seul (Johto)
  dsGear?: (high?: boolean) => boolean // Sinnoh : grand braquet enclenché ? (gardé dans la partie)
  canSurf?: () => Promise<boolean> // face à l'eau : propose SURF ; vrai = on se met à surfer
  strengthOn?: () => boolean // FORCE est active : les rochers se poussent
  dw?: import('@shared/distortion').DwData // Monde Distorsion : murs dépliés, sauts, rochers
  dwState?: () => DistortionState | null // Monde Distorsion : avancée et drapeaux de la partie
  boulderSwitch?: (x: number, y: number) => void // rocher posé sur un interrupteur (Route Victoire) : script de la case
  boulderFell?: (o: ObjectEvent) => void // un rocher est tombé dans un trou : drapeaux (caché ici, révélé en dessous)
}

// Mon skin dans ce jeu (écran « Mon personnage ») ; un déguisement de l'histoire passe devant.
const myLook = (scene: Phaser.Scene): ReturnType<typeof mySkin> => (johtoCostumeOn(scene) ? null : mySkin(getPlayRegion(), bikeGirl()))

function toDir(dx: number, dy: number): Direction {
  if (dx < 0) return 'left'
  if (dx > 0) return 'right'
  return dy < 0 ? 'up' : 'down'
}

export default class MapScene extends Phaser.Scene {
  private mapData!: MapSceneData
  private player!: Phaser.GameObjects.Sprite
  private stepGround?: StepFx // herbes, traces, éclaboussures, déguisements (stepFxHost)
  private unmasked = new Set<number>() // découverts à l'instant : leur « ! » est déjà passé
  private stills: { sprite: Phaser.GameObjects.Sprite; z: number }[] = [] // habitants des voisines (effets de terrain)
  private follower?: Follower // le 1er monstre de l'équipe qui suit le joueur
  private heroSheet = 0 // planche à pied du héros (Unys, début de partie : l'autre héros avant que la carte soit refaite)
  private playerSheet = false
  private dbg?: Phaser.GameObjects.Graphics
  private tx = 0
  private ty = 0
  private elev = 0 // hauteur du joueur (0 = sur une case de transition : peut aller partout)
  private zPrev = 3 // dernière hauteur hors cases 0 / 15 (previousElevation du jeu, lue par la pêche 0x805C7C0)
  private moving = false
  private spinning: Direction | null = null // glissade en cours (cases flèche) jusqu'à une case d'arrêt ou un mur
  private spinMs = 0 // temps de glissade : choisit le côté montré pendant la rotation
  // pas en cours, avancé à chaque image (plus de tween : enchaîner les pas sans image figée entre deux cases)
  private walk: { x0: number; y0: number; x1: number; y1: number; dur: number; t: number; jump: boolean; arc?: number; flat?: boolean; pose?: (frames: number) => void; done: () => void } | null = null
  private gym: SinnohGym | null = null
  private platform: DsLift | null = null
  distortion: DistortionScene | null = null // Monde Distorsion
  private den: JohtoDenScene | null = null // Ébènelle : plateformes sur la lave
  private iceDir: string | null = null // sens de la glissade en cours à Frimapic
  // Vélo Cross : machine d'états des figures, images GBA écoulées, temps de pédalé, réglage du prochain pas (durée, saut, images)
  private acro = newAcroState()
  private acroFrames = 0
  private acroT = 0
  private acroLive = false
  private stepFx: { dur: number; arc: number; flat?: boolean; pose?: (frames: number) => void } | null = null
  private surfBlob: SurfBlob | null = null
  private landing: (() => void) | null = null // fin du saut vers ou depuis la monture
  private camHop = 0 // hauteur du saut de Surf retirée de la vue
  private stepCarry = 0 // temps en trop du pas fini à cette image, donné au pas suivant
  private stepCarryFrame = -1
  private arrivalStepPending = false // arrivée par un bord relié : la case d'arrivée est testée une fois comme une fin de pas (déclencheur)
  private borderArrival = false // première image après un passage de bord : le pas s'enchaîne comme sur une même carte
  private repelActive = false // un Repousse est en cours (mis à jour à chaque pas)
  private locked = false
  private pan = { x: 0, y: 0 } // décalage de caméra demandé par une scène (camion qui secoue)
  private applyBounds: (() => void) | null = null
  private fishClock: FishClock | null = null // pêche en cours (images à 60 Hz)
  private fishSheet: string | null = null // planche du héros qui pêche
  private facing: Direction = 'down'
  private stepFlip = false
  private gait: Gait = 'walk' // allure du pas en cours (ROM : marche, course, vélo, Surf)
  private stepDur = 0 // durée du pas en cours (ms)
  private coast = false // vélo Course : case faite sur l'élan (aucune flèche tenue)
  private poseKey = ''
  private down = heldKeys
  private turn = newTurnState() // touche tapée = tourner, maintenue = avancer
  private turnStepAt = 0 // dernier demi-tour compté comme un pas
  private wantInteract = false
  private pressedAt = 0 // instant de l'appui : il ne compte pas pour une page de dialogue apparue après
  private wantBack = false // B : remonter à la surface (carte du fond)
  private climbing = false // CASCADE en cours : on monte les cases de cascade
  private slideKind: SlideKind | null = null // glissade imposée par la case (courant, glace, cascade)
  private nextFrameHook = 0
  private npcs: Npc[] = []
  private plants = new SinnohPlants(this) // plants de baies (Platine)
  private mapCv: Phaser.Textures.CanvasTexture | null = null
  private topCv: Phaser.Textures.CanvasTexture | null = null
  private animSprites = new Map<number, Phaser.GameObjects.Sprite>() // case (y * largeur + x) -> image animée
  private hiddenIds = new Set<number>()
  private doorFx: DoorFx | null = null
  private chains = new Map<number, Promise<void>>()

  constructor() {
    super('map')
  }

  init(data: MapSceneData): void {
    const set = new Set(data.flags ?? [])
    const objects = data.objects ?? []
    // un PNJ dont le drapeau est posé n'est pas là (mais un script peut le faire apparaître : addobject)
    this.hiddenIds = new Set(objects.filter((o) => o.flag !== 0 && set.has(o.flag)).map((o) => o.localId))
    this.mapData = { ...data, objects, sprites: data.sprites ?? {}, ...(data.underwater ? { collision: data.collision.map(underwaterCollision) } : null) }
    unysWildReset(this.wildState)
    resetWildStep(this.wildState) // chargement de carte : bonus et attente des rencontres remis à zéro (comme la ROM)
  }

  private wildState = newWildStepState()
  private devRate = 1 // course x4 (développement) : 4 pendant un pas accéléré
  private devMarked = false // partie déjà marquée non certifiable par une aide de déplacement

  private onKeyDown = (e: KeyboardEvent): void => {
    if (isPaused()) return
    this.pressedAt = e.timeStamp
    if ([32, 37, 38, 39, 40].includes(e.keyCode)) e.preventDefault()
    if (import.meta.env.DEV && e.keyCode === F3 && this.dbg) this.dbg.setVisible(!this.dbg.visible) // debug : pas dans la version des joueurs
    if (!e.repeat && (e.keyCode === ENTER || e.keyCode === getBindings().interact.code)) {
      this.wantInteract = true
    }
    if (!e.repeat && e.keyCode === getBindings().back.code && !isDialogOpen()) this.wantBack = true
    if (!e.repeat && [getBindings().back.code, getBindings().run.code].includes(e.keyCode) && !isDialogOpen()) this.shiftGear()
    // la touche B fait aussi avancer un dialogue (comme A)
    if (!e.repeat && e.keyCode === getBindings().back.code && isDialogOpen()) this.wantInteract = true
  }

  private makeSquare(key: string, color: number): void {
    const g = this.add.graphics()
    g.fillStyle(color, 1)
    g.fillRect(2, 2, 12, 12)
    g.lineStyle(1, 0xffffff, 1)
    g.strokeRect(2.5, 2.5, 11, 11)
    g.generateTexture(key, TILE, TILE)
    g.destroy()
  }

  /** Sinnoh : portes et décor animé calculés après l'affichage de la carte. */
  addMoving(doors: MapSceneData['doors'], anim?: SinnohAnim): void {
    if (anim) startSinnohAnim(this, anim)
    this.mapData.doors = doors
    if (doors && doors.info.cells.length > 0) this.doorFx ??= new DoorFx(this, doors.info, doors.image)
  }

  create(): void {
    const { image, width, height } = this.mapData
    beginMapTextures(this.textures)
    if (this.mapData.dsUnder) this.input.on('pointerdown', () => !this.locked && this.mapData.onWall?.(-1, -1)) // radar au clic
    if (this.mapData.sinnohAnim) startSinnohAnim(this, this.mapData.sinnohAnim)
    if (this.mapData.daylight) startDayLight(this, this.mapData.daylight)
    const sharp = this.mapData.sharp
    // pas au Monde Distorsion ; pas non plus sur un décor que les scripts redessinent (meta)
    if (sharp && !this.mapData.dw && !this.mapData.meta) startSharpDecor(this, { ...this.mapData, ...sharp })
    this.stills = []
    this.plants.clear()
    // décor autour : ajouté en premier, donc sous la carte et les voisines à profondeur égale
    for (const p of this.mapData.scenery ?? []) {
      for (const [img, depth] of [[p.image, 0], [p.topImage, 100]] as const) {
        if (!img) continue
        this.add.image(p.x * TILE, p.y * TILE, mapTexture(this.textures, img)).setOrigin(0, 0).setDepth(depth)
      }
    }
    const meta = this.mapData.meta
    if (meta) {
      if (this.textures.exists('map')) this.textures.remove('map')
      // le décor devient un canvas : setmetatile y redessine les blocs
      this.mapCv = this.textures.createCanvas('map', width * TILE, height * TILE)
      this.mapCv?.context.drawImage(image, 0, 0)
      this.mapCv?.refresh()
      if (this.textures.exists('map-top')) this.textures.remove('map-top')
      this.topCv = this.textures.createCanvas('map-top', width * TILE, height * TILE)
      if (this.mapData.topImage) this.topCv?.context.drawImage(this.mapData.topImage, 0, 0)
      this.topCv?.refresh()
      this.add.image(0, 0, 'map').setOrigin(0, 0)
      this.add.image(0, 0, 'map-top').setOrigin(0, 0).setDepth(100)
    } else {
      this.add.image(0, 0, mapTexture(this.textures, image)).setOrigin(0, 0)
    }
    if (!meta && this.mapData.topImage) {
      this.add.image(0, 0, mapTexture(this.textures, this.mapData.topImage)).setOrigin(0, 0).setDepth(100)
    }
    // cartes voisines (connexions) : dessinées autour de la nôtre, comme le vrai jeu
    for (const nb of this.mapData.neighbors ?? []) {
      for (const [img, depth] of [[nb.image, 0], [nb.topImage, 100]] as const) {
        if (!img) continue
        this.add.image(nb.ox * TILE, nb.oy * TILE, mapTexture(this.textures, img)).setOrigin(0, 0).setDepth(depth)
      }
      // PNJ de la voisine : visibles depuis notre carte (sinon ils « apparaissent » au passage du bord)
      const flags = new Set(this.mapData.flags ?? [])
      for (const o of nb.objects) {
        if ((o.flag !== 0 && flags.has(o.flag)) || o.x < 0 || o.y < 0 || !ownsCell(nb, o.x, o.y) || !npcAlpha(o.movement)) continue
        const bt = o.berryTree !== undefined ? nb.berry?.[o.berryTree] : undefined
        if (o.berryTree !== undefined && !bt) continue // sol vide : rien à dessiner
        const sp = nb.sprites[o.graphicsId]
        if (!sp) continue
        const key = `spr-${o.graphicsId}` // même numéro = même image dans toute la ROM : planche partagée avec nos PNJ
        addPaddedSheet(this.textures, key, sp.image, sp.width, sp.height)
        const feetY = (nb.oy + o.y) * TILE + TILE
        const still = this.add
          .sprite((nb.ox + o.x) * TILE + TILE / 2, feetY, key, bt ? berryFrame(bt.stage, 0) : frameFor(sp.still ? 1 : sp.frames, behaviorOf(o.movement).facing, null))
          .setOrigin(0.5, 1 - (sp.drop ?? 0) / sp.height)
          .setDepth(sp.flat ? FLAT_DEPTH : spriteDepth(feetY, o.elevation ?? 3))
        if (this.lifted()) raise(still, this.liftBetween(still, still, 0, o.elevation ?? 3))
        this.plants.add(o.graphicsId, still)
        this.stills.push({ sprite: still, z: o.elevation ?? 3 })
      }
    }
    this.startTileAnim()
    for (const nb of this.mapData.neighbors ?? []) this.addAnimSprites(nb.anim, nb.ox, nb.oy)
    const dr = this.mapData.doors
    this.doorFx = dr && dr.info.cells.length > 0 ? new DoorFx(this, dr.info, dr.image) : null

    this.makeSquare('player', 0xe11d48)
    this.makeSquare('npc', 0x2563eb)
    this.makeSquare('trainer', 0xf59e0b)

    for (const [id, s] of Object.entries(this.mapData.sprites)) {
      addPaddedSheet(this.textures, `spr-${id}`, s.image, s.width, s.height)
    }
    console.log(`Sprites chargés sur cette carte : ${Object.keys(this.mapData.sprites).length}`)
    console.log(`PNJ chargés sur cette carte : ${this.mapData.objects.length}`)
    console.log(`PNJ avec texte : ${this.mapData.objects.filter((o) => o.text).length}`)

    const parked = parkedNpcs(this.mapData)
    for (const o of this.mapData.objects) {
      // événements posés hors de la carte dans la ROM (vus : 3-25, 3-6, 3-16...) : jamais dessinés, ni obstacles, ni promeneurs
      if (this.isOutside(o.x, o.y)) this.hiddenIds.add(o.localId)
      const feetY = o.y * TILE + TILE
      if (o.graphicsId < 0) this.hiddenIds.add(o.localId) // image variable sans valeur : rien tant qu'addobject ne la donne pas
      else if (this.mapData.sprites[o.graphicsId] && this.textures.exists(`spr-${o.graphicsId}`)) {
        const n = this.addNpc(o)
        if (parked.has(o.localId)) {
          n.park = { x: o.x, y: o.y }
          n.sprite.setAlpha(0)
        }
      }
      else {
        this.add
          .image(o.x * TILE + TILE / 2, feetY, o.trainer ? 'trainer' : 'npc')
          .setOrigin(0.5, 1)
          .setDepth(spriteDepth(feetY, this.startZ(o)))
          .setVisible(!this.hiddenIds.has(o.localId))
      }
    }

    this.setBerryTrees(this.mapData.berryTrees ?? {})
    // scripts de chargement : positions et apparitions des objets (ex. le Prof. posté près de la porte du labo)
    for (const op of this.mapData.stageOps ?? []) {
      if (op.k === 'pos') this.setObjectPos(op.id, op.x, op.y)
      else if (op.k === 'warp') this.setWarpPos(op.index, op.x, op.y)
      else if (op.k === 'doors') this.setWarpDests(op.from, op.to)
      else if (op.k === 'home') this.setObjectHome(op.id, op.home, true)
      else if (op.k === 'show') this.showObject(op.id, op.on, op.gfx)
      else if (op.k === 'turn') this.turnObject(op.target, op.dir)
      else if (op.k === 'flag') this.flagChanged(op.flag, op.on)
      else if (op.k === 'meta') this.setMetatile(op.x, op.y, op.id, op.imp, op.attr, op.coll)
      else if (op.k === 'vobject') this.addVirtualObject(op.id, op.gfx, op.x, op.y, op.dir)
      else this.setObjectMovement(op.id, op.type)
    }

    const dbg = this.add.graphics().setDepth(5).setVisible(false)
    const dbgColors: Record<number, number> = { 1: 0xff0000, 2: 0x0000ff, 3: 0x00ff00 }
    this.mapData.collision.forEach((v, i) => {
      const color = dbgColors[v]
      if (color === undefined) return
      dbg.fillStyle(color, 0.45)
      dbg.fillRect((i % width) * TILE, Math.floor(i / width) * TILE, TILE, TILE)
    })
    this.dbg = dbg

    const arrived = seamless // arrivée par un bord relié : ni fondu ni changement de direction
    if (arrived && carryFacing) this.facing = carryFacing
    if (arrived) {
      this.stepFlip = carryFlip // le pied suivant alterne comme si la carte n'avait pas changé
      this.borderArrival = true
      dropHitch() // le temps de préparer la scène n'est pas rattrapé en accéléré
    }
    seamless = false
    carryFacing = null
    borderStep = null
    const wanted = this.mapData.spawn ?? this.findSpawn()
    const start = this.mapData.tide ? rescueSpawn(this.mapData, wanted) : wanted
    this.tx = start.x
    this.ty = start.y
    this.elev = startElevation(elevationAt(this.mapData, start.x, start.y))
    const z0 = elevationAt(this.mapData, start.x, start.y)
    if (z0 !== 0 && z0 !== 15) this.zPrev = z0
    else if (arrived && this.lifted()) this.zPrev = lastElevation(carryZ, z0, 0, !!this.mapData.liftOver) // pont traversé d'une carte à l'autre : on reste dessus
    else if (z0 === 15 && onRoadTile(this.mapData, start.x, start.y, 0)) this.elev = this.zPrev = 4 // partie reprise sur la Piste Cyclable : dessus, pas dessous
    this.playerSheet = this.mapData.sprites[0] !== undefined && this.textures.exists('spr-0')
    const { dsLift } = this.mapData
    this.platform = dsLift ? new DsLift(this, this.mapData, dsLift, start.x, start.y, this.mapData.liftMemo) : null
    const startFeetY = start.y * TILE + TILE
    this.player = this.add
      .sprite(start.x * TILE + TILE / 2, startFeetY, this.playerSheet ? 'spr-0' : 'player')
      .setOrigin(0.5, 1)
      .setDepth(spriteDepth(startFeetY, this.zPrev))
      .setVisible(!this.playerHidden)
    diving = !!this.mapData.underwater
    if (diving) setCycling(false)
    this.setPose(this.facing, null)
    if (this.lifted()) {
      const onFrame = (): void => this.applyLift()
      this.events.on('postupdate', onFrame)
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off('postupdate', onFrame))
    }
    // compagnon : rangé en Surf, à vélo et en mode spectateur
    this.follower = new Follower(this, this.player, start.x, start.y, this.facing, arrived, () => !surfing && !diving && !isCycling() && !this.spectating && !this.playerHidden)
    this.follower.area = this.mapData.dsFollow
    // effets sous les pieds : herbes, sable, eau, reflets, dresseurs déguisés
    this.stepGround = attachStepFx(this, {
      map: this.mapData,
      player: () => ({ sprite: this.player, walk: this.walk, elev: this.zPrev, bike: isCycling() }),
      npcs: () => this.npcs,
      stills: () => this.stills,
      follower: () => this.follower,
      ghosts: () => this.ghosts
    })
    // monture de Surf sous le joueur assis (planche de Surf de la ROM seulement)
    if (this.mapData.surfBlobDirs && this.textures.exists(BLOB_KEY))
      this.surfBlob = new SurfBlob(this, this.player, this.mapData.surfBlobDirs, () => ({ on: surfing && (this.player.texture.key === 'spr-2' || (!!this.fishClock && this.player.texture.key === this.fishSheet)), dir: this.facing }))
    // arrivée : en Surf sur une case d'eau (chute dans les courants des Îles Écume...), à pied ailleurs
    // (ROM FR 0x8055BE6 : MetatileBehavior_IsSurfable de la case d'arrivée -> état Surf)
    const startWater = this.mapData.collision[start.y * this.mapData.width + start.x] === 2
    if (startWater !== surfing && !this.isOutside(start.x, start.y)) {
      surfing = startWater
      if (surfing) setCycling(false)
      this.applySurfLook()
    }
    try {
      this.mapData.onMoved?.(this.tx, this.ty, this.facing) // réseau coop : ne doit pas empêcher le fondu d'arrivée
    } catch (e) {
      console.error('[coop] position', e)
    }
    const { dsGym } = this.mapData
    this.gym = dsGym ? new SinnohGym(this, this.mapData as SinnohGymMap, dsGym, (id, on) => this.showObject(id, on), (id) => !this.hiddenIds.has(id), this.mapData.gymClock?.() ?? 0, this.ty, (x, y) => !!this.objectAt(x, y) || (x === this.tx && y === this.ty), this.mapData.gymWater && { ...this.mapData.gymWater, start: [this.tx, this.ty] }, { player: () => this.player, person: (id) => this.npcOf(id)?.sprite }) : null
    this.marshTram = this.mapData.dsMarsh?.tram ? new MarshTram(this, this.mapData.dsMarsh.tram, this.mapData.tramStop?.() ?? 2) : null
    this.startLamps()
    drawVilla(this, this.mapData.dsVilla)
    this.joinGym()
    const den = this.mapData.johtoDecor?.den
    this.den = den ? new JohtoDenScene(this, {
      den, collision: this.mapData.collision, state: () => this.mapData.johtoState?.() ?? null, save: (s) => void window.api.setStory(s as Parameters<typeof window.api.setStory>[0]),
      player: () => this.player, follower: () => this.follower?.image, tile: () => ({ x: this.tx, y: this.ty }), put: (x, y) => this.dwPut(x, y), hold: (on) => { this.locked = on },
      lift: (x, y) => this.mapData.lift?.[y * this.mapData.width + x] ?? 0
    }) : null
    this.distortion = this.mapData.dw ? new DistortionScene(this, {
      dw: this.mapData.dw, collision: this.mapData.collision, width: this.mapData.width, image: image as CanvasImageSource,
      player: () => this.player, others: () => [...(this.follower?.image ? [this.follower.image] : []), ...(this.ghosts?.sprites() ?? [])], tile: () => ({ x: this.tx, y: this.ty }), state: () => this.mapData.dwState?.() ?? null,
      idle: () => !this.moving && !this.locked && !this.scriptHold, surfing: () => surfing,
      put: (x, y) => this.dwPut(x, y), leap: (x, y) => this.moveTo(x, y, true), hold: (on) => { this.locked = on },
      fire: (x, y) => this.mapData.boulderSwitch?.(x, y), show: (id, on) => this.showObject(id, on), move: (id, x, y) => this.setObjectPos(id, x, y),
      turn: (id, dir) => this.turnObject(id, dir), npc: (id) => this.npcOf(id)?.sprite,
      repose: () => { this.poseKey = ''; this.refreshPose() }
    }) : null
    if (this.follower) this.follower.view = this.seenDir
    this.arriveByDoor()
    this.arriveByStairs()
    this.arriveFromGeyser()
    this.syncDecorSprites()
    startJohtoDecor(this, this.mapData, (id) => (id === PLAYER_ID ? this.player : this.npcOf(id)?.sprite), () => this.refreshPose())
    const onDecor = (): void => this.syncDecorSprites()
    onDecorSpriteChange(onDecor)
    this.events.once('shutdown', () => onDecorSpriteChange(null, onDecor))
    const vc = takeVoyageCarry()
    if (vc) this.startVoyage(vc)
    const cam = this.cameras.main
    // la caméra peut aller voir les cartes voisines
    let x0 = 0
    let y0 = 0
    let x1 = width
    let y1 = height
    for (const nb of this.mapData.neighbors ?? []) {
      x0 = Math.min(x0, nb.ox)
      y0 = Math.min(y0, nb.oy)
      x1 = Math.max(x1, nb.ox + nb.width)
      y1 = Math.max(y1, nb.oy + nb.height)
    }
    for (const p of this.mapData.scenery ?? []) {
      x0 = Math.min(x0, p.x)
      y0 = Math.min(y0, p.y)
      x1 = Math.max(x1, p.x + p.image.width / TILE)
      y1 = Math.max(y1, p.y + p.image.height / TILE)
    }
    // hors de la carte et des voisines : blocs de bordure répétés comme le jeu (case x → bloc x mod largeur), sous tout le reste
    const bImg = this.mapData.borderImage
    if (bImg && bImg.width >= TILE && bImg.height >= TILE) {
      const bw = Math.round(bImg.width / TILE)
      const bh = Math.round(bImg.height / TILE)
      const PAD = 64 // cases autour : couvre la vue la plus large
      const sx = Math.floor((x0 - PAD) / bw) * bw
      const sy = Math.floor((y0 - PAD) / bh) * bh
      // créée petite puis agrandie : Phaser relit un canvas de la taille de départ (2500 x 2700 = 20 à 45 ms figées)
      this.add
        .tileSprite(sx * TILE, sy * TILE, bImg.width, bImg.height, mapTexture(this.textures, bImg))
        .setSize((x1 + PAD - sx) * TILE, (y1 + PAD - sy) * TILE)
        .setOrigin(0, 0)
        .setDepth(-1000)
    }
    setupMapCamera(cam)
    // carte plus petite que l'écran (intérieurs) : bornes élargies pour la centrer ; recalculé si la fenêtre/zoom change
    const applyBounds = (): void => {
      // Émeraude, carte reliée : caméra jamais bornée (comme le jeu), vue identique avant et après un passage de bord
      const region = getMapRegion() as string
      const open = (region === 'hoenn' || region === 'sinnoh') && (this.mapData.neighbors?.length ?? 0) > 0
      const v = this.mapData.view
      const [vw, vh] = [this.scale.gameSize.width / getRenderScale(), this.scale.gameSize.height / getRenderScale()]
      const b = !open && v ? centeredBounds(v.x, v.y, v.w, v.h, vw, vh) : open ? openBounds(x0 * TILE, y0 * TILE, (x1 - x0) * TILE, (y1 - y0) * TILE, 48 * TILE) : centeredBounds(x0 * TILE, y0 * TILE, (x1 - x0) * TILE, (y1 - y0) * TILE, vw, vh)
      cam.setBounds(b.x + this.pan.x, b.y + this.pan.y, b.w, b.h)
    }
    this.applyBounds = applyBounds
    applyBounds()
    this.scale.on('resize', applyBounds)
    // La carte est enlevée par scene.remove : Phaser n'émet alors que DESTROY (pas SHUTDOWN). Avant, l'écouteur restait
    // accroché à une caméra détruite : au redimensionnement suivant il plantait et coupait l'évènement avant la caméra de
    // la carte actuelle (caméra plus à la taille du canvas = image coupée / scindée, boucle arrêtée en rAF).
    const offBounds = (): void => {
      this.scale.off('resize', applyBounds)
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offBounds)
    this.events.once(Phaser.Scenes.Events.DESTROY, offBounds)
    if (this.lifted()) this.applyLift()
    cam.startFollow(this.player, false, 1, 1, 0, TILE / 2 + liftOf(this.player))
    cam.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, () => {
      const g = this.camGlide
      if (g) {
        const p = Math.min(1, g.t / CAM_GLIDE_MS)
        if (p >= 1) this.camGlide = null
        else {
          const e = 1 - p * p * (3 - 2 * p)
          const k = cam.zoom || 1
          cam.scrollX = Math.round((cam.scrollX + g.dx * e) * k) / k
          cam.scrollY = Math.round((cam.scrollY + g.dy * e) * k) / k
        }
      }
      // passage de bord en cours : vue de l'image qu'on va afficher, dans le repère de la carte d'arrivée
      if (seamless && this.carryOrigin) carryScroll = { x: cam.scrollX - this.carryOrigin.x, y: cam.scrollY - this.carryOrigin.y }
    })
    if (arrived && carryScroll) {
      // même vue que la dernière image de l'ancienne carte, puis glissade vers la vue de celle-ci
      const dx = carryScroll.x - cam.scrollX
      const dy = carryScroll.y - cam.scrollY
      if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) {
        this.camGlide = { dx, dy, t: 0 }
        cam.setScroll(carryScroll.x, carryScroll.y)
      }
    }
    carryScroll = null
    if (!arrived) cam.fadeIn(FADE_MS, 0, 0, 0)
    // obscurité dessinée en rectangles noirs autour d'un cercle (comme les fenêtres ligne par ligne de la GBA) :
    // ni masque ni mode de fusion, donc même rendu sur toutes les cartes graphiques. Redessinée à chaque image.
    this.lightGfx = this.add.graphics().setDepth(1000)
    this.lightR = radiusOf(radii(), flashLevel)

    // météo du terrain (ombre, brouillard) ; les sprites des joueurs ne sont pas assombris (palette « alt » du jeu)
    this.weatherFx = new WeatherFx(this, (o) => o === this.player || o.getData?.('player') === true, () => this.player, this.mapData.sharp && { ...this.mapData, ...this.mapData.sharp })
    if (this.mapData.gates) this.gateFx = new RotGateFx(this, this.mapData.gates.pay, this.mapData.gates.puzzle, TILE, this.mapData.gates.orient, this.mapData.gates.onTurn)
    trackKeys()
    window.addEventListener('keydown', this.onKeyDown)
    const cleanup = (): void => {
      window.removeEventListener('keydown', this.onKeyDown)
      closeDialog()
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup)
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup)
    if (this.mapData.truck)
      startTruck(this, this.mapData.truck, !!this.mapData.playTruck, {
        setMetatile: (x, y, id, imp) => this.setMetatile(x, y, id, imp),
        boxSprite: (id) => this.npcOf(id)?.sprite,
        setPan: (x, y) => this.setPan(x, y),
        lock: (on) => {
          this.locked = on
        }
      })
    if (inUnys()) attachUnysField(this, (f) => this.unysFocus(f), isSeamlessPending, (x, y, over) => liftAtFeet(this.mapData, this.mapData.neighbors ?? [], x, y, over ? 4 : 3))
  }

  // Unys en 3D : qui la vue suit, le saut compris dans sa position, le décalage de caméra et le noir des grottes.
  private unysFocus(f: SceneFocus): void {
    const w = this.walk
    f.sprite = (this.followed as Phaser.GameObjects.Sprite | null) ?? this.player
    f.hop = w && f.sprite === this.player ? Math.sin(Math.PI * Math.min(1, w.t / w.dur)) * (w.arc ?? (w.jump ? 8 : 0)) : 0
    f.hero = this.player
    f.pan = this.pan
    f.light = this.lightGfx
    f.doors = this.doorFx?.moves
  }

  // Décale la caméra de (x, y) pixels (SetCameraPanning du jeu) : bornes et point suivi bougent ensemble.
  private setPan(x: number, y: number): void {
    if (x === this.pan.x && y === this.pan.y) return
    this.pan = { x, y }
    this.cameras.main.setFollowOffset(-x, TILE / 2 - y + liftOf(this.followed ?? this.player))
    this.applyBounds?.()
  }

  // Objet camera des scripts (127) : la vue glisse case par case (vitesse du mouvement) puis revient au joueur.
  private camChain: Promise<void> = Promise.resolve()
  private camGen = 0
  private camOn = false
  cameraSpawn(): void {
    this.camOn = true
    this.camGen++
    this.camChain = Promise.resolve()
  }
  cameraMove(acts: MoveAct[]): void {
    const gen = this.camGen
    this.camChain = this.camChain.then(async () => {
      for (const a of acts) {
        if (gen !== this.camGen || !this.sys.isActive()) return
        if (a.k === 'delay') await this.sleep((a.frames * 1000) / 60)
        else if (a.k === 'walk' || a.k === 'jump') {
          const [dx, dy] = FACING[a.d]
          const n = a.k === 'jump' ? a.tiles : 1
          const ms = a.k === 'jump' && !a.frames ? 380 * n : (a.frames! * 1000) / 60
          const from = { ...this.pan }
          await new Promise<void>((done) => {
            this.tweens.addCounter({
              from: 0, to: 1, duration: Math.max(1, ms),
              onUpdate: (t) => { if (gen === this.camGen) this.setPan(Math.round(from.x + dx * TILE * n * (t.getValue() ?? 0)), Math.round(from.y + dy * TILE * n * (t.getValue() ?? 0))) },
              onComplete: () => done()
            })
          })
        }
      }
    })
  }
  cameraWait(): Promise<void> {
    return this.camChain
  }
  cameraRemove(): void {
    this.camGen++ // les glissades en cours s'arretent, la vue revient au joueur
    this.camChain = Promise.resolve()
    if (this.camOn && this.sys.isActive()) this.setPan(0, 0)
    this.camOn = false
  }

  private litPc: { x: number; y: number; id: number } | null = null
  private dsPc: DsPcHandle | null = null

  // PC qui s'allume : 5 changements d'écran espacés de 6 images (voir shared/pcAnim.ts).
  private pcTurnOn(pc: { x: number; y: number; id?: number }): Promise<void> {
    const id = pc.id ?? -1
    if ((getMapRegion() as string) === 'sinnoh') {
      return new Promise((resolve) => (this.dsPc = playDsPc(this, pc.x, pc.y, resolve)))
    }
    const pairs = pcPairs(this.mapData.pcFx)
    if (pcBlocks(pairs, id).length === 0) return Promise.resolve()
    this.litPc = { x: pc.x, y: pc.y, id }
    return new Promise((resolve) => {
      PC_FLASH_STATES.forEach((_, k) => {
        this.time.delayedCall((k + 1) * PC_FLASH_TICKS * TICK_MS, () => {
          this.setMetatile(pc.x, pc.y, pcFlashBlock(pairs, id, k), true)
          if (k === PC_FLASH_STATES.length - 1) resolve()
        })
      })
    })
  }

  // PC allumé / éteint par un script (PC de la chambre : specials 214-215, Émeraude 217-218) ; place = VAR_0x8004 (lieu du PC).
  // La case vient de la direction du joueur (comme la ROM) ; l'allumage clignote pendant que le script continue.
  scriptPc(on: boolean, place: number): void {
    const p = this.mapData.pcFx?.places[place]
    if (!p) return
    const t = pcScriptTile(this.tx, this.ty, this.facing)
    if (!on) {
      this.setMetatile(t.x, t.y, p.off, true)
      return
    }
    PC_FLASH_STATES.forEach((lit, k) => {
      this.time.delayedCall((k + 1) * PC_FLASH_TICKS * TICK_MS, () => this.setMetatile(t.x, t.y, lit ? p.on : p.off, true))
    })
  }

  // Fermeture du menu du PC : l'écran s'éteint tout de suite.
  pcTurnOff(): void {
    if (this.dsPc) {
      this.dsPc.close()
      this.dsPc = null
      audio.se('pcOff')
    }
    const p = this.litPc
    if (!p) return
    this.litPc = null
    audio.se('pcOff') // script du PC de la ROM : playse 3 puis special 215 (écran éteint)
    this.setMetatile(p.x, p.y, p.id, true)
  }

  // Soin au comptoir : l'infirmière se tourne vers la machine (comme le script de la ROM : face à gauche), les balles se posent,
  // les lumières clignotent, puis elle se retourne (face en bas). `image` absent : seulement le regard.
  async healMachine(n: number, image: HTMLImageElement, meta: HealFxMeta | undefined, fanfare: number): Promise<void> {
    await playHealFx(this, image, n, this.tx, this.ty, meta, fanfare)
  }

  async healEffect(n: number, image: HTMLImageElement | null, meta?: HealFxMeta): Promise<void> {
    const nurse = this.npcs.find((x) => x.o.graphicsId === NURSE_GRAPHICS)
    this.locked = true // le joueur reste en place jusqu'à la révérence
    const turn = (d: Direction): void => {
      if (!nurse) return
      nurse.facing = d
      this.poseNpc(nurse, null)
    }
    turn('left')
    await new Promise((r) => this.time.delayedCall(250, r))
    if (image) await playHealFx(this, image, n, this.tx, this.ty, meta)
    turn('down')
  }

  // Révérence de l'infirmière après le soin (Rouge Feu et DS ; Émeraude : son script la demande).
  async nurseBow(): Promise<void> {
    const nurse = this.npcs.find((x) => x.o.graphicsId === NURSE_GRAPHICS)
    if (!nurse) {
      this.locked = false
      return
    }
    await this.bow(nurse.sprite)
    this.locked = false
  }

  // Révérence : image penchée de la planche de l'infirmière (10e image, 32 tours entre deux poses de face, comme la ROM) ;
  // planche sans elle (DS) : petit mouvement vers le bas.
  private async bow(sprite: Phaser.GameObjects.Sprite): Promise<void> {
    if (sprite.texture.frameTotal > NURSE_BOW_FRAME + 1) {
      const before = sprite.frame.name
      sprite.setFrame(0)
      await this.sleep(8 * TICK_MS)
      sprite.setFrame(NURSE_BOW_FRAME)
      await this.sleep(32 * TICK_MS)
      sprite.setFrame(0)
      await this.sleep(8 * TICK_MS)
      sprite.setFrame(before)
      return
    }
    const y0 = sprite.y
    await new Promise<void>((r) => this.tweens.add({ targets: sprite, y: y0 + 2, duration: 250, yoyo: true, hold: 250, onComplete: () => r() }))
    sprite.y = y0
  }

  private pausedAt = -1000
  /** Vélo de Sinnoh : B passe d'un braquet à l'autre, même en roulant (pas sur un tremplin). */
  private shiftGear(): void {
    if (bikeKind() !== 'ds' || this.mapData.dsBike !== 'gears' || this.locked || this.scriptHold) return
    if (performance.now() - this.pausedAt < 150) return // ce B vient de fermer un menu
    if (this.rampDir(this.tx, this.ty)) return
    const high = !inHighGear()
    setHighGear(high)
    this.mapData.dsGear?.(high)
    audio.se(high ? 'gearHigh' : 'gearLow')
  }

  /** Sens d'un tremplin (Sinnoh), ou null. */
  private rampDir(x: number, y: number): Direction | null {
    const beh = this.behaviorAt(x, y)
    return beh === DS_RAMP_EAST ? 'right' : beh === DS_RAMP_WEST ? 'left' : null
  }

  /** Sur un tremplin : le vélo décolle tout seul, loin au grand braquet, d'une case au petit. */
  private rampLeap(): boolean {
    const dir = this.rampDir(this.tx, this.ty)
    if (!dir || dir !== this.facing || bikeKind() !== 'ds') return false
    const high = inHighGear()
    if (high) audio.se('bikeHop')
    this.stepFx = { dur: high ? DS_RAMP.leap : DS_RAMP.hop, arc: high ? 16 : 8 }
    this.moveTo(this.tx + (high ? 3 : 1) * FACING[dir][0], this.ty, true)
    return true
  }

  private lastBump = 0
  // « Toc » contre un mur, pas plus de trois fois par seconde.
  private bumpSound(): void {
    if (bikeKind() === 'ds') machStop() // un choc coupe l'élan
    const now = performance.now()
    if (now - this.lastBump < 350) return
    this.lastBump = now
    if (isCycling()) bikeBump() // Piste Cyclable : collisions comptées pendant le défi (Bike_TryAdvanceCyclingRoadCollisions)
    const [wx, wy] = FACING[this.facing]
    if (bumpJohtoWall(this, this.tx + wx, this.ty + wy)) return // Parmanie : le mur invisible s'allume
    audio.se('wallHit')
  }

  // Porte animée d'un script (opendoor / closedoor) ; sans image de porte à cet endroit, courte pause.
  doorAnim(open: boolean, x: number, y: number): Promise<void> {
    if (this.doorFx?.has(x, y)) return this.doorFx.play(x, y, open)
    if (open) audio.se('slidingDoor') // opendoor sans image de porte : la ROM joue quand même le son (18 quand la porte est introuvable)
    return new Promise((r) => this.time.delayedCall(180, r))
  }

  // Porte d'un script DS, désignée par sa case : la plus proche porte dessinée.
  scriptDoor(open: boolean, x: number, y: number): Promise<void> {
    const at = this.doorFx?.near(x, y)
    return this.doorAnim(open, at?.x ?? x, at?.y ?? y)
  }

  // Arrivée par une porte : le joueur est caché, la porte s'ouvre, il sort d'un pas, la porte se referme.
  private arriveByDoor(): void {
    const fx = this.doorFx
    if (!fx || !this.mapData.spawn || !fx.has(this.tx, this.ty)) return
    const below = this.mapData.collision[(this.ty + 1) * this.mapData.width + this.tx]
    if (this.isOutside(this.tx, this.ty + 1) || (below !== 0 && below !== 3)) return
    const dx = this.tx
    const dy = this.ty
    this.locked = true
    this.player.setVisible(false)
    this.facing = 'down'
    this.setPose('down', null)
    void (async () => {
      await fx.play(dx, dy, true)
      this.player.setVisible(!this.playerHidden)
      this.moveTo(dx, dy + 1, false)
      await new Promise((r) => this.time.delayedCall(STEP_MS + 30, r))
      await fx.play(dx, dy, false)
      this.locked = false
    })()
  }

  // Arrivée en haut du geyser de Vermilava : le joueur sort d'un nuage de cendre (la carte précédente l'a demandé).
  private arriveFromGeyser(): void {
    if (!lavaArrival) return
    lavaArrival = false
    if (!this.mapData.emerald || !this.mapData.warpArrival || this.locked) return
    this.locked = true
    void playLavaPopOut(this, this.tx * TILE + TILE / 2, this.ty * TILE + TILE / 2, this.player.depth + 0.0005, (hidden) => this.player.setVisible(!hidden && !this.playerHidden)).finally(() => {
      this.locked = false
    })
  }

  // Émeraude : arrivée sur une porte sans animation (escalier de maison, sortie de grotte) : le jeu fait faire un pas vers le sud
  // une fois le fondu fini (Task_ExitNonAnimDoor) ; le script « à chaque image » démarre seulement après, joueur une case plus bas.
  private arriveByStairs(): void {
    const d = this.mapData
    const sinnoh = (getMapRegion() as string) === 'sinnoh' // portes de maison comprises : elles n'ont pas d'animation ici
    if ((!d.emerald && !sinnoh) || !d.warpArrival || !d.spawn || this.borderArrival || this.doorFx?.has(this.tx, this.ty)) return
    const attr = d.wildAttr?.[this.ty * d.width + this.tx]
    if (attr === undefined || ((attr & 0x1ff) !== 0x60 && !(sinnoh && (attr & 0x1ff) === 0x69))) return
    const below = d.collision[(this.ty + 1) * d.width + this.tx]
    if (this.isOutside(this.tx, this.ty + 1) || (below !== 0 && below !== 3)) return
    // un script d'arrivée (stageOps « turn » du joueur) a donné un regard voulu : il est remis après le pas
    const turned = d.stageOps?.some((o) => o.k === 'turn' && o.target === PLAYER_ID) ? this.facing : null
    this.locked = true
    this.facing = 'down'
    this.setPose('down', null)
    const x = this.tx
    const y = this.ty
    this.time.delayedCall(FADE_MS + 40, () => {
      this.moveTo(x, y + 1, false)
      this.time.delayedCall(STEP_MS + 30, () => {
        if (turned) {
          this.facing = turned
          this.setPose(turned, null)
        }
        this.locked = false
      })
    })
  }

  // Eau, rives, cascades : les cases animées sont redessinées par-dessus la carte, une phase après l'autre.
  // Décor animé d'une carte (la nôtre ou une voisine, décalée de ox/oy cases). La phase vient d'une horloge globale
  // (temps depuis le lancement) : une carte qui devient la nôtre, ou qu'on retrouve après une porte, reste à la même image.
  private startTileAnim(): void {
    const a = this.mapData.anim
    const sprites = this.addAnimSprites(a, 0, 0)
    if (a && sprites) a.cells.forEach((c, i) => this.animSprites.set(c.y * this.mapData.width + c.x, sprites[i]))
  }

  private addAnimSprites(a: NeighborView['anim'], ox: number, oy: number): Phaser.GameObjects.Sprite[] | null {
    if (!a || a.cells.length === 0) return null
    const key = mapTexture(this.textures, a.image, TILE)
    const rows = Math.ceil((a.slot ? Math.max(...a.slot) + 1 : a.cells.length) / a.cols)
    const frameOf = (p: number, i: number): number => {
      const s = a.slot ? a.slot[i] : i
      return (p * rows + Math.floor(s / a.cols)) * a.cols + (s % a.cols)
    }
    const tick = a.tickMs ?? TILE_ANIM_MS
    const phaseNow = (): number => Math.floor((performance.now() - CLOCK_START) / tick) % a.phases
    let phase = phaseNow()
    const sprites = a.cells.map((c, i) => this.add.sprite((ox + c.x) * TILE, (oy + c.y) * TILE, key, frameOf(phase, i)).setOrigin(0, 0).setDepth(0.00001))
    this.time.addEvent({
      delay: Math.max(16, tick / 4), // plusieurs lectures par phase : le changement tombe à l'heure de l'horloge, sans dérive
      loop: true,
      callback: () => {
        const p = phaseNow()
        if (p === phase) return
        phase = p
        sprites.forEach((s, i) => s.setFrame(frameOf(p, i)))
      }
    })
    return sprites
  }

  private poseNpc(n: Npc, walk: 0 | 1 | null): void {
    if (plantPatchOf(n.o.graphicsId) >= 0) return // image posée par sinnohPlants
    if (n.o.berryTree !== undefined) {
      if (n.berry) n.sprite.setFrame(berryFrame(n.berry.stage, this.berryPhase)) // arbre : image selon le stade, 2 images en alternance
      return
    }
    const plain = n.frames === 1 && n.o.graphicsId >= 2000 // Sinnoh : poteau ou objet à une image, jamais en miroir
    n.sprite.setFlipX(!plain && (n.facing === 'right' || flipsWalk(n.frames, n.facing, walk)))
    n.sprite.setFrame(frameFor(n.frames, n.facing, walk))
  }

  // Fait regarder un PNJ vers le joueur (commande faceplayer des scripts).
  private facePlayerNpc(o: ObjectEvent): void {
    const n = this.npcs.find((x) => x.o === o)
    if (!n) return
    if (n.moving) {
      n.pendingFace = true // le PNJ est en plein pas : il se tournera vers le joueur dès qu'il s'arrête
      return
    }
    n.facing = oppositeOf(this.facing)
    this.poseNpc(n, null)
  }

  // Fait vivre les PNJ : regards autour de soi et promenades dans leur zone.
  /** Platine : l'état d'un plant vient de changer. */
  refreshPlants(): void {
    this.plants.refresh()
  }

  // Arbres à baies : états (arbre -> baie, stade) ; un sol vide n'est pas dessiné mais reste un obstacle qui répond au joueur
  setBerryTrees(trees: TreesView): void {
    for (const n of this.npcs) {
      const id = n.o.berryTree
      if (id === undefined) continue
      const t = trees[id]
      n.berry = t
      const key = t ? `spr-${berrySpriteId(t.berry)}` : ''
      if (t && this.textures.exists(key)) {
        n.o.graphicsId = berrySpriteId(t.berry)
        n.sprite.setTexture(key)
      }
      n.sprite.setVisible(!!t && this.textures.exists(key) && !this.hiddenIds.has(n.o.localId))
      this.poseNpc(n, null)
    }
  }

  private berryPhase = 0
  private berryNext = 0

  private updateNpcs(): void {
    const now = this.time.now
    if (now >= this.berryNext) {
      this.berryNext = now + 600
      this.berryPhase++
      for (const n of this.npcs) if (n.berry) this.poseNpc(n, null)
    }
    for (const n of this.npcs) {
      if (n.o.berryTree !== undefined || n.moving || now < n.nextAt || n.behavior.mode === 'still' || this.hiddenIds.has(n.o.localId)) continue
      n.nextAt = now + nextDelayMs(n.behavior, Math.random)
      const a = nextAction(n.behavior, Math.random, n.run)
      if (!a) continue
      n.facing = a.dir
      this.poseNpc(n, null)
      if (a.kind === 'turn') continue
      const [dx, dy] = FACING[a.dir]
      const tx = n.o.x + dx
      const ty = n.o.y + dy
      const elevN = elevationAt(this.mapData, n.o.x, n.o.y)
      // nageur : sur l'eau il reste sur l'eau (mêmes hauteurs que la case) ; un PNJ à pied n'y entre jamais
      const swims = this.mapData.collision[n.o.y * this.mapData.width + n.o.x] === 2
      const free = (swims ? this.isWaterFree(tx, ty, elevN) : this.isFree(tx, ty, false, elevN)) && !this.wallBetween(n.o.x, n.o.y, tx, ty) && !(tx === this.tx && ty === this.ty) && !this.warpAt(tx, ty)
      const ok = free && withinRange(n.home, n.o.x, n.o.y, a.dir, n.o.range)
      afterStep(n.behavior, n.run, ok)
      if (!ok) continue
      n.moving = true
      n.o.x = tx
      n.o.y = ty
      this.trackNpcZ(n, tx - dx, ty - dy)
      n.stepFlip = !n.stepFlip
      this.poseNpc(n, n.stepFlip ? 1 : 0)
      // pied pendant 3/4 du pas, puis debout (comme le joueur, shared/gait.ts stepPose)
      this.time.delayedCall(STEP_MS * 0.75, () => {
        if (n.moving && n.sprite.active) this.poseNpc(n, null)
      })
      this.tweens.add({
        targets: n.sprite,
        x: tx * TILE + TILE / 2,
        y: ty * TILE + TILE,
        duration: STEP_MS,
        onUpdate: () => n.sprite.setDepth(spriteDepth(n.sprite.y, n.z)),
        onComplete: () => this.endNpcMove(n)
      })
    }
  }

  // Place d'un PNJ bougé par un script, à garder dans la partie (shared/npcSpots) ; null : retiré ou se promène
  spotOf(id: number): NpcSpot | null | undefined {
    const n = this.npcOf(id)
    if (!n || n.carried || id === PARTNER_OBJ || id === this.partnerId || !this.mapData.objects.some((o) => o.localId === id)) return undefined
    return this.hiddenIds.has(id) || n.behavior.mode === 'wander' ? null : { x: n.o.x, y: n.o.y, dir: n.facing }
  }

  // Case où se trouve le joueur (sauvegarde manuelle).
  // VAR_FACING (variable 0x800C) : sens du joueur, comme dans le jeu (1 bas, 2 haut, 3 gauche, 4 droite).
  facingCode(): number {
    return { down: 1, up: 2, left: 3, right: 4 }[this.facing]
  }

  isDark(): boolean {
    return !!this.mapData.dark
  }

  // bonus des rencontres accumulé aux pas (Rouge Feu : compte aussi pour un rocher cassé)
  encounterBuff(): number {
    return this.wildState.buff
  }

  getFacing(): Direction {
    return this.facing
  }

  getTile(): { x: number; y: number } {
    return { x: this.tx, y: this.ty }
  }

  // Arrosoir : numéro de l'arbre à baies sur la case devant le joueur (même vide : on peut l'arroser une fois planté), null = aucun
  berryTreeInFront(): number | null {
    const [dx, dy] = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[this.facing]
    const n = this.npcs.find((x) => x.o.berryTree !== undefined && x.o.x === this.tx + dx && x.o.y === this.ty + dy && !this.hiddenIds.has(x.o.localId))
    return n?.o.berryTree ?? null
  }

  // Cherche VS : dresseurs présents (pas cachés) et leur case actuelle ; verrou du joueur pendant l'utilisation.
  seekerTrainers(): { localId: number; x: number; y: number; script: number }[] {
    return this.npcs.filter((n) => n.o.trainer && !this.hiddenIds.has(n.o.localId)).map((n) => ({ localId: n.o.localId, x: n.o.x, y: n.o.y, script: n.o.script }))
  }
  setLocked(on: boolean): void {
    this.locked = on
  }
  private movedAt = 0
  /** à l'arrêt depuis un instant (entre deux cases d'une marche, ne compte pas) */
  resting(): boolean {
    return !this.moving && performance.now() - this.movedAt > 300
  }
  // ni pas en cours, ni scène : le téléphone peut sonner
  isIdle(): boolean {
    return !this.locked && !this.scriptHold
  }

  // ---------- scènes scriptées (applymovement, addobject, fadescreen, warp...) ----------
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => this.time.delayedCall(Math.max(1, ms), resolve))
  }

  /** Case actuelle d'un personnage de la carte. */
  objectCell(id: number): { x: number; y: number } | null {
    const o = this.npcOf(id)?.o
    return o ? { x: o.x, y: o.y } : null
  }
  objectFacing = (id: number): Direction | undefined => this.npcOf(id)?.facing

  /** Vol des jeux DS : centre du joueur ; `shown` faux : joueur et compagnon effacés ; `held` : commandes bloquées. */
  flightHero(shown: boolean, held: boolean): { x: number; y: number } | null {
    if (!this.player?.active) return null
    this.locked = held
    this.player.setAlpha(shown ? 1 : 0)
    this.follower?.image?.setAlpha(shown ? 1 : 0)
    return { x: this.player.x, y: this.player.y - TILE - liftOf(this.player) }
  }

  // image d'un objet de la carte (scènes dessinées par l'hôte : départ du Paquebot)
  spriteOf(id: number): Phaser.GameObjects.Sprite | undefined {
    return this.npcOf(id)?.sprite
  }

  private npcOf(id: number): Npc | undefined {
    return this.npcs.find((n) => n.o.localId === id)
  }

  // Hauteur précédente d'un PNJ après un pas depuis (px, py) (ObjectEventUpdateElevation).
  private trackNpcZ(n: Npc, px: number, py: number): void {
    n.z = lastElevation(n.z, elevationAt(this.mapData, n.o.x, n.o.y), this.isOutside(px, py) ? 0 : elevationAt(this.mapData, px, py), !!this.mapData.liftOver)
  }

  // Hauteur de départ d'un objet : celle de sa case, ou celle de la ROM sur une case 0 / 15 (tablier au-dessus de l'eau...).
  private startZ(o: ObjectEvent): number {
    const t = this.isOutside(o.x, o.y) ? 0 : elevationAt(this.mapData, o.x, o.y)
    return t === 0 || t === 15 ? (o.elevation ?? 3) : t
  }

  // Profondeur d'un sprite déplacé par un script (joueur ou PNJ) : par ses pieds et sa hauteur.
  private depthOf(sprite: Phaser.GameObjects.Sprite): number {
    if (sprite === this.player) return spriteDepth(sprite.y, this.zPrev)
    return spriteDepth(sprite.y, this.npcs.find((n) => n.sprite === sprite)?.z ?? 3)
  }

  private tweenTo(sprite: Phaser.GameObjects.Sprite, x: number, y: number, ms: number, arc = 0): Promise<void> {
    return new Promise((resolve) => {
      const baseY = sprite.y
      this.tweens.add({
        targets: sprite,
        x,
        y,
        duration: Math.max(1, ms),
        onUpdate: (tw) => {
          sprite.setDepth(this.depthOf(sprite))
          if (arc) sprite.y = baseY + (y - baseY) * tw.progress - Math.sin(Math.PI * tw.progress) * arc
        },
        onComplete: () => resolve()
      })
    })
  }

  // Bulle d'émotion en pixels nets (16x16 comme sur la console) : fond blanc, contour noir, symbole rouge.
  private makeEmoteTexture(key: string, rows: string[]): void {
    const tex = this.textures.createCanvas(key, 16, 16)
    if (!tex) return
    const ctx = tex.getContext()
    const px = (x: number, y: number, c: string): void => {
      ctx.fillStyle = c
      ctx.fillRect(x, y, 1, 1)
    }
    for (let y = 0; y < 14; y++)
      for (let x = 0; x < 16; x++) {
        const corner = (x === 0 || x === 15) && (y === 0 || y === 13)
        if (corner) continue
        const edge = x === 0 || x === 15 || y === 0 || y === 13
        px(x, y, edge ? '#202020' : '#ffffff')
      }
    for (const [x, y] of [[7, 14], [8, 14], [7, 15]]) px(x, y, '#202020')
    px(8, 13, '#ffffff')
    rows.forEach((row, ry) => [...row].forEach((ch, rx) => ch === '#' && px(2 + rx, 2 + ry, '#e02020')))
    tex.refresh()
  }

  // Réglage « Dresseurs reset » : « ! » à demi transparent au-dessus des dresseurs prêts pour une revanche (posé dans update)
  private rematchIds: number[] = []
  private rematchDirty = false
  private rematchMarks = new Map<number, Phaser.GameObjects.Image>()
  setRematchMarks(ids: number[]): void {
    this.rematchIds = ids
    this.rematchDirty = true
  }

  private placeRematchMarks(): void {
    if (this.rematchDirty) {
      this.rematchDirty = false
      const want = new Set(this.rematchIds)
      for (const [id, img] of this.rematchMarks)
        if (!want.has(id)) {
          img.destroy()
          this.rematchMarks.delete(id)
        }
      const key = 'emote-!'
      if (want.size && !this.textures.exists(key)) this.makeEmoteTexture(key, EMOTE_GLYPHS['!'])
      for (const id of want)
        if (!this.rematchMarks.has(id)) this.rematchMarks.set(id, this.add.image(0, 0, key).setOrigin(0.5, 1).setAlpha(0.55).setDepth(49).setVisible(false))
    }
    for (const [id, img] of this.rematchMarks) {
      const n = this.npcOf(id)
      const show = !!n && n.sprite.active && n.sprite.visible && !this.hiddenIds.has(id)
      img.setVisible(show)
      if (n && show) img.setPosition(n.sprite.x, n.sprite.y - TILE * 1.4 - liftOf(n.sprite))
    }
  }

  // Bulle au-dessus d'un personnage. « ! » de la DS : image de la ROM, qui saute en apparaissant (un tour = deux images à 60 Hz).
  private bubbleAbove(sprite: Phaser.GameObjects.Sprite, glyph: string): Phaser.GameObjects.Image {
    const y = sprite.y - TILE * 1.4 - liftOf(sprite)
    const rom = `spr-${DS_NOTICE_SHEET}`
    const real = glyph === '!' && this.textures.exists(rom)
    const key = real ? rom : `emote-${glyph}`
    if (!this.textures.exists(key)) this.makeEmoteTexture(key, EMOTE_GLYPHS[glyph])
    const bubble = this.add.image(sprite.x, y, key, real ? 0 : undefined).setOrigin(0.5, 1).setDepth(this.lamps ? LAMP_VEIL + 1 : 50) // jamais dans le noir
    if (real) {
      let t = 0
      const hop = (): void => void (bubble.active && bubble.setY(y - NOTICE_HOP[t]))
      hop()
      this.time.addEvent({ delay: 1000 / 30, repeat: NOTICE_HOP.length - 2, callback: () => (t++, hop()) })
    }
    return bubble
  }

  private async emoteAbove(sprite: Phaser.GameObjects.Sprite, e: string): Promise<void> {
    const glyph = e === 'question' ? '?' : e === 'x' ? 'x' : e === 'doubleExclamation' ? '!!' : e === 'smile' ? 'heart' : '!'
    const bubble = this.bubbleAbove(sprite, glyph)
    // « ! » et « !! » de la DS : elle monte (7 tours) puis reste 30 tours, à 30 tours par seconde
    const ds = (getMapRegion() as string) === 'sinnoh' && (glyph === '!' || glyph === '!!')
    await this.sleep(ds ? 1267 : 780)
    bubble.destroy()
  }

  // Démarre une suite de mouvements sur un objet sans attendre (la suivante pour le même objet s'enchaîne).
  moveObject(target: number, acts: MoveAct[]): void {
    const prev = this.chains.get(target) ?? Promise.resolve()
    const pet = target === PARTNER_OBJ && this.follower?.scripted ? this.follower : null
    if (pet) return void this.chains.set(target, prev.then(() => pet.act(acts, () => this.facing, (s, e) => this.emoteAbove(s, e))))
    const npc = target === PLAYER_ID ? undefined : this.npcOf(target)
    if (npc && acts.some((a) => a.k === 'walk' || a.k === 'jump')) this.unpark(npc) // il part à pied
    this.chains.set(
      target,
      prev.then(async () => {
        // un PNJ en pleine promenade finit son pas avant que le script ne le déplace, puis la promenade attend la fin du script
        while (npc && npc.moving) await this.sleep(30)
        if (npc) {
          npc.moving = true
          npc.rest = undefined
        }
        try {
          let rest: MoveAct[] | null = null
          for (let i = 0; i < acts.length; i++) {
            if (this.mapData.onVoyage && this.leavesMap(target, acts[i])) {
              rest = acts.slice(i) // la suite sort de la carte : trajet de carte en carte (bateau)
              break
            }
            await this.doAct(target, acts[i])
          }
          if (rest && npc) npc.rest = rest
          else if (rest) await this.sail(rest)
        } catch (e) {
          console.error('Mouvement de script interrompu :', e) // une erreur ne doit pas bloquer tous les mouvements suivants de cet objet
        } finally {
          if (npc) this.endNpcMove(npc)
        }
      })
    )
  }

  // Johto : la créature suit-elle ? (question des scripts)
  async petOut(): Promise<boolean> {
    return (await this.follower?.out()) ?? false
  }

  private leavesMap(target: number, a: MoveAct): boolean {
    if (a.k !== 'walk' && a.k !== 'jump') return false
    const n = a.k === 'jump' ? a.tiles : 1
    const [dx, dy] = FACING[a.d]
    const npc = target === PLAYER_ID ? undefined : this.npcOf(target)
    const x = target === PLAYER_ID ? this.tx : npc?.o.x
    const y = target === PLAYER_ID ? this.ty : npc?.o.y
    return x !== undefined && y !== undefined && this.isOutside(x + dx * n, y + dy * n)
  }

  // Le joueur (caché, porté par le bateau) arrive au bord : la carte d'arrivée est chargée et la fin du trajet s'y joue.
  private async sail(rest: MoveAct[]): Promise<void> {
    await Promise.all([...this.chains.entries()].filter(([k]) => k !== PLAYER_ID).map(([, p]) => p)) // le bateau finit sa partie ici
    const b = this.npcs.find((n) => n.rest && n.rest.length > 0)
    await this.mapData.onVoyage?.({
      player: { x: this.tx, y: this.ty, rest, hidden: this.playerHidden },
      boat: b?.rest ? { x: b.o.x, y: b.o.y, rest: b.rest, localId: b.o.localId, graphicsId: b.o.graphicsId, frames: b.frames, still: b.frames <= 1, facing: b.facing } : undefined
    })
  }

  // Trajet repris sur la carte d'arrivée : joueur caché, bateau porté sous le même numéro d'objet, fin du trajet jouée.
  private startVoyage(c: VoyageCarry): void {
    this.playerHidden = c.player.hidden
    this.devSurf(false) // passager d'un bateau : la case d'eau où il arrive ne le met pas en Surf (il le restait à terre)
    this.player.setVisible(!c.player.hidden && !this.spectating)
    this.locked = true // verrou du script de départ, qui continue ici : levé par endVoyage
    this.voyageLock = true
    this.tx = c.player.x
    this.ty = c.player.y
    this.player.setPosition(c.player.x * TILE + TILE / 2, c.player.y * TILE + TILE)
    this.cameras.main.centerOn(this.player.x, this.player.y - TILE)
    const b = c.boat
    if (b && this.textures.exists(`spr-${b.graphicsId}`)) {
      const o: ObjectEvent = { localId: b.localId, graphicsId: b.graphicsId, x: b.x, y: b.y, trainer: false, sight: 0, script: 0, movement: 0, range: 0, flag: 0 }
      const feetY = b.y * TILE + TILE
      const sprite = this.add.sprite(b.x * TILE + TILE / 2, feetY, `spr-${b.graphicsId}`, 0).setOrigin(0.5, 1).setDepth(feetY / 1000)
      const npc: Npc = { o, sprite, behavior: behaviorOf(0), run: startRun(behaviorOf(0)), home: { x: b.x, y: b.y }, facing: b.facing, frames: b.still ? 1 : b.frames, moving: false, nextAt: Infinity, carried: true, z: 3 }
      this.npcs.unshift(npc) // devant un éventuel objet de la carte qui porterait le même numéro
      this.poseNpc(npc, null)
      this.moveObject(b.localId, b.tail)
    }
    this.moveObject(PLAYER_ID, c.tail)
    void this.waitMovement(0).then(c.done)
  }

  isCarried(id: number): boolean {
    return this.npcs.some((n) => n.carried && n.o.localId === id)
  }

  // Fin du script qui a mené le trajet : le joueur reprend la main.
  endVoyage(): void {
    if (!this.voyageLock) return
    this.voyageLock = false
    this.locked = false
  }

  // Fin d'un déplacement de PNJ (promenade ou script) : applique le « faceplayer » demandé pendant le pas.
  private endNpcMove(n: Npc): void {
    n.moving = false
    if (n.pendingFace) {
      n.pendingFace = false
      n.facing = oppositeOf(this.facing)
    }
    this.poseNpc(n, null)
  }

  waitMovement(target: number): Promise<void> {
    if (target === 0) return Promise.all([...this.chains.values()]).then(() => undefined)
    return this.chains.get(target) ?? Promise.resolve()
  }

  private async doAct(target: number, a: MoveAct): Promise<void> {
    const isPlayer = target === PLAYER_ID
    const npc = isPlayer ? undefined : this.npcOf(target)
    const sprite = isPlayer ? this.player : npc?.sprite
    if (!sprite) return
    const setFace = (d: Direction): void => {
      if (isPlayer) {
        this.facing = d
        this.setPose(d, null)
      } else if (npc) {
        npc.facing = d
        this.poseNpc(npc, null)
      }
    }
    const pose = (walk: 0 | 1 | null): void => {
      if (isPlayer) this.setPose(this.facing, walk)
      else if (npc) this.poseNpc(npc, walk)
    }
    const flipStep = (): 0 | 1 => {
      if (isPlayer) {
        this.stepFlip = !this.stepFlip
        return this.stepFlip ? 1 : 0
      }
      npc!.stepFlip = !npc!.stepFlip
      return npc!.stepFlip ? 1 : 0
    }
    const shift = (dx: number, dy: number): void => {
      if (isPlayer) {
        this.tx += dx
        this.ty += dy
        this.updateElevation(this.tx - dx, this.ty - dy)
      } else if (npc) {
        npc.o.x += dx
        npc.o.y += dy
        this.trackNpcZ(npc, npc.o.x - dx, npc.o.y - dy)
      }
    }
    const here = (): { x: number; y: number } => (isPlayer ? { x: this.tx, y: this.ty } : { x: npc!.o.x, y: npc!.o.y })
    const ms = (frames: number): number => (frames * 1000) / 60
    switch (a.k) {
      case 'face':
        setFace(a.d)
        return
      case 'facePlayer':
        if (npc) setFace(oppositeOf(this.facing))
        return
      case 'faceAway':
        if (npc) setFace(this.facing)
        return
      case 'walk': {
        setFace(a.d)
        const [dx, dy] = FACING[a.d]
        {
          const q = here()
          if (this.isOutside(q.x + dx, q.y + dy)) return // garde-fou : ne jamais sortir de la carte
        }
        shift(dx, dy)
        const p = here()
        pose(flipStep())
        await this.tweenTo(sprite, p.x * TILE + TILE / 2, p.y * TILE + TILE, ms(a.frames))
        pose(null)
        return
      }
      case 'inplace':
        setFace(a.d)
        pose(flipStep())
        await this.sleep(ms(a.frames))
        pose(null)
        return
      case 'jump': {
        setFace(a.d)
        const [dx, dy] = FACING[a.d]
        {
          const q = here()
          if (this.isOutside(q.x + dx * a.tiles, q.y + dy * a.tiles)) return // comme pour la marche : jamais hors de la carte
        }
        shift(dx * a.tiles, dy * a.tiles)
        const p = here()
        await this.tweenTo(sprite, p.x * TILE + TILE / 2, p.y * TILE + TILE, a.frames ? ms(a.frames) : 380 * a.tiles, 6)
        return
      }
      case 'jumpInPlace': {
        const p = here()
        await this.tweenTo(sprite, p.x * TILE + TILE / 2, p.y * TILE + TILE, a.frames ? ms(a.frames) : 300, 6)
        return
      }
      case 'delay':
        await this.sleep(ms(a.frames))
        return
      case 'visible':
        sprite.setVisible(a.on)
        if (a.on) sprite.setAlpha(1) // un invisible qui se montre (Devon Scope)
        if (a.on && npc) npc.park = undefined
        if (npc) {
          if (a.on) this.hiddenIds.delete(npc.o.localId)
          else this.hiddenIds.add(npc.o.localId)
        }
        return
      case 'emote':
        await this.emoteAbove(sprite, a.e)
        return
      case 'bow': // révérence de l'infirmière
        await this.bow(sprite as Phaser.GameObjects.Sprite)
        return
      case 'obstacle':
        // arbre coupé / rocher brisé : images 0 à 3 de l'objet (animation 1 de la ROM), puis le script le retire
        for (const [f, d] of a.kind === 'cut' ? CUT_TREE_ANIM : ROCK_SMASH_ANIM) {
          if (sprite.texture.frameTotal > f + 1) sprite.setFrame(f)
          await this.sleep(ms(d))
        }
        return
      default:
        return
    }
  }

  // addobject / removeobject
  // gfx : image prise par un objet à image variable (240-255) au moment de son addobject
  // arène de Sinnoh à plusieurs : la salle suit ce que les autres actionnent
  private joinGym(): void {
    if (!this.gym) return
    const door = [...this.mapData.warps].sort((a, b) => b.y - a.y)[0]
    if (!door) return
    this.gym.join({
      at: () => [this.tx, this.ty],
      idle: () => !this.moving && !this.locked && !this.scriptHold,
      carry: (x, y) => this.moveTo(x, y, false),
      ride: (r) => this.rideGym(r),
      settle: () => { this.elev = startElevation(elevationAt(this.mapData, this.tx, this.ty)) },
      home: [door.x, door.y - 1],
      presses: new Map(this.mapData.dsGym?.presses)
    }, this.events)
  }

  showObject(localId: number, visible: boolean, gfx?: number): void {
    if (localId === PLAYER_ID) {
      // hideobjectat LOCALID_PLAYER (salles de la Tente / Zone de combat d'Émeraude) : un faux joueur entre à sa place
      this.playerHidden = !visible
      this.player?.setVisible(visible && !this.spectating)
      return
    }
    if (visible && gfx !== undefined) this.setObjectGfx(localId, gfx)
    const n = this.npcOf(localId)
    if (!n) return
    if (visible) this.respawn(n)
    else this.gone.add(localId)
    if (visible) this.hiddenIds.delete(localId)
    else this.hiddenIds.add(localId)
    n.sprite.setVisible(visible)
    n.sprite.setPosition(n.o.x * TILE + TILE / 2, n.o.y * TILE + TILE)
    n.sprite.setDepth(spriteDepth(n.sprite.y, n.z))
  }

  // createvobject : figurant immobile du script (public des concours), sans texte ; recréé s'il existe déjà
  addVirtualObject(id: number, gfx: number, x: number, y: number, dir: Direction): void {
    const localId = VOBJ_BASE + id
    if (!this.mapData.sprites[gfx] || !this.textures.exists(`spr-${gfx}`)) return
    const old = this.npcOf(localId)
    if (old) {
      old.sprite.destroy()
      this.npcs = this.npcs.filter((n) => n !== old)
    }
    const movement = { up: 7, down: 8, left: 9, right: 10 }[dir]
    this.addNpc({ localId, graphicsId: gfx, x, y, trainer: false, sight: 0, script: 0, movement, range: 0, flag: 0 })
  }

  private addNpc(o: ObjectEvent): Npc {
    if (!this.sheets.has(o.localId)) this.sheets.set(o.localId, { x: o.x, y: o.y, movement: o.movement })
    const sp = this.mapData.sprites[o.graphicsId]
    const feetY = o.y * TILE + TILE
    const b = behaviorOf(o.movement)
    const sprite = this.add
      .sprite(o.x * TILE + TILE / 2, feetY, `spr-${o.graphicsId}`, 0)
      .setOrigin(0.5, 1 - (sp.drop ?? 0) / sp.height)
      .setDepth(sp.flat ? FLAT_DEPTH : spriteDepth(feetY, this.startZ(o)))
      .setVisible(!this.hiddenIds.has(o.localId))
      .setAlpha(npcAlpha(o.movement)) // type invisible : là, sans être dessiné
    const npc: Npc = { o, sprite, behavior: b, run: startRun(b), home: { x: o.x, y: o.y }, facing: b.facing, frames: sp.still ? 1 : sp.frames, moving: false, nextAt: this.time.now + nextDelayMs(b, Math.random), z: this.startZ(o) }
    this.npcs.push(npc)
    this.poseNpc(npc, null)
    this.plants.add(o.graphicsId, sprite)
    return npc
  }

  // Nouvelle image d'un objet (removeobject + addobject après que la variable d'image a changé, comme le jeu qui recrée l'objet)
  private setObjectGfx(localId: number, wanted: number): void {
    // image absente de la carte (le joueur qui se range avec les concurrents : image du héros de la partie) : le héros
    const has = (g: number): boolean => !!this.mapData.sprites[g] && this.textures.exists(`spr-${g}`)
    const gfx = has(wanted) ? wanted : 0
    const sp = this.mapData.sprites[gfx]
    const key = `spr-${gfx}`
    if (!sp || !this.textures.exists(key)) return
    const n = this.npcOf(localId)
    if (n) {
      if (n.o.graphicsId === gfx) return
      n.o.graphicsId = gfx
      n.sprite.setTexture(key, 0)
      n.frames = sp.still ? 1 : sp.frames
      this.poseNpc(n, null)
      return
    }
    const o = this.mapData.objects.find((x) => x.localId === localId)
    if (!o || o.graphicsId >= 0) return // déjà dessiné en carré : on ne le double pas
    o.graphicsId = gfx
    this.addNpc(o)
  }

  // setmetatile : remplace le bloc (x, y) par le bloc `id` (dessin + collision). Sans effet si le bloc n'a pas été extrait.
  // attr / coll : comportement et collision de la case quand c'est une autre mise en page (setmaplayoutindex)
  setMetatile(x: number, y: number, id: number, impassable: boolean, attr?: number, coll?: number): void {
    const meta = this.mapData.meta
    const k = meta ? meta.ids.indexOf(id & 0x3ff) : -1
    if (!meta || k < 0 || this.isOutside(x, y) || !this.mapCv || !this.topCv) return
    const px = x * TILE
    const py = y * TILE
    this.curBlocks.set(y * this.mapData.width + x, id & 0x3ff)
    this.mapCv.context.drawImage(meta.image, k * 16, 0, 16, 16, px, py, 16, 16)
    this.topCv.context.clearRect(px, py, 16, 16)
    this.topCv.context.drawImage(meta.image, k * 16, 16, 16, 16, px, py, 16, 16)
    this.mapCv.refresh()
    this.topCv.refresh()
    swapTile(this.mapData, meta, y * this.mapData.width + x, id, impassable, attr, coll)
    if (this.mapData.underwater) this.mapData.collision[y * this.mapData.width + x] = underwaterCollision(this.mapData.collision[y * this.mapData.width + x])
    const a = this.animSprites.get(y * this.mapData.width + x)
    if (a) a.setVisible(false) // l'ancien bloc animé laisse la place au nouveau
  }

  // Lumières de la Ligue : redessine les cases éclairées avec l'image `frame` de la bande ; false = carte pas prête.
  paintLight(img: HTMLImageElement, light: { ids: number[]; cells: { x: number; y: number; id: number }[] }, frame: number): boolean {
    if (!this.mapCv || !this.topCv) return false
    for (const c of light.cells) {
      const k = light.ids.indexOf(this.curBlocks.get(c.y * this.mapData.width + c.x) ?? c.id)
      if (k < 0) continue
      this.mapCv.context.drawImage(img, k * 16, frame * 32, 16, 16, c.x * TILE, c.y * TILE, 16, 16)
      this.topCv.context.clearRect(c.x * TILE, c.y * TILE, 16, 16)
      this.topCv.context.drawImage(img, k * 16, frame * 32 + 16, 16, 16, c.x * TILE, c.y * TILE, 16, 16)
    }
    this.mapCv.refresh()
    this.topCv.refresh()
    return true
  }

  // Tapis et ballons des bases secrètes : réaction à l'arrivée sur la case (shared/secretBaseMats).
  private curBlocks = new Map<number, number>()
  private matHost(): MatHost {
    const baseY = this.player.y
    return {
      active: () => this.sys.isActive(),
      frames: (n) => this.sleep((Math.max(1, n) * 1000) / 60),
      blockAt: (bx, by) => this.curBlocks.get(by * this.mapData.width + bx) ?? this.mapData.blocks?.[by * this.mapData.width + bx],
      setBlock: (bx, by, id, imp) => this.setMetatile(bx, by, id, imp ?? false),
      sparkle: (sx, sy, frames) => void playSparkle(this, sx * TILE + TILE / 2, sy * TILE + 4, this.player.depth + 0.001, frames),
      here: (hx, hy) => this.tx === hx && this.ty === hy && !this.moving && this.player.y === baseY,
      locked: () => this.locked,
      se: (n) => void audio.playSe(n),
      lock: (on) => {
        this.locked = on
      },
      pose: (dir) => this.setPose(dir, null),
      lift: (dy) => this.player.setY(baseY + dy),
      facing: () => this.facing
    }
  }
  private matStep(x: number, y: number): void {
    const attr = this.mapData.wildAttr?.[y * this.mapData.width + x]
    const kind = attr === undefined || !this.mapData.emerald ? null : matAt(attr & 0x1ff)
    if (!kind) return
    void runMat(kind, x, y, this.matHost())
  }
  // Comportement et bloc de la case à cet instant (décorations posées comprises).
  tileNow(x: number, y: number): { beh: number; block: number | undefined } {
    const i = y * this.mapData.width + x
    return { beh: (this.mapData.wildAttr?.[i] ?? 0) & 0x1ff, block: this.curBlocks.get(i) ?? this.mapData.blocks?.[i] }
  }
  // Ornement de sable de la base : A devant le pied de l'ornement (case x, y).
  sandOrnament(x: number, y: number): Promise<void> {
    return runSandOrnament(x, y, this.matHost())
  }

  // Poupées et coussins de la base (decorSprites) : redessinés d'après la liste du moment ; chacun bloque sa case comme un objet.
  private decorSprites: Phaser.GameObjects.Sprite[] = []
  private decorBlocked = new Map<number, number>()
  syncDecorSprites(): void {
    for (const s of this.decorSprites) s.destroy()
    this.decorSprites = []
    const w = this.mapData.width
    for (const [i, prev] of this.decorBlocked) this.mapData.collision[i] = prev
    this.decorBlocked.clear()
    for (const d of decorSpriteSpots()) {
      const key = `spr-${d.gfx}`
      if (!this.mapData.sprites[d.gfx] || !this.textures.exists(key) || this.isOutside(d.x, d.y)) continue
      const feetY = d.y * TILE + TILE
      this.decorSprites.push(this.add.sprite(d.x * TILE + TILE / 2, feetY, key, 0).setOrigin(0.5, 1).setDepth(feetY / 1000))
      const i = d.y * w + d.x
      if (!this.decorBlocked.has(i)) this.decorBlocked.set(i, this.mapData.collision[i])
      this.mapData.collision[i] = 1
    }
  }

  // Platine, Grand Marais : le wagon vient (false) ou emporte le joueur ; true = il a fini dans une autre zone
  private marshTram: MarshTram | null = null
  marshData(): MapData['dsMarsh'] {
    return this.mapData.dsMarsh
  }
  async tramRun(from: number, to: number, ride: boolean): Promise<boolean> {
    if (!this.marshTram) return false
    if (!ride) return this.marshTram.call(from, to).then(() => false)
    await this.marshTram.ride(from, to, { player: () => this.player, tile: () => ({ x: this.tx, y: this.ty }), put: (x, y) => this.dwPut(x, y) })
    return this.leaveByTram()
  }
  private leaveByTram(): boolean {
    if (!this.marshTram || !this.isOutside(this.tx, this.ty) || !this.neighborAt(this.tx, this.ty)) return false
    this.setScriptHold(true)
    this.crossBorder(Promise.resolve())
    return true
  }

  // Monde Distorsion : le joueur change de surface sans marcher
  dwPut(x: number, y: number): void {
    this.tx = x
    this.ty = y
    this.player.setPosition(x * TILE + TILE / 2, y * TILE + TILE).setDepth(spriteDepth(y * TILE + TILE, this.zPrev))
    this.follower?.snapUnder(x, y)
    this.mapData.onMoved?.(x, y, this.facing)
  }

  setObjectPos(localId: number, x: number, y: number): void {
    const n = this.npcOf(localId)
    if (!n) {
      // pas encore dessiné (image variable sans valeur) : addobject le créera à cette case
      const o = this.mapData.objects.find((ob) => ob.localId === localId)
      if (o && o.graphicsId < 0) Object.assign(o, { x, y })
      return
    }
    n.o.x = x
    n.o.y = y
    n.home = { x, y }
    if (n.park) n.sprite.setAlpha(this.parkedAlpha(n, n.o.movement))
    n.z = this.startZ(n.o)
    n.sprite.setPosition(x * TILE + TILE / 2, y * TILE + TILE)
    n.sprite.setDepth(spriteDepth(n.sprite.y, n.z))
  }

  // Flèches tournantes de l'arène d'Algatia et de la Maison Piège 7 (shared/rotatingTiles) : move = chaque personnage posé sur une flèche de la couleur avance d'une case,
  // turn = il pivote comme la flèche d'arrivée (son regard de dresseur change donc aussi) ; rend les nouvelles places, à garder dans la partie.
  private rotMoved: { id: number; from: number }[] = []
  async rotatingTiles(op: 'move' | 'turn', color: number, arrows: RotArrows | undefined): Promise<{ id: number; x: number; y: number; dir: RotDir }[]> {
    if (!arrows) return []
    if (op === 'move') {
      const objs = this.npcs.filter((n) => !this.hiddenIds.has(n.o.localId)).map((n) => ({ id: n.o.localId, x: n.o.x, y: n.o.y }))
      const moves = rotatingMoves(arrows, objs, color)
      this.rotMoved = moves.map((m) => ({ id: m.id, from: m.from }))
      for (const m of moves) this.moveObject(m.id, [{ k: 'walk', d: m.dir, frames: 16 }])
      await Promise.all(moves.map((m) => this.waitMovement(m.id)))
      for (const m of moves) {
        const n = this.npcOf(m.id)
        if (n) Object.assign(n.o, m.to), (n.home = { ...m.to })
      }
      return []
    }
    const placed: { id: number; x: number; y: number; dir: RotDir }[] = []
    for (const r of this.rotMoved) {
      const n = this.npcOf(r.id)
      if (!n) continue
      n.facing = rotatedFacing(n.facing, r.from, arrows.cells[n.o.y * arrows.w + n.o.x])
      this.poseNpc(n, null)
      placed.push({ id: r.id, x: n.o.x, y: n.o.y, dir: n.facing })
    }
    this.rotMoved = []
    return placed
  }

  // Sinnoh, comme la DS : un personnage enlevé puis remis réapparaît d'après sa fiche (case, sens, mouvement)
  private gone = new Set<number>()
  private sheets = new Map<number, ObjectHome>()
  private respawn(n: Npc): void {
    if (!this.gone.delete(n.o.localId) || getMapRegion() !== 'sinnoh') return
    this.applyHome(n.o.localId, this.sheets.get(n.o.localId) ?? {})
  }

  private applyHome(localId: number, h: ObjectHome): void {
    if (h.x !== undefined && h.y !== undefined) this.setObjectPos(localId, h.x, h.y)
    if (h.movement !== undefined) this.setObjectMovement(localId, h.movement)
    if (h.dir !== undefined) this.turnObject(localId, h.dir)
  }

  // Fiche changée par un script ; le personnage présent ne bouge que s'il est caché ou pas encore montré (now)
  setObjectHome(localId: number, home: ObjectHome, now = false): void {
    const n = this.npcOf(localId)
    if (!n) return
    if (home.veil !== undefined) return void n.sprite.setAlpha(home.veil ? 0 : this.parkedAlpha(n, n.o.movement))
    if (home.visible !== undefined) {
      if (home.visible) this.hiddenIds.delete(localId)
      else this.hiddenIds.add(localId)
      n.sprite.setVisible(home.visible)
      return
    }
    this.sheets.set(localId, { ...this.sheets.get(localId), ...home })
    // « gone » : parti, ou rendu visible par son drapeau sans avoir été ajouté (la console ne l'a pas encore créé)
    if (now || this.hiddenIds.has(localId) || this.gone.has(localId)) this.applyHome(localId, home)
  }

  // Sinnoh : un script qui continue après un changement de carte garde le joueur immobile
  private scriptHold = holdNext // posé dès la création : pas de scène « à chaque image » pendant le script en cours
  setScriptHold(on: boolean): void {
    holdNext = on
    this.scriptHold = on
    if (!on) this.leaveByTram() // descendu du tramway de l'autre côté du bord de la zone
  }
  isReady(): boolean {
    return !!this.player && this.sys.isActive()
  }
  isWarping(): boolean {
    return this.warping
  }

  // Grotte Retour : les portes changent de destination à chaque salle
  setWarpDests(from: { x: number; y: number }, to: Redirect): void {
    this.mapData.warps = redirectWarps(this.mapData.warps, from, to)
  }

  // Porte déplacée par un script (copie : la carte en cache ne change pas)
  setWarpPos(index: number, x: number, y: number): void {
    const warps = [...this.mapData.warps]
    if (!warps[index]) return
    warps[index] = { ...warps[index], x, y }
    this.mapData.warps = warps
  }

  // Unys : ce qu'un personnage répond change quand il devient partenaire ; lui seul peut alors se trouver sous nos pas
  setObjectScript(id: number, script: number): void {
    const n = this.npcOf(id)
    if (n) n.o.script = script
  }
  private partnerAt(x: number, y: number): ObjectEvent | undefined {
    const o = inUnys() && this.partnerId !== undefined ? this.npcOf(this.partnerId)?.o : undefined
    return o && o.x === x && o.y === y && !this.hiddenIds.has(o.localId) ? o : undefined
  }

  // Partenaire : il marche sur la case que le joueur vient de quitter
  private partnerId?: number
  private partnerStep(x: number, y: number): void {
    const n = this.partnerId === undefined ? undefined : this.npcOf(this.partnerId)
    if (!n || this.hiddenIds.has(n.o.localId)) return
    const dx = x - n.o.x
    const dy = y - n.o.y
    if (Math.abs(dx) + Math.abs(dy) === 1) this.moveObject(n.o.localId, [{ k: 'walk', d: dx < 0 ? 'left' : dx > 0 ? 'right' : dy < 0 ? 'up' : 'down', frames: isRunHeld(this.down) ? 8 : 16 }])
    else if (dx || dy) this.setObjectPos(n.o.localId, x, y)
  }

  // setflag / clearflag : les PNJ rattachés à ce drapeau disparaissent / apparaissent
  flagChanged(flag: number, on: boolean): void {
    for (const n of this.npcs) {
      if (n.o.flag !== flag) continue
      if (on) this.hiddenIds.add(n.o.localId)
      else {
        const fresh = this.hiddenIds.delete(n.o.localId)
        this.respawn(n)
        if (fresh) this.gone.add(n.o.localId) // l'addobject qui suit le placera à son point de départ
      }
      n.sprite.setVisible(!on)
    }
  }

  // setobjectmovementtype : change la façon dont un PNJ bouge (immobile, regarde autour, se promène...)
  setObjectMovement(localId: number, type: number): void {
    const n = this.npcOf(localId)
    if (!n) return
    if (type === FOLLOW_MOVEMENT) this.partnerId = localId
    else if (this.partnerId === localId) this.partnerId = undefined
    n.behavior = behaviorOf(type)
    n.sprite.setAlpha(this.parkedAlpha(n, type))
    n.run = startRun(n.behavior)
    n.facing = n.behavior.facing
    this.poseNpc(n, null)
  }

  showHero(sheet: number): void {
    this.heroSheet = sheet
    if (this.player) this.setPose(this.facing, null)
  }

  turnObject(target: number, dir: Direction): void {
    if (target === PLAYER_ID) {
      this.facing = dir
      if (this.player) this.setPose(dir, null) // avant la création du joueur (script de chargement) : le sens sera appliqué à sa création
      return
    }
    const n = this.npcOf(target)
    if (!n) return
    n.facing = dir
    this.poseNpc(n, null)
  }

  // fadescreen : 1 = noir, 2 = blanc (fondu sortant) ; 0 et 3 = retour de l'écran
  fadeScreen(mode: number, ms = 420): Promise<void> {
    const cam = this.cameras.main
    return new Promise((resolve) => {
      // fondus forcés : un fondu encore en cours (arrivée sur la carte) ne doit pas faire ignorer celui du script
      if (mode === 1) this.fadeToBlack(ms, () => resolve())
      else if (mode === 2) {
        cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => resolve())
        cam.fade(ms, 255, 255, 255, true)
      } else if (this.warping) resolve() // changement de carte en cours : son fondu au noir doit aller au bout
      else {
        cam.once(Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE, () => resolve())
        cam.fadeFrom(ms, 0, 0, 0, true)
      }
    })
  }

  // ShakeCamera : secousse de l'écran (ms, intensité = fraction de l'écran).
  // Roche de l'Île Aurore : palette de l'étape, puis glissade jusqu'à sa case (rockFx)
  moveRock(localId: number, x: number, y: number, ms: number, from: number[], to: number[], step: number): Promise<void> {
    const n = this.npcOf(localId)
    if (!n) return Promise.resolve()
    const base = `spr-${n.o.graphicsId}`
    if (this.textures.exists(base)) n.sprite.setTexture(rockTexture(this, base, from, to, step), n.sprite.frame.name)
    const { x: px, y: py } = n.sprite
    this.setObjectPos(localId, x, y)
    if (ms <= 0) return Promise.resolve()
    const tx = n.sprite.x
    const ty = n.sprite.y
    n.sprite.setPosition(px, py)
    return new Promise((resolve) => void this.tweens.add({ targets: n.sprite, x: tx, y: ty, duration: ms, onComplete: () => resolve() }))
  }

  // Cache-cache de Mew (shared/mewHide) : un pas du joueur ; invisible il reste touchable, d'où l'opacité et non le masquage
  hideAndSeek(localId: number, step: number): void {
    const n = this.npcOf(localId)
    if (!n || n.moving) return
    this.hiddenIds.delete(localId)
    const grass = (x: number, y: number): boolean => [2, 3].includes(this.behaviorAt(x, y)) // hautes herbes, herbes longues
    const m = mewStep(n.o, { x: this.tx, y: this.ty }, step, grass)
    n.sprite.setVisible(true).setAlpha(m.visible ? 1 : 0)
    if (m.dir) this.moveObject(localId, [{ k: 'walk', d: m.dir, frames: 16 }])
  }

  revealObject(localId: number): void {
    this.hiddenIds.delete(localId)
    const n = this.npcOf(localId)
    if (n) n.park = undefined
    n?.sprite.setVisible(true).setAlpha(1)
  }

  private parkedAlpha(n: Npc, movement: number): number {
    return n.park && n.o.x === n.park.x && n.o.y === n.park.y ? 0 : npcAlpha(movement)
  }

  private unpark(n: Npc): void {
    if (!n.park) return
    n.park = undefined
    n.sprite.setAlpha(npcAlpha(n.o.movement))
  }

  shakeScreen(ms: number, intensity: number): Promise<void> {
    return new Promise((resolve) => {
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.SHAKE_COMPLETE, () => resolve())
      this.cameras.main.shake(ms, intensity, true)
    })
  }

  // DoOrbEffect / FadeOutOrbEffect : lueur colorée qui envahit l'écran (rouge = Groudon, bleu = Kyogre) puis s'éteint.
  private orbGlow: Phaser.GameObjects.Rectangle | null = null
  // Trajet du téléphérique : scène de la ROM plein écran, puis écran noir tenu pour le changement de carte.
  cableCarScene(d: { meta: CableCarData['meta']; tiles: string; sprites: string }, down: boolean): Promise<void> {
    return playCableCar(this, d, down)
  }

  rayquazaScene(withRayquaza: boolean): Promise<void> {
    return playRayquazaScene(this, withRayquaza, (ms, i) => this.shakeScreen(ms, i))
  }

  orbEffect(on: boolean, blue = false): Promise<void> {
    return new Promise((resolve) => {
      if (on) {
        this.orbGlow?.destroy()
        const cam = this.cameras.main
        const r = this.add.rectangle(0, 0, cam.width, cam.height, blue ? 0x3060ff : 0xff3010, 0).setOrigin(0).setScrollFactor(0).setDepth(9000)
        this.orbGlow = r
        this.tweens.add({ targets: r, alpha: 0.55, duration: 1200, yoyo: true, hold: 300, repeat: 1, onComplete: () => resolve() })
      } else {
        const r = this.orbGlow
        this.orbGlow = null
        if (!r) return resolve()
        this.tweens.killTweensOf(r)
        this.tweens.add({ targets: r, alpha: 0, duration: 400, onComplete: () => { r.destroy(); resolve() } })
      }
    })
  }

  // Rend l'écran visible (fin de script) : annule un fondu sortant resté en place.
  ensureVisible(): void {
    if (this.warping) return // un changement de carte est en cours : son fondu doit aller au bout
    this.cameras.main.resetFX()
  }

  // Changement de carte demandé par un script (warp) : fondu puis nouvelle carte.
  scriptWarp(req: TransitionRequest): Promise<void> {
    return this.go(req)
  }

  // Autres joueurs (coop en ligne) présents sur cette carte.
  private ghosts?: GhostLayer
  private weatherFx?: WeatherFx
  private gateFx?: RotGateFx
  private voyageLock = false
  private playerHidden = false // hideobjectat LOCALID_PLAYER : joueur caché jusqu'au changement de carte
  private spectating: string | null = null // mode spectateur : joueur suivi par la caméra
  private followed: Phaser.GameObjects.GameObject | null = null
  // Sens de sortie d'un tapis de sortie sous cette case (null si ce n'en est pas un).
  private arrowAt(x: number, y: number): Direction | null {
    return ARROW_WARP[behaviorOfAttr(this.mapData.wildAttr?.[y * this.mapData.width + x])] ?? null
  }

  // Origine des cartes voisines (pour afficher les amis qui s'y trouvent).
  neighborOrigins(): { group: number; index: number; ox: number; oy: number }[] {
    return (this.mapData?.neighbors ?? []).map(({ group, index, ox, oy }) => ({ group, index, ox, oy }))
  }

  setGhosts(list: [string, PlayerState][]): void {
    if (!this.player?.active || !this.sys.isActive()) return // carte pas encore créée ou déjà enlevée
    try {
      const sheetOf = (id: number): { key: string; frames: number } | null =>
        this.mapData.sprites[id] && this.textures.exists(`spr-${id}`) ? { key: `spr-${id}`, frames: this.mapData.sprites[id].frames } : null
      this.ghosts ??= new GhostLayer(this, this.playerSheet ? 'spr-0' : null, this.mapData.sprites[0]?.frames ?? 1, sheetOf(2), sheetOf(1), this.textures.exists(BLOB_KEY) ? this.mapData.surfBlobDirs ?? null : null, sheetOf(111), { foot: sheetOf(1100), bike: sheetOf(1101), surf: sheetOf(1102) })
      this.ghosts.view = this.seenDir
      this.ghosts.setElevation((x, y) => (this.isOutside(x, y) ? 0 : elevationAt(this.mapData, x, y))) // amis au-dessus ou sous le pont
      this.ghosts.set(list)
      if (this.spectating) this.applySpectate()
    } catch (e) {
      // un ami mal affiché ne doit jamais bloquer la carte
      console.error('[coop] affichage des amis', e)
    }
  }

  private readonly seenDir = (dir: Direction, x: number, y: number): Direction => this.distortion?.drawn(dir, x, y) ?? dir

  private setPose(faced: Direction, walk: 0 | 1 | null, run = false): void {
    const dir = this.distortion?.drawn(faced, this.tx, this.ty) ?? faced // Monde Distorsion : autre vue sur les murs
    this.player.setFlipX(dir === 'right')
    const mine = myLook(this)
    const surfSheet = surfing && this.mapData.sprites[2] && this.textures.exists('spr-2')
    const acroId = this.acroSheetId()
    const bikeId = bikeKind() === 'acro' && this.mapData.sprites[acroId] && this.textures.exists(`spr-${acroId}`) ? acroId : 1
    const diveId = bikeGirl() ? 112 : 111
    const diveSheet = diving && !!this.mapData.sprites[diveId] && this.textures.exists(`spr-${diveId}`)
    const bikeSheet = !surfing && !diving && isCycling() && this.mapData.sprites[bikeId] && this.textures.exists(`spr-${bikeId}`)
    // sur l'eau : planche de Surf de la ROM ; à vélo : planche vélo du héros (32x32, objet d'événement 1)
    const key = mine && !surfSheet && !bikeSheet && !diveSheet ? ensureAvatarTexture(this, getPlayRegion(), mine) : null
    if (key) {
      if (this.player.texture.key !== key) this.player.setTexture(key)
      this.player.setFrame(poseFrame(this.player.texture.frameTotal - 1, dir, walk, run)) // frameTotal compte __BASE
      return
    }
    if (!this.playerSheet) return
    const id = diveSheet ? diveId : surfSheet ? 2 : bikeSheet ? bikeId : johtoCostumeOn(this) && this.mapData.sprites[1150] ? 1150 : this.heroSheet
    if (this.player.texture.key !== `spr-${id}`) this.player.setTexture(`spr-${id}`)
    this.player.setFrame(id === 2 || diveSheet ? frameFor(this.mapData.sprites[id].frames, dir, 0) : poseFrame(this.mapData.sprites[id].frames, dir, walk, run && (id === 0 || id === 1150)))
  }

  private showMessage(text: string): void {
    openDialog(text)
  }

  // Hors du cadre, ou case du cadre qui appartient à une voisine.
  private isOutside(x: number, y: number): boolean {
    return !ownsCell(this.mapData, x, y)
  }

  private lifted(): boolean {
    return hasLift(this.mapData, this.mapData.neighbors)
  }

  private liftBetween(from: { x: number; y: number }, to: { x: number; y: number }, p: number, z: number): number {
    return liftAlong(this.mapData, this.mapData.neighbors ?? [], from, to, p, z)
  }

  // Affiche chaque personnage à la hauteur du terrain sous ses pieds, et fait suivre la caméra.
  private applyLift(): void {
    if (!this.player?.active) return
    const w = this.walk
    const here = { x: this.player.x, y: this.player.y }
    raise(this.player, w ? this.liftBetween({ x: w.x0, y: w.y0 }, { x: w.x1, y: w.y1 }, w.t / w.dur, this.zPrev) : Math.round(liftAtFeet(this.mapData, this.mapData.neighbors ?? [], here.x, here.y, this.zPrev)))
    this.follower?.applyLift((from, to, p) => this.liftBetween(from, to, p, this.zPrev))
    for (const n of this.npcs) if (n.sprite.active) raise(n.sprite, this.liftBetween(n.sprite, n.sprite, 0, n.z))
    this.ghosts?.applyLift((from, to, p, z) => this.liftBetween(from, to, p, z))
    this.cameras.main.setFollowOffset(-this.pan.x, TILE / 2 - this.pan.y + liftOf(this.followed ?? this.player))
    const rise = this.gym?.rise // ascenseur de Joliberges : le joueur part, la vue le rattrape
    if (rise) raise(this.player, liftOf(this.player) + rise)
  }

  // Carte voisine qui contient la case (x, y) de notre repère, avec la case dans son propre repère.
  private neighborAt(x: number, y: number): { nb: NeighborView; lx: number; ly: number } | null {
    return pickNeighbor(this.mapData.neighbors ?? [], x, y)
  }

  // Le joueur part vers la voisine : elle devient la carte actuelle, sans fondu (la voisine d'avant reste dessinée à côté).
  // Appelé au début du pas : la nouvelle carte se charge pendant que le joueur marche ; `stepDone` dit quand il est arrivé.
  private crossBorder(stepDone: Promise<void>): void {
    const hit = this.neighborAt(this.tx, this.ty)
    if (!hit) return
    seamless = true
    this.carryOrigin = { x: hit.nb.ox * TILE, y: hit.nb.oy * TILE }
    carryFacing = this.facing
    carryZ = this.zPrev
    carryFlip = this.stepFlip
    borderStep = stepDone
    this.locked = true
    void this.go({ kind: 'pos', group: hit.nb.group, index: hit.nb.index, x: hit.lx, y: hit.ly }, true).then(() => {
      if (!this.warping) {
        seamless = false
        borderStep = null
      }
    })
  }

  private weldedIce = new WeakSet<ObjectEvent>() // blocs de glace soudés (Acajou)

  private pushIce(o: ObjectEvent, dx: number, dy: number): boolean {
    const n = this.npcOf(o.localId)
    if (!n || this.weldedIce.has(o)) return false
    const to = slideIceBlock(o.x, o.y, dx, dy, {
      ice: (x, y) => this.behaviorAt(x, y) === ICE && this.isFree(x, y),
      block: (x, y) => { const b = this.objectAt(x, y); return b && this.mapData.iceBlocks?.includes(b.localId) ? b.localId : null }
    })
    const other = to.hit === null ? undefined : this.objectAt(to.x + dx, to.y + dy)
    if (other) {
      this.weldedIce.add(other)
      this.weldedIce.add(o)
    }
    const length = Math.abs(to.x - o.x) + Math.abs(to.y - o.y)
    if (!length) return !!other
    n.o.x = to.x
    n.o.y = to.y
    n.home = { x: to.x, y: to.y }
    void this.tweenTo(n.sprite, to.x * TILE + TILE / 2, to.y * TILE + TILE, (length * STEP_MS) / 2)
    return true
  }

  /** Unys : cases tenues par un habitant ou un ami (aucune tache n'y naît, elle s'en va s'il y vient). */
  busyCells(): { x: number; y: number }[] {
    const here = this.mapData.objects.filter((o) => !this.hiddenIds.has(o.localId)).map((o) => ({ x: o.x, y: o.y }))
    return [...here, ...(this.ghosts?.sprites() ?? []).map((s) => ({ x: Math.floor(s.x / TILE), y: Math.floor((s.y - 1) / TILE) }))]
  }

  objectAt(x: number, y: number): ObjectEvent | undefined {
    return this.mapData.objects.find((o) => o.x === x && o.y === y && !this.hiddenIds.has(o.localId) && o.localId !== this.partnerId)
  }

  // `fromWater` : descente de SURF ; comme le jeu, on accoste sur une case de hauteur 3 (sol normal) même depuis l'eau (hauteur 1).
  // `elev` : hauteur de celui qui avance (le joueur par défaut, celle de sa case pour un PNJ, 0 = sans contrainte).
  isFree(x: number, y: number, fromWater = false, elev = this.elev): boolean {
    if (this.isOutside(x, y)) return false
    const v = this.mapData.collision[y * this.mapData.width + x]
    const h = elevationAt(this.mapData, x, y)
    return (v === 0 || v === 3) && !this.objectAt(x, y) && (!elevationBlocks(elev, h) || (fromWater && h === 3))
  }

  // Arrivée d'un saut de corniche : la hauteur ne compte pas (le jeu ne la regarde pas), un saut descend souvent d'un étage (Nénucrique : 5 -> 3).
  private ledgeLands(x: number, y: number): boolean {
    return this.isFree(x, y, false, 0)
  }

  private isWaterFree(x: number, y: number, elev: number): boolean {
    if (this.isOutside(x, y)) return false
    return this.mapData.collision[y * this.mapData.width + x] === 2 && !this.objectAt(x, y) && !elevationBlocks(elev, elevationAt(this.mapData, x, y))
  }

  /** La plateforme de la salle change d'étage avec le joueur ; attend l'arrivée. */
  async rideLift(ticks: number, se: number, stop: number): Promise<void> {
    if (!this.platform) return
    this.follower?.snapUnder(this.tx, this.ty, true) // le compagnon monte aussi : il ressort au premier pas
    await this.platform.ride(ticks, se, stop)
  }

  // Bord à sens unique entre deux cases voisines (liseré de plateau...) : vrai si le pas est interdit.
  private wallBetween(fx: number, fy: number, tx: number, ty: number): boolean {
    if (this.platform?.stops(fx, fy, tx, ty)) return true
    if (johtoFloorStops(this, { x: fx, y: fy }, { x: tx, y: ty }, (at) => !!this.objectAt(at.x, at.y))) return true
    const w = this.mapData.walls
    if (!w || this.isOutside(fx, fy) || this.isOutside(tx, ty)) return false
    const dir = tx > fx ? 'right' : tx < fx ? 'left' : ty > fy ? 'down' : 'up'
    return wallBlocks(w[fy * this.mapData.width + fx], w[ty * this.mapData.width + tx], dir)
  }

  // Hauteur du joueur après un pas depuis (px, py) jusqu'à sa case actuelle (règle du jeu : cases 0 et 15 = transition).
  private updateElevation(px: number, py: number): void {
    if (this.isOutside(this.tx, this.ty)) return
    const prev = this.isOutside(px, py) ? 0 : elevationAt(this.mapData, px, py)
    const cur = elevationAt(this.mapData, this.tx, this.ty)
    this.elev = nextElevation(this.elev, cur, prev)
    this.zPrev = lastElevation(this.zPrev, cur, prev, !!this.mapData.liftOver) // previousElevation du jeu : dernière hauteur « vraie »
  }

  private warpAt(x: number, y: number): WarpEvent | undefined {
    return this.mapData.warps.find((w) => w.x === x && w.y === y)
  }

  private warpRequest(w: WarpEvent): TransitionRequest {
    return { kind: 'warp', group: w.group, index: w.index, warpId: w.warpId, x: w.x, y: w.y }
  }

  // Le joueur tourne sur lui-meme (4 directions toutes les 4 images) pendant ~0,5 s : dalles de teleportation.
  private async spinAway(): Promise<void> {
    this.locked = true
    for (let i = 0; i < 12 && this.sys.isActive(); i++) {
      this.setPose(SPIN_TURN[i % 4], null)
      await this.sleep(1000 / 15)
    }
  }

  // Départ animé de l'arène de Vermilava ; le changement de carte suit toujours (images absentes ou erreur : passage simple).
  private async lavaWarp(kind: 'geyser' | 'hole', w: WarpEvent): Promise<void> {
    this.locked = true
    const p = this.player
    const baseY = p.y
    const reachPx = (): number => Math.max(32, baseY - this.cameras.main.worldView.y + 8)
    try {
      await playLavaWarp(this, kind, {
        x: this.tx * TILE + TILE / 2,
        y: this.ty * TILE + TILE / 2,
        depth: p.depth + 0.0005,
        reach: reachPx(),
        playerDy: (dy) => p.setY(baseY + dy),
        hide: (hidden) => p.setVisible(!hidden && !this.playerHidden),
        stamp: (f) => this.setPose(this.facing, (Math.floor(f / 4) % 2) as 0 | 1),
        pan: (y) => this.setPan(0, y),
        se: (name) => audio.se(name)
      })
    } catch {
      // effet raté : passage simple
    }
    this.setPan(0, 0)
    await this.go(this.warpRequest(w))
    if (!this.warping && this.sys.isActive()) {
      p.setY(baseY)
      p.setVisible(!this.playerHidden)
      this.setPose(this.facing, null)
      this.locked = false
    }
  }

  private warping = false

  private async go(req: TransitionRequest, silent = false): Promise<void> {
    this.orbGlow?.destroy() // la lueur de l'orbe ne suit jamais sur une autre carte
    this.orbGlow = null
    this.locked = true
    this.warping = true
    // carte illisible : on reste où l'on est, joueur débloqué
    const commit = await this.mapData.onTransition(req).catch((e) => (console.error('Changement de carte :', e), null))
    if (!commit) {
      this.locked = false
      this.warping = false
      return
    }
    if (silent) {
      commit()
      return
    }
    this.fadeToBlack(FADE_MS, () => {
      // plus rien de l'ancienne carte à l'écran jusqu'à la nouvelle (canvas vidé en noir à chaque image)
      this.cameras.main.setVisible(false)
      commit()
    })
  }

  // Fondu au noir fiable avant un changement de carte. Écran déjà couvert (fadescreen d'un script) : tout de suite,
  // sans repartir d'une image visible. Fondu d'arrivée encore en cours : Phaser ignorerait un nouveau fondu (joueur
  // bloqué) ; on le force en repartant de l'opacité actuelle (pas de flash de la carte).
  private fadeToBlack(ms: number, done: () => void): void {
    const cam = this.cameras.main
    const fx = cam.fadeEffect
    const priv = fx as unknown as { alpha: number; _elapsed: number } // champs internes de Phaser (non typés)
    const cur = fx.isRunning || fx.isComplete ? priv.alpha : 0
    if (cur >= 1 && !fx.isRunning) {
      done()
      return
    }
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, done)
    cam.fade(ms, 0, 0, 0, true)
    priv._elapsed = Math.min(1, Math.max(0, cur)) * ms
  }

  private findSpawn(): Spawn {
    const { width, height } = this.mapData
    const cx = Math.floor(width / 2)
    const cy = Math.floor(height / 2)
    let best: Spawn = { x: 0, y: 0 }
    let bestDist = Infinity
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!this.isFree(x, y, false, 0)) continue
        const d = (x - cx) ** 2 + (y - cy) ** 2
        if (d < bestDist) {
          bestDist = d
          best = { x, y }
        }
      }
    }
    return best
  }

  // Un dresseur qui regarde dans ma direction, sans obstacle entre nous, me repère : il vient vers moi puis lance son combat.
  // Mode spectateur (run finie) : mon personnage disparaît, la caméra suit le joueur `name` (null = fin).
  setSpectate(name: string | null): void {
    this.spectating = name
    this.applySpectate()
  }

  private applySpectate(): void {
    if (!this.player?.active || !this.sys.isActive()) return
    const target = this.spectating ? (this.ghosts?.spriteOf(this.spectating) ?? null) : this.player
    this.player.setVisible(!this.spectating && !this.playerHidden)
    if (!target || target === this.followed) return
    this.followed = target
    this.cameras.main.startFollow(target, false, 1, 1, 0, TILE / 2 + liftOf(target))
  }

  // PvP : vue dégagée entre deux cases alignées de cette carte (mur ou PNJ entre les deux = pas de regard croisé).
  clearSight(ax: number, ay: number, bx: number, by: number): boolean {
    if (ax !== bx && ay !== by) return false
    const dx = Math.sign(bx - ax)
    const dy = Math.sign(by - ay)
    for (let x = ax + dx, y = ay + dy; x !== bx || y !== by; x += dx, y += dy) {
      if (this.isOutside(x, y) || this.mapData.collision[y * this.mapData.width + x] === 1 || this.objectAt(x, y)) return false
    }
    return true
  }

  // Unionpolis : salles noires, une lampe pour le joueur, ses amis et chaque dresseur (il éclaire aussi loin qu'il voit)
  private lamps: GymLamps | null = null
  private lampSeen = ''
  private startLamps(): void {
    const gym = this.mapData.dsGym
    const lamp = gym?.kind === 'hearthome' ? gym.lamp : undefined
    this.lampSeen = ''
    this.lamps = lamp ? new GymLamps(this, lamp, {
      dark: lamp.fog[this.mapData.gymWon?.() ? 1 : 0] / 128,
      holders: () => [
        { id: 'moi', sprite: this.player, dir: this.facing, x: this.tx, y: this.ty, reach: PLAYER_REACH, lit: true },
        ...(this.ghosts?.lamps() ?? []),
        ...this.npcs.filter((n) => n.o.trainer && n.o.sight > 0 && !this.hiddenIds.has(n.o.localId)).map((n) => ({ id: `d${n.o.localId}`, sprite: n.sprite, dir: n.facing, x: n.o.x, y: n.o.y, reach: n.o.sight, lit: false }))
      ],
      stop: (x, y) => {
        if (this.isOutside(x, y) || this.mapData.collision[y * this.mapData.width + x] === 1) return null
        const o = this.objectAt(x, y)
        const s = x === this.tx && y === this.ty ? this.player : o && this.npcOf(o.localId)?.sprite
        return s ? { x: s.x, y: s.y - TILE / 2 } : o ? null : undefined
      }
    }) : null
  }

  // Dresseurs que la lampe du joueur éclaire : à deux cases au plus devant lui, sans rien entre les deux
  private litTrainers(): { n: Npc; dist: number }[] {
    if (!this.lamps) return []
    const [dx, dy] = FACING[this.facing]
    for (let k = 1; k <= PLAYER_REACH; k++) {
      const [x, y] = [this.tx + dx * k, this.ty + dy * k]
      if (this.isOutside(x, y) || this.mapData.collision[y * this.mapData.width + x] === 1) return []
      const o = this.objectAt(x, y)
      if (!o) continue
      const n = this.npcOf(o.localId)
      return n && o.trainer && o.sight > 0 && !n.moving ? [{ n, dist: k }] : []
    }
    return []
  }

  // Salles noires : on regarde aussi sans marcher (le joueur ou un dresseur se tourne), une seule fois par situation
  private lampSpot(): boolean {
    if (!this.lamps || this.moving || this.locked || this.scriptHold) return false
    const seen = [...this.seeingTrainers(), ...this.litTrainers()].map((s) => `${s.n.o.localId}:${s.dist}`).join()
    const key = seen && `${this.tx},${this.ty},${this.facing},${seen}`
    if (key === this.lampSeen) return false
    this.lampSeen = key
    return !!key && this.trySpot()
  }

  // Salles noires : le dresseur abordé se promène ensuite à deux cases autour de sa place
  private lampWander(localId: number): void {
    const n = this.lamps ? this.npcOf(localId) : undefined
    if (!n?.o.trainer || !n.o.sight) return
    n.home = { x: n.o.x, y: n.o.y }
    n.o.range = 0x22
    if (n.behavior.mode === 'wander') return
    const { facing } = n
    this.setObjectMovement(localId, 2)
    this.turnObject(localId, facing)
  }

  // Dresseurs qui voient le joueur sur sa case (ordre des objets de la carte), avec leur distance
  private seeingTrainers(): { n: Npc; dist: number }[] {
    const out: { n: Npc; dist: number }[] = []
    for (const n of this.npcs) {
      const o = n.o
      if (!o.trainer || !o.sight || this.hiddenIds.has(o.localId) || n.moving) continue
      const [dx, dy] = FACING[n.facing]
      for (let k = 1; k <= o.sight; k++) {
        const x = o.x + dx * k
        const y = o.y + dy * k
        if (x === this.tx && y === this.ty) {
          out.push({ n, dist: k })
          break
        }
        if (this.isOutside(x, y) || this.mapData.collision[y * this.mapData.width + x] === 1 || this.objectAt(x, y)) break
      }
    }
    return out
  }

  // Dresseur déguisé ou enterré qui nous voit : « ! » d'abord, puis il sort de sa cachette (ordre de la console).
  private async unmask(localId: number): Promise<void> {
    if (!this.stepGround?.concealed(localId)) return
    this.moveObject(localId, [{ k: 'emote', e: 'exclamation' }, { k: 'delay', frames: 40 }])
    await this.waitMovement(localId)
    await this.stepGround.reveal(localId)
    this.unmasked.add(localId)
  }

  private trySpot(): boolean {
    const { onTalk, canSpot, canPair } = this.mapData
    if (!onTalk || !canSpot) return false
    const seeing = this.seeingTrainers()
    const lit = this.litTrainers().filter((l) => !seeing.some((s) => s.n === l.n))
    seeing.push(...lit)
    if (seeing.length === 0) return false
    this.locked = true
    void (async () => {
      try {
        // le premier pas encore battu (un dresseur déjà battu ne cache pas le suivant), puis un 2e s'il peut s'associer
        let a: { n: Npc; dist: number } | null = null
        let pair: { n: Npc; dist: number } | null = null
        for (const s of seeing) {
          if (!a) {
            if (await canSpot(s.n.o)) a = s
          } else if (canPair && (await canPair(a.n.o, s.n.o))) {
            pair = s
            break
          }
        }
        if (!a) return
        const { n, dist } = a
        const o = n.o
        // éclairé par le joueur : c'est lui qui se tourne
        if (lit.some((l) => l.n === n)) this.turnObject(o.localId, oppositeOf(this.facing))
        this.facing = oppositeOf(n.facing)
        this.setPose(this.facing, null)
        const approach = (m: Npc, d: number): void => {
          const acts: MoveAct[] = this.stepGround && this.unmasked.delete(m.o.localId) ? [{ k: 'delay', frames: 1 }] : [{ k: 'emote', e: 'exclamation' }, { k: 'delay', frames: 40 }]
          for (let i = 1; i < d; i++) acts.push({ k: 'walk', d: m.facing, frames: 12 })
          this.moveObject(m.o.localId, acts)
        }
        await this.unmask(n.o.localId)
        approach(n, dist)
        await this.waitMovement(o.localId)
        if (pair) {
          await this.unmask(pair.n.o.localId)
          approach(pair.n, pair.dist)
          await this.waitMovement(pair.n.o.localId)
        }
        if (inUnys()) unysSpotClear(true)
        this.lampWander(o.localId)
        const handled = await onTalk(o, () => this.facePlayerNpc(o), pair?.n.o)
        if (!handled) this.talkFallback(o)
      } finally {
        this.locked = this.warping // warp demandé par le script : verrouillé jusqu'à la nouvelle carte (voir runHook)
      }
    })()
    return true
  }

  // Plongée (A sur une case d'eau profonde en Surf) / remontée (B sous l'eau) : question, puis passage à l'autre carte (même x, y).
  /** PLONGÉE choisie dans l'équipe : on plonge ou on remonte, sans question (comme la console). Faux : pas ici. */
  diveFromTeam(): boolean {
    return this.tryDive(diving ? 'emerge' : 'dive', true)
  }

  private tryDive(kind: 'dive' | 'emerge', sure = false): boolean {
    const ask = this.mapData.askDive
    if (!ask || this.moving || this.locked) return false
    if (kind === 'dive' ? !surfing : !diving) return false
    if (diveKind(diving, this.behaviorAt(this.tx, this.ty)) !== kind) return false
    this.locked = true
    void ask(kind, this.tx, this.ty, sure).then((req) => {
      if (req) void this.go(req)
      else this.locked = false
    })
    return true
  }

  // Mur rocheux : toutes les cases de mur d'affilée, puis la case libre derrière.
  private climbWall(fx: number, fy: number): void {
    setCycling(false)
    let n = 1
    while (isClimb(this.behaviorAt(this.tx + fx * n, this.ty + fy * n)) && !this.isOutside(this.tx + fx * n, this.ty + fy * n)) n++
    if (this.isOutside(this.tx + fx * n, this.ty + fy * n)) return
    this.stepFx = { dur: 8 * n, arc: 0 }
    this.moveTo(this.tx + fx * n, this.ty + fy * n, false)
  }

  // Attaque lancée depuis l'équipe : ce qui est devant moi.
  facingObject(): ObjectEvent | undefined {
    const [fx, fy] = FACING[this.facing]
    return this.objectAt(this.tx + fx, this.ty + fy)
  }

  /** Johto : arbre à Coup d'Boule devant moi. */
  headbuttAhead(): { x: number; y: number } | null {
    const [fx, fy] = FACING[this.facing]
    const [x, y] = [this.tx + fx, this.ty + fy]
    return !this.isOutside(x, y) && this.mapData.headbuttTrees?.includes(y * this.mapData.width + x) ? { x, y } : null
  }

  useFacing(): boolean {
    if (this.locked || this.moving) return false
    this.interact()
    return true
  }

  /** Sinnoh : un script presse un bouton d'arène ou avance l'horloge. */
  async gymCommand(kind: number, arg: number): Promise<void> {
    if (!this.gym) return
    this.elev = this.gym.command(kind, arg, this.tx, this.ty)
    await this.gym.settled()
  }

  private interact(): void {
    const [fx, fy] = FACING[this.facing]
    if (this.gym?.push(this.tx + fx, this.ty + fy, this.facing)) return this.bumpSound()
    const friend = this.mapData.dsUnder && this.ghosts?.nameAt(this.tx + fx, this.ty + fy)
    if (friend) return this.mapData.onGreet?.(friend)
    if (this.mapData.dsUnder) return this.mapData.onWall?.(this.tx + fx, this.ty + fy) // marchand, mur, sphère : le principal tranche
    let o = this.objectAt(this.tx + fx, this.ty + fy) ?? this.partnerAt(this.tx + fx, this.ty + fy)
    const pet = !o && this.follower?.talk(this.tx + fx, this.ty + fy, this.facing) // Johto : la créature qui suit
    if (pet) {
      this.locked = true
      void pet((s, e) => this.emoteAbove(s, e)).finally(() => (this.locked = this.warping))
      return
    }
    if (o?.mute) o = undefined // Unys : barrage sans dialogue, on lit ce qui est derrière
    // Comptoir : la case devant moi est un comptoir, le vendeur / l'infirmière est juste derrière.
    if (!o && this.mapData.counters?.includes((this.ty + fy) * this.mapData.width + this.tx + fx)) o = this.objectAt(this.tx + 2 * fx, this.ty + 2 * fy)
    if (!o) {
      const pc = this.mapData.pcs.find((p) => p.x === this.tx + fx && p.y === this.ty + fy)
      if (pc) {
        // un script posé sur la case passe avant le comportement « PC » (comme la ROM : événements de décor d'abord) :
        // PC de la chambre = PC du joueur (objets), allumé par le script (specials 214 / EM217)
        const sign = this.mapData.onSign
        const [x, y, facing] = [this.tx + fx, this.ty + fy, this.facing]
        this.locked = true
        void (async () => {
          if (sign && (await sign(x, y, facing))) {
            this.locked = this.warping
            return
          }
          // l'écran clignote puis reste allumé (comme le jeu), ensuite seulement le menu du PC s'ouvre
          // script du PC de la ROM (0x168D27) : special 214 (animation) et playse 4 (allumage), qui coupe le bip d'interaction sur le même canal
          audio.se('pcOn')
          await this.pcTurnOn(pc)
          this.locked = false
          this.mapData.onPc?.()
        })()
        return
      }
      // Comptoir : on parle à l'infirmière par-dessus (case devant nous bloquée, infirmière juste derrière).
      const behind = this.objectAt(this.tx + 2 * fx, this.ty + 2 * fy)
      const between = this.mapData.collision[(this.ty + fy) * this.mapData.width + this.tx + fx]
      if (behind?.graphicsId === NURSE_GRAPHICS && between === 1 && this.mapData.pcs.length > 0 && this.mapData.onNurse) {
        audio.se('select')
        this.mapData.onNurse()
        return
      }
      const tree = this.mapData.askHeadbutt && this.headbuttAhead()
      if (tree) {
        this.locked = true
        void this.mapData.askHeadbutt!(tree.x, tree.y).finally(() => (this.locked = this.warping))
        return
      }
      const sign = this.mapData.onSign
      const [wx, wy, wf] = [this.tx + fx, this.ty + fy, this.facing]
      const inMap = !this.isOutside(wx, wy)
      // CASCADE : face à une cascade en Surf, on la monte (question puis montée de toutes les cases)
      const whirl = this.behaviorAt(wx, wy) === DS_WHIRLPOOL
      const cross = whirl ? this.mapData.askWhirlpool : wf === 'up' && isWaterfall(this.behaviorAt(wx, wy)) ? this.mapData.askWaterfall : undefined
      if (surfing && inMap && cross) {
        this.locked = true
        void cross().then((yes) => {
          this.locked = false
          if (!yes) return
          this.climbing = true
          this.moveTo(wx, wy, false)
        })
        return
      }
      // ESCALADE (Sinnoh) : face à un mur rocheux dans son axe, on le gravit d'une traite
      if (!surfing && inMap && climbsToward(this.behaviorAt(wx, wy), wf) && this.mapData.askClimb) {
        this.locked = true
        void this.mapData.askClimb().then((yes) => {
          this.locked = false
          if (yes) this.climbWall(fx, fy)
        })
        return
      }
      if (this.tryDive('dive')) return
      // A face à l'eau profonde : un script posé là d'abord, sinon « Voulez-vous utiliser SURF ? »
      if (!surfing && !whirl && inMap && this.mapData.canSurf && this.mapData.collision[wy * this.mapData.width + wx] === 2) {
        this.locked = true
        void (async () => {
          if (sign && (await sign(wx, wy, wf))) {
            this.locked = this.warping
            return
          }
          const yes = await this.mapData.canSurf!().catch(() => false)
          this.locked = false
          if (yes && !surfing) {
            this.surfMount(wx, wy)
          }
        })()
        return
      }
      if (sign) this.runHook(() => sign(wx, wy, wf))
      return
    }
    // parler à quelqu'un : bip de la ROM avant le script (0x80582BC : PlaySE 5 puis lancement du script)
    audio.se('select')
    if (o.graphicsId === NURSE_GRAPHICS && this.mapData.pcs.length > 0 && this.mapData.onNurse) {
      this.mapData.onNurse()
      return
    }
    void this.stepGround?.reveal(o.localId) // parler à un dresseur déguisé le découvre
    if (this.mapData.onTalk) {
      this.locked = true
      if (inUnys()) unysSpotClear(true)
      void this.mapData
        .onTalk(o, () => this.facePlayerNpc(o))
        .then((handled) => {
          if (!handled) this.talkFallback(o)
          this.lampWander(o.localId)
        })
        .finally(() => {
          this.locked = this.warping // warp demandé par le script : verrouillé jusqu'à la nouvelle carte (voir runHook)
        })
      return
    }
    this.talkFallback(o)
  }

  // Script lancé hors de la carte (Parc Safari : temps écoulé, « quitter ? ») : le joueur ne bouge pas pendant qu'il tourne.
  runLocked(fn: () => Promise<unknown>): Promise<boolean> {
    return this.runHook(async () => {
      await fn()
      return true
    })
  }

  // Lance une action asynchrone du jeu en bloquant les déplacements pendant qu'elle dure.
  // Un script qui a demandé un warp (scriptWarp rend la main avant la fin du fondu) laisse la carte verrouillée jusqu'à
  // son remplacement : sinon le script « à chaque image » de l'ancienne carte part pendant le fondu (entrée du Parc
  // Safari : setvar 0x406E 2 puis warp -> « On part déjà ? » joué sur l'entrée, OUI = special 206, sortie du Parc).
  private runHook(fn: () => Promise<boolean>): Promise<boolean> {
    this.locked = true
    return fn().then((ran) => (ran && inUnys() && unysSpotClear(true), ran)).finally(() => {
      this.locked = this.warping
    })
  }

  // Sans script jouable : ancien texte lu par heuristique (dresseurs, cartes sans script décodé).
  private talkFallback(o: ObjectEvent): void {
    this.facePlayerNpc(o)
    if (o.text) {
      this.showMessage(o.text)
      return
    }
    const kind = o.trainer ? tr('Dresseur', 'Trainer') : tr('PNJ', 'NPC')
    this.showMessage(tr(`${kind} n°${o.localId} (sprite ${o.graphicsId}). Pas de texte lu.`, `${kind} No.${o.localId} (sprite ${o.graphicsId}). No text read.`))
  }

  // direction à suivre : la dernière touche pressée encore tenue (flèches, ZQSD/WASD, manette)
  // Unys, lieux à rails en 3D : ce qu'il y a dans un des quatre sens (unysFieldKeys).
  private unysProbe = (dx: number, dy: number): number => {
    const [x, y, dir] = [this.tx + dx, this.ty + dy, toDir(dx, dy)]
    if (this.arrowAt(this.tx, this.ty) === dir && this.warpAt(this.tx, this.ty)) return 2
    if (this.isOutside(x, y)) return this.neighborAt(x, y) || this.mapData.connections.some((c) => c.dir === dir) ? 1 : 0
    const i = y * this.mapData.width + x
    const v = this.mapData.collision[i]
    return this.warpAt(x, y) || v === 0 || v === 3 || (surfing && v === 2) ? 1 : 0
  }

  private heldDir(): Direction | null {
    const b = getBindings()
    const dirOf = (c: number): Direction | null => {
      for (const d of ['up', 'down', 'left', 'right'] as const) if (ARROWS[d] === c || b[d].code === c) return d
      return null
    }
    return latestDirection(keyOrder, this.down, dirOf)
  }

  private lightGfx: Phaser.GameObjects.Graphics | null = null
  // passage de bord : origine de la carte d'arrivée dans notre repère ; glissade de caméra à l'arrivée
  private carryOrigin: { x: number; y: number } | null = null
  private camGlide: { dx: number; dy: number; t: number } | null = null

  private lightR = 0

  private updateDarkness(delta: number): void {
    const g = this.lightGfx
    if (!g) return
    const cam = this.cameras.main
    const k = cam.zoom || 1
    // demi-diagonale de la vue (écran large compris) : un cercle plus grand n'assombrit plus rien
    const reach = Math.hypot(cam.width / k, cam.height / k) / 2 + TILE
    // animateflash / Flash : le cercle change de 1 ou 2 pixels par image GBA ; setflashlevel : tout de suite
    const rr = radii()
    if (flashAnim) {
      const target = radiusOf(rr, flashAnim.level)
      this.lightR = stepRadius(this.lightR, target, flashSpeed(rr), delta)
      if (this.lightR === target) {
        flashLevel = flashAnim.level
        flashAnim.done()
        flashAnim = null
      }
    } else this.lightR = pyramidLight ?? radiusOf(rr, flashLevel)
    g.clear()
    if ((!flashAnim && flashLevel === 0 && pyramidLight === null && !ownRadii) || this.lightR >= reach) {
      g.setVisible(false)
      return
    }
    g.setVisible(true)
    g.fillStyle(0x000000, 1)
    const r = Math.round(this.lightR)
    const cx = Math.round(this.player.x * k) / k
    const cy = Math.round((this.player.y - TILE / 2 - liftOf(this.player)) * k) / k
    const big = reach * 2 + r // dépasse la vue de tous les côtés, quelle que soit la place du joueur
    darknessRects(r, big, (x, y, w, h) => g.fillRect(cx + x, cy + y, w, h))
  }

  // Pose du joueur pendant un pas, image GBA par image GBA (animations de la ROM : voir shared/gait.ts).
  private stepAnim(ms: number): void {
    const p = stepPose(this.gait, ms / GBA_FRAME_MS, this.stepFlip ? 1 : 0, this.hasRunSheet())
    const key = `${this.facing}${p.walk}${p.run}`
    if (key === this.poseKey) return
    this.poseKey = key
    this.setPose(this.facing, p.walk, p.run)
  }

  private hasRunSheet(): boolean {
    const mine = myLook(this)
    if (mine) return this.player.texture.key.startsWith('avatar-') && this.player.texture.frameTotal - 1 >= 18
    return (this.mapData.sprites[0]?.frames ?? 0) >= 18
  }

  // Allure du prochain pas : B tenu + Chaussures + carte et case qui le permettent (ROM 0x805BAD8).
  private nextGait(): Gait {
    const running = canRun({
      bHeld: isRunHeld(this.down), // B ou la touche « Courir »
      shoes: getDevMove().fast || (this.mapData.runShoes?.() ?? false),
      mapRunOk: true, // course permise partout (intérieurs compris), choix du joueur
      behavior: 0
    })
    return gaitOf(surfing, isCycling(), running)
  }

  private advanceWalk(delta: number): void {
    const w = this.walk
    if (!w) return
    w.t += delta
    const p = Math.min(1, w.t / w.dur)
    this.player.x = w.x0 + (w.x1 - w.x0) * p
    this.player.y = w.y0 + (w.y1 - w.y0) * p - Math.sin(Math.PI * p) * (w.arc ?? (w.jump ? 8 : 0))
    if (w.flat) {
      const hop = p < 1 ? Math.sin(Math.PI * p) * (w.arc ?? 0) : 0 // saut de Surf : la vue ne saute pas
      this.cameras.main.followOffset.y += this.camHop - hop
      this.camHop = hop
    }
    this.player.setDepth(spriteDepth(this.player.y, this.zPrev))
    if (w.pose && !this.spinning) w.pose((w.t * this.devRate) / GBA_FRAME_MS)
    else if (!this.spinning && !w.jump) this.stepAnim(w.t * this.devRate)
    if (this.spinning) {
      // glissade : le joueur tourne sur lui-même (bas, gauche, haut, droite ; un quart de tour toutes les 4 images)
      this.spinMs += delta
      this.setPose(SPIN_TURN[Math.floor(this.spinMs / (4000 / 60)) % 4], null)
    } else this.spinMs = 0
    if (p < 1) return
    this.walk = null
    this.stepCarry = Math.min(w.t - w.dur, w.dur)
    this.stepCarryFrame = this.game.loop.frame
    w.done()
  }

  update(_time: number, delta: number): void {
    this.plants.update(_time)
    if (this.moving) this.movedAt = performance.now()
    if (this.borderArrival) {
      this.borderArrival = false
      this.arrivalStepPending = true
      this.stepCarry = Math.min(carryStep + delta, carryStep + 50) // image longue (chargement) : pas rattrapée d'un coup
      this.stepCarryFrame = this.game.loop.frame
    }
    this.advanceWalk(delta)
    const acroN = this.acroAdvance(delta)
    this.placeRematchMarks()
    if (this.follower) {
      if (!this.moving) this.follower.snapUnder(this.tx, this.ty)
      this.follower.update(delta)
    }
    this.ghosts?.update(delta)
    this.weatherFx?.update(delta)
    this.updateDarkness(delta)
    this.lamps?.update(delta)
    if (this.camGlide) this.camGlide.t += delta
    if (isPaused()) {
      this.pausedAt = performance.now()
      this.down.clear()
      keyOrder.length = 0
      this.wantInteract = false
      releaseTurn(this.turn)
      return
    }
    if (this.fishClock) {
      this.tickFishing(delta)
      return
    }
    if (isDialogOpen()) {
      releaseTurn(this.turn)
      if (this.wantInteract) {
        this.wantInteract = false
        advance(this.pressedAt)
      }
      return
    }
    if (!this.locked) this.updateNpcs()
    if (this.moving || this.locked || this.scriptHold) {
      this.wantInteract = false
      this.wantBack = false
      return
    }
    if (this.lampSpot()) return
    if (this.wantBack) {
      this.wantBack = false
      if (this.tryDive('emerge')) return
    }
    if (this.wantInteract) {
      this.wantInteract = false
      this.interact()
      return
    }

    const frame = this.mapData.onFrame
    // toutes les ~333 ms (20 images à 60 FPS) : même rythme quelle que soit la limite d'images
    // 1re image de la carte : un script d'arrivée démarre tout de suite (sinon le joueur a le temps de faire un pas avant la scène)
    if (frame && this.nextFrameHook === 0) this.nextFrameHook = this.time.now + (this.mapData.hasFrameScript?.() ? 0 : 333)
    if (frame && this.time.now >= this.nextFrameHook && (this.mapData.hasFrameScript?.() ?? true)) {
      this.nextFrameHook = this.time.now + 333
      void this.runHook(frame)
      return
    }

    // Passage de bord à pied : la fin du pas s'est jouée dans l'ancienne scène (hors carte, rien à tester) ; on teste ici,
    // une fois les scripts d'arrivée passés, le déclencheur de la 1re case (ni rencontre ni compteur de pas : déjà comptés au départ)
    if (this.arrivalStepPending && !this.moving) {
      this.arrivalStepPending = false
      this.mapData.stepWeather?.(this.tx, this.ty)
      const step = this.mapData.onStep
      if (step && (this.mapData.hasStepScript?.(this.tx, this.ty) ?? true)) {
        void this.runHook(() => step(this.tx, this.ty))
        return
      }
    }
    this.coast = false
    this.stepFx = null
    if (this.rampLeap() || this.mudSlide() || this.roadRoll()) return
    let dx = 0
    let dy = 0
    const hd = inUnys() ? unysRailKey(this, this.heldDir(), this.tx, this.ty, this.unysProbe) : this.heldDir()
    const acroOn = this.acroOn()
    let acroDo: AcroDo | null = null
    if (acroOn) {
      const plan = this.acroPlan(acroN, hd)
      if (plan === 'handled') return
      acroDo = plan
    }
    if (hd === 'left') dx = -1
    else if (hd === 'right') dx = 1
    else if (hd === 'up') dy = -1
    else if (hd === 'down') dy = 1
    if (dx === 0 && dy === 0 && machCoasting() && this.gait === 'bike' && this.stepCarryFrame === this.game.loop.frame) {
      ;[dx, dy] = FACING[this.facing] // vélo Course lancé : il roule encore une case en ralentissant
      this.coast = true
    }
    if (dx === 0 && dy === 0) {
      releaseTurn(this.turn)
      if (isCycling()) machStop()
      return
    }

    const intent = acroDo ? 'walk' : moveIntent(toDir(dx, dy), this.facing, this.turn, this.time.now)
    if (intent === 'wait') return
    this.facing = toDir(dx, dy)
    this.setPose(this.facing, null)
    if (intent === 'turn') {
      this.mapData.onMoved?.(this.tx, this.ty, this.facing) // coop : les amis voient le demi-tour
      // tourner sur soi compte comme un pas ; au plus un par durée de demi-tour (touches martelées)
      if (this.time.now - this.turnStepAt >= TURN_HOLD_MS) {
        this.turnStepAt = this.time.now
        this.rollWild(this.tickStep())
      }
      return
    }
    const push = this.mapData.onPush?.(this.tx, this.ty, this.facing) // Unys : case qui agit quand on pousse dans un sens
    if (push) return void this.runHook(push)
    this.turn.chain = true // la marche continue tant qu'une direction reste tenue
    // tapis de sortie : on sort seulement en appuyant dans le sens de la flèche (comme la ROM)
    const arrowW = this.warpAt(this.tx, this.ty)
    if (arrowW && this.arrowAt(this.tx, this.ty) === this.facing) {
      audio.se('exit')
      void this.go(this.warpRequest(arrowW))
      return
    }
    const nx = this.tx + dx
    const ny = this.ty + dy

    // Monde Distorsion : un saut part souvent du bord, vers le vide
    if (this.distortion?.jump(this.facing)) return void audio.se('ledge')

    if (this.isOutside(nx, ny)) {
      // bord relié : on marche sur la carte voisine (dessinée, collisions comprises) et on y passe sans coupure
      const hit = this.neighborAt(nx, ny)
      if (hit && getDevMove().noclip) {
        this.devSurf(hit.nb.collision[hit.ly * hit.nb.width + hit.lx] === 2)
        this.moveTo(nx, ny, false)
        return
      }
      if (hit) {
        const v = hit.nb.collision[hit.ly * hit.nb.width + hit.lx]
        const ledge = hit.nb.ledges?.[hit.ly * hit.nb.width + hit.lx] ?? 0
        const free = (v === 0 || v === 3) && ledge === 0 && !hit.nb.blocked.has(hit.ly * hit.nb.width + hit.lx)
        if (surfing && v === 2 && !hit.nb.blocked.has(hit.ly * hit.nb.width + hit.lx)) this.moveTo(nx, ny, false)
        else if (free) {
          if (surfing) this.surfDismount(nx, ny)
          else this.moveTo(nx, ny, false)
        } else this.bumpSound()
        return
      }
      // voisines placées par leur coin (`at`) : pas de passage par le décalage d'en-tête
      const conn = this.mapData.connections.find((c) => c.dir === this.facing && !c.at)
      if (conn) {
        void this.go({
          kind: 'edge',
          dir: this.facing,
          x: this.tx,
          y: this.ty,
          offset: conn.offset,
          group: conn.group,
          index: conn.index
        })
        return
      }
      const w = this.warpAt(this.tx, this.ty)
      if (w) void this.go(this.warpRequest(w))
      return
    }

    // Développement (F7) : rien ne bloque ; les portes, sorties et scripts de la case marchent toujours.
    if (getDevMove().noclip) {
      this.devSurf(this.mapData.collision[ny * this.mapData.width + nx] === 2)
      this.enterTile(nx, ny, this.doorAt(nx, ny))
      return
    }

    // Bord à sens unique (liseré nord d'un plateau de grotte...) : mur de ce côté seulement.
    if (this.wallBetween(this.tx, this.ty, nx, ny)) {
      this.bumpSound()
      return
    }

    // Barres et pentes cahoteuses : franchissables seulement au Vélo Cross (ailleurs elles bloquent comme un mur).
    if (!acroOn && isAcroOnlyTile(this.behaviorAt(nx, ny))) {
      this.bumpSound()
      return
    }

    // pont étroit (Sinnoh) : à vélo seulement ; une case à deux étages reste libre par en dessous
    const bridge = ny * this.mapData.width + nx
    if (!isCycling() && this.behaviorAt(nx, ny) === DS_BIKE_BRIDGE && (this.mapData.elevations?.[bridge] !== 15 || this.elev === 4)) {
      this.bumpSound()
      return
    }

    // tremplin (Sinnoh) : dans son sens, au petit braquet ou lancé à fond au grand ; sinon on cogne (voir rampLeap)
    if (this.rampDir(nx, ny) === this.facing) {
      const lx = nx + (inHighGear() ? 3 : 1) * dx
      if (bikeKind() === 'ds' && (!inHighGear() || atMachTopSpeed()) && !this.isOutside(lx, ny) && this.isFree(lx, ny)) this.moveTo(nx, ny, false)
      else this.bumpSound()
      return
    }

    if (this.gym?.jumps(nx, ny, this.facing)) {
      const [jx, jy] = FACING[this.facing]
      audio.se('ledge')
      return this.moveTo(nx + jx, ny + jy, true)
    }

    // Corniche : on la saute (de 2 cases) seulement dans son sens ; sinon elle bloque comme un mur.
    const ledge = this.mapData.ledges?.[ny * this.mapData.width + nx] ?? 0
    if (ledge > 0) {
      const lx = nx + dx
      const ly = ny + dy
      if (LEDGE_DIRS[ledge - 1] === this.facing && this.ledgeLands(lx, ly)) {
        const hop = acroDo?.t === 'ledge' && acroDo.hop
        audio.se(hop ? 'bikeHop' : 'ledge')
        if (hop) this.stepFx = { dur: 2 * ACRO_FRAMES.hop, arc: ACRO_ARC.high }
        this.moveTo(lx, ly, true)
      } else this.bumpSound()
      return
    }

    // Rocher poussable (FORCE active) : il avance d'une case si la suivante est libre.
    const boulder = this.objectAt(nx, ny)
    if (boulder && this.mapData.iceBlocks?.includes(boulder.localId)) {
      if (!this.pushIce(boulder, dx, dy)) this.bumpSound()
      return
    }
    if (boulder?.pushable && this.mapData.strengthOn?.()) {
      const bx = nx + dx
      const by = ny + dy
      const n = this.npcOf(boulder.localId)
      // ROM (TryPushBoulder 0x805BE12) : un trou (0x66) accepte toujours le rocher ; sinon il faut une case libre.
      const hole = !this.isOutside(bx, by) && (behaviorOfAttr(this.mapData.wildAttr?.[by * this.mapData.width + bx]) === FALL_WARP || !!this.mapData.boulderHoles?.some(([x, y]) => x === bx && y === by))
      const free = !this.isOutside(bx, by) && this.mapData.collision[by * this.mapData.width + bx] === 0 && !this.wallBetween(nx, ny, bx, by) && !(this.warpAt(bx, by) && isStepWarp(this.mapData.wildAttr?.[by * this.mapData.width + bx]))
      const pit = !!this.distortion?.isHole(bx, by)
      if (n && (hole || pit || free) && !this.objectAt(bx, by)) {
        n.o.x = bx
        n.o.y = by
        n.home = { x: bx, y: by }
        this.trackNpcZ(n, nx, ny)
        void this.tweenTo(n.sprite, bx * TILE + TILE / 2, by * TILE + TILE, STEP_MS).then(() => {
          // interrupteur (comportement 0x20, 0x806DE94) : le script de la case se lance
          if (!hole && behaviorOfAttr(this.mapData.wildAttr?.[by * this.mapData.width + bx]) === STRENGTH_BUTTON) this.mapData.boulderSwitch?.(bx, by)
          if (pit) {
            audio.se('fall')
            this.distortion?.fell(boulder.localId, bx, by)
          }
          if (!hole) return
          // chute (0x806DE4C) : son 37, le rocher disparaît de cet étage
          audio.se('fall')
          this.showObject(boulder.localId, false)
          this.mapData.boulderFell?.(boulder)
        })
        this.moveTo(nx, ny, false)
      } else this.bumpSound()
      return
    }

    // Surf : sur l'eau on avance seulement sur l'eau ; en touchant la terre ferme on descend de SURF.
    const here = this.mapData.collision[ny * this.mapData.width + nx]
    if (surfing) {
      if (this.objectAt(nx, ny)) return
      // cascade : on ne la monte qu'avec CASCADE (question), on la descend en glissant
      if (!this.climbing && (waterfallBlocksStep(this.behaviorAt(this.tx, this.ty), this.behaviorAt(nx, ny), this.facing) || this.behaviorAt(nx, ny) === DS_WHIRLPOOL)) {
        this.bumpSound()
        return
      }
      // règle ROM (shared/elevation surfStep) : courant ou remous de même hauteur = encore de l'eau (Îles Écume)
      const under = (this.mapData.wildAttr?.[ny * this.mapData.width + nx] ?? 0) & DS_SURF_UNDER // Sinnoh : sous un pont
      const how = under ? 'swim' : surfStep(here, elevationAt(this.mapData, nx, ny), this.elev)
      if (how === 'swim') {
        this.moveTo(nx, ny, false)
        return
      }
      if (how === 'land') {
        this.surfDismount(nx, ny)
        return
      }
      return
    }

    // Une porte (0x69, en montant : TryDoorWarp) laisse entrer même si la case est marquée « bloquée » dans la carte.
    // Les autres sorties posées sur un mur (à côté des tapis du Parc Safari, de la Route Victoire...) restent des murs.
    const door = this.doorAt(nx, ny)
    if (!this.isFree(nx, ny) && !door) {
      this.bumpSound() // eau comprise : comme le jeu, SURF se propose seulement avec A face à l'eau (interact)
      return
    }

    // portes tournantes : un bras qui ne peut pas tourner arrête le joueur, sinon il tourne et on passe (CheckForRotatingGatePuzzleCollision)
    if (this.gateFx?.step(this.facing, nx, ny, (x, y) => this.mapData.collision[y * this.mapData.width + x] === 1, this.nextGait() !== 'walk')) {
      this.bumpSound()
      return
    }
    this.enterTile(nx, ny, door)
  }

  // ---- Vélo Cross (Émeraude) : comportement relu dans le code du jeu, voir shared/acroBike.ts ----
  private acroSheetId(): number {
    return bikeGirl() && this.mapData.sprites[ACRO_BIKE_SHEET_GIRL] ? ACRO_BIKE_SHEET_GIRL : ACRO_BIKE_SHEET
  }

  private acroOn(): boolean {
    const id = this.acroSheetId()
    return !surfing && isCycling() && bikeKind() === 'acro' && (this.mapData.sprites[id]?.frames ?? 0) >= ACRO_SHEET_FRAMES && this.textures.exists(`spr-${id}`)
  }

  private behaviorAt(x: number, y: number): number {
    return this.isOutside(x, y) ? 0 : behaviorOfAttr(this.mapData.wildAttr?.[y * this.mapData.width + x])
  }

  // Images GBA écoulées depuis la dernière image du jeu ; l'historique des touches avance même en plein pas.
  private acroAdvance(delta: number): number {
    if (!this.acroOn()) {
      if (this.acroLive) this.acro = newAcroState()
      this.acroLive = false
      this.acroFrames = 0
      return 0
    }
    this.acroLive = true
    this.acroFrames += delta / GBA_FRAME_MS
    const n = Math.floor(this.acroFrames)
    this.acroFrames -= n
    const hd = this.heldDir()
    const b = isRunHeld(this.down)
    for (let i = 0; i < Math.min(n, 6); i++) acroHistory(this.acro, hd, b)
    if (this.moving || this.locked) this.acro.bNew = false
    this.acroT += n
    return n
  }

  private setAcroFrame(frame: number, dir: Direction): void {
    const key = `spr-${this.acroSheetId()}`
    if (this.player.texture.key !== key) this.player.setTexture(key)
    this.player.setFlipX(dir === 'right')
    this.player.setFrame(frame)
    this.poseKey = ''
  }

  private acroPose(anim: AcroAnim, dir: Direction, t: number): void {
    this.setAcroFrame(acroAnimFrame(anim, dir, t), dir)
  }

  // Essai de la case visée (mêmes résultats que dans le jeu, voir COL) : mur, objet, corniche, pente ou barre.
  private acroProbe(nx: number, ny: number, dir: Direction, side: boolean): number {
    if (this.isOutside(nx, ny)) return side ? COL.blocked : COL.none
    if (this.wallBetween(this.tx, this.ty, nx, ny)) return COL.blocked
    const ledge = this.mapData.ledges?.[ny * this.mapData.width + nx] ?? 0
    if (ledge > 0) {
      const [dx, dy] = FACING[dir]
      const ok = LEDGE_DIRS[ledge - 1] === dir && this.ledgeLands(nx + dx, ny + dy)
      return ok ? COL.ledge : COL.blocked
    }
    const boulder = this.objectAt(nx, ny)
    if (boulder?.pushable && this.mapData.strengthOn?.()) return COL.none // le rocher se pousse plus loin
    if (!this.isFree(nx, ny) && !(!side && this.doorAt(nx, ny))) return COL.blocked
    return colOfBehavior(this.behaviorAt(nx, ny))
  }

  // Une image de la machine d'états : 'handled' si l'image est employée (figure lancée, choc...), sinon l'ordre d'avancer.
  private acroPlan(n: number, hd: Direction | null): 'handled' | AcroDo {
    let frames = this.stepCarryFrame === this.game.loop.frame ? Math.max(1, n) : n // pas enchaîné : aucune image perdue
    const bHeld = isRunHeld(this.down)
    const here = this.behaviorAt(this.tx, this.ty)
    while (frames-- > 0) {
      const onBumpy = isBumpySlope(here)
      const dec = acroDecide(this.acro, { dir: hd, bHeld, facing: this.facing, onBumpy })
      this.acro.bNew = false
      const [dx, dy] = FACING[dec.dir]
      const moves = dec.req === 'move' || dec.req === 'wheelieMove' || dec.req === 'popMove' || dec.req === 'lowerMove' || dec.req === 'hopMove' || dec.req === 'sideJump'
      const col = moves ? this.acroProbe(this.tx + dx, this.ty + dy, dec.dir, dec.req === 'sideJump') : COL.none
      const act = acroResolve(dec, col, here, this.facing, onBumpy)
      if (act.t === 'none') continue
      if (act.t === 'face') {
        const turned = act.dir !== this.facing
        this.facing = act.dir
        this.setPose(act.dir, null)
        if (turned) this.mapData.onMoved?.(this.tx, this.ty, this.facing)
        if (dec.req === 'turn' && this.time.now - this.turnStepAt >= TURN_HOLD_MS) {
          this.turnStepAt = this.time.now
          this.rollWild(this.tickStep())
        }
        continue
      }
      if (act.t === 'stay') {
        this.acroStay(act.anim, act.dir)
        if (this.moving) return 'handled'
        continue
      }
      if (act.t === 'bump') {
        this.facing = act.dir
        this.setPose(act.dir, null)
        this.bumpSound()
        return 'handled'
      }
      if (act.t === 'go' && act.style === 'side') {
        this.acroSideJump(act.dir)
        return 'handled'
      }
      if (act.t === 'go') this.stepFx = this.acroFx(act.style, act.dir)
      return act
    }
    return 'handled'
  }

  // Réglage d'un pas du Vélo Cross : durée (images GBA), crête du saut, images du héros.
  private acroFx(style: 'normal' | 'wheelie' | 'pop' | 'lower' | 'hop' | 'side', dir: Direction): { dur: number; arc: number; pose?: (f: number) => void } | null {
    const base = this.acroT
    if (style === 'wheelie') return { dur: ACRO_FRAMES.wheelieStep, arc: 0, pose: (f) => this.acroPose('pedal', dir, base + f) }
    if (style === 'pop') return { dur: ACRO_FRAMES.wheelieStep, arc: 0, pose: (f) => this.acroPose('pop', dir, f) }
    if (style === 'lower') return { dur: ACRO_FRAMES.wheelieStep, arc: 0, pose: (f) => this.acroPose('unpop', dir, f) }
    if (style === 'hop') {
      audio.se('bikeHop')
      return { dur: ACRO_FRAMES.hop, arc: ACRO_ARC.low, pose: (f) => this.acroPose('pop', dir, f) }
    }
    return null
  }

  // Saut de côté : une case dans le sens demandé, le héros garde son sens de face.
  private acroSideJump(dir: Direction): void {
    const [dx, dy] = FACING[dir]
    audio.se('bikeHop')
    this.stepFx = { dur: ACRO_FRAMES.side, arc: ACRO_ARC.normal }
    this.moveTo(this.tx + dx, this.ty + dy, false)
  }

  // Figure sur place : durée fixe (pas de case gagnée) ou, pour le pédalé roue levée, image de la boucle.
  private acroStay(anim: 'pop' | 'unpop' | 'pedal' | 'hop' | 'turnJump' | 'bump', dir: Direction): void {
    const old = this.facing
    if (dir !== old) this.mapData.onMoved?.(this.tx, this.ty, dir)
    this.facing = dir
    if (anim === 'pedal') {
      this.acroPose('pedal', dir, this.acroT)
      return
    }
    const base = this.acroT
    if (anim === 'pop') this.acroInPlace(ACRO_FRAMES.pop, 0, (f) => this.acroPose('pop', dir, f))
    else if (anim === 'unpop') this.acroInPlace(ACRO_FRAMES.unpop, 0, (f) => this.acroPose('unpop', dir, f), () => this.setPose(dir, null))
    else if (anim === 'hop') {
      audio.se('bikeHop')
      this.acroInPlace(ACRO_FRAMES.hop, ACRO_ARC.low, (f) => this.acroPose('pop', dir, f))
    } else if (anim === 'turnJump') {
      audio.se('bikeHop')
      this.acroInPlace(ACRO_FRAMES.turnJump, ACRO_ARC.normal, (f) => this.setPose(f < ACRO_FRAMES.turnJump / 2 ? old : dir, null), () => this.setPose(dir, null))
    } else {
      this.bumpSound()
      this.acroInPlace(ACRO_FRAMES.bump, 0, (f) => this.acroPose('pedal', dir, base + f))
    }
  }

  private acroInPlace(frames: number, arc: number, pose: (f: number) => void, after?: () => void): void {
    this.moving = true
    this.poseKey = ''
    pose(0)
    this.walk = {
      x0: this.player.x,
      y0: this.player.y,
      x1: this.player.x,
      y1: this.player.y,
      dur: frames * GBA_FRAME_MS,
      t: 0,
      jump: false,
      arc,
      pose,
      done: () => {
        this.moving = false
        after?.()
      }
    }
  }

  // Pente boueuse (Émeraude) : on glisse vers le bas, seul le Vélo Course lancé la monte (ForcedMovement_MuddySlope).
  private mudSlide(): boolean {
    if (this.behaviorAt(this.tx, this.ty) !== EM_MUDDY_SLOPE) return false
    if (this.facing === 'up' && isCycling() && atMachTopSpeed()) return false
    machStop()
    const ny = this.ty + 1
    if (this.isOutside(this.tx, ny) || this.wallBetween(this.tx, this.ty, this.tx, ny) || !this.isFree(this.tx, ny)) return false
    if (this.mapData.dsBike) {
      // Sinnoh : la descente est dévalée ; qui n'arrive pas à monter recule doucement
      const down = this.facing === 'down'
      if (down) dsFullSpeed()
      audio.se('mudSlip')
      this.stepFx = { dur: down ? DS_SLOPE.ride : DS_SLOPE.slip, arc: 0 }
    } else this.stepFx = { dur: 8, arc: 0 } // PlayerWalkFast : 8 images par case, le héros garde son sens de face
    this.moveTo(this.tx, ny, false)
    return true
  }

  // Piste Cyclable de Platine : toujours en selle, et le vélo dévale vers le bas dès qu'aucune flèche n'est tenue
  // (à fond, même au petit braquet) ; un obstacle l'arrête, tourné vers le bas.
  private roadRoll(): boolean {
    if (getDevMove().noclip || !onRoadTile(this.mapData, this.tx, this.ty, this.elev)) return false
    if (!isCycling()) {
      setHighGear(!!this.mapData.dsGear?.())
      setCycling(true, 'ds')
      this.refreshPose()
    }
    if (this.heldDir()) return false
    this.facing = 'down'
    const ny = this.ty + 1
    if (this.isOutside(this.tx, ny) || this.wallBetween(this.tx, this.ty, this.tx, ny) || !this.isFree(this.tx, ny)) {
      machStop()
      this.setPose('down', null)
      return true
    }
    dsFullSpeed()
    this.stepFx = { dur: DS_SLOPE.ride, arc: 0 }
    this.moveTo(this.tx, ny, false)
    return true
  }

  private doorAt(x: number, y: number): boolean {
    return !!this.warpAt(x, y) && !this.objectAt(x, y) && doorEnterable(this.mapData.wildAttr?.[y * this.mapData.width + x], this.facing)
  }

  // Passe-muraille : sur l'eau le joueur est en Surf, ailleurs à pied (comme à l'arrivée sur une carte).
  private devSurf(wet: boolean): void {
    if (wet === surfing) return
    surfing = wet
    if (wet) setCycling(false)
    this.applySurfLook()
  }

  private enterTile(nx: number, ny: number, door: boolean): void {
    // Porte animée (on entre en montant) : elle s'ouvre, le joueur y entre, puis elle se referme avant le changement de carte.
    if (door && this.facing === 'up' && this.doorFx?.has(nx, ny)) {
      this.locked = true
      void this.doorFx.play(nx, ny, true).then(() => this.moveTo(nx, ny, false, true))
      return
    }
    this.moveTo(nx, ny, false)
  }

  private surfHold(x: number, y: number, bob: boolean): void {
    const feet = y * TILE + TILE
    this.surfBlob?.hold(x * TILE + TILE / 2, feet, this.facing, bob, spriteDepth(feet, this.zPrev))
  }

  // Comme la console : la monture paraît sur l'eau et le joueur y saute.
  private surfMount(x: number, y: number): void {
    surfing = true
    setCycling(false) // SURF remplace le vélo
    this.applySurfLook()
    this.surfHold(x, y, false)
    this.stepFx = { ...SURF_HOP, flat: true }
    this.landing = () => this.surfBlob?.release()
    this.moveTo(x, y, false)
  }

  // Et il en saute à terre, encore assis : la monture reste sur l'eau jusqu'à l'atterrissage.
  private surfDismount(x: number, y: number): void {
    this.poseKey = ''
    this.setPose(this.facing, null)
    this.surfHold(this.tx, this.ty, true)
    surfing = false
    this.stepFx = { ...SURF_HOP, flat: true, pose: () => {} }
    this.landing = () => {
      this.surfBlob?.release()
      this.applySurfLook()
    }
    this.moveTo(x, y, false)
    this.follower?.snapUnder(x, y, true) // le compagnon ne marche pas sur l'eau : il sort au pas suivant
  }

  // Special 353 (Îles Écume) : le joueur se met en Surf là où il est.
  forceSurf(): void {
    this.devSurf(true)
  }

  // Special 348 : le courant dépose le joueur à terre, d'un bond d'une case vers le nord.
  async dismountNorth(): Promise<void> {
    if (!surfing) return
    surfing = false
    this.applySurfLook()
    this.moveObject(PLAYER_ID, [{ k: 'jump', d: 'up', tiles: 1 }])
    await this.waitMovement(PLAYER_ID)
  }

  // Monter / descendre de vélo (Sac ou touche). Renvoie le texte de refus, ou null si c'est fait.
  toggleBike(cyclingRoad: boolean, kind: BikeKind = 'plain'): string | null {
    const riding = isCycling()
    if (riding && this.behaviorAt(this.tx, this.ty) === DS_BIKE_BRIDGE) return BIKE_TEXT.dismount
    if (riding && this.mapData.dsBike && (onDsRoad() || cyclingRoad || onRoadTile(this.mapData, this.tx, this.ty, this.elev))) return dsRoadText() ?? BIKE_TEXT.dismount // Platine : piste cyclable
    const no = bikeRefusal({ riding, bikeOk: this.mapData.bikeOk !== false, surfing, cyclingRoad })
    if (no) return BIKE_TEXT[no]
    if (this.mapData.dsBike) setHighGear(this.mapData.dsBike === 'fast' || !!this.mapData.dsGear?.())
    setCycling(!riding, this.mapData.dsBike ? 'ds' : kind)
    this.refreshPose()
    return null
  }

  // Pêche (Sac ou touche) : la case devant doit être de l'eau, pas une cascade (0x80A1528). Renvoie le texte de refus, ou null.
  startFishing(rod: Rod): string | null {
    const api = this.mapData.fish
    if (!api || this.fishClock || this.moving || this.locked || this.walk) return null
    const [fx, fy] = FACING[this.facing]
    const x = this.tx + fx
    const y = this.ty + fy
    const i = y * this.mapData.width + x
    if (!this.canFishAt(x, y)) return BIKE_TEXT.notHere
    if (inUnys()) unysCast(x, y)
    this.locked = true
    const clock = (this.fishClock = new FishClock())
    // la souris vaut A, comme sur les autres boîtes de texte
    const click = (e: PointerEvent): void => {
      if (!clock.listening) return
      this.pressedAt = e.timeStamp
      this.wantInteract = true
    }
    window.addEventListener('pointerdown', click)
    // héros qui pêche : objet 4 (Rouge Feu) ; Émeraude : 137 (Brice) ou 138 (Flora), la planche 4 y est une PNJ
    const gfx = this.mapData.emerald ? EM_FISH_GFX[bikeGirl() ? 1 : 0] : 4
    const sheet = this.mapData.sprites[gfx] && this.textures.exists(`spr-${gfx}`) ? `spr-${gfx}` : null
    const dir = this.facing
    this.fishSheet = sheet
    void runFishing(
      {
        wait: (n) => clock.wait(n),
        waitOrA: this.mapData.emerald ? (n) => clock.waitOrA(n) : undefined,
        ds: {
          wait: () => clock.wait(2),
          tick: () => clock.waitOrA(2),
          // en Surf, la monture fait partie de la planche du héros : il garde sa pose
          pose: (f) => {
            const key = `spr-${DS_FISH_SHEET}`
            if (surfing || !this.player?.active || !this.textures.exists(key)) return
            this.player.setTexture(key).setFrame(f).setFlipX(false)
            nudge(this.player, ...dsFishShift(dir, f & 3))
          },
          sound: (id) => void (id >= 0 && audio.playSe(id)),
          notice: (onPal) => {
            const bubble = this.bubbleAbove((onPal && this.follower?.image) || this.player, '!')
            return () => bubble.destroy()
          },
          pal: !surfing && !!this.follower?.image?.visible
        },
        pose: (f) => {
          if (!this.player?.active) return
          if (f === null || !sheet) {
            nudge(this.player, 0, 0)
            return this.refreshPose()
          }
          this.player.setTexture(sheet)
          this.player.setFrame(f)
          this.player.setFlipX(dir === 'right')
          nudge(this.player, ...fishShift(dir, f))
        },
        show: (t) => showDialogNow(t),
        say: (t) => new Promise<void>((done) => openDialog(t, done)),
        sayAuto: (t) => openDialogAuto(t),
        fish: api,
        encounter: () => {
          closeScriptDialog()
          this.mapData.onEncounter?.({ kind: 'water', grass: false })
        }
      },
      dir,
      rod,
      (n) => Math.floor(Math.random() * n)
    )
      .catch((e) => console.error('[pêche]', e))
      .finally(() => {
        window.removeEventListener('pointerdown', click)
        if (this.fishClock === clock) this.fishClock = null
        if (this.player?.active) nudge(this.player, 0, 0)
        if (isDialogOpen() && !getDialogState().waiting) closeScriptDialog()
        this.refreshPose()
        this.locked = false
      })
    return null
  }

  // Case où lancer la canne (CanFish 0x80A1528) : jamais une cascade (0x13). En Surf : eau praticable devant.
  // Depuis la rive (0x805C970) : case devant praticable, sans personne, de hauteur différente (eau = 1) alors que le joueur
  // est à la hauteur 3, et de terrain « eau » (attribut bits 9-13 = 2, 0x805C9F8). Un ponton en bois n'est donc pas de l'eau.
  // La case devant peut appartenir à la carte voisine (bord relié) : on lit alors ses données.
  private canFishAt(x: number, y: number): boolean {
    let coll: number | undefined
    let h = 0
    let attr: number | undefined
    if (!this.isOutside(x, y)) {
      if (this.objectAt(x, y)) return this.fishRefused('quelqu’un devant', x, y)
      const i = y * this.mapData.width + x
      coll = this.mapData.collision[i]
      h = elevationAt(this.mapData, x, y)
      attr = this.mapData.wildAttr?.[i]
    } else {
      const nb = this.neighborAt(x, y)
      if (!nb) return this.fishRefused('hors carte', x, y)
      const i = nb.ly * nb.nb.width + nb.lx
      if (nb.nb.blocked.has(i)) return this.fishRefused('quelqu’un devant', x, y)
      coll = nb.nb.collision[i]
      h = nb.nb.elevations?.[i] ?? 0
      attr = nb.nb.wildAttr?.[i]
    }
    const front = { coll: coll!, h, behavior: behaviorOfAttr(attr), terrain: attr === undefined ? undefined : terrainOfAttr(attr) }
    const why = castRefusal(front, surfing, this.zPrev, this.elev, (getMapRegion() as string) === 'sinnoh')
    return why === null || this.fishRefused(why, x, y, attr)
  }

  private fishRefused(why: string, x: number, y: number, extra?: number): false {
    console.info('[pêche] refus :', why, { x, y, extra, joueur: [this.tx, this.ty, this.facing], hauteur: this.elev, hauteurPrec: this.zPrev })
    return false
  }

  // Une image de pêche : le temps avance, les attentes échues reprennent ; une touche ne sert qu'aux textes qui attendent.
  private tickFishing(delta: number): void {
    const clock = this.fishClock
    if (!clock) return
    const pressed = this.wantInteract
    this.wantInteract = false
    // texte qui attend une touche, ou A d'Émeraude (pendant les points, ou pour ferrer)
    const reading = pressed && isDialogOpen() && (getDialogState().waiting || !clock.listening)
    if (reading) advance(this.pressedAt)
    clock.tick(delta / (1000 / 60), pressed && !reading)
  }

  // Étincelle d'un script sur une case (objet trouvé dans une grotte, passage secret).
  sparkleAt(x: number, y: number): void {
    this.stepGround?.sparkle(x, y)
  }

  // Pose « attaque de terrain » (CS) : planche 3 de la ROM, images 0 à 4 ; renvoie de quoi rendre la pose normale.
  // Pas de pose sur l'eau, à vélo ou avec un personnage composé (la planche est celle du héros de la ROM).
  async fieldMovePose(): Promise<() => void> {
    const key = `spr-${FIELD_POSE_GFX}`
    if (!this.player?.active || surfing || diving || isCycling() || myLook(this) || !this.textures.exists(key)) return () => {}
    this.player.setTexture(key).setFlipX(false)
    for (const [f, d] of FIELD_POSE_ANIM) {
      if (!this.player.active) break
      this.player.setFrame(f)
      await this.sleep((d * 1000) / 60)
    }
    return () => this.refreshPose()
  }

  // Redessine le joueur (vélo posé ou retiré par un script).
  refreshPose(): void {
    if (this.player?.active) this.setPose(this.facing, this.walk ? (this.stepFlip ? 1 : 0) : null)
  }

  // Aspect du joueur sur l'eau (teinte bleutée : le jeu d'origine utilise une autre image, non extraite).
  private applySurfLook(): void {
    const own = this.playerSheet && this.mapData.sprites[2] && this.textures.exists('spr-2')
    if (surfing && !own) this.player.setTint(0x9ec5ff) // repli si la planche de Surf manque
    else this.player.clearTint()
    this.setPose(this.facing, 0)
  }

  // Avance le joueur sur la case (nx, ny) ; `jump` : saut de corniche (arc, plus long).
  // Plateforme de Joliberges : le joueur, immobile, est porté jusqu'à la case (la même quand elle monte ou descend)
  private rideGym(r: GymRide): void {
    this.stepFx = { dur: r.ms / GBA_FRAME_MS, arc: 0, pose: () => undefined }
    const [x, y] = [this.tx, this.ty]
    this.moveTo(r.to[0], r.to[1], false)
    this.setPose(this.facing, null)
    this.follower?.snapUnder(x, y, true)
  }

  private moveTo(nx: number, ny: number, jump: boolean, doorEnter = false): void {

    this.moving = true
    const px = this.tx
    const py = this.ty
    this.gait = this.nextGait() // case de départ (comportement 0x0A : pas de course)
    this.tx = nx
    this.ty = ny
    this.partnerStep(px, py)
    this.updateElevation(px, py)
    this.stepFlip = !this.stepFlip
    this.poseKey = ''
    const fx = this.stepFx
    this.stepFx = null
    if (fx?.pose) fx.pose(0)
    else if (jump) this.setPose(this.facing, this.stepFlip ? 1 : 0)
    else this.stepAnim(0)
    let stepDone = (): void => {}
    if (this.isOutside(nx, ny)) {
      const done = new Promise<void>((r) => (stepDone = r))
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => stepDone()) // scène enlevée avant la fin du pas : on n'attend plus
      this.crossBorder(done)
    }
    const chained = this.stepCarryFrame === this.game.loop.frame
    const carry = chained ? this.stepCarry : 0
    this.stepCarry = 0
    // vélo Course : 16, 8 puis 4 images par case tant qu'on enchaîne, virages compris
    const mach = !jump && this.gait === 'bike' && bikeKind() === 'mach'
    const ds = !jump && !fx && this.gait === 'bike' && bikeKind() === 'ds'
    this.stepDur = this.iceDir && this.gym ? this.gym.iceMs : fx ? fx.dur * GBA_FRAME_MS : jump ? 2 * STEP_MS : ds ? dsBikeStep(this.coast, !chained) * GBA_FRAME_MS : mach ? machStep(!chained ? 'start' : this.coast ? 'slow' : 'up') * GBA_FRAME_MS : stepMs(this.gait)
    const dev = getDevMove()
    this.devRate = dev.fast && isRunHeld(this.down) ? DEV_FAST_RATE : 1
    this.stepDur /= this.devRate
    if ((dev.noclip || this.devRate > 1) && !this.devMarked) {
      this.devMarked = true
      void window.api.devTaint()
    }
    this.coast = false
    this.follower?.step(px, py, nx, ny, this.stepDur, jump)
    this.walk = {
      x0: this.player.x,
      y0: this.player.y,
      x1: nx * TILE + TILE / 2,
      y1: ny * TILE + TILE, // pieds du sprite en bas de la case (comme au départ et pour les PNJ)
      // images GBA par case (ROM) : marche 16, course et Surf 8, vélo 6
      dur: this.stepDur, // saut de corniche : 2 cases, 32 images
      t: 0,
      jump,
      arc: fx?.arc,
      flat: fx?.flat,
      pose: fx?.pose,
      done: () => {
        this.moving = false
        this.landing?.()
        this.landing = null
        this.poseKey = ''
        this.setPose(this.facing, null)
        if (this.isOutside(this.tx, this.ty)) {
          carryStep = this.stepCarry
          stepDone() // la nouvelle carte (déjà prête si possible) prend la place de celle-ci
          return
        }
        this.mapData.onMoved?.(this.tx, this.ty, this.facing, this.gait === 'run')
        this.matStep(this.tx, this.ty)
        const ride = this.gym?.arrived(this.tx, this.ty)
        if (ride) return this.rideGym(ride) // plateforme d'arène : elle emporte le joueur
        // tapis : pas en marchant dessus ; case d'arrivée ordinaire (sous un trou...) : inerte comme dans la ROM
        const w = this.arrowAt(this.tx, this.ty) || !isStepWarp(this.mapData.wildAttr?.[this.ty * this.mapData.width + this.tx]) ? undefined : this.warpAt(this.tx, this.ty)
        if (w) {
          if (doorEnter && this.doorFx) {
            this.player.setVisible(false)
            void this.doorFx
              .play(this.tx, this.ty, false)
              .then(() => this.go(this.warpRequest(w)))
              .then(() => {
                if (!this.warping) {
                  this.player.setVisible(true)
                  this.locked = false
                }
              })
            return
          }
          this.spinning = null
          const tileB = (this.mapData.wildAttr?.[this.ty * this.mapData.width + this.tx] ?? 0) & 0x1ff
          holeArrival = tileB === FALL_WARP
          if (TELEPORT_TILES.includes(tileB)) {
            // dalle de teleportation (Repaire Aqua, arene d'Algatia) : bruit de la ROM, le monstre tourne sur lui-meme puis l'ecran se fond
            audio.se('warpIn')
            void this.spinAway().then(() => this.go(this.warpRequest(w)))
            return
          }
          // arène de Vermilava : geyser (sous-sol) ou trou (rez-de-chaussée) animés avant le changement de carte
          const lava = this.mapData.emerald ? lavaKind(tileB) : null
          if (lava) {
            lavaArrival = lava === 'geyser'
            void this.lavaWarp(lava, w)
            return
          }
          // Sinnoh : escalier roulant, ses marches défilent avant le changement d'étage
          if ((tileB === 0x6a || tileB === 0x6b) && this.doorFx?.has(this.tx, this.ty)) {
            audio.se('exit')
            const glide = rideEscalator(this, this.player, this.mapData.doors?.info.cells, this.tx, this.ty, this.facing) // HeartGold
            void Promise.all([this.doorFx.play(this.tx, this.ty, true), glide]).then(() => this.go(this.warpRequest(w)))
            return
          }
          audio.se('exit') // passage sans porte animée (sortie de bâtiment, escalier, grotte) : bruit de sortie de la ROM
          void this.go(this.warpRequest(w))
          return
        }
        // Case flèche (repère Rocket) : le joueur glisse d'office dans son sens jusqu'à une case d'arrêt ou un mur
        // (la glissade continue sur le sol normal ; une autre flèche change le sens)
        const beh = behaviorOfAttr(this.mapData.wildAttr?.[this.ty * this.mapData.width + this.tx])
        const slide = whirlpoolSlide(beh, this.facing, this.climbing) ?? forcedSlide(beh, this.facing, this.climbing, !!this.mapData.emerald)
        if (!slide && this.slideKind) this.spinning = null // la case n'impose plus rien : fin de la glissade
        if (!slide && this.climbing) this.climbing = false
        this.slideKind = slide?.kind ?? null
        this.spinning = beh === SPIN_STOP || getDevMove().noclip ? null : (spinDir(beh) ?? slide?.dir ?? this.spinning)
        stepJohtoArrow(this, this.tx, this.ty, beh, TILE) // Jadielle : la dalle flèche s'allume
        // arène de Frimapic : pentes et boules de neige décident de la suite (on peut reculer sans se retourner)
        const snow = slide?.kind === 'ice' && this.spinning ? this.gym?.ice(this.tx, this.ty, this.iceDir ?? this.facing, (x, y) => this.isFree(x, y), !this.iceDir) : undefined
        if (slide?.kind !== 'ice') this.gym?.halt()
        this.iceDir = snow ?? null
        if (snow !== undefined) this.spinning = snow as 'up' | 'down' | 'left' | 'right' | null
        const spin = this.spinning
        if (spin) {
          const [sx, sy] = spin === 'left' ? [-1, 0] : spin === 'right' ? [1, 0] : spin === 'up' ? [0, -1] : [0, 1]
          const ax = this.tx + sx
          const ay = this.ty + sy
          const open = surfing ? !this.isOutside(ax, ay) && !this.objectAt(ax, ay) && surfStep(this.mapData.collision[ay * this.mapData.width + ax], elevationAt(this.mapData, ax, ay), this.elev) === 'swim' : this.isFree(ax, ay)
          if (!this.isOutside(ax, ay) && !this.wallBetween(this.tx, this.ty, ax, ay) && open) {
            if (!snow) this.facing = spin
            this.moveTo(ax, ay, false)
            return
          }
          // Acajou : on percute un bloc de glace en glissant, il part à son tour
          const block = this.slideKind === 'ice' ? this.objectAt(ax, ay) : undefined
          if (block && this.mapData.iceBlocks?.includes(block.localId)) this.pushIce(block, sx, sy)
          this.spinning = null
          this.iceDir = null
        }
        if (this.den?.stepped(this.tx, this.ty)) return // interrupteur d'une plateforme : avant tout le reste, comme la console
        const ticked = this.tickStep()
        const encounter = (): void => {
          const spot = this.mapData.unysSpot
          const on = inUnys() ? unysSpotCell() : null
          if (on && this.busyCells().some((c) => c.x === on.x && c.y === on.y)) unysSpotClear(true) // quelqu'un s'est mis dessus
          if (spot && inUnys() && unysSpotHere(this.tx, this.ty)) return void this.runHook(() => spot(this.tx, this.ty))
          if (!this.trySpot()) this.rollWild(ticked)
        }
        this.mapData.stepWeather?.(this.tx, this.ty)
        this.mapData.stepBehavior?.(behaviorOfAttr(this.mapData.wildAttr?.[this.ty * this.mapData.width + this.tx]), this.tx, this.ty)
        if (this.mapData.emerald && this.mapData.hasFrameScript?.()) {
          // sol fendu : la chute part de cette case, avant tout autre pas, script de case ou rencontre (ProcessPlayerFieldInput)
          this.nextFrameHook = 0
          return
        }
        const step = this.mapData.onStep
        if (step && (this.mapData.hasStepScript?.(this.tx, this.ty) ?? true)) {
          void this.runHook(() => step(this.tx, this.ty)).then((ran) => {
            if (!ran) encounter()
          })
        } else encounter()
      }
    }
    this.advanceWalk(carry) // le temps déjà écoulé dans cette image : aucun arrêt entre deux cases
  }

  // Décompte d'un pas (Repousse, pension, oeuf, Safari, Cherche VS). La rencontre l'attend : le pas où le Repousse
  // se dissipe affiche son message, pas un combat.
  private tickStep(): Promise<void> {
    const tick = this.mapData.repelTick
    return tick ? tick().then((active) => void (this.repelActive = active)) : Promise.resolve()
  }

  private wildBegun(): void {
    unysSpotClear(true)
    unysWildReset(this.wildState)
    wildStarted(this.wildState)
  }

  // Tirage d'une rencontre sur la case du joueur, fidèle à la ROM FR (attente, bonus, changement de case, flûtes ; src/shared/wild.ts).
  private rollWild(ticked: Promise<void>): void {
    const rates = this.mapData.wildRates
    const dice = (n: number): number => Math.floor(Math.random() * n)
    const hit = inUnys() ? unysWildStep(this.wildState, this.mapData.wildAttr?.[this.ty * this.mapData.width + this.tx], this.mapData.unysWild, this.mapData.encounterRate?.() ?? 1, dice) : wildStep(
      this.wildState,
      {
        attr: this.mapData.wildAttr?.[this.ty * this.mapData.width + this.tx],
        land: rates?.land,
        water: rates?.water,
        flute: fluteFromRate(this.mapData.encounterRate?.() ?? 1),
        repel: this.repelActive
      },
      (n) => Math.floor(Math.random() * n)
    )
    if (!hit) return
    const where = { kind: hit.kind, grass: this.mapData.collision[this.ty * this.mapData.width + this.tx] === 3, beh: behaviorOfAttr(this.mapData.wildAttr?.[this.ty * this.mapData.width + this.tx]) }
    const enc = this.mapData.onEncounter
    const allows = this.mapData.repelAllows
    if (!allows) {
      this.wildBegun()
      enc?.(where)
      return
    }
    void ticked.then(() => allows(hit.kind)).then((ok) => {
      if (!ok || isDialogOpen()) return inUnys() ? undefined : wildMissed(this.wildState, hit.rate, this.repelActive)
      this.wildBegun()
      enc?.(where)
    })
  }
}