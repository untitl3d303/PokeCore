import type { MegaAfter, MegaOffer } from './megaApi'
import type { Battle7Api } from './battle7Ipc'
import type { Dex7Api } from './n3ds/dex'
import type { Effect7Api } from './n3ds/effectIpc'
import type { VsSeekerData } from './vsSeeker'
import type { SafariData } from './safariData'
import type { PuzzleArt } from './johtoPuzzle'
import type { JohtoSceneAsk, LegendArt, TrainShot } from './johtoScenes'
import type { Pokeblock } from './safariEm'
import type { BlockCaseView, BlockGiveResult } from './pokeblockCase'
import type { FieldFxMeta } from './fieldFx'
import type { StepFxMeta } from './stepFxRules'
import type { EndingView } from './ending'
import type { FishTexts } from './fishing'
import type { DsFishInfo } from './fishingDs'
import type { DaycareTick, SpecialResult } from './daycare'
import type { TentView } from './battleTent'
import type { Difficulty } from './difficulty'
import type { PerfSettings, PerfStatus } from './perf'
import type { LangSetting, LangState } from './lang'
import type { EvoInfo, EvoResult } from './evolution'
import type { MoveLearnView, PendingLearn, TutorView } from './moveLearn'
import type { CoopLive } from './coop/proximity'
import type { BrokerConfig, FriendEntry } from './coop/netProtocol'
import type { TradeOffer, TradeOpRequest, TradeResult } from './coop/tradeProtocol'

export interface ProfileData {
  trainerName: string
  username: string
  broker: BrokerConfig
  skins: import('./skin/skins').Skins | null // un skin par jeu, null = aucun créé
  nameColor: number // couleur du pseudo en coop (-1 = au hasard, 0-7 = coop/nameColor.ts)
}
import type { TownMapData } from './townMap'
import type { MiniMapPlace, MiniMapRoads } from './miniMap'
import type { SinnohTownData } from './sinnohTownMap'
import type { CableCarMeta } from './cableCarScene'
import type { LavaFxMeta, LavaSheet } from './lavaFx'
import type { BattleAction, BattleSprites, BattleView } from './battle'
import type { BattleBackground } from './battleBg'
import type { BattleUi } from './battleUi'
import type { DsUi } from './dsUi'
import type { GameNames } from './names'
import type { SaveLocation, SaveStatus, SlotSummary } from './mon'
import type { GameRules } from './rules'
import type { MultiSave } from './coop/multiSave'
import type { DevAction, DevCatalog, DevResult } from './dev'
import type { DsBattleScene } from './ds3d/battleScene'
import type { DsAnimBundle, DsAnimRequest } from './dsEffect/bundle'
import type { MoveAnimData } from './moveAnimTypes'
import type { ShopAct, ShopView } from './shopTypes'
import type { TransitionMeta } from './transitionFrames'

// Raccourci d'objet (touches 1 à 0) : clé du sac, nom, numéro ROM (icône), quantité
export interface HotbarSlot {
  id: string
  name: string
  num: number
  count: number
}

/** un des premiers combattants, connu dès la transition */
export type SoonMon = Pick<import('./battle').BattleMon, 'dexNum' | 'shiny' | 'gender' | 'look'>

export interface BattleTransitionInfo {
  soon?: SoonMon[] // premiers combattants, adversaires d'abord : la 3D les prépare pendant la transition
  mapType: number // octet 0x17 de l'en-tête de carte
  foeLevel: number
  playerLevel: number
  team?: 'aqua' | 'magma' | null // logo de Team (Émeraude)
  art?: { meta: TransitionMeta; pics: Record<string, string> } | null // réglages et images lus dans la ROM (PNG base64)
  mugshot?: MugshotView | null // Conseil 4 / Champion : transition « portrait »
  platine?: import('./gen4Scene').G4Transition // Sinnoh : transition et écran VS de la DS
  unys?: import('./unysTransition').UnysEncounterArt // Blanc 2 : transition (modèle 3D, découpe ou séquence)
}

// Où commence le combat (transition de Sinnoh : terrain sous les pieds, créature imposée).
export interface BattleWhere {
  tile?: number
  grass?: boolean
  water?: boolean
  species?: number
}

export interface MugshotView {
  bg: string // bandes 256x160 (PNG base64)
  foe: string | null // image de l'adversaire 64x64
  player: string | null // image de face du joueur 64x64
  scale: number // agrandissement de l'adversaire (2 = double)
  coord: [number, number] // décalage de départ de l'adversaire
  se: number | null
}

// Discours d'ouverture lu dans la ROM du joueur (textes et images du cache).
export interface OakIntroMeta {
  gender: { question: string; options: string[] } | null // « Es-tu un garçon ou une fille ? » + GARÇON / FILLE
  rivalNames: string[] // noms proposés pour le rival (liste du jeu)
  playerNames?: string[] // noms proposés au joueur ; le 1er (RED / GREEN selon la version) sert de nom par défaut
  newName: string | null // première ligne de cette liste (« nouveau nom »)
  species: number | null // monstre sorti de la Ball (Nidoran♀ dans Rouge Feu)
  song: number | null // musique du discours
}

export interface OakIntroPayload {
  texts: string[]
  oak: string // images du discours (64x96, 8 bits) : Prof., garçon, fille, rival
  red: string
  leaf: string
  rival: string | null
  bg: string | null // fond 240x160
  platform: string | null // estrade 96x32
  ball: string | null // ui-balls.png (ligne 0 = Ball : fermée / entrouverte / ouverte)
  meta: OakIntroMeta
}

// Discours du Prof. Seko (Émeraude) : pas de nom de rival à choisir (Brice ou Flora selon le sexe du joueur).
export interface BirchIntroMeta {
  genderOptions: [string, string] // GARÇON / FILLE
  boyNames: string[] // noms par défaut (le jeu en tire un au hasard)
  girlNames: string[]
  rivalNames: [string, string] // dresseur garçon, dresseuse fille ; le rival est celui de l'autre sexe
  species: number | null // monstre montré (numéro national)
  song: number | null // musique du discours
}

export interface BirchIntroPayload {
  kind: 'birch'
  texts: string[] // 9 textes, dans l'ordre du discours
  birch: string // images 64x64 : Seko, joueur garçon, joueuse fille
  boy: string
  girl: string
  bg: string[] | null // fonds 256x160 (défilent avec l'estrade) : [0] allumé ... [8] éteint
  ball: string | null // ui-balls.png
  meta: BirchIntroMeta
}

export type IntroPayload = (OakIntroPayload & { kind: 'oak' }) | BirchIntroPayload | import('./rowanIntro').RowanPayload

export interface MoveAnimGfx {
  pics: Record<string, string>
  pals: Record<string, number[]>
}
import type { PcAction, PcView } from './pcStorage'
import type { PcItemsAction, PcItemsView } from './pcItems'
import type { PcEffect } from './pcAnim'
import type { PixelFont } from './pixelFont'
import type { VaultMonView } from './vault'
import type { ArenaBuildTeam, ArenaCatalog, ArenaCaughtMon, ArenaCheck, ArenaCheckReq, ArenaLearn, ArenaPick } from './arena/team'
import type { ArenaRules } from './arena/rules'
import type { ArenaPreviewResult, ArenaSide, ArenaStartResult, ArenaUpdate, ArenaWireMon } from './arena/battle'
import type { TeamMonView } from './team'
import type { WindowSettings } from './settings'
import type { NurseTexts } from './nurse'
import type { ScriptState } from './scriptVm'
import type { Region } from './game'
import type { ShinyHuntView } from './shinyHunt'
import type { LinkTable } from './soulLink'
import type { MapDataResult } from './maps'
import type { RomEntry, RomImportResult, RomInfo } from './rom'
import type { FolderProgress, FolderState } from './romFolder'
import type { DsCry, DsRomView, SpriteSource } from './dsRom'
import type { UltraRomView } from './ultraRom'
import type { StateSpecialReply, StoryStateIn } from './stateSpecials'
import type { RelearnInfo } from './relearner'
import type { PokenavTutorial } from './pokenav'
import type { RematchView } from './emRematch'

// Parc Safari : Safari Balls et pas restants
export type SafariStatus = { balls: number; steps: number; from?: SaveLocation; label?: string; quit?: string; swap?: string } // label, quit, swap : concours d'insectes (Johto)

export const IPC = {
  romImport: 'rom:import',
  romExtract: 'rom:extract',
  romFolderGet: 'rom:folder-get',
  romFolderPick: 'rom:folder-pick',
  romFolderRescan: 'rom:folder-rescan',
  romFolderUse: 'rom:folder-use',
  romFolderProgress: 'rom:folder-progress',
  romList: 'rom:list',
  romEntries: 'rom:entries',
  romRemove: 'rom:remove',
  dsGet: 'ds:get',
  dsRemove: 'ds:remove',
  dsSprites: 'ds:sprites',
  ultraGet: 'ultra:get',
  ultraRemove: 'ultra:remove',
  dsCry: 'ds:cry',
  battleStyleView: 'battleStyle:view',
  framePackView: 'framePack:view',
  framePack: 'framePack:read',
  battleStyleSet: 'battleStyle:set',
  battleStyleScreen: 'battleStyle:screen',
  battleStyleSound: 'battleStyle:sound',
  dsTerrain: 'ds:terrain',
  dsMoveAnim: 'ds:moveAnim',
  mapGet: 'map:get',
  battleStart: 'battle:start',
  battleAct: 'battle:act',
  battleUpdate: 'battle:update',
  duelCall: 'duel:call', // combat entre joueurs (src/main/duel.ts)
  duelUpdate: 'duel:update',
  towerLink: 'towerlink:call', // Tour de Combat à deux (src/main/towerLink.ts)
  towerLinkUpdate: 'towerlink:update',
  battleSprites: 'battle:sprites',
  battleBackground: 'battle:background',
  battleTransition: 'battle:transition',
  battleUi: 'battle:ui',
  gbaEvolution: 'evolution:gba-art',
  userFrames: 'ui:userFrames',
  dsUi: 'ds:ui',
  menuScreens: 'battle:menuScreens',
  hudFont: 'hud:font',
  itemIcon: 'item:icon',
  monIcon: 'mon:icon',
  johtoFollower: 'johto:follower',
  johtoFollowerTalk: 'johto:followerTalk',
  johtoPlaceSign: 'johto:placeSign',
  sinnohSignBoard: 'sinnoh:signBoard',
  sinnohSeals: 'sinnoh:seals',
  sinnohPoffins: 'sinnoh:poffins',
  sinnohContest: 'sinnoh:contest',
  dsPhoto: 'ds:photo',
  dsFlight: 'ds:flight',
  sinnohWatch: 'sinnoh:watch',
  sinnohPlants: 'sinnoh:plants',
  sinnohWatchData: 'sinnoh:watchData',
  sinnohWatchMarks: 'sinnoh:watchMarks',
  sinnohPark: 'sinnoh:park',
  sinnohWatchPrefs: 'sinnoh:watchPrefs',
  sinnohWatchIcon: 'sinnoh:watchIcon',
  sinnohWatchSteps: 'sinnoh:watchSteps',
  g4Scene: 'ds:g4Scene',
  platineAnim: 'platine:anim',
  platineBall: 'platine:ball',
  dsItem: 'ds:item',
  dsMonIcon: 'ds:monIcon',
  eggGfx: 'egg:gfx',
  badgeImage: 'badge:image',
  moveAnim: 'battle:moveanim',
  romBytes: 'battle:rombytes',
  skinSheets: 'skin:sheets',
  saveStatus: 'save:status',
  trainerCard: 'save:trainer-card',
  openLogs: 'app:openlogs',
  appVersion: 'app:version',
  updateCheck: 'update:check',
  romWords: 'rom:words',
  updateInstall: 'update:install',
  updateProgress: 'update:progress',
  trainerStart: 'battle:trainer',
  partySlot: 'party:slot',
  fieldFx: 'field:fx',
  stepFx: 'field:step-fx',
  setNickname: 'party:nick',
  storyOp: 'story:op',
  underDig: 'under:dig',
  namesGet: 'names:get',
  oakIntro: 'intro:get',
  introDone: 'intro:done',
  wallClock: 'wallclock:get',
  slotMachine: 'slot:get',
  slotLuck: 'slot:luck',
  kantoSlot: 'slot:kanto',
  slotCoins: 'slot:coins',
  rouletteGet: 'roulette:get',
  blenderGet: 'blender:get',
  blenderFinish: 'blender:finish',
  berryCrushGet: 'berry-crush:get',
  berryCrushFinish: 'berry-crush:finish',
  contestGet: 'contest:get',
  contestSpecial: 'contest:special',
  contestSession: 'contest:session',
  contestOutcome: 'contest:outcome',
  contestResults: 'contest:results',
  contestHall: 'contest:hall',
  contestPainting: 'contest:painting',
  contestDev: 'contest:dev',
  starterChoose: 'starterchoose:get',
  clockSet: 'wallclock:set',
  weather: 'weather:get',
  weatherSet: 'weather:set',
  rotGate: 'rotgate:get',
  profileGet: 'profile:get',
  profileSet: 'profile:set',
  storageFlush: 'storage:flush',
  friendsGet: 'friends:get',
  friendsSet: 'friends:set',
  multiGet: 'multi:get',
  multiSet: 'multi:set',
  runGet: 'run:get',
  coopSet: 'coop:set',
  coopCanJoin: 'coop:can-join',
  levelCapNow: 'run:level-cap',
  runSet: 'run:set',
  runForceGroup: 'run:force-group',
  runBattleRules: 'run:battle-rules',
  runMega: 'run:mega',
  megaBadges: 'mega:badges',
  megaAfter: 'mega:after',
  megaTake: 'mega:take',
  runUltraReady: 'run:ultra-ready',
  saveNow: 'save:now',
  saveReload: 'save:reload',
  saveReset: 'save:reset',
  slotList: 'save:slots',
  slotSelect: 'save:slot-select',
  slotDelete: 'save:slot-delete',
  vaultList: 'save:vault-list',
  arenaCaught: 'arena:caught',
  arenaTeamsGet: 'arena:teams-get',
  arenaTeamsSet: 'arena:teams-set',
  arenaCatalog: 'arena:catalog',
  arenaLearn: 'arena:learn',
  arenaCheck: 'arena:check',
  arenaWire: 'arena:wire',
  arenaStart: 'arena:start',
  arenaPreview: 'arena:preview',
  arenaNames: 'arena:names',
  arenaAct: 'arena:act',
  arenaForfeit: 'arena:forfeit',
  arenaStop: 'arena:stop',
  arenaForceDs: 'arena:force-ds',
  arenaUpdate: 'arena:update',
  devCatalog: 'dev:catalog',
  devGet: 'dev:get',
  devAct: 'dev:act',
  devRules: 'dev:rules',
  devTaint: 'dev:taint',
  devOpen: 'dev:open',
  setPlaying: 'save:playing',
  pcGet: 'pc:get',
  pcAct: 'pc:act',
  pcItemsGet: 'pc:items-get',
  pcLastMon: 'pc:last-mon',
  pcItemsAct: 'pc:items-act',
  pcEffect: 'pc:effect',
  teamGet: 'team:get',
  bagGet: 'bag:get',
  teamSwap: 'team:swap',
  teamMoveSwap: 'team:moveSwap',
  teamGive: 'team:give',
  teamTake: 'team:take',
  evoPending: 'evo:pending',
  evoCheck: 'evo:check',
  evoDo: 'evo:do',
  evoDecline: 'evo:decline',
  tradeOffers: 'trade:offers',
  tradeOp: 'trade:op',
  bagAssign: 'bag:assign',
  quickGet: 'bag:quick',
  hotbarGet: 'bag:hotbar-get',
  hotbarSet: 'bag:hotbar-set',
  dexGet: 'dex:get',
  townMap: 'town:map',
  miniMapPlace: 'mini-map:place',
  miniMapRoads: 'mini-map:roads',
  ferryDest: 'ferry:dest',
  cableCarDest: 'cablecar:dest',
  cableCarScene: 'cablecar:scene',
  lavaFx: 'lavafx:get',
  sbSparkle: 'sbsparkle:get',
  mapLabels: 'map:labels',
  townVisit: 'town:visit',
  trainerPic: 'trainer:pic',
  trainerMusic: 'trainer:music',
  wildMusic: 'battle:wild-music',
  playerBack: 'player:back',
  dexInfo: 'dex:info',
  dexRegional: 'dex:regional',
  unysHabitats: 'dex:unysHabitats',
  unysDexEntry: 'dex:unysEntry',
  unysBall: 'battle:unysBall',
  unysDexOrders: 'dex:unysOrders',
  bagUse: 'bag:use',
  captureRecap: 'capture:recap',
  moveDetails: 'move:details',
  moveLearnGet: 'move:learn-get',
  moveLearnDo: 'move:learn-do',
  tutorView: 'move:tutor-view',
  tutorTeach: 'move:tutor-teach',
  relearnInfo: 'move:relearn-info',
  relearnTeach: 'move:relearn-teach',
  repelTick: 'repel:tick',
  unysSpot: 'unys:spot',
  safariFeederFront: 'safari:feederFront',
  safariFeederPlace: 'safari:feederPlace',
  safariBlocks: 'safari:blocks',
  vsSeekerGet: 'vsseeker:get',
  vsSeekerCheck: 'vsseeker:check',
  vsSeekerDrain: 'vsseeker:drain',
  repelStatus: 'repel:status',
  safariGet: 'safari:get',
  johtoScene: 'johto:scene',
  daycareSpecial: 'daycare:special',
  tentSpecial: 'tent:special',
  annexSpecial: 'tent:annex',
  tentView: 'tent:view',
  domeView: 'dome:view',
  domePick: 'dome:pick',
  towerCall: 'tower:call',
  hillCall: 'hill:call',
  sbCall: 'sb:call',
  pyramidCall: 'pyramid:call',
  tentPick: 'tent:pick',
  sinnohTower: 'sinnoh:tower',
  stateSpecial: 'special:state',
  gridSpecial: 'special:grid',
  cyclingResults: 'special:cycling',
  cyclingRoadState: 'special:cycling-state',
  pokenavTutorial: 'pokenav:tutorial',
  rematchData: 'rematch:data',
  berryView: 'berry:view',
  berryWater: 'berry:water',
  blockCaseView: 'blocks:view',
  blockGive: 'blocks:give',
  blockToss: 'blocks:toss',
  rockSmash: 'wild:rockSmash',
  repelAllows: 'repel:allows',
  fish: 'fish:cast',
  sinnohStarter: 'sinnoh:starter',
  sinnohStarterCase: 'sinnoh:starter-case',
  johtoStarterCase: 'johto:starter-case',
  johtoLabBalls: 'johto:lab-balls',
  johtoPhoneCaller: 'johto:phone-caller',
  johtoJuice: 'johto:juice',
  johtoGear: 'johto:gear',
  johtoGearCall: 'johto:gear-call',
  johtoCallRing: 'johto:call-ring',
  sinnohHealed: 'sinnoh:healed',
  sinnohFly: 'sinnoh:fly',
  sinnohTownMap: 'sinnoh:town-map',
  sinnohMoving: 'sinnoh:moving',
  sinnohSharp: 'sinnoh:sharp',
  sinnohRelief: 'sinnoh:relief',
  decorPreview: 'decor:preview',
  unysField: 'unys:field',
  sinnohGender: 'sinnoh:gender',
  shopGet: 'shop:get',
  shopAct: 'shop:act',
  windowGet: 'window:get',
  windowSet: 'window:set',
  windowMode: 'window:mode',
  twinGet: 'twin:get', // mode 2J scindé (application -> page : twinState)
  twinState: 'twin:state',
  twinTyping: 'twin:typing',
  twinSettings: 'twin:settings',
  twinSwap: 'twin:swap',
  twinOpen: 'twin:open',
  twinBoot: 'twin:boot',
  twinLeave: 'twin:leave',
  twinNet: 'twin:net', // d'une moitié à l'autre (« Ensemble »)
  guestList: 'guest:list',
  guestSave: 'guest:save',
  guestDelete: 'guest:delete',
  guestSlots: 'guest:slots',
  nurseGet: 'nurse:get',
  storyGet: 'story:get',
  storySet: 'story:set',
  healParty: 'party:heal',
  nzNotice: 'nuzlocke:notice',
  nzStatus: 'nuzlocke:status',
  soulLinkSync: 'soullink:sync',
  shinyHunt: 'shinyhunt:get',
  nzNick: 'nuzlocke:nick',
  blackout: 'party:blackout',
  endingData: 'ending:data',
  endingFinish: 'ending:finish',
  hofGet: 'hof:get',
  hofRecord: 'hof:record',
  audioIndex: 'audio:index',
  perfGet: 'perf:get',
  perfSet: 'perf:set',
  langGet: 'lang:get',
  langSet: 'lang:set',
  relaunch: 'app:relaunch'
} as const

export type RomList = Partial<Record<Region, RomInfo>>

export type BattleStartResult = { status: 'ok' } | { status: 'error'; message: string }

export interface PreloadApi {
  sound7: import('./n3ds/sound').Sound7Api // cris et musiques d'Ultra-Soleil
  still7: import('./n3ds/still').Still7Api
  dex7: Dex7Api // {#Dex} d'Ultra-Soleil, voir ./n3ds/dex
  effect7: Effect7Api // effets (attaques) d'Ultra-Soleil, voir ./n3ds/effectIpc
  battle7: Battle7Api // combat de 7e génération (affichage 3D), voir ./battle7Ipc
  platform: string
  onRomExtract: (cb: () => void) => () => void // ROM GBA choisie et valide : l'extraction commence
  importRom: (kind?: 'gba' | 'ds' | '3ds') => Promise<RomImportResult>
  listRoms: () => Promise<RomList>
  romFolder: () => Promise<FolderState> // dossier de ROM retenu et dernier compte rendu
  pickRomFolder: () => Promise<FolderState>
  rescanRomFolder: () => Promise<FolderState>
  useFoundRom: (path: string) => Promise<RomImportResult> // un autre fichier du compte rendu
  onRomFolderProgress: (cb: (p: FolderProgress) => void) => () => void
  romEntries: () => Promise<RomEntry[]> // toutes les ROM retenues, avec leur état (panneau ROM)
  removeRom: (region: Region) => Promise<RomEntry[]>
  getDsRom: () => Promise<DsRomView> // ROM DS facultative (monstres 387 à 649) et choix des images
  removeDsRom: () => Promise<DsRomView>
  setSpriteSource: (v: SpriteSource) => Promise<DsRomView>
  getUltraRom: () => Promise<UltraRomView> // ROM 3DS facultative (combats en 3D, générations 6 et 7)
  removeUltraRom: () => Promise<UltraRomView>
  getDsCry: (num: number) => Promise<DsCry | null> // cri lu dans la ROM DS
  getDsTerrain: (terrain: number, style?: import('./battleStyle').BattleStyle) => Promise<DsBattleScene | string | null> // décor 3D Blanc 2 (null hors mode Blanc 2 ; texte = raison de l'échec)
  getDsMoveAnim: (req: DsAnimRequest) => Promise<DsAnimBundle | null> // anim d'attaque Blanc 2 (null hors mode Blanc 2)
  getMap: (region: Region, group: number, index: number) => Promise<MapDataResult>
  startTrainerBattle: (trainerId: number, second?: number) => Promise<BattleStartResult> // second : 2e dresseur (Émeraude, deux dresseurs qui voient le joueur ensemble)
  startWildBattle: (group: number, index: number, forced?: { species: number; level: number; item: number; legendary: boolean; noCatch?: boolean; firstBattle?: boolean; wally?: boolean }) => Promise<BattleStartResult>
  battleAct: (action: BattleAction) => Promise<void>
  duelCall: (req: import('./coop/duelProtocol').DuelRequest) => Promise<unknown> // combat entre joueurs (renderer : net/duelApi.ts)
  onDuelUpdate: (cb: (u: import('./coop/duelProtocol').DuelUpdate) => void) => () => void
  towerLink: (req: import('./towerLink').LinkRequest) => Promise<unknown> // Tour de Combat à deux
  onTowerLink: (cb: (u: import('./towerLink').LinkUpdate) => void) => () => void
  onBattleUpdate: (cb: (view: BattleView) => void) => () => void
  getBattleSprites: (dexNum: number, shiny: boolean, look?: import('./monLook').MonLook) => Promise<BattleSprites>
  battleStyleView: () => Promise<import('./battleStyle').BattleStyleView>
  framePackView: () => Promise<import('./framePack').FramePackView>
  framePack: (game: import('./framePack').FrameGame) => Promise<import('./framePack').FramePackData | null>
  battleStyleSet: (choice: import('./battleStyle').BattleChoice) => Promise<import('./battleStyle').BattleStyleView>
  /** style à demander pour ce combat ; null = l'affichage habituel */
  battleStyleScreen: (pvp: boolean) => Promise<Exclude<import('./battleStyle').BattleStyle, 'ultra'> | null>
  battleStyleSound: (style: import('./battleStyle').BattleStyle, id: number) => Promise<import('./gen4Songs').PlatinePcm | null>
  getBattleUi: (style?: import('./battleStyle').BattleStyle) => Promise<BattleUi | null>
  /** Scène d'évolution de la ROM GBA en cours ; null si illisible. */
  getGbaEvolution: () => Promise<import('./gbaEvolution').GbaEvolutionArt | null>
  /** Habillage DS (partie à Sinnoh, ROM Platine) ; null sinon. */
  getDsUi: () => Promise<DsUi | null>
  /** Cadres au choix de la ROM de cette région (images PNG), null sans ROM. */
  getUserFrames: (region: Region) => Promise<string[] | null>
  getPlatineAnim: (req: import('./gen4Effect/types').G4Request) => Promise<import('./gen4Effect/types').G4Bundle | null> // Sinnoh : animation de la ROM Platine
  getPlatineBall: (item: number, style?: import('./battleStyle').BattleStyle) => Promise<(import('./gen4Effect/ball').G4BallData & { positions: Int32Array }) | null>
  getGen4Scene: (query: import('./gen4Scene').G4SceneQuery) => Promise<import('./gen4Scene').G4SceneData | null> // Sinnoh ; null ailleurs
  getDsItem: (num: number) => Promise<{ icon: string | null; desc: string } | null> // objet du Sac, image et texte de Platine
  getDsMonIcon: (dex: number) => Promise<string | null> // icône Platine de l'écran Équipe en combat
  getMenuScreens: () => Promise<import('./menuScreens').MenuScreens | null> // écrans Équipe et Sac de la ROM
  getHudFont: () => Promise<PixelFont | null> // police en pixels du cadre de PV (System de Windows), null si absente
  getBadgeImage: (n: number) => Promise<string | null> // sprite 16x16 du badge n (0-7), lu dans la ROM
  getItemIcon: (n: number) => Promise<string | null> // icône 24x24 de l'objet n (PNG en data URL), lue dans la ROM
  getEggGfx: () => Promise<{ hatch: string | null; shard: string | null; front: string | null }> // animation d'éclosion (4 images 32x32, 4 éclats 8x8) et image de l'oeuf, lues dans la ROM
  getMonIcon: (id: number, form?: number, gba?: boolean) => Promise<string | null> // icône 32x64 (2 images) lue dans la ROM ; gba : celle de la ROM GBA si elle l'a
  getJohtoFollower: (who: import('./johtoFollower').PetWho) => Promise<import('./johtoFollower').PetView | null> // dessin de terrain
  sinnohSeals: <A extends import('./sinnohSeals').SealAsk>(ask: A) => Promise<import('./sinnohSeals').SealAnswer<A> | null> // sceaux : éditeur et étal
  sinnohPoffins: <A extends import('./sinnohPoffinBox').PoffinAsk>(ask: A) => Promise<import('./sinnohPoffinBox').PoffinAnswer<A> | null> // Boîte à Poffins
  sinnohContest: <A extends import('./sinnohContestShow').ContestAsk>(ask: A) => Promise<import('./sinnohContestShow').ContestAnswer<A> | null> // concours : épreuves
  dsFlight: () => Promise<import('./dsFlight').DsFlightArt | null> // images du Vol de Platine et HeartGold
  dsPhoto: <A extends import('./dsPhoto').PhotoAsk>(ask: A) => Promise<import('./dsPhoto').PhotoAnswers[A['kind']] | null> // studio photo et album
  sinnohWatch: () => Promise<import('./sinnohWatch').WatchArt | null> // montre : images de la ROM
  sinnohPlants: (seen: number[]) => Promise<import('./sinnohBerries').SinnohPlantView | null> // Platine : plants de baies à dessiner
  sinnohWatchData: (at: import('./mon').SaveLocation | null) => Promise<import('./sinnohWatchArt').WatchData> // montre : ce qu'elle lit de la partie
  sinnohWatchMarks: (marks: { x: number; y: number }[]) => Promise<void> // repères de la carte
  sinnohPark: (ask: import('./sinnohParkAsk').SinnohParkAsk) => Promise<import('./sinnohParkAsk').SinnohParkView | null> // Parc de l'Amitié : écran de choix
  sinnohWatchPrefs: (patch: import('./sinnohWatchAppState').WatchPrefs) => Promise<void> // couleur, jours cochés, dessin
  sinnohWatchIcon: (species: number) => Promise<import('./dsImg').Img | null> // 0 = oeuf
  sinnohWatchSteps: (reset: boolean) => Promise<number>
  sinnohSignBoard: (group: number, index: number, type: number, icon: number, local: number) => Promise<import('./signBoard').SignBoard | null>
  getJohtoPlaceSign: (group: number, index: number, name: string) => Promise<string | null> // panneau d'entrée de zone de HeartGold
  johtoFollowerTalk: (uid: string) => Promise<import('./johtoFollower').PetTalk | null>
  getRomBytes: (style?: import('./battleStyle').BattleStyle) => Promise<Uint8Array | null>
  getSkinSheets: (region: import('./skin/skins').SkinRegion) => Promise<Record<number, import('./avatarSeg').PartSheet> | null> // planches de marche d'un jeu (skins)
  getSaveStatus: () => Promise<SaveStatus>
  getTrainerCard: () => Promise<TrainerCard>
  openLogs: () => Promise<void>
  appVersion: () => Promise<string> // version installée ; vide en mode dev
  checkUpdate: () => Promise<import('./update').UpdateState>
  romWords: () => Promise<import('./lang/words').RomWords>
  installUpdate: () => Promise<string>
  onUpdateProgress: (cb: (percent: number) => void) => () => void
  partySlot: (slot: number) => Promise<{ name: string; species: string; num: number } | null> // num = numéro national (1-386)
  getFieldFx: (group: number, index: number) => Promise<{ meta: FieldFxMeta; band: string | null } | null> // bandeau des CS de la carte (extérieur / intérieur)
  getStepFx: () => Promise<{ meta: StepFxMeta; images: Record<number, string> } | null> // effets sous les pieds (herbes, sable, eau...)
  setNickname: (slot: number, nickname: string) => Promise<void>
  storyOp: (op: string, args: number[]) => Promise<number>
  underDig: (req: import('./sinnohUnderDig').UnderRequest) => Promise<import('./sinnohUnderDig').UnderReply>
  getNames: () => Promise<GameNames | null>
  getOakIntro: () => Promise<IntroPayload | null>
  completeIntro: (r: { gender: 0 | 1; rivalName: string; playerName: string; pronoun?: 0 | 1 }) => Promise<SaveStatus>
  getWallClock: (mode: 'start' | 'view', gender: 0 | 1) => Promise<import('./wallClock').WallClockPayload | null> // horloge murale (Émeraude)
  getSlotMachine: (machine: number) => Promise<import('./slotMachine').SlotPayload | null> // machine à sous (Émeraude)
  getKantoSlotMachine: () => Promise<import('./kantoSlotTypes').KantoSlotPayload | null> // machine à sous (Rouge Feu / Vert Feuille)
  slotLuck: (machine: number) => Promise<number> // GetSlotMachineId : chance 0..5
  setSlotCoins: (coins: number) => Promise<void> // jetons à la fin de la partie
  getRoulette: () => Promise<import('./rouletteTypes').RoulettePayload | null> // roulette (Émeraude)
  blenderGet: () => Promise<import('./blenderTypes').BlenderPayload | null> // mixeur à baies : images, textes, baies du Sac (null = pas Émeraude)
  berryCrushGet: () => Promise<import('./berryCrushTypes').CrushPayload | null> // Croque-Baies : images, textes, règles, baies et poudre
  berryCrushFinish: (id: number, seat: number, res: import('./berryCrush').CrushResults) => Promise<import('./berryCrushTypes').CrushPayload | null> // fin d'une partie (une seule fois)
  blenderFinish: (items: number[], rpm: number, block: import('./blenderTypes').BlenderBlock) => Promise<import('./blenderTypes').BlenderFinish> // fin du mélange : baie retirée, bloc rangé
  contestGet: (slot: number, fromScript?: boolean) => Promise<import('./contestGfxTypes').ContestPayload | null> // concours (Émeraude) : données de la ROM + le monstre de la case `slot` (null = pas Émeraude ou case vide)
  contestSpecial: (id: number, v: { v8004: number; v8005: number; v8006: number; rank: number; category: number }) => Promise<import('./daycare').SpecialResult | null> // specials du Hall des concours (état du concours, rubans, tableaux)
  contestSession: () => Promise<import('./contestHall').ContestSession | null> // concours en cours (monstre, adversaires, noms)
  contestOutcome: (o: import('./contestShow').ContestOutcome | null) => Promise<void> // places rendues par l'écran du concours
  contestResults: () => Promise<{ session: import('./contestHall').ContestSession } | null> // début de l'écran des résultats : gagnant gardé pour le Hall
  contestHall: () => Promise<import('./contestHallGfx').ContestHallPayload | null> // images et textes des écrans du Hall (résultats, tableaux, rubans) + noms des catégories et des rangs : ne dépend d'aucun monstre
  contestPainting: (n: number) => Promise<import('./contestHallGfx').PaintingInfo | null> // tableau n (0 artiste, 1-8 Hall, 9-13 Musée) : gagnant + image peinte par la fonction du jeu (null = place vide)
  contestDev: (req: { category: number; rank: number }) => void // menu développeur : ouvre un concours d'essai dans la fenêtre du jeu
  onContestDev: (cb: (req: { category: number; rank: number }) => void) => () => void
  setClock: () => Promise<void> // horloge réglée : début du temps du jeu (SaveData.clockStart)
  getRotGate: () => Promise<{ data: import('./rotatingGate').RotGateData; image: string } | null> // portes tournantes (Émeraude) : tables et feuille de la ROM
  getWeather: () => Promise<import('./weather').WeatherPayload | null> // météo du terrain (tables de teinte, brouillard)
  setFieldWeather: (n: number) => Promise<void> // météo affichée (combat : pluie, sable, sécheresse)
  getStarterChoose: () => Promise<import('./starterChoose').StarterChooseView | null> // sac du Prof. Seko (Émeraude)
  getProfile: () => Promise<ProfileData>
  setProfile: (p: Partial<ProfileData> & { rename?: boolean }) => Promise<ProfileData>
  /** écrit tout de suite sur le disque ce que la page vient de retenir (clé du nom réservé) */
  flushStorage: () => Promise<void>
  getFriends: () => Promise<FriendEntry[]>
  setFriends: (list: FriendEntry[]) => Promise<FriendEntry[]>
  getMulti: () => Promise<MultiSave[]>
  setMulti: (list: MultiSave[]) => Promise<MultiSave[]>
  getRun: () => Promise<GameRules>
  // Position des amis (réseau) -> bonus de proximité et plafond de niveau côté jeu. Liste vide = solo.
  setCoop: (positions: { id: string; group: number; map: number }[], friendBadges: number[]) => Promise<CoopLive> // -> bonus de proximité et amis à rejoindre en ce moment
  coopCanJoin: (group: number, map: number) => Promise<boolean> // zone de cette carte déjà visitée (revérifié au clic)
  setRun: (r: Partial<GameRules>) => Promise<GameRules>
  forceGroupRules: (r: GameRules) => Promise<boolean> // coop : la sauvegarde prend le mode, le Mode K.O., le Nuzlocke et le Random du groupe
  saveGame: (location: SaveLocation | null) => Promise<SaveStatus>
  reloadSave: () => Promise<SaveStatus>
  resetSave: () => Promise<SaveStatus> // nouvelle partie dans un nouvel emplacement
  setBattleRules: (v: 'game' | 'ultra') => Promise<SaveStatus> // règles de combat de la partie ouverte
  setSaveMega: (v: boolean) => Promise<SaveStatus> // bouton « Méga-Évolutions » de la partie ouverte
  megaBadges: () => Promise<number> // badges avant un script (null sans objet : -1 si les Méga sont coupées)
  megaAfter: (req: MegaAfter) => Promise<MegaOffer | null> // après un script : ce qu'un champion doit au joueur
  megaTake: (key: string | null) => Promise<MegaOffer | null> // gemme choisie (null : bracelet seul) ; rend ce qui reste dû
  ultraReady: () => Promise<boolean> // ROM d'Ultra-Soleil là (et porte ouverte)
  levelCapNow: () => Promise<number | null> // niveau maximum en ce moment (null = pas de niveau maximum)
  listSlots: () => Promise<SlotSummary[]>
  selectSlot: (id: string | null, region?: Region) => Promise<SaveStatus> // null = nouvelle partie (dans region, Kanto par défaut)
  listVault: () => Promise<VaultMonView[]> // PC général du lanceur (toutes les sauvegardes)
  arenaCaught: () => Promise<ArenaCaughtMon[]> // Arène : monstres du PC général (lecture seule) + légitimité
  arenaTeamsGet: () => Promise<ArenaBuildTeam[]> // Arène : équipes de l'éditeur
  arenaTeamsSet: (teams: ArenaBuildTeam[]) => Promise<void>
  arenaCatalog: (rules: ArenaRules) => Promise<ArenaCatalog> // Arène : espèces, objets, natures permis par les règles
  arenaLearn: (species: string, rules: ArenaRules) => Promise<ArenaLearn> // Arène : attaques apprenables, talents, sexes
  arenaCheck: (pick: ArenaCheckReq, rules: ArenaRules) => Promise<ArenaCheck> // Arène : équipe choisie acceptée ou non
  arenaWire: (pick: ArenaPick) => Promise<ArenaWireMon[]> // Arène : mon équipe, à envoyer à l'hôte
  arenaStart: (req: { id: string; names: string[]; rules: ArenaRules; teams: ArenaWireMon[][]; orders?: (number[] | null)[] }) => Promise<ArenaStartResult> // hôte de l'arène : revérifie et lance (ordre du simulateur p1..p4 ; orders : choix de l'aperçu)
  arenaPreview: (req: { rules: ArenaRules; teams: ArenaWireMon[][] }) => Promise<ArenaPreviewResult> // hôte de l'arène : revérifie, puis aperçu des 2 équipes
  arenaNames: (list: string[]) => Promise<string[]> // noms en jetons ({{mon:n}}) traduits avec ma ROM
  arenaAct: (id: string, side: ArenaSide, action: BattleAction) => Promise<void> // id = combat (plusieurs à la fois en tournoi)
  arenaForfeit: (id: string, side: ArenaSide, reason: 'forfeit' | 'disconnect') => Promise<void>
  arenaStop: (id?: string) => Promise<void> // sans id : tous
  arenaForceDs: (on: boolean, gens?: number[]) => Promise<void> // Arène : images Blanc 2 en 2D ; générations cochées (3D)
  onArenaUpdate: (cb: (u: ArenaUpdate) => void) => () => void
  deleteSlot: (id: string) => Promise<void>
  openDevWindow: () => void
  devCatalog: () => Promise<DevCatalog>
  devGet: (slotId: string) => Promise<DevResult>
  devAct: (slotId: string, action: DevAction) => Promise<DevResult>
  devRules: (r: GameRules) => Promise<GameRules> // change les règles figées de la partie ouverte (mode, Mode K.O., Nuzlocke, Random)
  devTaint: () => Promise<void> // aide de déplacement utilisée : partie non certifiable
  setPlaying: (on: boolean) => void
  getMoveAnim: (style?: import('./battleStyle').BattleStyle) => Promise<{ data: MoveAnimData; gfx: MoveAnimGfx } | null>
  getPc: () => Promise<PcView>
  pcAct: (action: PcAction) => Promise<PcView>
  /** PC du joueur : objets rangés (specials 249 / 250) */
  getPcItems: () => Promise<PcItemsView>
  /** dernier monstre envoyé au PC (équipe pleine), pour son surnom */
  lastPcMon: () => Promise<{ uid: string; name: string; species: string } | null>
  pcItemsAct: (act: PcItemsAction) => Promise<PcItemsView>
  /** blocs éteint / allumé de l'écran du PC par lieu (ROM) */
  getPcEffect: () => Promise<PcEffect | null>
  getTeam: () => Promise<TeamMonView[]>
  getDexInfo: () => Promise<{ category: string; height: number; weight: number; text: string }[] | null>
  /** dex régional : numéros nationaux dans son ordre (Kanto 1-151, Hoenn 202 en Émeraude) */
  getRegionalDex: () => Promise<number[]>
  unysHabitats: () => Promise<import('./unysHabitat').UnysHabitat[]> // Blanc 2 : liste des habitats
  unysBall: (ball: number) => Promise<import('./unysCapture').UnysBallData<import('./unysMenus').Placed<import('./dsImg').Img>> | null> // Blanc 2
  unysDexEntry: (dex: number, form?: number) => Promise<import('./unysDexData').UnysDexEntry | null> // Blanc 2
  unysDexOrders: () => Promise<Record<import('./unysDexData').UnysDexOrderKey, number[]> | null> // Blanc 2
  getDex: () => Promise<{ seen: number[]; caught: number[]; unownSeen?: number; listed?: number[] }>
  getTownMap: (here: { group: number; index: number; x: number; y: number } | null) => Promise<TownMapData | null>
  miniMapPlace: (who: { id: string; group: number; index: number; x: number; y: number }[]) => Promise<MiniMapPlace | null> // who[0] = « me »
  miniMapRoads: (key: string) => Promise<MiniMapRoads | null>
  getFerryDest: (port: number) => Promise<{ group: number; map: number; x: number; y: number } | null>
  getCableCarDest: (towardRoute: boolean) => Promise<{ group: number; map: number; x: number; y: number } | null>
  getSbSparkle: () => Promise<{ sheet: LavaSheet; png: string } | null> // paillettes du tapis brillant (cache) ; null = pas d'image
  getLavaFx: () => Promise<{ meta: LavaFxMeta; puff: string; launch: string } | null> // nuage et geyser de l'arène de Vermilava (cache) ; null = passage simple
  getCableCarScene: () => Promise<{ meta: CableCarMeta; tiles: string; sprites: string } | null> // images et tables du trajet du téléphérique (cache) ; null = sauter la scène
  getMapLabels: () => Promise<Record<string, string>>
  visitMap: (group: number, index: number) => Promise<void>
  getTrainerPic: (trainerId: number) => Promise<string | null>
  getTrainerMusic: (trainerId: number) => Promise<{ encounter: number; battle: number; victory: number } | null>
  /** musiques de combat sans dresseur lues dans la ROM (null = valeurs de Rouge Feu) */
  getWildMusic: () => Promise<{ wild: number; victoryWild: number | null; caught: number | null; songs: number[]; kyogreGroudon?: number; regi?: number } | null>
  getPlayerBack: (who?: 'wally' | 'steven') => Promise<string | null> // bande de 5 cadres du joueur (ou de Timmy / Pierre) vu de dos (320x64)
  swapTeam: (a: number, b: number) => Promise<{ ok: boolean; message: string }>
  swapMoves: (slot: number, a: number, b: number) => Promise<{ ok: boolean; message: string }> // réordonner les attaques
  giveItem: (slot: number, key: string) => Promise<{ ok: boolean; message: string }>
  takeItem: (slot: number) => Promise<{ ok: boolean; message: string }>
  evoPending: () => Promise<EvoInfo[]> // évolutions par niveau en attente (après un combat)
  evoCheck: (uid: string) => Promise<EvoInfo | null> // évolution possible d'un monstre (équipe ou PC)
  evoDo: (uid: string, to: string, item?: string) => Promise<EvoResult>
  evoDecline: (uid: string) => Promise<void>
  tradeOffers: () => Promise<TradeOffer[]> // mon équipe pour la fenêtre d'échange entre joueurs
  tradeOp: (req: TradeOpRequest, location: import('./mon').SaveLocation | null) => Promise<TradeResult> // étape de l'échange dans la sauvegarde (journal, une fois par tx)
  assignItem: (key: string | null) => Promise<void>
  getQuickItem: () => Promise<{ id: string; name: string; count: number } | null>
  // 10 raccourcis (touches 1 à 0) : null = case vide ; count 0 = objet épuisé
  getHotbar: () => Promise<(HotbarSlot | null)[]>
  setHotbar: (slot: number, key: string | null) => Promise<void>
  // un pas : décompte du Repousse, pension, oeufs, pas du Parc Safari (safariEnd : le dernier pas vient d'être fait)
  // steps/max : compteur du Repousse ; again : un Repousse du sac à proposer quand l'effet vient de se dissiper
  repelTick: (pos?: { map: number; x: number; y: number; group?: number; busy?: { x: number; y: number }[] }) => Promise<{ active: boolean; ended: boolean; steps: number; max: number; again?: { id: string; name: string }; rate: number; daycare?: DaycareTick; safari?: SafariStatus; safariEnd?: boolean; park?: { water: boolean }; spot?: import('./unysSpots').UnysSpot | null }>
  unysSpot: (ask: import('./unysSpots').UnysSpotAsk) => Promise<unknown>
  repelStatus: () => Promise<{ steps: number; max: number }>
  // Cherche VS : table des revanches et messages de la ROM (null = pas dans ce jeu) ; état de la batterie ; batterie vidée
  vsSeekerGet: () => Promise<VsSeekerData | null>
  vsSeekerCheck: (group: number, index: number) => Promise<{ status: 'notHere' | 'battery' | 'ready'; left: number }>
  vsSeekerDrain: () => Promise<void>
  safariFeederFront: (map: number, x: number, y: number) => Promise<{ index: number; name: string }> // Hoenn : mangeoire devant le joueur
  safariFeederPlace: (map: number, x: number, y: number, slot: number) => Promise<{ index: number; name: string }> // pose le bloc `slot` du Coffret
  safariBlocks: () => Promise<Pokeblock[]> // blocs du Coffret
  safariGet: () => Promise<{ status?: SafariStatus; data: SafariData | null }> // Parc Safari : balles/pas restants, scripts et textes de la ROM
  johtoScene: <A extends JohtoSceneAsk>(ask: A) => Promise<(A extends { kind: 'puzzle' } ? PuzzleArt : A extends { kind: 'unown' } ? import('./johtoScenes').UnownHint : A extends { kind: 'eyes' | 'waves' } ? LegendArt : A extends { kind: 'voltorb' } ? { art: import('./johtoVoltorb').VoltorbArt; tables: import('./johtoVoltorb').VoltorbTables } : TrainShot) | null> // Johto : images d'une grande scène animée
  daycareSpecial: (id: number, v8004: number, v8005: number) => Promise<SpecialResult | null> // specials de la pension (MAIN_SPECIALS)
  tentSpecial: (id: number, v: [number, number, number], here: SaveLocation | null) => Promise<SpecialResult | null> // Tente de Poivressel (VAR_0x8004-0x8006)
  annexSpecial: (id: number, v: number[], vals: Record<number, number>) => Promise<SpecialResult | null> // salles annexes de la Zone de Combat (src/main/frontierAnnex.ts)
  tentView: () => Promise<TentView | null> // écran de location / d'échange
  domeView: () => Promise<import('./frontierDome').DomeView | null> // Dôme de Combat : tableau et fiches
  domePick: (picks: number[]) => Promise<boolean> // les 2 monstres envoyés au prochain combat
  towerCall: (op: string, ...args: unknown[]) => Promise<unknown> // Tour des Dresseurs (src/main/trainerTowerIpc.ts)
  hillCall: (op: string, ...args: unknown[]) => Promise<unknown> // Butte d'entraînement (src/main/trainerHillIpc.ts)
  sbCall: (op: string, ...args: unknown[]) => Promise<unknown> // bases secrètes, combat contre le propriétaire (src/main/sbBattle.ts)
  pyramidCall: (op: string, ...args: unknown[]) => Promise<unknown> // Pyramide de Combat (src/main/pyramidBattle.ts)
  tentPick: (mode: 'rent' | 'swap' | 'own', picks: number[]) => Promise<boolean>
  sinnohTower: (req: import('./sinnohFrontierFlow').DsTowerAsk) => Promise<unknown> // Tour de Combat DS
  stateSpecial: (id: number, st: StoryStateIn) => Promise<StateSpecialReply | null> // specials Émeraude qui lisent drapeaux / variables / carte (STATE_SPECIALS)
  gridSpecial: (id: number, grid: { width: number; height: number; blocks: number[] }, v8004: number) => Promise<{ x: number; y: number; id: number; imp: boolean }[] | null> // arène de Voltère : blocs posés par la ROM
  cyclingResults: (frames: number, collisions: number) => Promise<{ result: number; str1: string; str2: string; vars: [number, number, number] } | null> // Piste Cyclable : note et textes de la ROM
  cyclingRoadState: (from: { group: number; index: number }, vars: Record<number, number>) => Promise<Record<number, number> | null> // EM232 : variables changées
  pokenavTutorial: () => Promise<PokenavTutorial | null> // Émeraude : faux menu Start et M. Rochard (pokenav.json)
  rematchData: () => Promise<RematchView | null> // Émeraude : revanches des dresseurs et textes du Match Call (rematch.json)
  berryView: () => Promise<{ sheets: Record<number, string>; trees: Record<number, { berry: number; stage: number }> } | null> // Émeraude : arbres à baies à l'heure du PC + images (null = autre jeu)
  berryWater: (tree: number | null) => Promise<{ ok: boolean; message: string }> // Arrosoir depuis le Sac, devant l'arbre n° `tree` (null = pas d'arbre)
  blockCaseView: () => Promise<BlockCaseView | null> // Coffret : blocs, noms de la ROM, équipe et conditions (null = pas Émeraude)
  blockGive: (slot: number, uid: string) => Promise<BlockGiveResult> // donne le bloc au monstre
  blockToss: (slot: number) => Promise<BlockCaseView | null> // jette le bloc
  rockSmash: (group: number, index: number, buff: number, flute: number) => Promise<boolean> // rocher cassé : rencontre tirée dans la table Éclate-Roc (après le test du taux), Repousse compris
  repelAllows: (group: number, index: number, kind?: 'land' | 'water') => Promise<boolean> // tire la rencontre (terre/eau) ; false = Repousse ou table vide
  fish: (group: number, index: number, rod: number, roll: boolean, front?: { x: number; y: number }) => Promise<{ ok: boolean; texts: FishTexts; sure?: boolean; ds?: DsFishInfo }> // pêche : ok = l'eau de la carte a des monstres ; roll : tire celui qui mord
  // Sinnoh, équipe vide : sans numéro, les trois monstres proposés (null = rien à choisir) ; avec, le monstre est donné
  sinnohStarter: (pick?: number) => Promise<string[] | null>
  sinnohStarterCase: () => Promise<import('./starterCase').StarterCaseData<string> | null>
  johtoPhoneCaller: (who: number) => Promise<import('./johtoPhone').PhoneCaller | null>
  johtoJuice: (op: string, a?: number) => Promise<import('./johtoJuice').JuiceView | null> // Boîte Noigrume
  johtoGear: () => Promise<import('./johtoGear').GearOpen | null> // appareil de Johto : habillage et répertoire
  johtoGearCall: (contact: number, ctx: import('./johtoCall').CallContext, incoming: boolean) => Promise<import('./johtoCall').JohtoCall | null>
  johtoCallRing: (ctx: import('./johtoCall').CallContext, skip: number[]) => Promise<number | null> // qui appelle ; null = personne
  johtoStarterCase: () => Promise<import('./johtoStarterCase').JohtoCaseData<string> | null>
  johtoLabBalls: (group: number, index: number) => Promise<import('./johtoLabBalls').JohtoLabBalls | null>
  sinnohGender: (pick?: 0 | 1, pronoun?: 0 | 1, name?: string) => Promise<[string, string] | string | null> // sans choix : noms des deux héros (ROM ; Unys : les textes du début) ; avec : retenu
  sinnohFly: () => Promise<{ name: string; group: number; index: number; x: number; y: number }[]> // villes déjà visitées
  sinnohMoving: (group: number, index: number) => Promise<{ doors: import('./doorAnim').DoorInfo | null; anim: import('./sinnohAnim').SinnohAnim | null } | null> // décor animé, après le fixe
  sinnohRelief: (group: number, index: number, at: import('./sharpDecor').PieceSpot, options: import('./sharpDecor').SharpOptions | null) => Promise<Uint8Array | null> // hauteurs d'une pièce, pour le brouillard
  sinnohSharp: (group: number, index: number, at: import('./sharpDecor').PieceSpot, options: import('./sharpDecor').SharpOptions) => Promise<import('./sharpDecor').SharpImages | null> // une pièce du décor net
  decorPreview: (options: import('./sharpDecor').SharpOptions | null) => Promise<import('./sharpDecor').DecorPreview | null> // aperçu des réglages
  unysField: (group: number, index: number, blocks: [number, number][] | null, have: string[]) => Promise<import('./ds3d/fieldPack').FieldZone | import('./ds3d/fieldPack').FieldReply | null> // Unys en 3D : la zone, ou ses blocs
  sinnohTownMap: (who: { id: string; group: number; index: number; x: number; y: number }[]) => Promise<SinnohTownData | null> // null : pas d'image
  sinnohHealed: (at: SaveLocation) => Promise<void> // soin à Sinnoh : retenu comme lieu de retour si c'est un Centre
  getBag: () => Promise<{ id: string; num: number; name: string; count: number; usable: boolean; pocket: number; field?: boolean; desc?: string; compat?: ('apte' | 'non' | 'connue')[] }[]>
  getShop: (items: number[]) => Promise<ShopView>
  shopAct: (items: number[], act: ShopAct) => Promise<ShopView>
  useBagItem: (key: string, slot: number, forget?: number) => Promise<{ ok: boolean; message: string; forget?: string[]; evo?: EvoInfo; verb?: string; learn?: PendingLearn; teleport?: { group: number; index: number; x: number; y: number }; journal?: string[] }>
  captureRecap: () => Promise<import('./captureRecap').CaptureRecap | null> // dernière capture, une seule fois
  moveDetails: (keys: import('./moveDetail').MoveKey[]) => Promise<(import('./moveDetail').MoveDetail | null)[]> // fiche d'attaques (chiffres, description, effet)
  moveLearnGet: (uid: string, only?: string[]) => Promise<MoveLearnView | null> // attaques de niveau (ré)apprenables
  moveLearnDo: (uid: string, moveId: string, forget?: number) => Promise<{ ok: boolean; message: string }>
  tutorView: (index: number) => Promise<TutorView | null> // donneur de capacités : attaque n° index de la table de la ROM, équipe
  tutorTeach: (index: number, slot: number, forget?: number) => Promise<{ ok: boolean; message: string }>
  relearnInfo: (slot: number) => Promise<RelearnInfo | null> // maître des attaques : attaques de niveau à réapprendre
  relearnTeach: (slot: number, moveId: string, forget?: number) => Promise<{ ok: boolean; message: string }>
  getWindow: () => Promise<WindowSettings>
  setWindow: (s: WindowSettings) => Promise<WindowSettings>
  setWindowMode: (mode: 'launcher' | 'game') => Promise<void>
  getTwin: () => Promise<import('./twin').TwinState | null> // place de cette page dans le mode 2J scindé (null = jeu normal)
  onTwin: (cb: (s: import('./twin').TwinState | null) => void) => () => void
  twinSettings: (change?: Partial<import('./twin').TwinSettings>) => Promise<import('./twin').TwinSettings> // lit, ou change tout de suite (disposition, musique, touche)
  twinTyping: (on: boolean) => void // un champ de texte est en cours de saisie ici
  twinSwap: () => void // Solo x2 : passer à l'autre partie (manette)
  twinOpen: (o: import('./twin').TwinOpen) => Promise<string | null> // ouvre les deux parties ; message si ça n'a pas marché
  twinBoot: () => Promise<import('./twin').TwinBoot | null> // la partie que cette page doit ouvrir (null = lanceur)
  twinLeave: () => Promise<boolean> // quitter sa partie ; false = finalement non
  twinNet: (data: unknown) => void // message pour l'autre moitié
  onTwinNet: (cb: (data: unknown) => void) => () => void
  listGuests: () => Promise<import('./twin').Guest[]>
  saveGuest: (id: string | null, g: import('./twin').GuestInput) => Promise<import('./twin').Guest | null> // null = nouvel invité
  deleteGuest: (id: string) => Promise<boolean> // à la corbeille, avec ses sauvegardes
  guestSlots: (id: string) => Promise<SlotSummary[]>
  getPerf: () => Promise<PerfStatus>
  setPerf: (s: PerfSettings) => Promise<PerfStatus>
  getLang: () => Promise<LangState> // langue des messages écrits par l'appli
  setLang: (v: LangSetting) => Promise<LangState>
  relaunch: () => Promise<void>
  getNurse: () => Promise<NurseTexts | null>
  getStory: () => Promise<ScriptState>
  setStory: (state: ScriptState) => Promise<void>
  healParty: () => Promise<void>
  // Nuzlocke / Mode K.O. : messages de fin de combat (morts, zone, starter relâché), surnom à donner, partie perdue
  nzNotice: () => Promise<{ messages: string[]; nickname?: { uid: string; name: string; species: string }; gameOver?: boolean }>
  nzStatus: () => Promise<{ active: boolean; permadeath: boolean; noCenters: boolean; noFly: boolean; gameOver: boolean; revivesLeft: number }>
  nzNick: (uid: string, nickname: string) => Promise<void> // surnom d'un monstre de l'équipe ou du PC
  soulLinkSync: (partners: Record<string, LinkTable> | null) => Promise<{ active: boolean; table: LinkTable; messages: string[]; gameOver?: boolean }> // Soul Link : tables des autres -> ma table + messages
  getShinyHunt: () => Promise<ShinyHuntView> // mode Shiny Hunt : dex Shiny, dernières captures, chaîne
  endingData: () => Promise<EndingView | null> // Panthéon (équipe, musique) + générique de la ROM
  endingFinish: () => Promise<{ group: number; index: number; x: number; y: number }> // équipe soignée, retour au lieu de réapparition
  hofGet: () => Promise<import('./coop/hallOfFame').HofEntry | null> // ma 1re victoire sur la Ligue (Panthéon coop)
  hofRecord: (entry: import('./coop/hallOfFame').HofEntry) => Promise<{ entry: import('./coop/hallOfFame').HofEntry; first: boolean }> // gardée la 1re fois seulement
  blackout: (vsTrainer?: boolean) => Promise<{ lost: number; group: number; index: number; x: number; y: number; text: string }>
  getAudioIndex: (style?: import('./battleStyle').BattleStyle) => Promise<import("./m4a/index").AudioIndex | null>
  platineSound: (req: import('./gen4Songs').PlatineRequest) => Promise<unknown> // son de la ROM Platine (parties de Sinnoh), null ailleurs
  getBattleBackground: (group: number, index: number, onTallGrass: boolean, onWater?: boolean, trainerId?: number, species?: number, tileBeh?: number, style?: import('./battleStyle').BattleStyle) => Promise<BattleBackground>
  // infos pour choisir la transition d'entrée en combat comme le jeu (tire aussi la rencontre sauvage à l'avance)
  getBattleTransition: (group: number, index: number, trainerId: number | null, forcedLevel: number | null, where?: BattleWhere) => Promise<BattleTransitionInfo | null>
}


// Carte Dresseur (onglet Dresseur) : chiffres de la partie active.
export interface TrainerCard {
  name: string
  playSeconds: number
  money: number
  badges: number
  caught: number
  seen: number
  steps: number
  wildBattles: number // combats sauvages (Safari compris)
  wildKos: number // sauvages mis K.O.
  gender: 0 | 1 // 0 garçon, 1 fille (portrait de l'intro)
  trainerId?: number // N° ID (Blanc 2 l'affiche)
  gymLeaders?: string[] // Sinnoh : Champion de chaque badge, lu dans la ROM Platine
  flags: number[] // drapeaux de l'histoire (badges 0x820 + n ; dresseurs battus 0x500 + numéro)
}
