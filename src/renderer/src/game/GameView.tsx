import { healImage, playCenterMachine } from './centerMachine'
import { FLDEFF_POKECENTER_HEAL } from '@shared/nurse'
import JohtoPlaceSign from './johtoPlaceSign'
import { UNYS_PAIRED } from '@shared/unysFlags'
import { diveDestination } from '@shared/dive'
import { isKantoHostSpecial, kantoHostSpecial } from './kantoHost'
import MuseumFossil from './MuseumFossil'
import { KANTO_PARTY_SPECIALS, massageStep, NAME_RATER_CHANGED, type FossilPic } from '@shared/kantoServices'
import { startLeagueLight, type LeagueLightFx } from './leagueLightFx'
import DiplomaScreen from './DiplomaScreen'
import { dsRoadArrive } from './dsRoad'
import KantoFloorWindow, { type FloorWindow } from './KantoFloorWindow'
import type { DiplomaPage } from '@shared/kantoSpecials'
import { useEffect, useRef, useState, useCallback } from 'react'
import { recordDynamic, resolveDynamic, type DynamicWarp } from '@shared/dynamicWarp'
import { useMapLabels } from '../useMapLabels'
import CoopPanel from './CoopPanel'
import MiniMap from './MiniMap'
import { hasJohtoMapCard } from '@shared/johtoMapCard'
import { friendColor } from '@shared/miniMap'
import Phaser from 'phaser'
import { prepareSkin } from './avatarTexture'
import { resolveSpawn, type Spawn, type TransitionRequest } from '@shared/transition'
import OakIntro from './OakIntro'
import BirchIntro from './BirchIntro'
import RowanIntro from './RowanIntro'
import StarterCaseScreen from './StarterCaseScreen'
import JohtoStarterCaseScreen from './JohtoStarterCaseScreen'
import { answeredOnArrival } from '@shared/arrivalStory'
import { keepDoors, keptDoors, MechRecorder, roomOf } from './coopMech'
import type { MechCell } from '@shared/coop/mechSync'
import { getMechSync } from '../net/mechSync'
import { SINNOH_CLEAR } from '@shared/sinnohRun/story'
import { EVENT_PARCEL } from '@shared/sinnohRun/legends'
import type { StarterCaseData } from '@shared/starterCase'
import type { JohtoCaseData } from '@shared/johtoStarterCase'
import LoadingScreen from './LoadingScreen'
import EvolutionScreen from './EvolutionScreen'
import TradeLayer from './TradeLayer'
import ChatBox from './chat/ChatBox'
import DuelLayer from './DuelLayer'
import type { EvoInfo } from '@shared/evolution'
import NicknameDialog from './NicknameDialog'
import CaptureRecapScreen from './CaptureRecapScreen'
import type { CaptureRecap } from '@shared/captureRecap'
import GameOverScreen from './GameOverScreen'
import SpectatorBar from './SpectatorBar'
import { setSightCheck } from '../net/pvpAuto'
import type { IntroPayload } from '@shared/api'
import type { SaveStatus } from '@shared/mon'
import type { StageOp } from '@shared/scriptVm'
import { addRotSpots, rotSpotOps } from '@shared/rotatingTiles'
import { arrivalOrientations } from '@shared/rotatingGate'
import { SE, audio } from '../audio'
import { watchSoundPlates } from './dsSoundPlates'
import { BERRY_SPECIALS, berryItemText, isBerryItem, EM_BERRY_PICK, EM_BERRY_PLANT, EM_BERRY_REMOVE, EM_BERRY_WATER, VAR_ITEM_ID } from '@shared/berryTree'
import { loadBerryField, markBerryObjects, type BerryField } from './berryField'
import MapScene, { animateFlashLevel, enterMapFlash, isFlashOn, isSeamlessPending, isSurfing, setFlash, setFlashLevel, takeHoleArrival, setPyramidLight, PLAYER_ID, waitBorderStep, type MapSceneData, type SpriteImage } from './MapScene'
import { loadRotGate, rotGateOf } from './rotGateFx'
import { coordWeather, enterMapWeather, loadWeatherData, resetWeatherData, scriptWeather, showSavedWeather } from './weatherFx'
import { mapTexture } from './mapTextures'
import { planVoyagePath } from './voyagePlan'
import { setVoyageCarry, type VoyageReq } from './voyage'
import { loadSinnohMoving } from './sinnohMovingLoad'
import { showLabBalls } from './labBalls'
import { prepareUnysField, unys3dWanted, unysScriptMech } from './unysFieldScene'
import { decodeCached, clearMapCache, getMapCached, getMapRegion, getPlayRegion, loadNeighbors, loadScenery, prefetchAround, setMapRegion } from './neighbors'
import { playUnysIntro } from './unysIntro'
import SettingsMenu from '../settings/SettingsMenu'
import type { RestartFn } from '../settings/RestartPanel'
import DialogBox from './DialogBox'
import { currentLocation, isUpToDate, setLocationProvider } from './saveLocation'
import { closeDialog, closeScriptDialog, fillText, isDialogOpen, setNameVars, openDialog, openDialogAuto, waitDialogButton } from './dialogBus'
import type { NurseTexts } from '@shared/nurse'
import type { Direction, LayoutCell, MapData, ObjectEvent } from '@shared/maps'
import { ROM_BASE } from '@shared/scriptIr'
import { clearTempFieldData, runScript, VAR_RESULT, VOBJ_BASE, type ScriptState } from '@shared/scriptVm'
import { rematchableType, rematchReady } from '@shared/trainerRematch'
import { VS_SEEKER_ITEM } from '@shared/vsSeeker'
import { itemFromDs } from '@shared/sinnohItems'
import { JOURNAL_ITEM_DS } from '@shared/sinnohJournal'
import { VsSeekerField } from './vsSeekerField'
import { capWait } from '@shared/scriptGuards'
import { arriveNpcSpots, keepNpcSpots, type MapRef } from '@shared/npcSpots'
import { playScriptCry, playScriptSound, waitScriptSound } from './scriptSounds'
import { megaAfterScript, megaBefore } from './megaGift'
import { FLAG_PENDING_EGG, HEAL_PARTY_SPECIAL, MAIN_SPECIALS, ROM_SPECIALS, type DaycareTick } from '@shared/daycare'
import { STATE_SPECIALS } from '@shared/stateSpecials'
import { callText, EM_POKENAV_START_MENU, EM_POKENAV_TUTORIAL, START_MENU_POKENAV } from '@shared/pokenav'
import { HAS_MATCH_CALL_FLAG } from '@shared/emRematch'
import { mapEntered, rematchOpponent, rematchSpecial, stepTaken, trainerWon, wildEnded } from '@shared/emRematchHost'
import { RematchHost } from './rematchHost'
import { isLilycoveSpecial } from '@shared/lilycove'
import { lilycoveHostSpecial } from './lilycoveHost'
import PokenavScreen from './PokenavScreen'
import { fluteFromRate } from '@shared/wild'
import type { ScriptIR } from '@shared/scriptIr'
import { coordScriptAt, coordWeatherAt, frameScript, signScriptAt, warpScript } from '@shared/eventTrigger'
import type { MapEvents } from '@shared/mapEvents'
import { calmWhen, expect as expect3d, host as host3d, unhost as unhost3d, warmUp } from './battle3d/prelude'
import BattleScreen from './BattleTransition'
import { setMapCanvas } from './transitionDraw' // transition d'entrée en combat, puis l'écran de combat
import PcScreen from './PcScreen'
import { playSealEditor } from './sinnohSeals'
import { playPoffinBox } from './sinnohPoffinBox'
import PcItemsScreen from './PcItemsScreen'
import { BOX_MON_NICKNAME } from '@shared/daycare'
import { PC_OFF_SPECIALS, PC_ON_SPECIALS, PLAYER_PC_SPECIALS, type PcEffect } from '@shared/pcAnim'
import TeamScreen from './TeamScreen'
import HatchScreen from './HatchScreen'
import { refreshFollower } from './follower'
import { labelTmOption } from '@shared/tmLabel'
import BagScreen from './BagScreen'
import BlockCaseScreen from './BlockCaseScreen'
import ShopScreen from './ShopScreen'
import TentScreen from './TentScreen'
import SlotScreen from './SlotScreen'
import RouletteScreen from './RouletteScreen'
import BlenderScreen from './BlenderScreen'
import ContestScreen, { type ContestOpen } from './ContestScreen'
import ContestResultsScreen from './ContestResultsScreen'
import { loadHall } from './RibbonList'
import ContestPaintingScreen from './ContestPaintingScreen'
import { contestHostOp, contestHostSpecial, isContestHostSpecial, type ContestHostDeps } from './contestHost'
import type { ContestOutcome } from '@shared/contestShow'
import { EM_DO_BERRY_BLENDING, EM_FIRST_FREE_BLOCK, FLAG_BLEND_MASTER_GONE } from '@shared/blenderSpecials'
import { isTentSpecial, tentHostSpecial } from './tentHost'
import DomeScreen, { type DomeMode } from './DomeScreen'
import DomeConfetti from './DomeConfetti'
import { annexAfterTent, annexHostSpecial, isAnnexSpecial, listOptions } from './annexHost'
import { pyramidCanSpot, pyramidHook, pyramidRest } from './pyramidHost'
import PyramidMenu from './PyramidMenu'
import { isPyramidFloor } from '@shared/frontierPyramid'
import { hillApplyFloor, hillBattleFlow, hillCanPair, hillCanSpot, hillHostSpecial, isHillSpecial, type HillDeps } from './hillHost'
import { HillTimer } from './HillTimer'
import { PlaceBanner } from './PlaceBanner'
import { UnysArrival } from './unysPlace'
import { UnysCallScreen } from './unysCallScreen'
import { UnysStadiumCard, unysStadium } from './unysStadiumCard'
import { UnysStadiumBoard } from './unysStadiumBoard'
import UnysFieldMenu from './unysFieldMenu'
import ChoiceBox from './ChoiceBox'
import { STEVEN_FOE_A, STEVEN_FOE_B } from '@shared/stevenBattle'
import { relearnSpecial } from './relearnHost'
import { EM_UPDATE_SHOAL_TIDE, SHOAL_TIDE_FLAG, isHighTide } from '@shared/hoennRepaires'
import { EM_DO_ORB_EFFECT, EM_RAYQUAZA_SCENE, ORB_SPECIALS, EM_MIRAGE_SHAKE, EM_RESET_HEAL_DEWFORD, EM_SET_ROUTE119_WEATHER, EM_SET_ROUTE123_WEATHER, SHAKE_SPECIALS, shakeParams } from '@shared/hoennScenes'
import { defaultFloorChoice, EM_ELEVATOR_DEFAULT, EM_MOVE_ELEVATOR, EM_SET_DEPT_FLOOR, floorValueOf, VAR_DEPT_STORE_FLOOR } from '@shared/deptStore'
import { WEATHER_ROUTE119_CYCLE, WEATHER_ROUTE123_CYCLE } from '@shared/weather'
import { RELEARNER_SPECIALS } from '@shared/relearner'
import { TENT_TRAINER, TENT_TRAINER_B } from '@shared/battleTent'
import DexScreen from './DexScreen'
import type { TownMapData } from '@shared/townMap'
import { MenuTabsContext, type MenuTabId, type MenuTabsValue } from './menuTabs'
import SinnohWatch from './SinnohWatch'
import JohtoGear from './JohtoGear'
import { johtoRadioRate } from './johtoRadioState'
import ShinyHuntPanel, { ChainBadge } from './ShinyHuntPanel'
import { startSoulLink } from '../net/soulLinkService'
import TownMapScreen from './TownMapScreen'
import SinnohMapScreen from './SinnohMapScreen'
import type { SinnohTownData } from '@shared/sinnohTownMap'
import WallClockScreen from './WallClockScreen'
import StarterChooseScreen from './StarterChooseScreen'
import { WALLCLOCK_EM } from '@shared/wallClock'
import { specialFromEmerald } from '@shared/specialMap'
import { pickOpponents, type Spotter } from '@shared/twoTrainers'
import { EM_CHOOSE_STARTER, EM_STARTER_IN_PARTY, EM_WALLY_TUTORIAL, FR_OLD_MAN_TUTORIAL, GENDER_STRING_SPECIALS, hostKnows, MOVE_TUTOR } from '@shared/specialCoverage'
import { DEWFORD_SPECIALS } from '@shared/dewfordTrend'
import { EM_NAME_RATER_SHOW, PARTY_SPECIALS } from '@shared/partySpecials'
import { isConfirmKey, menuDirection, yesNoCursor } from './menuNav'
import BadgeScreen, { BADGES } from './BadgeScreen'
import { SINNOH_BADGE, SINNOH_FORCE_BIKE_GATE, SINNOH_GYM_CLOCK, SINNOH_GYM_WATER, SINNOH_LIFT, SINNOH_STRENGTH } from '@shared/sinnohFlags'
import { sinnohHost } from './sinnohHost'
import { inUnys, unysMissing, unysTurnBack } from './unysTalk'
import { unysCastCell, unysSpotShow, unysSpotTake } from './unysSpots'
import { playDig, playRadar, showSphere } from './sinnohUnderDig'
import { isUnderZone } from '@shared/sinnohUnder'
import { sinnohMapId, sinnohZone } from '@shared/sinnoh'
import { decodeSpot, EXPLORER_KIT_DS, friendNumber, UNDER_KIT_GROUP } from '../../../shared/sinnohUnder'
import { SINNOH_TRAM_VAR, tramStop } from '@shared/sinnohMarsh'
import { denArrive } from '@shared/johtoDen'
import { unysPushScript } from '@shared/unysPush'
import { unysGust, unysWindStage } from '@shared/unysWind'
import { unysPlaceShown } from '@shared/unysPlace'
import { unysDiveAt, unysEnterArea, unysRuinStep } from '@shared/unysRuins'
import { isUnysCutTree } from '@shared/unysCut'
import { beatenBit } from '@shared/unysTree'
import { unysWithPartner } from '@shared/unysPartner'
import { unysDaily } from '@shared/unysDaily'
import { unysDropPartner } from '@shared/unysAlly'
import SinnohMoneyBox from './SinnohMoneyBox'
import { clearBoxes } from './sinnohBoxStore'
import { SINNOH_HIGH_GEAR, SINNOH_PARTNER } from '@shared/sinnohFlags'
import { isVariableLook, SINNOH_ASK_GENDER, variableLook } from '@shared/sinnohLooks'
import { todayNumber } from '@shared/dailyFlags'
import { treeLook } from '@shared/johtoApricorns'
import { tr } from '@shared/lang/tr'
import { isBaseMap, MB_SB_PC, SB_HOST_SPECIALS } from '@shared/secretBase'
import { MB_SAND_ORNAMENT, MB_TV_SHIELD, showKind } from '@shared/secretBaseFx'
import { showText } from './secretBaseShow'
import { setDecorSpriteSpots } from './decorSprites'
import { sbDecorMart, sbDecorState, sbDecoClick, sbDrawAll, sbPcMenu, sbRoomDraw, sbRoomMenu, roomHoldsDolls, type SbPcDeps, type SbUi } from './secretBasePc'
import { sbBase, sbMoveOut, sbBegin, sbEnterFriend, sbEnterOwned, sbOnMapEnter, secretBaseHostSpecial, type SbDeps } from './secretBaseHost'
import ChoiceMenu from './ChoiceMenu'
import DialogChoice from './DialogChoice'
import CoopSessionLayer from './CoopSessionLayer'
import { useGameRoom } from '../net/gameRoomService'
import { getBindings, isBackKey, isPaused, menuActionOf, setControlsPaused } from './controls'
import { PAD_EVENT } from '../input/gamepad'
import { bikeOfKey, keepRidingOnMap } from '@shared/bike'
import { DOWSING_KEY, dowsingText } from '@shared/johtoDowsing'
import { openJuiceBox } from './johtoJuiceBox'
import { rodOfItem, type Rod } from '@shared/fishing'
import { heroPronoun, setHeroPronoun } from './heroPronoun'
import { worldGender } from '@shared/pronoun'
import { heroChoice } from '@shared/heroChoice'
import { atMachTopSpeed, isCycling, resetCyclingChallenge, bikeGirl, setBikeGirl, setBikeMap, setBikeMusic, setCycling } from './bikeState'
import { isMauvilleSpecial, mauvilleHostSpecial } from './mauvilleHost'
import { isPowderSpecial, powderHostSpecial } from './berryPowderHost'
import BerryCrushScreen from './BerryCrushScreen'
import TowerLinkLayer from './TowerLinkLayer'
import { towerLinkHost } from '../net/towerLinkHub'
import { HAS_BERRY } from '@shared/berryPowder'
import PowderWindow from './PowderWindow'
import { isTvSpecial, tvHostSpecial } from './tvHost'
import EasyChatScreen from './EasyChatScreen'
import type { ChatRequest } from '@shared/easyChat'
import { bindGameScale } from './gameScale'
import { bindFps } from './fpsControl'
import { useCoopGame, type CoopLaunch } from './useCoopGame'
import { onMap, onMapAround } from '@shared/coop/presence'
import type { HotbarSlot, SafariStatus } from '@shared/api'
import { FieldMenu, FieldRail, HotbarBand } from './FieldMenu'
import { SAFARI_ENTER, SAFARI_EXIT } from '@shared/safari'
import { isSafariFeederSpecial, safariFeederSpecial } from './safariHost'
import { runSafariScript, type SafariScript } from './safariRun'
import { johtoBlocsSign } from './johtoBlocs'
import EndingScreen from './EndingScreen'
import HallOfFamePopup from './HallOfFamePopup'
import { resetEliteFour } from '@shared/leagueSpecials'
import { announceBase, baseOwnerHere, friendBases, setBaseOwnerHere, startSecretBases } from '../net/secretBaseService'
import { baseOwner, friendBaseAt } from '@shared/coop/secretBases'
import { SB_TRAINER, type SbOwner } from '@shared/secretBaseBattle'
import { isSbBattleSpecial, sbBattleSpecial } from './secretBaseBattleHost'
import { closeHofPopup, recordLeagueWin, startHof, useHofPopup } from '../net/hofService'
import FieldMoveBand from './FieldMoveBand'
import { dsFly } from './dsFlightScreen'
import { teamMoves, askClimb, askSurf, askWaterfall, askWhirlpool, defog, fieldUsed, fly, flyer, fromTeam, headbutt, ruinsAt, type SinnohMoveDeps } from './sinnohFieldMoves'
import HudIcon from '../ui/HudIcon'
import { FLDEFF, type FieldFxMeta } from '@shared/fieldFx'
import { fieldBadgeFlag } from '@shared/fieldBadges'
import { isDsRegion } from '@shared/game'
import { EM_CRACKED_FLOOR, sysIds, type SysIds } from '@shared/gameProfile'
import { collectAsh, stepChange } from '@shared/stepFx'
import { EM_DRAW_ICE_CRACKS, ICE_DELAY_FRAMES, crackedIceCells, icefallCells, iceStep, markIceVisited } from '@shared/iceGym'
import { DRAW_ICEFALL_CRACKS, resortStep, tanobyAsleep } from '@shared/seviiSide'
import { FALL_WARP, holeTarget } from '@shared/warpTiles'
import { STARTER_SPECIAL, starterOf, swapStarterNames, swapStarterSpecies, type StarterSwap } from '@shared/ending'
import { setRomWords, word } from '@shared/lang/words'
import { nationalOf } from '@shared/dexOrder'
import { MAX_SPECIES } from '@shared/randomizer/options'
import { DevMoveHint } from '../dev/DevMovePanel'
import { isPostLeagueSpecial, postLeagueHostSpecial, puzzleFor, regiceStepOpens, regiceWatchOn, roamerEncounter, roamerMoved, roamerResult } from './postLeagueHost'
import { isClosedFacility } from '@shared/frontier'
import { abnormalStep, VAR_ABNORMAL_LOCATION } from '@shared/postLeague'
import { birthIslandStep, FLDEFF_DESTROY_DEOXYS_ROCK, SE_TRIANGLE_RESET } from '@shared/eventIslands'
import { FLDEFF_SPARKLE } from '@shared/stepFxRules'
import { isSeviiSpecial, seviiHostSpecial } from './seviiHost'
import { isTowerSpecial, towerApplyFloor, towerHostSpecial, towerSign, type TowerDeps } from './towerHost'
import { emIslandStep } from './emIslandStep'
import { EM_FLDEFF_DESTROY_DEOXYS_ROCK, EM_SE_ROCK_BREAK } from '@shared/emIslands'
import { PUZZLE_MOVE_NUM, type PuzzleEffect, type PuzzleMove } from '@shared/regiPuzzles'
import { CUT_MOVE_NUM, cutBrailleDoor, cutOpensHere, FLAG_CUT_BRAILLE_DOOR, type CutDoor } from '@shared/kantoPostgame'
import { CRUISE_MAX_STEPS, FLAG_CRUISE_MODE as CRUISE_FLAG, VAR_CRUISE_STEPS as CRUISE_STEPS_VAR } from '@shared/leagueSpecials'

// Sortie d'ascenseur retenue (gardée après un rechargement : on peut sauvegarder dans l'ascenseur).
const WALLCLOCK_START = specialFromEmerald(WALLCLOCK_EM.start)
const WALLCLOCK_VIEW = specialFromEmerald(WALLCLOCK_EM.view)
const DYN_KEY = 'pokecoop.dynamicWarp'
let dynamicWarp: DynamicWarp | null = null
function loadDynamic(): DynamicWarp | null {
  if (dynamicWarp) return dynamicWarp
  try {
    const s = localStorage.getItem(DYN_KEY)
    dynamicWarp = s ? (JSON.parse(s) as DynamicWarp) : null
  } catch {
    dynamicWarp = null
  }
  return dynamicWarp
}
function saveDynamic(w: DynamicWarp): void {
  dynamicWarp = w
  try {
    localStorage.setItem(DYN_KEY, JSON.stringify(w))
  } catch {
    // stockage indisponible : on garde la valeur en mémoire
  }
}

// Textes de secours (de nous, pas de la ROM) quand ceux de la ROM sont absents du cache.
// Les libellés des 8 badges de Kanto (menu du PNJ qui les décrit, drapeaux 0x820 + n) viennent de BADGES.

const fallbackNurse = (): NurseTexts => ({
  greeting: tr('Bonjour ! Je peux soigner tes {#Mon}. Veux-tu que je m’en occupe ?', 'Hello! I can heal your {#Mon}. Would you like me to take care of them?'),
  taking: tr('Très bien, je les prends un instant.', 'Very well, I will take them for a moment.'),
  bye: tr('À bientôt !', 'See you soon!'),
  done: tr('Voilà, tes {#Mon} sont en pleine forme.', 'There, your {#Mon} are in perfect health.')
})

export type { CoopLaunch }
interface Props {
  onExit: () => void
  coop?: CoopLaunch | null // partie en ligne lancée depuis le salon
  quitFor?: string | null // l'appli demande de quitter (ex. « pour rejoindre X ») : on propose de sauvegarder
  onCancelQuitFor?: () => void
  onInvite?: (name: string) => Promise<string> // inviter un ami en pleine partie
  onRestart?: RestartFn // recommencer la run (Paramètres > Partie, écran de défaite)
}

interface Dest {
  group: number
  index: number
  spawn?: Spawn
  stepOut?: boolean // arrivée par une porte (warp de case ou de script) : pas de sortie sur porte sans animation
}

// Enlève la scène de la carte affichée (le jeu Phaser, lui, reste). Phaser peut remettre l'opération à l'image suivante :
// on attend alors qu'elle soit faite (faux si elle traîne trop).
async function dropMapScene(game: Phaser.Game): Promise<boolean> {
  for (let i = 0; i < 50 && game.scene.getScene('map'); i++) {
    game.scene.remove('map')
    if (!game.scene.getScene('map')) break
    await new Promise((r) => setTimeout(r, 20))
  }
  return !game.scene.getScene('map')
}

export default function GameView({ onExit, coop, quitFor, onCancelQuitFor, onInvite, onRestart }: Props) {
  const [quitAsk, setQuitAsk] = useState(false)
  const [inviteOpen, setInviteOpen] = useState(false)
  useEffect(() => void window.api.romWords().then(setRomWords, () => undefined), []) // ROM importée pendant la session : mots à jour
  const roomPaused = !!useGameRoom().state?.paused
  const placeName = useMapLabels()
  const host = useRef<HTMLDivElement>(null)
  const gameRef = useRef<Phaser.Game | null>(null) // un seul jeu Phaser ; chaque carte est une scène « map »
  const unbindScaleRef = useRef<(() => void) | null>(null)
  const coopRt = useCoopGame(coop, () => sys.current.badgeBase)
  const hofPopup = useHofPopup() // Panthéon coop (1re victoire sur la Ligue d'un joueur du salon)
  useEffect(() => {
    if (!coopRt.active) return
    startHof()
    startSecretBases(async () => {
      if (sys.current !== sysIds('emerald')) return { base: null }
      const b = await sbBase()
      if (!b) return { base: null }
      return { base: { ...b, deco: (await sbDecorState()).placed }, owner: (await window.api.sbCall('mine')) as SbOwner }
    })
  }, [coopRt.active])
  const coopRef = useRef(coopRt)
  coopRef.current = coopRt
  // Premier départ d'une nouvelle partie : Bourg Palette en solo, case commune du salon en coop.
  const firstDest = (): Dest => (coop ? { group: coop.start.group, index: coop.start.map, spawn: { x: coop.start.x, y: coop.start.y } } : { group: 3, index: 0 })
  const [error, setError] = useState<string | null>(null)
  // Nom du lieu affiché en arrivant dans une autre section (ville, route...), comme le jeu
  const windShown = useRef(0) // Unys : force des ventilateurs montrée en 3D
  const [arrival, setArrival] = useState<{ name: string; key: number; unys?: import('@shared/unysPlace').UnysPlace } | null>(null)
  const lastMapsec = useRef<number | null>(null)
  useEffect(() => resetWeatherData, []) // données météo relues à la prochaine partie (une autre ROM peut-être)
  useEffect(() => {
    if (!arrival) return
    const k = setTimeout(() => setArrival(null), 2600)
    return () => clearTimeout(k)
  }, [arrival])
  // chargement du premier démarrage : sons préparés + première carte affichée (les cartes suivantes n'affichent plus rien)
  const [audioPct, setAudioPct] = useState(0)
  const [audioOk, setAudioOk] = useState(false)
  const [sceneOk, setSceneOk] = useState(false)
  const [warm3d, setWarm3d] = useState(false) // combats 3D préparés à l'ouverture (ou rien à préparer)
  useEffect(() => {
    let alive = true
    void audio.whenReady((d, t) => alive && setAudioPct(t ? d / t : 1)).then(() => alive && setAudioOk(true))
    return () => {
      alive = false
    }
  }, [])
  const [intro, setIntro] = useState<IntroPayload | null>(null) // discours d'ouverture à jouer avant la partie
  const [dest, setDest] = useState<Dest | null>(null) // null : on lit d'abord la dernière sauvegarde
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [battleOpen, setBattleOpen] = useState(false)
  const [wildBg, setWildBg] = useState<{ grass: boolean; water: boolean; beh?: number }>({ grass: true, water: false }) // case de la rencontre sauvage : décor de combat
  const [pcOpen, setPcOpen] = useState(false)
  const [evoQueue, setEvoQueue] = useState<EvoInfo[]>([]) // évolutions à jouer après un combat
  const [tradeOpen, setTradeOpen] = useState(false) // fenêtre d'échange entre joueurs ouverte (TradeLayer)
  const [duelOnly, setDuelOpen] = useState(false) // combat entre joueurs : préparation ou combat en cours (DuelLayer)
  const [towerOpen, setTowerOpen] = useState(false) // Tour de Combat à deux : fenêtre ou combat (TowerLinkLayer)
  const duelOpen = duelOnly || towerOpen
  const wasInBattle = useRef(false)
  const [choice, setChoice] = useState<((yes: boolean) => void) | null>(null) // non nul = on attend OUI / NON
  const [scriptedWild, setScriptedWild] = useState<{ species: number; level: number; item: number; legendary: boolean; noCatch?: boolean; firstBattle?: boolean; wally?: boolean; resolve: (r: number) => void } | null>(null) // combat sauvage lancé par un script
  const [wallClock, setWallClock] = useState<{ mode: 'start' | 'view'; gender: 0 | 1; done: () => void } | null>(null)
  const [starterCase, setStarterCase] = useState<{ data: StarterCaseData<string>; done: (i: number | null) => void } | null>(null) // mallette de Sinnoh
  const [johtoCase, setJohtoCase] = useState<{ data: JohtoCaseData<string>; done: (i: number | null) => void } | null>(null) // machine aux Balls de Johto
  const [starterPick, setStarterPick] = useState<{ done: (i: number) => void } | null>(null) // sac du Prof. Seko (Émeraude)
  const [digging, setDigging] = useState(false) // Souterrain : fouille ouverte
  const [pcItems, setPcItems] = useState<{ done: () => void } | null>(null) // PC du joueur (objets), ouvert par un script
  const [diploma, setDiploma] = useState<{ page: DiplomaPage; done: () => void } | null>(null) // special 264
  const [fossil, setFossil] = useState<FossilPic | null>(null) // specials 395/396 : image de fossile du musée
  const [floorWindow, setFloorWindow] = useState<FloorWindow | null>(null) // ascenseurs de Kanto : « étage actuel »
  const leagueLight = useRef<LeagueLightFx | null>(null) // special 417 : lumières de la Ligue
  const [ending, setEnding] = useState<{ resolve: () => void } | null>(null) // Panthéon + générique (special 272)
  const [trainerFight, setTrainerFight] = useState<{ id: number; id2?: number; tent?: boolean; defeat?: string; resolve: (won: boolean) => void } | null>(null) // combat de dresseur lancé par un script
  const [domeScreen, setDomeScreen] = useState<{ mode: DomeMode; done: (ok: boolean) => void } | null>(null) // Dôme de Combat : tableau, fiches, choix
  const [confetti, setConfetti] = useState(false)
  const [tentScreen, setTentScreen] = useState<{ mode: 'rent' | 'swap'; done: (ok: boolean) => void } | null>(null) // Tente de Poivressel : location / échange
  const [slotScreen, setSlotScreen] = useState<{ luck: number; done: () => void } | null>(null) // machine à sous (salles de jeux)
  // Concours (Émeraude) : `openContest` ouvre l'écran et rend les places (null = impossible). Appelée par le menu développeur et, plus tard, par le script du hall.
  const [contestScreen, setContestScreen] = useState<(ContestOpen & { done: (r: ContestOutcome | null) => void }) | null>(null)
  const openContest = (o: ContestOpen): Promise<ContestOutcome | null> => new Promise((done) => setContestScreen({ ...o, done }))
  const openContestRef = useRef(openContest)
  openContestRef.current = openContest
  // résultats et tableaux : écrans demandés par le script du Hall (commandes showcontestresults / showcontestpainting)
  const [resultsScreen, setResultsScreen] = useState<{ done: () => void } | null>(null)
  const [paintingScreen, setPaintingScreen] = useState<{ n: number; done: () => void } | null>(null)
  useEffect(() => window.api.onContestDev((req) => void openContestRef.current({ slot: 0, category: req.category, rank: req.rank })), [])
  const [blenderScreen, setBlenderScreen] = useState<{ opponents: number; master: boolean; done: () => void } | null>(null) // mixeur à baies (hall des concours de Nénucrique)
  const [easyChat, setEasyChat] = useState<{ request: ChatRequest; done: (words: number[] | null) => void } | null>(null) // mots choisis (Émeraude)
  const [crushScreen, setCrushScreen] = useState<{ done: () => void } | null>(null) // Croque-Baies (guichet du Coin Direct)
  const [powderWindow, setPowderWindow] = useState<{ label: string; amount: number } | null>(null) // Poudre Baies du joueur chez le marchand
  const scriptScreen = !!easyChat || !!diploma || !!crushScreen // écrans ouverts par un script : ni raccourcis ni Réglages par-dessus
  const [rouletteScreen, setRouletteScreen] = useState<{ vars: number; done: (outOfCoins: boolean) => void } | null>(null) // roulette (salle de jeux d'Émeraude)
  const [catchRecap, setCatchRecap] = useState<{ recap: CaptureRecap; done: () => void } | null>(null) // bilan de capture affiché
  const [nicknameFor, setNicknameFor] = useState<{ slot: number; uid?: string; name: string; species: string; done: () => void; title?: string; save?: (name: string | null) => void } | null>(null) // surnom en cours de saisie (uid : monstre capturé, équipe ou PC)
  const [gameOver, setGameOver] = useState(false) // Nuzlocke / Mode K.O. : toute l'équipe est morte
  const [spectating, setSpectating] = useState(false) // coop : run finie, on regarde les autres
  const [watch, setWatch] = useState<string | null>(null) // joueur regardé en mode spectateur
  const nzNoCenters = useRef(false) // Nuzlocke : infirmières interdites
  const [monPic, setMonPic] = useState<string | null>(null) // image du monstre montrée par un script (showmonpic)
  const [choiceNo, setChoiceNo] = useState(false) // curseur du menu OUI / NON (faux = OUI)
  const [teamOpen, setTeamOpen] = useState(false)
  const [hatching, setHatching] = useState<DaycareTick['hatch'] | null>(null) // un oeuf éclot : écran d'éclosion
  const [teamPick, setTeamPick] = useState<{ noEgg: boolean; exclude?: number[]; hint?: string; resolve: (slot: number) => void } | null>(null) // écran Équipe en mode « choisir un monstre » (pension, échanges)
  const fluteRate = useRef(1) // Flûte Noire / Blanche : multiplicateur des rencontres
  const wildDone = useRef<(() => void) | null>(null) // fin du combat sauvage lancé par un rocher cassé
  const [bagOpen, setBagOpen] = useState(false)
  const [bagKey, setBagKey] = useState<string | undefined>(undefined) // ouverture du sac sur l'objet assigné
  const [quick, setQuick] = useState<{ id: string; name: string; count: number } | null>(null) // objet du bouton rapide
  const [hotbar, setHotbar] = useState<(HotbarSlot | null)[]>([]) // raccourcis 1 à 0
  const [repel, setRepel] = useState<{ steps: number; max: number } | null>(null) // compteur de pas du Repousse
  const [dexOpen, setDexOpen] = useState(false)
  const [badgeFlags, setBadgeFlags] = useState<number[] | null>(null)
  const [saved, setSaved] = useState<'idle' | 'busy' | 'ok'>('idle')
  // Parc Safari : Safari Balls et pas restants (absent = pas au Parc)
  const [safari, setSafari] = useState<SafariStatus | undefined>(undefined)
  useEffect(() => {
    void window.api.safariGet().then((r) => setSafari(r.status))
  }, [])
  // scripts de fin de la ROM (temps écoulé, « quitter ? », plus de balles), joués le joueur immobile
  const runSafari = async (which: SafariScript): Promise<void> => {
    const here = (await window.api.safariGet()).status
    if (which === 'retire' && !here) return setSafari(undefined) // partie déjà finie (concours d'insectes jugé)
    const from = here?.from
    if (from) {
      // Sinnoh : pas de script de fin ici, on ramène à l'accueil
      await new Promise<void>((done) => openDialog(tr('La partie est finie !', 'The game is over!'), done))
      await window.api.storyOp('sinnohsafari', [1])
      await sceneRef.current?.scriptWarp({ kind: 'pos', ...from })
      setSafari(undefined)
      return
    }
    return runSafariScript(
      which,
      (ir, entry) => play(ir, entry),
      (fn) => sceneRef.current?.runLocked(fn) ?? fn(),
      async (w) => {
        const req: TransitionRequest = w.warpId !== 255 ? { kind: 'warp', group: w.group, index: w.map, warpId: w.warpId, x: 0, y: 0 } : { kind: 'pos', group: w.group, index: w.map, x: w.x, y: w.y }
        await sceneRef.current?.scriptWarp(req)
      }
    ).then(async () => setSafari((await window.api.safariGet()).status))
  }
  const [canFly, setCanFly] = useState(false)
  const [mapHere, setMapHere] = useState<{ group: number; index: number; x: number; y: number } | null | undefined>(undefined) // undefined = carte fermée
  const [sinnohMap, setSinnohMap] = useState<SinnohTownData | null>(null) // Sinnoh : sa carte, affichée à la place
  const mapPre = useRef<TownMapData | null | undefined>(undefined) // carte de région déjà lue par openMap (affichée sans attente)
  const [bagChoose, setBagChoose] = useState<{ pocket: number; resolve: (num: number | null) => void } | null>(null) // Sac ouvert pour choisir un objet (planter une baie)
  const [menu, setMenu] = useState<{ options: string[]; cancelable: boolean; blocks?: boolean; initial?: number; resolve: (i: number) => void } | null>(null) // multichoice en cours
  const listStart = useRef(0) // entrée surlignée du prochain menu déroulant (ascenseur : étage actuel)
  const [hasDex, setHasDex] = useState(false) // le dex est donné par le Prof. (drapeau dexGet du jeu)
  const [mapCard, setMapCard] = useState(false) // Johto : carte du guide, avant le Dex
  const hasMap = hasDex || mapCard
  const sys = useRef<SysIds>(sysIds('kanto')) // drapeaux/variables système du jeu de la partie (posé avec la région)
  const [shop, setShop] = useState<{ items: number[]; done: () => void } | null>(null) // boutique ouverte par un boutique

  // Fin d'un combat : les monstres qui ont atteint leur niveau d'évolution évoluent (B les arrête).
  const inBattle = battleOpen || !!trainerFight || !!scriptedWild || duelOpen
  useEffect(() => {
    if (inBattle) {
      wasInBattle.current = true
      return
    }
    if (!wasInBattle.current) return
    wasInBattle.current = false
    void window.api.evoPending().then((list) => {
      if (list.length > 0) setEvoQueue((q) => [...q, ...list])
    })
  }, [inBattle])

  // État de l'histoire gardé en mémoire (relu une fois, écrit après chaque script).
  const starterSwaps = useRef<StarterSwap[]>([]) // Random : starters d'origine -> tirés (image et nom au labo)
  // Relu après le discours du Prof. : le Random n'est figé qu'à ce moment-là (nouvelle partie = liste vide avant).
  // blocs de l'écran du PC (ROM), lus une fois par partie
  const pcFxRef = useRef<Promise<PcEffect | null> | null>(null)
  const pcEffect = (): Promise<PcEffect | null> => (pcFxRef.current ??= window.api.getPcEffect().catch(() => null))
  const loadStarterSwaps = (): Promise<void> => window.api.endingData().then((d) => void (starterSwaps.current = d?.starterSwaps ?? []))
  const monPicCall = useRef(0) // dernière demande d'image : une réponse en retard (après hidemonpic) est ignorée
  useEffect(() => {
    void loadStarterSwaps()
  }, [])
  const sceneRef = useRef<MapScene | null>(null) // scène de la carte affichée (pilotée par les scripts d'histoire)
  // CS sur le terrain : pose du héros, bandeau avec le monstre de la case `slot` et son cri ; renvoie les sons de la ROM
  const [fieldMove, setFieldMove] = useState<{ band: string | null; mon: string | null; num: number; done: () => void } | null>(null)
  const destRef = useRef<Dest | null>(null)
  destRef.current = dest
  // les combats en 3D se préparent dès que la carte est là, et la scène reste jusqu'à la fin de la partie
  const lead3d = async () => {
    const lead = (await window.api.getTeam()).find((m) => m.hp > 0 && !m.egg)
    return lead ? [{ dexNum: lead.dex, shiny: lead.shiny, gender: lead.gender === 'N' ? undefined : lead.gender }] : []
  }
  // les adversaires possibles de la carte affichée
  const likely3d = () => {
    const { group, index } = destRef.current!
    const scripts = res0.current?.scriptIr?.scripts
    const trainers = mapObjects.current.flatMap((o) => {
      const id = o.trainer ? scripts?.[String(o.script)]?.find((i) => i[0] === 'trainerbattle')?.[2] : undefined
      return typeof id === 'number' ? [id] : []
    })
    return window.api.battle7.likely(group, index, trainers)
  }
  const mapOpen = dest !== null
  useEffect(() => {
    if (!mapOpen) return
    calmWhen(() => isDialogOpen() || isPaused() || (sceneRef.current?.resting() ?? true))
    const t = setTimeout(() => {
      const { group, index } = destRef.current!
      void host3d({ group, index, onTallGrass: false }, lead3d)
    }, 600)
    return () => {
      clearTimeout(t)
      unhost3d()
    }
  }, [mapOpen])
  // à l'ouverture de la partie, l'écran de chargement reste le temps de la préparation (pas aux changements de carte)
  useEffect(() => {
    if (!sceneOk || warm3d) return
    const { group, index } = destRef.current!
    void warmUp({ group, index, onTallGrass: false }, lead3d, likely3d).then(() => setWarm3d(true))
  }, [sceneOk])
  // ensuite, les autres adversaires, puis ceux de chaque nouvelle carte, quand le joueur ne bouge pas
  useEffect(() => {
    if (dest === null || !warm3d) return
    const t = setTimeout(() => void expect3d(likely3d), 1500)
    return () => clearTimeout(t)
  }, [dest?.group, dest?.index, warm3d])
  const flySlot = useRef(6)
  // Régis : le mur s'ouvre (cases de la ROM, drapeau gardé, bruit du coup)
  const openRegiWall = async (e: PuzzleEffect): Promise<void> => {
    for (const t of e.tiles) putMetatile(false, t.x, t.y, t.id, t.impassable)
    void audio.playSe(20) // SE_BANG
    const st = await loadStory()
    if (!st.flags.includes(e.flag)) st.flags.push(e.flag)
    await window.api.setStory(st)
  }
  // attaque utilisée depuis l'écran Équipe à une case qui ouvre un mur (Creusement, Éclate-Roc, Flash) : vrai si c'était une énigme
  const tryPuzzleMove = async (id: string): Promise<boolean> => {
    const here = destRef.current
    const t = sceneRef.current?.getTile()
    if (!here || !t || sys.current !== sysIds('emerald')) return false
    const st = await loadStory()
    const fx = puzzleFor(id, { group: here.group, index: here.index }, t, st.flags)
    if (!fx) return false
    setTeamOpen(false)
    const need = id === 'rocksmash' ? sys.current.badgeBase + 2 : id === 'flash' ? sys.current.badgeBase + 1 : -1
    if (need >= 0 && !st.flags.includes(need)) {
      openDialog(tr('Il faut un nouveau badge pour utiliser cette capacité.', 'You need a new Badge to use this move.'))
      return true
    }
    const slot = await window.api.storyOp('checkpartymove', [PUZZLE_MOVE_NUM[id as PuzzleMove]])
    if (slot < 6) await playFieldMove(slot)
    await openRegiWall(fx)
    return true
  }
  // Kanto : porte en braille devant le joueur, ouverte par Coupe (utilisée depuis l'écran Équipe)
  const cutDoorHere = (): CutDoor | null => {
    const map = res0.current
    const t = sceneRef.current?.getTile()
    const facing = sceneRef.current?.getFacing()
    if (!map?.scriptIr || !t || !facing || sys.current !== sysIds('firered')) return null
    const door = cutBrailleDoor(map.scriptIr.scripts, map.events?.scripts.load ?? 0)
    return door && cutOpensHere(door, t.x, t.y, facing, story.current?.flags ?? []) ? door : null
  }
  const tryCutDoor = async (id: string): Promise<boolean> => {
    const door = id === 'cut' ? cutDoorHere() : null
    if (!door) return false
    setTeamOpen(false)
    const st = await loadStory()
    if (!st.flags.includes(sys.current.badgeBase + 1)) {
      openDialog(tr('Il faut un nouveau badge pour utiliser cette capacité.', 'You need a new Badge to use this move.'))
      return true
    }
    const slot = await window.api.storyOp('checkpartymove', [CUT_MOVE_NUM])
    if (slot < 6) await playFieldMove(slot)
    await openRegiWall({ tiles: [{ ...door, impassable: door.impassable !== 0 }], flag: FLAG_CUT_BRAILLE_DOOR })
    return true
  }
  // Sinnoh : attaques de terrain (game/sinnohFieldMoves)
  const sinnohMoves = (): SinnohMoveDeps => ({
    map: () => res0.current as MapData | null,
    scene: () => sceneRef.current,
    flags: async () => (await loadStory()).flags,
    vars: async () => (await loadStory()).vars,
    partySlot: (move) => window.api.storyOp('checkpartymove', [move]),
    keep: async () => window.api.setStory(await loadStory()),
    play: async (entry) => {
      const ir = res0.current?.scriptIr
      if (ir) await play(ir, entry, false)
    },
    say: (text) => new Promise<void>((done) => openDialog(text, done)),
    choose: (options) => new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve })),
    band: playFieldMove,
    warp: (to) => setDest({ group: to.group, index: to.index, spawn: { x: to.x, y: to.y } }),
    flight: (warp) => dsFly(() => sceneRef.current, warp),
    openMap: () => openSinnohMap(),
    here: () => destRef.current,
    wild: (species, level) => new Promise<number>((resolve) => setScriptedWild({ species, level, item: 0, legendary: false, resolve }))
  })
  const playFieldMove = async (slot: number): Promise<FieldFxMeta | null> => {
    const d = destRef.current
    const [info, fx] = await Promise.all([
      window.api.partySlot(slot).catch(() => null),
      d ? window.api.getFieldFx(d.group, d.index).catch(() => null) : Promise.resolve(null)
    ])
    const mon = info && info.num >= 1 && info.num <= MAX_SPECIES ? (await window.api.getBattleSprites(info.num, false).catch(() => null))?.front ?? null : null
    const restore = (await sceneRef.current?.fieldMovePose()) ?? (() => {})
    await new Promise<void>((done) => setFieldMove({ band: fx?.band ?? null, mon, num: info?.num ?? 0, done }))
    restore()
    return fx?.meta ?? null
  }
  const story = useRef<ScriptState | null>(null)
  const pairArgs = useRef<number[] | null>(null) // Émeraude : trainerbattle du 2e dresseur qui voit le joueur en même temps que celui du script en cours
  const loadStory = async (): Promise<ScriptState> => (story.current ??= await window.api.getStory())
  // combat double : au moins 2 monstres en forme dans l'équipe (oeufs et exception CS du Nuzlocke exclus)
  const hasTwoFighters = async (): Promise<boolean> => (await window.api.getTeam()).filter((m) => !m.egg && !m.hmOnly && m.hp > 0).length >= 2

  // Joue un script ; renvoie le nombre de messages affichés. `silent` : les messages sont sautés.
  // Positions/apparitions décidées par les scripts de chargement : rejouées quand la scène de la carte est créée.
  const askSinnohGender = async (state: ScriptState): Promise<void> => {
    sceneRef.current?.turnObject(255, 'up')
    const ours = heroChoice()
    const known = await window.api.sinnohGender()
    const unys = typeof known === 'string' ? await playUnysIntro(known, { scene: sceneRef.current, girl: res0.current?.heroGirl === true, setMenu, setNicknameFor, askQuestion }) : null
    const names = Array.isArray(known) ? known : [tr('Apparence 1', 'Look 1'), tr('Apparence 2', 'Look 2')]
    const ask = async (text: string, options: string[]): Promise<number> => {
      await new Promise<void>((done) => openDialog(text, done))
      return new Promise<number>((resolve) => setMenu({ options, cancelable: false, resolve }))
    }
    const girl = unys ? unys.gender === 1 : (await ask(ours.look, names)) === 1
    const pronoun = unys ? unys.pronoun : (await ask(ours.note + ours.ask, [...ours.pronouns])) === 1 ? 1 : 0
    state.flags = state.flags.filter((f) => f !== SINNOH_ASK_GENDER)
    await window.api.setStory(state)
    await window.api.sinnohGender(girl ? 1 : 0, pronoun)
    setBikeGirl(girl)
    setHeroPronoun(pronoun)
    const at = sceneRef.current?.getTile()
    clearMapCache()
    faceUp.current = true
    setDest((d) => (d && at ? { ...d, spawn: at, stepOut: false } : d))
  }
  const faceUp = useRef(false) // le héros regarde vers le haut au début de la partie, comme sur la DS
  const stageOps = useRef<StageOp[]>([])
  const signEvents = useRef<MapEvents | null>(null) // Sinnoh : événements de la carte, panneaux déplaçables par script
  const res0 = useRef<{ underwater?: boolean; height?: number; collision?: number[]; blocks?: number[]; warps?: { x: number; y: number }[]; width?: number; wildAttr?: number[]; scriptIr?: ScriptIR | null; events?: { scripts: { load?: number } }; layouts?: Record<number, LayoutCell[]>; stepFx?: import('@shared/stepFx').StepCallbacks; heroGirl?: boolean; heroPronoun?: 0 | 1; pyramid?: { retire: number; rest: string; quit: string } } | null>(null) // données de la carte affichée
  const curObjects = useRef<{ localId: number; flag: number; graphicsId: number }[]>([]) // objets de la carte courante (pour leurs drapeaux)
  const diveWarpRef = useRef<{ group: number; map: number; x: number; y: number } | null>(null) // setdivewarp de la carte
  const holeWarp = useRef<{ group: number; map: number } | null>(null) // setholewarp de la carte (trous, sols fendus)
  const cruiseOn = (st: ScriptState): boolean => sys.current === sysIds('emerald') && st.flags.includes(CRUISE_FLAG)
  const stepCb = useRef(0) // setstepcallback de la carte (Émeraude : sols fendus...)
  const arrivalTile = useRef<{ x: number; y: number } | null>(null) // case d'arrivée pendant les scripts de chargement (getplayerxy : sable de la Route 111)
  const fromMap = useRef<{ group: number; index: number } | null>(null) // carte précédente (UpdateCyclingRoadState)
  const fromGround = useRef(false) // Sinnoh : la carte quittée avait d'autres sorties (ascenseurs)
  const curMap = useRef<{ group: number; index: number } | null>(null)
  const berryField = useRef<BerryField | null>(null) // arbres à baies de la carte (Émeraude)
  const mapObjects = useRef<ObjectEvent[]>([]) // objets de la carte courante avec leur script (dresseurs à revanche)
  const trainerReset = useRef(false) // réglage « Dresseurs reset » (relu à chaque carte, après chaque script et chaque minute)
  const rematchEm = useRef(new RematchHost()) // Émeraude : revanches et Match Call (PokéNav)
  const [pokenav, setPokenav] = useState<{ flags: Set<number>; want: Record<number, number> } | null>(null)
  const vs = useRef(new VsSeekerField()) // Cherche VS : dresseurs qui attendent leur revanche sur cette carte, batterie
  // Dresseurs de la carte prêts pour une revanche : « ! » au-dessus de leur tête
  const refreshRematch = async (): Promise<void> => {
    trainerReset.current = !!(await window.api.getRun()).trainerReset
    const scene = sceneRef.current
    const ir = res0.current?.scriptIr
    if (!scene) return
    const waiting = vs.current.waitingIds() // Cherche VS : dresseurs qui attendent qu'on leur parle
    if (!trainerReset.current || !ir) return scene.setRematchMarks(waiting)
    const st = await loadStory()
    const flags = new Set(st.flags)
    const now = Date.now()
    const ids = mapObjects.current
      .filter((o) => {
        const first = ir.scripts[String(o.script - ROM_BASE)]?.[0]
        return !!first && first[0] === 'trainerbattle' && rematchableType(Number(first[1])) && flags.has(0x500 + Number(first[2])) && rematchReady(st.beaten, Number(first[2]), now)
      })
      .map((o) => o.localId)
    scene.setRematchMarks([...new Set([...ids, ...waiting])])
  }
  const gridRef = useRef<{ width: number; height: number; blocks: number[] } | null>(null) // blocs de la carte (arène de Voltère)
  const namesCache = useRef<Awaited<ReturnType<typeof window.api.getNames>> | undefined>(undefined)

  // Bases secrètes (Émeraude) : ce que l'hôte peut faire sur la carte affichée
  function sbDeps(silent: boolean): SbDeps {
    return {
      silent,
      here: () => (destRef.current ? { group: destRef.current.group, index: destRef.current.index } : curMap.current ?? undefined),
      warp: async (req) => {
        await sceneRef.current?.scriptWarp(req)
      },
      saveDynamic: (w) => saveDynamic(w),
      dynamic: () => loadDynamic(),
      setMetatile: (x, y, id, imp) => putMetatile(silent, x, y, id, imp),
      behaviorAt: (x, y) => (res0.current?.wildAttr?.[y * (res0.current?.width ?? 0) + x] ?? 0) & 0x1ff,
      from: () => fromMap.current
    }
  }

  function sbUi(): SbUi {
    return {
      say: (text) => new Promise<void>((done) => openDialog(text, done)),
      yesNo: () => askYesNo(),
      menu: (options) => new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve }))
    }
  }
  function sbPcDeps(silent: boolean): SbPcDeps {
    return {
      grid: () => {
        const m = res0.current
        const mt = m?.scriptIr?.meta
        const tileBehavior = mt?.beh ? (tile: number): number | undefined => mt.beh?.[mt.ids.indexOf(tile & 0x3ff)] : undefined
        return m?.width && m.height && m.collision ? { width: m.width, height: m.height, blocks: m.blocks, attr: m.wildAttr, coll: m.collision, exit: m.warps?.[0], tileBehavior } : null
      },
      setMetatile: (x, y, id, imp) => putMetatile(silent, x, y, id, imp),
      moveOut: () => sbMoveOut(sbDeps(false))
    }
  }

  // Butte d'entraînement (hillHost.ts) : étage du défi en cours sur la carte affichée, chronomètre à l'écran
  const hillMap = useRef(false)
  const [hillClock, setHillClock] = useState(false)
  const [pointsBox, setPointsBox] = useState('') // solde de Points de Combat pendant un achat (Zone de Combat)
  const [placeBanner, setPlaceBanner] = useState('') // nom du lieu (ShowMapNamePopup)
  const hidePlaceBanner = useCallback(() => setPlaceBanner(''), [])
  const hillDeps = (silent: boolean): HillDeps => ({
    silent,
    here: () => (destRef.current ? { group: destRef.current.group, index: destRef.current.index } : null),
    say: (text) => new Promise<void>((done) => openDialog(text, done)),
    fight: (a, b, defeat) => new Promise<boolean>((resolve) => setTrainerFight({ id: a, id2: b, tent: true, defeat, resolve })), // tent : pas de retour au Centre, le script ramène à l'accueil
    warpTo: async (group, index, x, y) => void (await sceneRef.current?.scriptWarp({ kind: 'pos', group, index, x, y })),
    hasTwo: hasTwoFighters,
    modeNames: () => res0.current?.scriptIr?.multi?.['113'] ?? []
  })
  // Tour des Dresseurs (towerHost.ts)
  const towerDeps = (silent: boolean): TowerDeps => ({
    silent,
    here: () => (destRef.current ? { group: destRef.current.group, index: destRef.current.index } : null),
    ir: () => res0.current?.scriptIr ?? undefined,
    say: (text) => new Promise<void>((done) => openDialog(text, done)),
    fight: (id, defeat) => new Promise<boolean>((resolve) => setTrainerFight({ id, tent: true, defeat, resolve })), // tent : le script soigne et ramène à l'accueil
    song: (id) => void audio.playSong(id, { loop: true })
  })
  // setmetatile (script ou special de la ROM) : grille du moment tenue à jour, dessin sur la scène (en silence : différé)
  function putMetatile(silent: boolean, x: number, y: number, id: number, imp: boolean, attr?: number, coll?: number): void {
    const g = gridRef.current
    if (g && x >= 0 && y >= 0 && x < g.width && y < g.height) g.blocks[y * g.width + x] = id & 0x3ff
    if (silent) stageOps.current.push({ k: 'meta', x, y, id, imp, attr, coll })
    else sceneRef.current?.setMetatile(x, y, id, imp, attr, coll)
  }

  // coop : portes et barrières ouvertes par les scripts que je joue (coopMech.ts) ; `auto` : scène de carte, non partagée
  const warpCells = useRef<{ x: number; y: number }[]>([]) // sorties de la carte du moment
  const mech = useRef(new MechRecorder((x, y) => warpCells.current.some((w) => w.x === x && w.y === y))).current
  const mechHere = (): string | null => roomOf(curMap.current ? { region: getMapRegion(), ...curMap.current } : null)
  function play(ir: ScriptIR, entry: number, silent = false, facePlayer: () => void = () => {}, talked?: number, auto = false): Promise<number> {
    const run = (): Promise<number> => playScript(ir, entry, silent, facePlayer, talked)
    // solde de points : jamais oublié à l'écran ; Tour à deux : parti du guichet avant la liaison, l'ami est prévenu
    if (silent) return run()
    if (auto) return megaThen(run, talked)
    return megaThen(() => mech.during(run).finally(() => (setPointsBox(''), towerLinkHost.scriptDone())), talked)
  }

  // champion d'arène : le Méga-Bracelet et les gemmes, après son script (game/megaGift)
  async function megaThen(run: () => Promise<number>, talked?: number): Promise<number> {
    const before = await megaBefore()
    const result = await run()
    if (story.current) await window.api.setStory(story.current) // le badge est lu dans la sauvegarde
    const here = destRef.current
    await megaAfterScript(before, here && talked !== undefined ? { group: here.group, index: here.index, object: talked } : undefined, {
      say: (text) => new Promise<void>((done) => openDialog(text, done)),
      menu: (options) => new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve })),
      jingle: () => void audio.fanfare(SE.levelUp)
    }).catch((e) => console.warn('don des Méga', e))
    return result
  }

  async function playScript(ir: ScriptIR, entry: number, silent: boolean, facePlayer: () => void, talked?: number): Promise<number> {
    const state = await loadStory()
    const touched = new Map<number, MapRef>() // PNJ bougés par ce script, et sur quelle carte (shared/npcSpots)
    const touch = (id: number): void => {
      if (!silent && destRef.current) touched.set(id, destRef.current)
    }
    if (sceneRef.current) state.vars[0x800c] = sceneRef.current.facingCode() // VAR_FACING : les scènes du Prof. en dépendent (où arrive le rival...)
    if (talked !== undefined) state.vars[0x800f] = talked // VAR_LAST_TALKED : l'objet à qui on parle (removeobject 0x800F...)
    let shown = 0
    const contestDeps: ContestHostDeps = {
      silent,
      pickParty: () => new Promise<number>((resolve) => setTeamPick({ noEgg: false, hint: tr('Choisis le monstre à inscrire au concours.', 'Choose the monster to enter in the contest.'), resolve })),
      play: (slot, category, rank) => openContestRef.current({ slot, category, rank, fromScript: true }),
      results: () => new Promise<void>((done) => setResultsScreen({ done })),
      painting: (n) => new Promise<void>((done) => setPaintingScreen({ n, done })),
      monPic: (species, form) => {
        if (silent) return
        const call = ++monPicCall.current
        if (!species) return setMonPic(null)
        void window.api.getBattleSprites(species <= MAX_SPECIES ? species : 0, false, { form }).then((sp) => {
          if (call === monPicCall.current) setMonPic(sp.front)
        })
      }
    }
    try {
    await runScript(ir, entry, state, {
      ds: sinnohHost({
        silent,
        starterCase: async () => {
          const data = await window.api.sinnohStarterCase()
          return data ? new Promise<number | null>((resolve) => setStarterCase({ data, done: (i) => (setStarterCase(null), resolve(i)) })) : null
        },
        johtoStarterCase: async () => {
          const data = await window.api.johtoStarterCase()
          return data ? new Promise<number | null>((resolve) => setJohtoCase({ data, done: (i) => (setJohtoCase(null), resolve(i)) })) : null
        },
        scene: () => sceneRef.current,
        here: () => curMap.current,
        from: () => fromMap.current,
        ground: () => fromGround.current,
        lift: () => loadDynamic(),
        fight: (id, defeat) => new Promise<boolean>((resolve) => setTrainerFight({ id, tent: true, defeat, resolve })),
        ask: askQuestion, // Tour de Combat : questions et choix de l'équipe
        pickParty: (exclude, hint) => new Promise<number>((resolve) => setTeamPick({ noEgg: true, exclude, hint, resolve })),
        chat: (request) => new Promise((done) => setEasyChat({ request, done })),
        demo: () => new Promise<number>((resolve) => setScriptedWild({ species: 0, level: 1, item: 0, legendary: false, noCatch: true, wally: true, resolve })),
        nickname: async (slot) => {
          const info = await window.api.partySlot(slot)
          if (info) await new Promise<void>((done) => setNicknameFor({ slot, name: info.name, species: info.species, done }))
        },
        openPc: () => setPcOpen(true),
        bagPick: (pocket) => new Promise((resolve) => setBagChoose({ pocket, resolve })),
        save: async () => {
          if (story.current) await window.api.setStory(story.current)
          await window.api.saveGame(currentLocation())
        },
        askName: (title, name) => new Promise((save) => setNicknameFor({ slot: -1, name, species: '', title, save, done: () => {} })),
        message: (text) => (silent ? Promise.resolve() : new Promise<void>((done) => openDialog(text, done))),
        choose: (options, cancelable) => (silent ? Promise.resolve(0) : new Promise<number>((resolve) => setMenu({ options, cancelable, resolve }))),
        field: {
          used: fieldUsed,
          band: playFieldMove,
          flash: () => setFlash(true),
          flashOn: isFlashOn,
          defog,
          onBike: isCycling,
          setBike: (on) => void (on !== isCycling() && sceneRef.current?.toggleBike(false)),
          gym: (kind, arg) => {
            const vars = story.current?.vars
            if (kind === 1 && vars) vars[SINNOH_GYM_CLOCK] = Math.min(4, (vars[SINNOH_GYM_CLOCK] ?? 0) + 1)
            return sceneRef.current?.gymCommand(kind, arg)
          }
        }
      }),
      message: (text) =>
        silent
          ? Promise.resolve()
          : new Promise<void>((done) => {
              shown++
              openDialog(swapStarterNames(text, starterSwaps.current), done)
            }),
      yesNo: silent ? async () => false : askYesNo,
      showText: (text) => {
        if (silent) return Promise.resolve()
        shown++
        return openDialogAuto(swapStarterNames(text, starterSwaps.current))
      },
      waitButton: () => (silent ? Promise.resolve() : waitDialogButton()),
      closeText: () => closeScriptDialog(),
      moveObject: (target, acts) => {
        touch(target)
        if (!silent) sceneRef.current?.moveObject(target, acts)
      },
      petOut: async () => (await sceneRef.current?.petOut()) ?? false,
      waitMovement: (target) => (silent ? Promise.resolve() : capWait(sceneRef.current?.waitMovement(target), 20000, 'waitmovement')),
      objectFlag: (id) => (sceneRef.current?.isCarried(id) ? 0 : curObjects.current.find((o) => o.localId === id)?.flag ?? 0), // bateau venu d'une autre carte : pas de drapeau d'ici
      showObject: (id, v) => {
        touch(id)
        // objet à image variable (240-255) : addobject prend l'image de la variable 0x4010+n du moment (adversaire de la Tente)
        const raw = curObjects.current.find((o) => o.localId === id)?.graphicsId ?? 0
        const gfx = v && raw >= 240 && raw <= 255 ? state.vars[0x4010 + raw - 240] : undefined
        // Sinnoh : apparence lue dans une variable au moment de l'ajout (rival, partenaire...)
        const look = v && isVariableLook(raw) ? variableLook(raw, state.vars) : undefined
        if (silent) stageOps.current.push({ k: 'show', id, on: v, gfx: look ?? gfx })
        else sceneRef.current?.showObject(id, v, look ?? gfx)
      },
      setObjectHome: (id, home) => {
        touch(id)
        if (silent) stageOps.current.push({ k: 'home', id, home })
        else sceneRef.current?.setObjectHome(id, home)
      },
      setSignPos: (index, x, y) => {
        const ev = signEvents.current
        if (ev) ev.bgs = ev.bgs.map((b) => (b.sign === index ? { ...b, x, y } : b))
      },
      setWarpDests: (from, to) => {
        if (silent) stageOps.current.push({ k: 'doors', from: arrivalTile.current ?? from, to })
        else sceneRef.current?.setWarpDests(from, to)
      },
      setWarpPos: (index, x, y) => {
        if (silent) stageOps.current.push({ k: 'warp', index, x, y })
        else sceneRef.current?.setWarpPos(index, x, y)
      },
      gender: () => (getMapRegion() === 'sinnoh' ? (res0.current?.heroGirl ? 1 : 0) : worldGender(bikeGirl(), getMapRegion(), heroPronoun())),
      pronoun: () => res0.current?.heroPronoun ?? heroPronoun() ?? ((getMapRegion() === 'sinnoh' ? res0.current?.heroGirl : bikeGirl()) ? 1 : 0),
      setObjectPos: (id, x, y) => {
        touch(id)
        if (silent) stageOps.current.push({ k: 'pos', id, x, y })
        else sceneRef.current?.setObjectPos(id, x, y)
      },
      rotatingTiles: async (op, color, arrows) => {
        const placed = silent ? undefined : await sceneRef.current?.rotatingTiles(op, color, arrows)
        const at = destRef.current
        if (placed?.length && at) state.rotSpots = addRotSpots(state.rotSpots, at.group, at.index, placed) // rangé avec l'histoire à la fin du script
      },
      turnObject: (t, d) => {
        touch(t)
        if (silent) stageOps.current.push({ k: 'turn', target: t, dir: d })
        else sceneRef.current?.turnObject(t, d)
      },
      story: (op, args) => (silent && !answeredOnArrival(op) ? Promise.resolve(0) : window.api.storyOp(op, args)),
      nationalOf: (n) => nationalOf(namesCache.current?.dexOrder, n),
      name: async (kind, id, quantity) => {
        const names = (namesCache.current ??= await window.api.getNames())
        if (kind === 'species') return names?.species[id] || '...'
        // bufferitemnameplural : une baie se dit comme GetBerryCountString (« BAIES ORAN » / « ORAN BERRIES »)
        if (kind === 'item' && quantity !== undefined && names?.berryTexts && isBerryItem(id)) return berryItemText(names.berryTexts, id, quantity)
        if (kind === 'item') return names?.items?.[id] || '...'
        if (kind === 'move') return names?.moves[id] || '...'
        if (kind === 'box') return (await window.api.getPc()).names[id] ?? '...'
        if (kind === 'decoration') return (await sbDecorState()).catalog.find((d) => d.id === id)?.name ?? '...'
        const info = await window.api.partySlot(id)
        return info?.name ?? '...'
      },
      decorMart: (list) => (silent ? Promise.resolve() : sbDecorMart(list, sbUi())),
      choose: (options, cancelable) => (silent ? Promise.resolve(0) : new Promise<number>((resolve) => setMenu({ options, cancelable, resolve }))),
      mart: (items) =>
        silent
          ? Promise.resolve()
          : new Promise<void>((done) => {
              closeScriptDialog()
              setShop({ items, done })
            }),
      wildBattle: (species, level, item, legendary, noCatch) =>
        silent ? Promise.resolve(4) : new Promise<number>((resolve) => setScriptedWild({ species, level, item, legendary, noCatch, resolve })),
      rockSmash: async () => {
        // rocher cassé : le processus principal fait le test du taux et tire le monstre de la table Éclate-Roc
        if (silent || !dest) return false
        const ok = await window.api.rockSmash(dest.group, dest.index, sceneRef.current?.encounterBuff() ?? 0, fluteFromRate(fluteRate.current))
        if (!ok) return false
        await new Promise<void>((resolve) => {
          wildDone.current = resolve
          setWildBg({ grass: false, water: false })
          setBattleOpen(true)
        })
        return true
      },
      trainerSight: (id) => {
        if (!silent) void audio.trainerEncounter(id)
      },
      ending: () => (silent ? Promise.resolve() : (void recordLeagueWin(), new Promise<void>((resolve) => setEnding({ resolve })))), // coop : 1re victoire annoncée au salon (Panthéon)
      trainerBattle: (id, second, canLose) => (silent ? Promise.resolve(true) : new Promise<boolean>((resolve) => setTrainerFight({ id, id2: second, resolve, ...(canLose ? { tent: true } : {}) }))) /* canLose (Unys) : pas de retour au Centre */,
      pairWith: () => pairArgs.current,
      pyramidBattle: () =>
        pyramidHook(res0.current?.pyramid, silent, talked, {
          say: (text) => new Promise<void>((done) => openDialog(text, done)),
          fight: (defeat) => new Promise<boolean>((resolve) => setTrainerFight({ id: TENT_TRAINER, tent: true, defeat, resolve })) // tent : pas de retour au Centre
        }),
      hillBattle: () => (silent ? Promise.resolve(true) : hillBattleFlow(hillDeps(false), talked, pairArgs.current !== null)),
      canDouble: () => (silent ? Promise.resolve(true) : hasTwoFighters()),
      // revanche seulement en parlant au dresseur (pas quand il vous repère), réglage « Dresseurs reset » coché
      // équipe de revanche : la suivante de la table du Cherche VS quand la ROM en a une, sinon la même
      rematch: (id, type, flags) =>
        !silent && talked !== undefined && trainerReset.current && rematchableType(type) && rematchReady(state.beaten, id, Date.now()) ? vs.current.strongerTeam(id, flags) : 0,
      vsRematch: (id, flags) => {
        if (silent) return 0
        const em = sys.current === sysIds('emerald') ? rematchEm.current.data : null
        return em ? rematchOpponent(em, rematchEm.current.state(state), id, flags) : vs.current.rematchFor(id, talked, flags)
      },
      trainerBeaten: (id, flags, again) => {
        state.beaten = { ...state.beaten, [id]: Date.now() }
        const em = sys.current === sysIds('emerald') ? rematchEm.current.data : null
        if (em && !silent) trainerWon(em, rematchEm.current.state(state), id, flags, !!again, () => Math.random() * 100) // Match Call : enregistrement, fin de l'attente
        vs.current.done(talked) // ClearRematchStateOfLastTalked
      },
      contest: (op, arg) => contestHostOp(op, arg, contestDeps),
      contestName: async (cat) => {
        const c = await loadHall()
        return c ? `${tr('Concours', 'Contest')} ${c.categories[cat] ?? ''}`.trim() : '...'
      },
      vobject: (op, id, gfx, x, y, dir) => {
        // figurants du public (createvobject) : silence = rejoués à la création de la scène
        if (op === 'create') {
          if (silent) stageOps.current.push({ k: 'vobject', id, gfx, x, y, dir })
          else sceneRef.current?.addVirtualObject(id, gfx, x, y, dir)
        } else if (silent) stageOps.current.push({ k: 'turn', target: VOBJ_BASE + id, dir })
        else sceneRef.current?.turnObject(VOBJ_BASE + id, dir)
      },
      slotMachine: (luck) => (silent ? Promise.resolve() : new Promise<void>((done) => setSlotScreen({ luck, done }))),
      fieldEffect: async (id, args) => {
        if (id === FLDEFF_POKECENTER_HEAL && sys.current === sysIds('emerald')) {
          if (!silent) await playCenterMachine(sceneRef.current)
          return
        }
        // Île Aurore : la roche éclate (secousse, puis elle disparaît sans drapeau : la carte la retire à l'entrée suivante)
        const emRock = sys.current === sysIds('emerald')
        if (id === (emRock ? EM_FLDEFF_DESTROY_DEOXYS_ROCK : FLDEFF_DESTROY_DEOXYS_ROCK)) {
          if (silent) return
          void audio.playSe(emRock ? EM_SE_ROCK_BREAK : SE_TRIANGLE_RESET)
          await capWait(sceneRef.current?.shakeScreen(1200, 0.008), 3000, 'deoxys')
          sceneRef.current?.showObject(args[0] ?? 1, false)
          return
        }
        if (id === FLDEFF_SPARKLE && sys.current === sysIds('emerald')) {
          if (!silent) sceneRef.current?.sparkleAt(args[0] ?? 0, args[1] ?? 0)
          return
        }
        if (silent || (id !== FLDEFF.cutTree && id !== FLDEFF.rockSmash && id !== FLDEFF.strength)) return
        const meta = await playFieldMove(args[0] ?? 0)
        // son du rappel de la ROM : arbre coupé (121) / rocher brisé (124) ; Force n'en joue pas
        const se = id === FLDEFF.cutTree ? meta?.cutSe : id === FLDEFF.rockSmash ? meta?.smashSe : null
        if (se != null) void audio.playSe(se)
      },
      monPic: (species) => {
        if (silent) return
        const call = ++monPicCall.current
        if (!species) return setMonPic(null)
        const shownSpecies = swapStarterSpecies(species, starterSwaps.current)
        void window.api.getBattleSprites(shownSpecies <= MAX_SPECIES ? shownSpecies : 0, false).then((sp) => {
          if (call === monPicCall.current) setMonPic(sp.front)
        })
      },
      setObjectMovement: (id, type) => {
        if (silent) stageOps.current.push({ k: 'movement', id, type })
        else sceneRef.current?.setObjectMovement(id, type)
      },
      fade: (m, ticks) => (silent ? Promise.resolve() : capWait(sceneRef.current?.fadeScreen(m, ticks ? (ticks * 1000) / 30 : undefined), 3000, 'fadescreen')),
      door: (open, x, y) => (silent ? Promise.resolve() : capWait(sceneRef.current?.doorAnim(open, x, y), 3000, 'door')),
      setMetatile: (x, y, id, imp) => {
        if (silent || mech.put(mechHere(), x, y, id, imp)) putMetatile(silent, x, y, id, imp)
      },
      setLayout: (layoutId) => {
        // setmaplayoutindex : les cases qui diffèrent de la mise en page de la carte (blocs, collision, comportement)
        for (const c of res0.current?.layouts?.[layoutId] ?? []) putMetatile(silent, c.x, c.y, c.id, c.coll === 1, c.attr, c.coll)
      },
      weather: (op, n) => scriptWeather(op, n), // setweather / doweather / resetweather
      diveWarp: (group, map, x, y) => {
        diveWarpRef.current = { group, map, x, y }
      },
      holeWarp: (group, map) => {
        holeWarp.current = { group, map }
      },
      stepCallback: (id) => {
        stepCb.current = id
      },
      flash: (op, n) => (op === 'set' ? setFlashLevel(n) : animateFlashLevel(n)), // arène de Myokara : obscurité par niveaux
      warp: async (w) => {
        const sc = sceneRef.current
        if (!sc || silent) return
        let { group, map } = w
        if (w.kind === 'warphole') {
          const to = holeTarget(group, map, holeWarp.current)
          if (!to) return
          ;({ group, map } = to)
          setCycling(false) // on arrive à pied (ResetInitialPlayerAvatarState)
        }
        const req: TransitionRequest =
          w.warpId !== 255
            ? { kind: 'warp', group, index: map, warpId: w.warpId, x: 0, y: 0 }
            : { kind: 'pos', group, index: map, x: w.x, y: w.y }
        await sc.scriptWarp(req)
      },
      pause: (ms) => (silent ? Promise.resolve() : new Promise((res) => setTimeout(res, ms))),
      cableCarScene: async (down) => {
        const sc = sceneRef.current
        if (silent || !sc) return false
        try {
          const d = await window.api.getCableCarScene()
          if (!d) return false
          await capWait(sc.cableCarScene(d, down), 30000, 'cablecar')
          return true
        } catch {
          return false
        }
      },
      cableCar: (towardRoute) => (silent ? Promise.resolve(null) : window.api.getCableCarDest(towardRoute)),
      ferry: (port) => (silent ? Promise.resolve(null) : window.api.getFerryDest(port)),
      setDynamicWarp: (w) => saveDynamic(w),
      delay: (frames) => new Promise((done) => window.setTimeout(done, silent ? 0 : (frames * 1000) / 60)),
      facePlayer,
      waitSound: (kind) => (silent ? Promise.resolve() : waitScriptSound(kind)),
      sound: (kind, id) => {
        if (silent) return
        // les numéros viennent des scripts de la ROM : ce sont directement des numéros de chanson
        if (kind === 'fanfare') playScriptSound('fanfare', id)
        else if (kind === 'se') playScriptSound('se', id)
        else if (kind === 'bgm') void audio.playSong(id, { loop: true })
        else if (kind === 'fadeout') audio.fadeMusic(true, 800)
        else if (kind === 'fadein') audio.fadeMusic(false, 800)
        else if (kind === 'default' && dest) void audio.enterMap(dest.group, dest.index, true)
        else if (kind === 'save') audio.setSavedMusic(id)
      },
      cry: (species, mode) => { if (!silent) playScriptCry(species, mode) },
      musicFade: (volume, frames, fromZero, seq) => (seq !== undefined ? Promise.resolve(audio.setSongVolume(seq, volume)) : silent ? Promise.resolve() : audio.scriptFade(volume, frames, fromZero)),
      camera: {
        spawn: () => { if (!silent) sceneRef.current?.cameraSpawn() },
        move: (acts) => { if (!silent) sceneRef.current?.cameraMove(acts) },
        wait: () => (silent ? Promise.resolve() : capWait(sceneRef.current?.cameraWait(), 20000, 'waitmovement(camera)')),
        remove: () => { if (!silent) sceneRef.current?.cameraRemove() }
      },
      playerPos: () => sceneRef.current?.getTile() ?? arrivalTile.current ?? undefined,
      facing: () => sceneRef.current?.facingCode() ?? state.vars[0x800c] ?? 1,
      lock: () => {},
      release: () => {},
      unsupported: inUnys() && !silent ? unysMissing : undefined,
      sys: sys.current,
      knowsSpecial: (id) => hostKnows(id) || id === 272,
      special: async (id, slot, ctx) => {
        // Cherche VS : ShouldTryRematchBattle (57), IsTrainerReadyForRematch (58) ; Rouge Feu seulement (table absente sinon)
        const em = sys.current === sysIds('emerald') ? rematchEm.current.data : null
        if (em) {
          const a = rematchSpecial(id, ctx, rematchEm.current.state(state), em) // revanches d'Émeraude : 57, 58, EM489, EM497
          if (a !== null) return a
        }
        const vsAns = ctx?.flags ? vs.current.special(id, ctx.trainer ?? 0, talked, ctx.flags) : null
        if (vsAns !== null) return vsAns
        if (isSbBattleSpecial(id, ctx)) return sbBattleSpecial(id, ctx, { ...sbDeps(silent), fight: (defeat) => new Promise<boolean>((resolve) => setTrainerFight({ id: SB_TRAINER, tent: true, defeat, resolve })) }) // tent : défaite sans retour au Centre
        if (SB_HOST_SPECIALS.includes(id)) return secretBaseHostSpecial(id, ctx, sbDeps(silent)).finally(() => void announceBase()) // bases secrètes
        if (isContestHostSpecial(id)) return contestHostSpecial(id, ctx, contestDeps)
        if (isLilycoveSpecial(id)) {
          // Nénucrique : loterie du grand magasin, Fan Club, dames du Centre (Sac, Coffret et choix de la réponse en renderer, le reste en shared/lilycove)
          const back = async <T,>(p: Promise<T>): Promise<T> => {
            const r = await p
            await sceneRef.current?.fadeScreen(0) // le script avait fondu au noir avant l'écran
            return r
          }
          return lilycoveHostSpecial(id, ctx, {
            silent,
            state,
            menu: (options) => new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve })),
            bag: () => back(new Promise<number | null>((resolve) => setBagChoose({ pocket: -1, resolve }))),
            blocks: () => back(new Promise<number>((resolve) => setMenu({ options: [], cancelable: true, blocks: true, resolve }))),
            say: (text) => new Promise<void>((done) => openDialog(text, done))
          })
        }
        if (isSeviiSpecial(id)) {
          // Îles Sevii : menu du bateau, roche de l'Île Aurore, ailes de Ho-Oh
          return seviiHostSpecial(id, ctx, {
            silent,
            menu: (options) => new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve })),
            pos: () => sceneRef.current?.getTile(),
            map: () => (destRef.current ? { group: destRef.current.group, index: destRef.current.index } : undefined),
            se: (n) => void audio.playSe(n),
            mew: () => sceneRef.current?.revealObject(1),
            rock: (...a) => capWait(sceneRef.current?.moveRock(...a), 3000, 'deoxys')
          })
        }
        if (isPostLeagueSpecial(id)) {
          // Régis (secousses, énigme de la Grotte de l'Île, équipe), météo anormale, menu du ferry, errant, dex de Hoenn
          return postLeagueHostSpecial(id, ctx, {
            silent,
            menu: (options) => new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve })),
            shake: async (ms, intensity) => { await capWait(sceneRef.current?.shakeScreen(ms, intensity), ms + 2000, 'regi') },
            has: async (item) => (await window.api.storyOp('checkitem', [item, 1])) === 1,
            pos: () => sceneRef.current?.getTile(),
            map: () => (destRef.current ? { group: destRef.current.group, index: destRef.current.index } : undefined)
          })
        }
        if (id === EM_FIRST_FREE_BLOCK) {
          // GetFirstFreePokeblockSlot : numéro de la 1re case libre du Coffret, 65535 = plein
          const v = await window.api.blockCaseView()
          return !v ? 0 : v.blocks.length >= v.max ? 65535 : v.blocks.length
        }
        if (id === EM_DO_BERRY_BLENDING) {
          // DoBerryBlending : écran du mixeur ; VAR_0x8004 = nombre d'adversaires, le Maître joue tant que son drapeau « parti » n'est pas posé
          if (silent) return 0
          const master = !(ctx?.flags ?? new Set(state.flags)).has(FLAG_BLEND_MASTER_GONE)
          await new Promise<void>((done) => setBlenderScreen({ opponents: Math.max(1, Math.min(3, ctx?.vars[0x8004] ?? 1)), master, done }))
          await sceneRef.current?.fadeScreen(0) // le script avait fondu au noir avant le mixeur
          return 0
        }
        if (isTvSpecial(id)) {
          // mots choisis, télé, reporters Gabby et Ty, chanson du barde (Émeraude)
          return tvHostSpecial(id, ctx, {
            silent,
            talked,
            screen: (request) => new Promise<number[] | null>((done) => setEasyChat({ request, done })),
            say: (text) => new Promise<void>((done) => openDialog(text, done)),
            sayAuto: (text) => openDialogAuto(text),
            objects: () => mapObjects.current,
            map: () => (destRef.current ? (destRef.current.group << 8) | destRef.current.index : undefined)
          })
        }
        if (isMauvilleSpecial(id)) {
          // Lavandia / Route 110 : vélos, Piste Cyclable, barrières de l'arène de Voltère (ROM), barde du Centre
          return mauvilleHostSpecial(id, ctx, { grid: () => gridRef.current, setMetatile: (x, y, m, imp) => void ((silent || mech.put(mechHere(), x, y, m, imp)) && putMetatile(silent, x, y, m, imp)), from: () => fromMap.current, roulette: (v) => (silent ? Promise.resolve(false) : new Promise<boolean>((done) => setRouletteScreen({ vars: v, done }))) })
        }
        if (id === EM_UPDATE_SHOAL_TIDE) {
          // marée de la Grotte Tréfonds : seulement en venant du dehors (groupe 0 = routes et villes), comme le jeu
          if (ctx?.flags && fromMap.current?.group === 0) {
            if (isHighTide(new Date().getHours())) ctx.flags.add(SHOAL_TIDE_FLAG)
            else ctx.flags.delete(SHOAL_TIDE_FLAG)
          }
          return 0
        }
        if (id === DRAW_ICEFALL_CRACKS) {
          // Grotte de Glace (Rouge Feu) : la glace déjà fendue est redessinée au chargement de la carte
          const ice = res0.current?.stepFx?.ice
          if (ice?.coords) for (const c of icefallCells(ice.coords, (f) => ctx?.flags?.has(f) ?? false)) putMetatile(silent, c.x, c.y, ice.cracked, false)
          return 0
        }
        if (id === EM_DRAW_ICE_CRACKS) {
          // SetSootopolisGymCrackedIceMetatiles : les cases de glace déjà fendues (variables de rangée) sont redessinées à l'entrée
          const ice = res0.current?.stepFx?.ice
          const g = gridRef.current
          if (ice && g) for (const c of crackedIceCells(ctx?.vars ?? {}, g.width, g.height)) putMetatile(silent, c.x, c.y, ice.cracked, false)
          return 0
        }
        if (ORB_SPECIALS.includes(id)) {
          // orbe rouge / bleue (Repaire Magma, Caverne Fondmer) : lueur plein écran ; la 2e fait s'éteindre la lueur
          if (!silent) await capWait(sceneRef.current?.orbEffect(id === EM_DO_ORB_EFFECT, ctx?.vars[0x800d] === 0), 6000, 'orb')
          return 0
        }
        if (id === EM_RAYQUAZA_SCENE) {
          if (!silent) await capWait(sceneRef.current?.rayquazaScene(!!ctx?.vars[0x8004]), 9000, 'rayquaza')
          return 0
        }
        if (SHAKE_SPECIALS.includes(id)) {
          // secousse de l'écran (Tour Mirage, scènes de Hoenn) ; en silence : rien
          if (!silent) {
            const p = shakeParams(ctx?.vars[0x8004] ?? 1, ctx?.vars[0x8005] ?? 1, id === EM_MIRAGE_SHAKE ? 12 : (ctx?.vars[0x8006] ?? 8), id === EM_MIRAGE_SHAKE ? 3 : (ctx?.vars[0x8007] ?? 3))
            await capWait(sceneRef.current?.shakeScreen(p.ms, p.intensity), 5000, 'shake')
          }
          return 0
        }
        if (RELEARNER_SPECIALS.includes(id)) {
          // maître des attaques (Autéquia) : monstre, attaque, attaque à oublier
          return relearnSpecial(id, ctx, {
            silent,
            pickParty: () => new Promise<number>((resolve) => setTeamPick({ noEgg: false, resolve })),
            menu: (options) => new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve })),
            say: (text) => new Promise<void>((done) => openDialog(text, done))
          })
        }
        if (isHillSpecial(id)) return hillHostSpecial(id, ctx, talked, hillDeps(silent)) // Butte d'entraînement
        if (isTowerSpecial(id) && sys.current !== sysIds('emerald')) return towerHostSpecial(id, ctx, towerDeps(silent)) // Tour des Dresseurs
        if (isAnnexSpecial(id)) {
          // salles annexes de la Zone de Combat : Maîtres des capacités, Salon des records, Parieur... (src/main/frontierAnnex.ts)
          return annexHostSpecial(id, ctx, { silent, points: setPointsBox, banner: setPlaceBanner, say: (text) => new Promise<void>((done) => openDialog(text, done)), menu: (options) => new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve })) })
        }
        if (isTentSpecial(id, ctx?.vars)) {
          // Tente de combat de Poivressel : écrans de location / d'échange, combat des monstres loués (src/main/battleTent.ts)
          const tentOut = await tentHostSpecial(id, ctx, {
            silent,
            here: currentLocation,
            save: () => window.api.saveGame(currentLocation()),
            screen: async (mode) => {
              const ok = await new Promise<boolean>((done) => setTentScreen({ mode, done }))
              await sceneRef.current?.fadeScreen(0) // l'écran referme le fondu noir du script, comme le retour au terrain
              return ok
            },
            pickParty: async (size) => {
              const slots: number[] = []
              while (slots.length < size) {
                const hint = tr(`Choisis le monstre ${slots.length + 1} sur ${size}.`, `Pick ${slots.length + 1} of ${size}.`)
                const i = await new Promise<number>((resolve) => setTeamPick({ noEgg: true, exclude: [...slots], hint, resolve }))
                if (i < 0) break
                slots.push(i)
              }
              await sceneRef.current?.fadeScreen(0) // l'écran referme le fondu noir du script
              return slots.length === size ? slots : null
            },
            battle: async () => {
              const view = await window.api.tentView()
              const defeat = view?.lose || undefined // phrase du dresseur battu (mots choisis de la ROM)
              const id2 = view?.multi ? TENT_TRAINER_B : undefined // Tour, combat multi : deux adversaires
              return new Promise<boolean>((resolve) => setTrainerFight({ id: TENT_TRAINER, id2, tent: true, defeat, resolve }))
            },
            stevenBattle: () => new Promise<boolean>((resolve) => setTrainerFight({ id: STEVEN_FOE_A, id2: STEVEN_FOE_B, tent: true, resolve })),
            whiteOut: async () => blackout(true),
            light: (radius) => setPyramidLight(radius),
            pick: (labels) => new Promise<number>((resolve) => setMenu({ options: [...labels, tr('Retour', 'Back')], cancelable: true, resolve: (i) => resolve(i >= labels.length ? -1 : i) })),
            say: (text) => new Promise<void>((done) => openDialog(text, done)),
            show: (text) => {
              shown++
              return openDialogAuto(text)
            },
            flash: async () => {
              await sceneRef.current?.fadeScreen(2) // éclair blanc de la Fosse (statut infligé), puis retour à l'image
              await sceneRef.current?.fadeScreen(0)
            },
            link: towerLinkHost,
            quit: onExit
          })
          await annexAfterTent(id, ctx) // pari du Parieur : gagné ou perdu en fin de défi
          return tentOut
        }
        if (id === STARTER_SPECIAL) {
          // GetStarterSpecies : espèce du starter choisi (VAR_STARTER_MON), table de la ROM
          const d = await window.api.endingData()
          return d ? starterOf(d.starters, ctx?.vars[sys.current.starterMon] ?? 0) : 0
        }
        if (isSafariFeederSpecial(id)) {
          // mangeoires du Parc Safari de Hoenn : case devant le joueur, bloc du Coffret choisi dans une liste
          const t = sceneRef.current?.getTile()
          const [dx, dy] = [[0, 0], [0, 1], [0, -1], [-1, 0], [1, 0]][sceneRef.current?.facingCode() ?? 1]
          const map = curMap.current?.index
          if (!t || map === undefined) return 0
          return safariFeederSpecial(id, ctx, { map, x: t.x + dx, y: t.y + dy }, () => new Promise<number>((resolve) => setMenu({ options: [], cancelable: true, blocks: true, resolve })))
        }
        if (id === EM_SET_ROUTE119_WEATHER) {
          // SetRoute119Weather : la météo choisie suit le cycle de la Route 119 (translation faite par weatherFx)
          scriptWeather('set', WEATHER_ROUTE119_CYCLE)
          return 0
        }
        if (id === EM_SET_ROUTE123_WEATHER) {
          scriptWeather('set', WEATHER_ROUTE123_CYCLE) // SetRoute123Weather : cycle de la Route 123
          return 0
        }
        if ((id === EM_SET_DEPT_FLOOR && !res0.current?.scriptIr?.elevator) || id === EM_ELEVATOR_DEFAULT) {
          // ascenseur du grand magasin : étage d'où l'on vient = carte retenue en entrant (destination dynamique)
          const d = loadDynamic()
          if (id === EM_ELEVATOR_DEFAULT) return defaultFloorChoice(d?.group, d?.map)
          if (ctx) ctx.vars[VAR_DEPT_STORE_FLOOR] = floorValueOf(d?.group, d?.map)
          return 0
        }
        if (id === EM_MOVE_ELEVATOR) {
          // MoveElevator : le trajet secoue l'écran
          if (!silent) await capWait(sceneRef.current?.shakeScreen(1200, 0.006), 3000, 'elevator')
          return 0
        }
        if (id === EM_RESET_HEAL_DEWFORD) {
          await window.api.daycareSpecial(id, 0, 0) // lieu de soin de Myokara -> Clémenti (processus principal)
          return 0
        }
        if (id === EM_STARTER_IN_PARTY) {
          // IsStarterInParty (Émeraude) : le starter choisi (VAR_STARTER_MON) est-il dans l'équipe ? (processus principal)
          const r = await window.api.daycareSpecial(id, ctx?.vars[sys.current.starterMon] ?? 0, 0)
          return r?.result ?? 0
        }
        if (id === EM_POKENAV_START_MENU) {
          // décision du joueur : jamais de faux menu Start de la console ; « POKéNAV choisi » directement
          if (ctx) ctx.vars[VAR_RESULT] = START_MENU_POKENAV
          return START_MENU_POKENAV
        }
        if (id === EM_POKENAV_TUTORIAL) {
          // PokéNav du tutoriel : appel direct de M. Rochard (pas de menu à un seul choix) ; texte du moment + drapeau
          const p = silent ? null : await window.api.pokenavTutorial()
          if (!p) return 0
          const flags = ctx?.flags ?? new Set(state.flags)
          const call = callText(p.mrStone.texts, flags)
          await new Promise<void>((done) => openDialog(call.text, done))
          if (call.set !== null) flags.add(call.set)
          return 0
        }
        if (BERRY_SPECIALS.includes(id)) {
          // arbres à baies : l'état est dans la sauvegarde (processus principal) ; l'arbre = champ « arbre » de l'objet à qui l'on parle
          if (silent) return 0
          const tree = mapObjects.current.find((o) => o.localId === (talked ?? ctx?.vars[0x800f]))?.sight ?? 0
          const r = await window.api.daycareSpecial(id, tree, ctx?.vars[VAR_ITEM_ID] ?? 0)
          if (!r) return 0
          if (ctx && r.str) for (const [k, v] of Object.entries(r.str)) ctx.buffers[Number(k)] = v
          if (ctx && r.vars) Object.assign(ctx.vars, r.vars)
          let v = r.result
          if (r.bag) {
            // Bag_ChooseBerry : le vrai Sac, bloqué sur la poche des baies ; annulé = 0 (le script abandonne)
            const b = r.bag
            const num = await new Promise<number | null>((resolve) => setBagChoose({ pocket: b.pocket, resolve }))
            v = num ?? b.cancel
            if (ctx) ctx.vars[b.target] = v
            await sceneRef.current?.fadeScreen(0) // le script avait fondu au noir avant le choix
          }
          if (id === EM_BERRY_PLANT || id === EM_BERRY_PICK || id === EM_BERRY_REMOVE || id === EM_BERRY_WATER) {
            const bv = await window.api.berryView()
            if (bv) sceneRef.current?.setBerryTrees(bv.trees)
          }
          return v
        }
        if (STATE_SPECIALS.includes(id)) {
          // lit drapeaux / variables / carte : fonction de la ROM exécutée par le processus principal (lunettes noires, Tunnel Mérazon)
          const st = { flags: [...(ctx?.flags ?? state.flags)], vars: ctx?.vars ?? state.vars, group: dest?.group ?? 0, map: dest?.index ?? 0 }
          const r = await window.api.stateSpecial(id, st)
          if (ctx && r?.vars) Object.assign(ctx.vars, r.vars)
          if (ctx?.flags && r?.flags) {
            // drapeaux posés / retirés par la fonction de la ROM (Tour Mirage visible ou non)
            for (const f of r.flags.set) ctx.flags.add(f)
            for (const f of r.flags.clear) ctx.flags.delete(f)
          }
          return r?.result ?? 0
        }
        if (ROM_SPECIALS.includes(id)) {
          // fonction de la ROM exécutée telle quelle (ex. 347 : poubelles de Carmin, tirées au script d'arrivée, donc même en silence)
          const r = await window.api.daycareSpecial(id, slot ?? 0, ctx?.vars[0x8005] ?? 0)
          if (ctx && r?.vars) Object.assign(ctx.vars, r.vars)
          return r?.result ?? 0
        }
        if (GENDER_STRING_SPECIALS.includes(id) || DEWFORD_SPECIALS.includes(id) || PARTY_SPECIALS.includes(id) || KANTO_PARTY_SPECIALS.includes(id)) {
          // texte selon le sexe du joueur (Émeraude) -> {STR_VAR_1}, phrase à la mode de Myokara, monstre de l'équipe
          // (Notateur, ruban d'effort, Fan Club) : processus principal
          const r = await window.api.daycareSpecial(id, slot ?? 0, 0)
          if (ctx && r?.str) for (const [k, v] of Object.entries(r.str)) ctx.buffers[Number(k)] = v
          if (ctx && r?.vars) Object.assign(ctx.vars, r.vars)
          return r?.result ?? 0
        }
        if (id === EM_NAME_RATER_SHOW || id === NAME_RATER_CHANGED) {
          // TryPutNameRaterShowOnTheAir : 1 si le surnom a changé ({STR_VAR_3} = ancien surnom gardé par 158) ; émission de télé plus tard
          const info = await window.api.partySlot(slot ?? 0)
          if (!info || !ctx) return 0
          ctx.buffers[0] = info.name
          return ctx.buffers[2] && info.name !== ctx.buffers[2] ? 1 : 0
        }
        if (id === MOVE_TUTOR) {
          // ChooseMonForMoveTutor : équipe (apte / pas apte), puis attaque à oublier s'il en connaît 4 ; VAR_RESULT = 1 si appris
          let learned = 0
          const t = silent ? null : await window.api.tutorView(ctx?.vars[0x8005] ?? 0)
          const tag = { apte: tr('APTE', 'ABLE'), non: tr('PAS APTE', 'NOT ABLE'), connue: tr('DÉJÀ APPRISE', 'LEARNED'), oeuf: tr('PAS APTE', 'NOT ABLE') }
          while (t) {
            const i = await new Promise<number>((resolve) => setMenu({ options: t.party.map((p) => `${p.name}  ${tag[p.status]}`), cancelable: true, resolve }))
            if (i < 0) break
            const p = t.party[i]
            if (p.status !== 'apte') {
              await new Promise<void>((done) => openDialog(tr(`${p.name} ne peut pas apprendre ${t.move}.`, `${p.name} can't learn ${t.move}.`), done))
              continue
            }
            let forget: number | undefined
            if (p.moves.length >= 4) {
              const options = [...p.moves.map((m) => tr(`Oublier ${m}`, `Forget ${m}`)), tr(`Ne pas apprendre ${t.move}`, `Don't learn ${t.move}`)]
              const j = await new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve }))
              if (j < 0 || j >= p.moves.length) continue
              forget = j
            }
            const r = await window.api.tutorTeach(ctx?.vars[0x8005] ?? 0, i, forget)
            await new Promise<void>((done) => openDialog(r.message, done))
            if (r.ok) {
              learned = 1
              break
            }
          }
          if (ctx) ctx.vars[VAR_RESULT] = learned
          return learned
        }
        if (isKantoHostSpecial(id)) {
          // Rouge Feu : Îles Écume, téléporteur de Léo, lumières de la Ligue, diplôme
          return kantoHostSpecial(id, ctx, {
            silent,
            scene: () => sceneRef.current,
            setMetatile: (x, y, m) => putMetatile(false, x, y, m, true),
            startLight: (flags) => {
              leagueLight.current?.stop()
              const light = res0.current?.scriptIr?.light
              leagueLight.current = light ? startLeagueLight(light, flags ?? state.flags, () => sceneRef.current) : null
            },
            diploma: (page) => new Promise<void>((done) => setDiploma({ page, done })),
            fanfare: (song) => void audio.fanfare(song),
            fossil: setFossil,
            script: () => res0.current?.scriptIr,
            dynamic: loadDynamic,
            floorWindow: setFloorWindow,
            listStart: (n) => (listStart.current = n),
            se: (n) => void audio.playSe(n)
          })
        }
        if (isPowderSpecial(id)) {
          // Poudre Baies (marchand) et guichet du Croque-Baies
          const v = await powderHostSpecial(id, slot ?? 0, {
            silent,
            label: async () => (await window.api.berryCrushGet())?.assets.texts.powder ?? '',
            window: setPowderWindow,
            say: (text) => new Promise<void>((done) => openDialog(text.replace(/\f/g, '\n\n'), done)),
            crush: () => new Promise<void>((done) => setCrushScreen({ done }))
          })
          if (ctx && id === HAS_BERRY) ctx.vars[VAR_RESULT] = v
          return v
        }
        if (MAIN_SPECIALS.includes(id)) {
          // pension (dépôt, niveaux, prix, retrait, oeuf) et équipe/argent : traités par le processus principal
          if (silent) return 0
          if (id === HEAL_PARTY_SPECIAL && (getMapRegion() as string) === 'sinnoh') {
            const at = sceneRef.current?.getTile()
            const here = curMap.current
            if (at && here) await window.api.sinnohHealed({ group: here.group, index: here.index, x: at.x, y: at.y })
          }
          const r = await window.api.daycareSpecial(id, slot ?? 0, ctx?.vars[0x8005] ?? 0)
          if (!r) return 0
          if (ctx && r.str) for (const [k, v] of Object.entries(r.str)) ctx.buffers[Number(k)] = v
          if (ctx && r.vars) Object.assign(ctx.vars, r.vars)
          if (id === SAFARI_ENTER || id === SAFARI_EXIT) {
            // drapeau « mode Safari » posé / retiré comme EnterSafariMode / ExitSafariMode
            const st = await loadStory()
            const flag = sys.current.safariFlag
            st.flags = st.flags.filter((x) => x !== flag)
            if (id === SAFARI_ENTER) st.flags.push(flag)
            setSafari((await window.api.safariGet()).status)
          }
          if (r.pick) {
            const pk = r.pick
            const i = await new Promise<number>((resolve) => setTeamPick({ noEgg: !!pk.noEgg, resolve }))
            const v = i < 0 ? pk.cancel : i
            if (ctx) ctx.vars[pk.target] = v
            if (id === 188) await sceneRef.current?.fadeScreen(0) // l'écran de l'équipe referme le fondu noir du script
            return v
          }
          if (!r.menu) return r.result
          const m = r.menu
          const i = m.options.length > 0 ? await new Promise<number>((resolve) => setMenu({ options: m.options, cancelable: true, resolve })) : -1
          const v = i < 0 ? m.cancel : m.values[i]
          if (ctx) ctx.vars[m.target] = v
          if (id === 188) await sceneRef.current?.fadeScreen(0) // l'écran de l'équipe referme le fondu noir du script
          return v
        }
        const list = (id === 344 || id === 345) && slot ? ir.listMenus?.[slot] : undefined
        if (list) {
          // menu déroulant de la ROM (VAR_0x8004 = numéro de liste) : étages d'ascenseur... ; le script lit l'indice, 127 = annulé
          const initial = listStart.current
          listStart.current = 0
          const i = silent ? -1 : await new Promise<number>((resolve) => setMenu({ options: listOptions(list), cancelable: true, initial, resolve }))
          const v = i < 0 ? 127 : i
          if (ctx) ctx.vars[VAR_RESULT] = v
          return v
        }
        if (id === 344 || id === 345) {
          // liste 0 : menu des badges (PNJ qui décrit les badges) : on ne propose que ceux que le joueur a ; 127 = annulé
          // le script lit la réponse dans VAR_RESULT (special, pas specialvar) : sans elle il redécrivait le même badge sans fin
          const flags = silent ? [] : (await loadStory()).flags
          const owned = BADGES.map((b, n) => ({ name: b.name, n })).filter((b) => flags.includes(sys.current.badgeBase + b.n))
          const i = owned.length === 0 ? -1 : await new Promise<number>((resolve) => setMenu({ options: owned.map((b) => b.name), cancelable: true, resolve }))
          const v = i < 0 ? 127 : owned[i].n
          if (ctx) ctx.vars[VAR_RESULT] = v
          return v
        }
        if (PC_ON_SPECIALS.includes(id) || PC_OFF_SPECIALS.includes(id)) {
          // écran du PC allumé / éteint par le script (PC de la chambre) ; VAR_0x8004 = lieu du PC
          if (!silent) sceneRef.current?.scriptPc(PC_ON_SPECIALS.includes(id), slot ?? 0)
          return 0
        }
        if (PLAYER_PC_SPECIALS.includes(id)) {
          // BedroomPC / PlayerPC : stockage d'objets ; le script reprend (et éteint l'écran) à la fermeture
          if (silent) return 0
          const roomAt = destRef.current && sys.current === sysIds('emerald') && !isBaseMap(destRef.current.group, destRef.current.index) && roomHoldsDolls(res0.current?.wildAttr) ? destRef.current : null
          if (roomAt) {
            // chambre d'Émeraude : objets ou décorations (poupées et coussins), comme le jeu
            const choice = await sbRoomMenu(sbUi())
            if (choice !== 'items') return 0
          }
          await new Promise<void>((done) => setPcItems({ done }))
          return 0
        }
        if (id === EM_CHOOSE_STARTER) {
          // ChooseStarter (Émeraude) : sac du Prof. Seko (écran de la ROM), puis comme CB2_GiveStarter : choix dans VAR_RESULT
          // et la variable du starter, monstre donné (niveau de la ROM), puis 1er combat contre le monstre sauvage de la ROM
          if (silent) return 0
          const pick = await new Promise<number>((done) => setStarterPick({ done }))
          const d = pick >= 0 ? await window.api.getStarterChoose() : null
          if (!d) return 0
          if (ctx) {
            ctx.vars[VAR_RESULT] = pick
            ctx.vars[d.starterVar] = pick
          }
          await window.api.storyOp('givemon', [d.original[pick], d.level, 0])
          delete (await loadStory()).savedMusic // la fin du 1er combat oublie la musique retenue
          audio.setSavedMusic(null)
          await new Promise<number>((resolve) => setScriptedWild({ species: d.firstBattle.species, level: d.firstBattle.level, item: 0, legendary: false, noCatch: true, firstBattle: true, resolve }))
          await sceneRef.current?.fadeScreen(0) // le « fadescreen » noir du script tient encore : retour à la carte en fondu, comme le jeu
          return 0
        }
        if (id === EM_WALLY_TUTORIAL || id === FR_OLD_MAN_TUTORIAL) {
          // StartWallyTutorialBattle (Émeraude, Route 102) : capture guidée, Timmy joue seul ; monstres lus dans la ROM par le
          // processus principal (espèce et niveau ici ignorés). Le script reprend après le combat (waitstate).
          if (silent) return 0
          await new Promise<number>((resolve) => setScriptedWild({ species: 0, level: 1, item: 0, legendary: false, noCatch: true, wally: true, resolve }))
          return 0
        }
        if (id === WALLCLOCK_START || id === WALLCLOCK_VIEW) {
          // horloge murale d'Émeraude (régler / regarder) ; VAR_0x8004 = couleur du cadran (0 garçon, 1 fille)
          if (silent) return 0
          const mode = id === WALLCLOCK_START ? 'start' : 'view'
          await new Promise<void>((done) => setWallClock({ mode, gender: ctx?.vars[0x8004] === 1 ? 1 : 0, done }))
          if (mode === 'start') await window.api.setClock()
          await sceneRef.current?.fadeScreen(0)
          return 0
        }
        if (id === 343) {
          // ForcePlayerOntoBike (0x80CA8A9, Piste Cyclable) : le joueur passe à vélo, musique 282
          setCycling(true)
          sceneRef.current?.refreshPose()
          return 0
        }
        if (id === BOX_MON_NICKNAME && !silent) {
          // ChangeBoxMonNickname : surnom du monstre qui vient de partir au PC (même écran que l'équipe)
          const info = await window.api.lastPcMon()
          if (info) await new Promise<void>((done) => setNicknameFor({ slot: -1, uid: info.uid, name: info.name, species: info.species, done }))
          return 0
        }
        if (id === 158 && !silent) {
          // ChangeMonNickname : interface de surnom à nous
          const info = await window.api.partySlot(slot ?? 0)
          if (info && ctx) ctx.buffers[2] = info.name // ancien surnom dans {STR_VAR_3}, comme ChangeMonNickname (lu par le Notateur)
          if (info) await new Promise<void>((done) => setNicknameFor({ slot: slot ?? 0, name: info.name, species: info.species, done }))
        }
        return 0
      },
      flagChanged: (flag, on) => {
        if (flag === sys.current.dexGet) setHasDex(on)
        leagueLight.current?.flag(flag, on)
        if (silent) stageOps.current.push({ k: 'flag', flag, on })
        else sceneRef.current?.flagChanged(flag, on)
      },
    })
    } catch (e) {
      console.error('Script en erreur (interrompu) :', e) // une erreur ne doit jamais laisser le jeu gelé : on nettoie ci-dessous
    }
    clearBoxes() // boîtes d'argent et de jetons des scripts DS
    if (!silent) sceneRef.current?.cameraRemove() // script fini ou interrompu : la vue revient toujours au joueur
    if (!silent) {
      monPicCall.current++
      setMonPic(null)
      closeScriptDialog()
      sceneRef.current?.endVoyage() // trajet de carte en carte (bateau) : le verrou du script finit avec lui
      sceneRef.current?.setScriptHold(false) // Sinnoh : script qui continuait après un changement de carte
      sceneRef.current?.ensureVisible() // un fondu laissé à moitié ne doit pas laisser l'écran noir
    }
    // jeux DS : la place des PNJ bougés est écrite avec l'histoire, une fois leurs marches finies
    const here = destRef.current
    if (here && sceneRef.current && getMapRegion() === 'sinnoh' && !inUnys()) await keepNpcSpots(state, here, touched, sceneRef.current)
    await window.api.setStory(state)
    setMapCard(hasJohtoMapCard(getPlayRegion(), state.vars)) // getMapRegion range Johto avec Sinnoh
    // Sinnoh, après la Ligue : les objets d'évènement arrivent une seule fois, annoncés à la fin du premier échange
    if (!silent && (getMapRegion() as string) === 'sinnoh' && state.flags.includes(SINNOH_CLEAR) && (await window.api.storyOp('sinnohgifts', [])))
      await new Promise<void>((done) => openDialog(EVENT_PARCEL(), done))
    if (!silent) void refreshRematch()
    return shown
  }

  useEffect(() => {
    void Promise.all([window.api.getStory(), window.api.getSaveStatus()]).then(([st, status]) => {
      sys.current = sysIds(status.region)
      setBikeMusic(sys.current.bike.song, sys.current.bike.quiet)
      setBikeGirl(status.girl === true)
      setHeroPronoun(status.pronoun)
      setHasDex(st.flags.includes(sys.current.dexGet))
      setMapCard(hasJohtoMapCard(status.region, st.vars))
    })
  }, [])

  // Fin de combat (Nuzlocke / Mode K.O.) : morts, zone perdue, starter relâché, surnom à donner. Vrai = partie perdue.
  const afterBattle = async (): Promise<boolean> => {
    const n = await window.api.nzNotice()
    if (n.gameOver) {
      setGameOver(true)
      return true
    }
    for (const m of n.messages) await new Promise<void>((done) => openDialog(m, done))
    // capture : page du {#Dex} et fiche, avant la question du surnom
    const caught = await window.api.captureRecap()
    if (caught) await new Promise<void>((done) => setCatchRecap({ recap: caught, done }))
    const nick = n.nickname
    if (nick) await new Promise<void>((done) => setNicknameFor({ slot: -1, uid: nick.uid, name: nick.name, species: nick.species, done }))
    return false
  }
  // Soul Link : liens appliqués hors combat et hors dialogue ; messages montrés dans la boîte de dialogue.
  const linkBusy = useRef(false)
  linkBusy.current = battleOpen || duelOpen || trainerFight !== null || scriptedWild !== null || ending !== null || gameOver
  useEffect(
    () =>
      startSoulLink({
        busy: () => linkBusy.current || isDialogOpen(),
        show: (messages, over) => {
          void (async () => {
            for (const m of messages) await new Promise<void>((done) => openDialog(m, done))
            if (over) setGameOver(true)
          })()
        }
      }),
    []
  )
  // « Dresseurs reset » : un dresseur peut redevenir prêt pendant qu'on est sur la carte (6 h écoulées, réglage changé)
  useEffect(() => {
    void vs.current.load()
    void rematchEm.current.load()
    void window.api.getNames().then((n) => void (namesCache.current ??= n))
    const t = window.setInterval(() => void refreshRematch(), 60_000)
    return () => window.clearInterval(t)
  }, [])
  useEffect(() => {
    void window.api.nzStatus().then((st) => {
      nzNoCenters.current = st.noCenters
      if (st.gameOver) setGameOver(true)
    })
  }, [])

  // Défaite totale : argent perdu, équipe soignée, réveil au dernier Centre de soins visité.
  const blackout = (vsTrainer = false): void => {
    void window.api.blackout(vsTrainer).then((r) => {
      if (story.current) story.current.flags = story.current.flags.filter((f) => f !== SINNOH_PARTNER) // Sinnoh : le partenaire repart
      if (story.current) unysDropPartner(story.current) // Unys aussi
      if (story.current && sys.current.safariFlag === 0x88c) resetEliteFour(story.current) // Émeraude : le Conseil des 4 repart de zéro
      // phrase de la ROM si elle est dans le cache ; sinon l'ancienne phrase
      const msg = r.text || (r.lost > 0 ? tr(`Tu perds ${r.lost} ₽ et tu t'évanouis...`, `You lose ${r.lost} ₽ and you black out...`) : tr("Tu t'évanouis...", 'You black out...'))
      openDialog(msg, () => setDest({ group: r.group, index: r.index, spawn: { x: r.x, y: r.y } }))
    })
  }

  // Objets à image variable (240 à 255) : l'image est la valeur de la variable 0x4010 + n ; sans valeur, l'objet n'est pas affiché.
  // (Émeraude : poupées de la chambre 240-251 ; sans cette plage complète, carrés bleus au bas de la chambre)
  const resolveObjects = async (objs: ObjectEvent[]): Promise<ObjectEvent[]> => {
    const vars = (await loadStory()).vars
    const scripts = res0.current?.scriptIr?.scripts
    // copie : la scène déplace ses PNJ (setobjectxyperm, promenades, rochers) ; sans copie la carte en cache
    // garderait ces positions à la visite suivante (policier d'Azuria resté devant la porte après le Passe Bateau)
    const base = objs
      .map((o) => ({ ...o }))
      .map((o) => (o.graphicsId >= 240 && o.graphicsId <= 255 ? { ...o, graphicsId: vars[0x4010 + o.graphicsId - 240] ?? -1 } : o)) // -1 : caché, addobject le montre
      .map((o) => (isVariableLook(o.graphicsId) ? { ...o, graphicsId: variableLook(o.graphicsId, vars) } : o))
      .map((o) => ({ ...o, graphicsId: treeLook(o, vars, todayNumber()) })) // Johto : arbre à Noigrumes déjà cueilli
      .map((o) => (scripts?.[String(o.script - ROM_BASE)]?.some((i) => i[0] === 'checkpartymove' && i[1] === 70) ? { ...o, pushable: true } : o))
    return markBerryObjects(base, scripts, berryField.current)
  }

  // Bouton rapide : objet assigné depuis le sac (touche E ou bouton du haut).
  useEffect(() => {
    void window.api.getQuickItem().then(setQuick)
  }, [bagOpen, teamOpen, shop, battleOpen])
  // bruit continu de la pluie : coupé pendant les combats et les écrans qui couvrent le terrain
  const fieldCovered = battleOpen || trainerFight !== null || scriptedWild !== null || teamOpen || bagOpen || dexOpen || pcOpen || !!badgeFlags || mapHere !== undefined
  useEffect(() => audio.ambient.mute(fieldCovered), [fieldCovered])
  useEffect(() => () => audio.ambient.stop(), [])
  // HeartGold : plaques sonores (arrêtées, et la musique rendue, en combat et dans les menus)
  useEffect(() => (fieldCovered ? undefined : watchSoundPlates({ map: () => res0.current, tile: () => sceneRef.current?.getTile(), flags: () => story.current?.flags }, audio)), [fieldCovered])

  // Vélo : monter / descendre sur la carte en cours ; un refus s'affiche comme dans la ROM.
  const toggleBike = (key?: string): void => {
    const sc = sceneRef.current
    if (!sc) return
    const no = sc.toggleBike(!!story.current?.flags.some((f) => f === sys.current.bike.roadFlag || f === SINNOH_FORCE_BIKE_GATE), bikeOfKey(key) ?? 'plain')
    if (no) openDialog(no)
  }

  // Trousse Explorateur : descendre au Souterrain ou en remonter (refus : dans l'eau, Piste Cyclable, pas dehors).
  const underKit = async (): Promise<void> => {
    const sc = sceneRef.current
    const here = curMap.current
    if (!sc || !here) return
    const at = sc.getTile()
    if (isUnderZone(sinnohZone(here.group, here.index)) && !(await underMenu(here.group, here.index))) return
    const no = isSurfing() || !!story.current?.flags.includes(SINNOH_FORCE_BIKE_GATE)
    const r = no ? 0 : await window.api.storyOp('underkit', [here.group, here.index, at.x, at.y])
    if (!r) return openDialog(tr('Ce n’est pas possible ici.', 'You can’t use that here.'))
    const to = decodeSpot(r)
    setDest({ ...sinnohMapId(to.zone), spawn: { x: to.x, y: to.y } })
  }
  // Souterrain : saluer un ami (compte pour la Tour Perdue, une fois par descente)
  const greetFriend = async (name: string): Promise<void> => {
    await window.api.storyOp('undergreet', [friendNumber(name)])
    openDialog(tr(`Tu salues ${name} !`, `You say hello to ${name}!`))
  }
  // Souterrain : A face à un mur = radar ; sur un point, question puis fouille (le principal décide des gains)
  const underSay = (text: string): Promise<void> => new Promise((done) => openDialog(text, done))
  const underWall = async (group: number, index: number, x: number, y: number): Promise<void> => {
    const scene = sceneRef.current
    await scene?.runLocked(async () => {
      const radar = await window.api.underDig({ op: 'radar', group, index, x, y })
      if (!radar || !('spots' in radar)) return
      if (radar.talk) {
        for (const line of radar.talk) await underSay(line)
        return
      }
      if (!radar.spots.some((s) => s.x === x && s.y === y)) {
        await playRadar(scene, radar)
        if (radar.spots.length) await underSay(radar.ping)
        return
      }
      if (!(await askQuestion(radar.question))) return
      const start = await window.api.underDig({ op: 'dig', group, index, x, y })
      if (!start || !('art' in start)) return
      for (const line of start.intro) await underSay(line)
      setDigging(true)
      const end = await playDig(scene, start, async (cx, cy, hammer) => {
        const step = await window.api.underDig({ op: 'hit', x: cx, y: cy, hammer })
        return step && 'wall' in step && 'rock' in step ? step : null
      }).finally(() => setDigging(false))
      try {
        for (const line of end.messages) await underSay(line)
      } finally {
        end.close()
      }
    })
  }
  // Au Souterrain, l'Explorakit propose de remonter ou d'ouvrir le sac des sphères
  const underPick = (options: string[]): Promise<number> => new Promise((resolve) => setMenu({ options, cancelable: true, resolve }))
  const underMenu = async (group: number, index: number): Promise<boolean> => {
    const scene = sceneRef.current
    const bag = await window.api.underDig({ op: 'bag' })
    if (!scene || !bag || !('spheres' in bag)) return true
    const first = await underPick([tr('Remonter', 'Go up'), tr('Sphères', 'Spheres') + ` (${bag.spheres.length})`, tr('Annuler', 'Cancel')])
    if (first !== 1) return first === 0
    if (!bag.spheres.length) {
      openDialog(tr('Tu n’as aucune Sphère.', 'You have no Spheres.'))
      return false
    }
    const slot = await underPick([...bag.spheres.map((s) => s.name), tr('Annuler', 'Cancel')])
    const sphere = bag.spheres[slot]
    if (!sphere) return false
    await scene.runLocked(async () => {
      const hide = await showSphere(scene, sphere.png)
      try {
        if (!(await askQuestion(`${sphere.desc}\n\n${tr('L’enterrer devant toi ?', 'Bury it in front of you?')}`))) return
        const at = scene.getTile()
        const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[scene.getFacing()]
        const said = await window.api.underDig({ op: 'bury', group, index, slot, x: at.x + d[0], y: at.y + d[1] })
        if (said && 'lines' in said) for (const line of said.lines) await underSay(line)
      } finally {
        hide()
      }
    })
    return false
  }
  // Chaque pas sous terre : Pierrick à la première descente, pièges posés par le jeu
  const underStep = async (group: number, index: number, x: number, y: number): Promise<void> => {
    const res = await window.api.underDig({ op: 'step', group, index, x, y })
    const scene = sceneRef.current
    if (!res || !scene) return
    await scene.runLocked(async () => {
      if ('lines' in res) for (const line of res.lines) await underSay(line)
      if (!('stun' in res)) return
      await underSay(res.message)
      if (res.dir && res.tiles) {
        scene.moveObject(PLAYER_ID, Array.from({ length: res.tiles }, () => ({ k: 'walk' as const, d: res.dir!, frames: 8 })))
        await scene.waitMovement(PLAYER_ID)
      }
      if (res.stun) await new Promise((done) => setTimeout(done, res.stun))
    })
  }
  const bagWarp = (t: { group: number; index: number; x: number; y: number }): void =>
    t.group === UNDER_KIT_GROUP ? void underKit() : setDest({ group: t.group, index: t.index, spawn: { x: t.x, y: t.y } })

  // Pêche : face à l'eau, la canne est lancée sur la carte ; sinon le refus de la ROM s'affiche.
  const startFishing = (rod: Rod): void => {
    const no = sceneRef.current?.startFishing(rod)
    if (no) openDialog(no)
  }

  // HeartGold : la Boîte Noigrume, depuis le Sac
  const juiceBox = (): void => {
    const scene = sceneRef.current
    void scene?.runLocked(() => openJuiceBox(scene, {
      say: (t) => new Promise<void>((done) => openDialog(t, done)),
      choose: (options) => new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve })),
      pickParty: (hint) => new Promise<number>((resolve) => setTeamPick({ noEgg: true, hint, resolve }))
    }))
  }

  // Cherche VS utilisé depuis le Sac, SELECT ou un raccourci
  // HeartGold : Cherch'Objet, depuis le Sac ou un raccourci
  const dowse = (): void => {
    const at = sceneRef.current?.getTile()
    const here = destRef.current
    if (!at || !here) return
    void window.api.storyOp('johtodowsing', [here.group, here.index, at.x, at.y]).then((r) => new Promise<void>((done) => openDialog(dowsingText(r), done)))
  }
  const seekVs = (): void => {
    const sc = sceneRef.current
    const here = curMap.current
    if (!sc || !here) return
    void (async () => {
      const st = await loadStory()
      const ir = res0.current?.scriptIr
      const trainers = sc.seekerTrainers().flatMap((t) => {
        const first = ir?.scripts[String(t.script - ROM_BASE)]?.[0]
        return first && first[0] === 'trainerbattle' ? [{ localId: t.localId, x: t.x, y: t.y, base: Number(first[2]) }] : []
      })
      await vs.current.use({
        group: here.group,
        index: here.index,
        player: sc.getTile(),
        trainers,
        flags: new Set(st.flags),
        say: (t) => new Promise<void>((done) => openDialog(t, done)),
        move: (id, acts) => sc.moveObject(id, acts),
        se: (id) => void audio.playSe(id),
        lock: (on) => sc.setLocked(on),
        forget: async (gone) => {
          st.flags = st.flags.filter((f) => !gone.includes(f))
          await window.api.setStory(st)
        }
      })
      void refreshRematch()
    })()
  }
  // Arrosoir (Émeraude) : arrose l'arbre à baies devant le joueur
  const waterTreeFromBag = (): void => {
    const sc = sceneRef.current
    if (!sc) return
    void (async () => {
      const res = await window.api.berryWater(sc.berryTreeInFront())
      if (res.ok) {
        const bv = await window.api.berryView()
        if (bv) sc.setBerryTrees(bv.trees)
      }
      if (res.message) openDialog(res.message, () => undefined)
    })()
  }
  const isVsSeeker = (key: string): boolean => key === `item:${VS_SEEKER_ITEM}`

  const openQuick = (): void => {
    if (!quick) return
    if (isVsSeeker(quick.id)) return seekVs()
    if (quick.id === DOWSING_KEY && (getMapRegion() as string) === 'sinnoh') return dowse()
    if (bikeOfKey(quick.id)) return toggleBike(quick.id) // objet enregistré = Bicyclette : SELECT monte / descend directement
    if (quick.id === `item:${itemFromDs(EXPLORER_KIT_DS)}`) return void underKit()
    const rod = rodOfItem(Number(quick.id.split(':')[1]))
    if (rod !== null) return startFishing(rod) // canne enregistrée : SELECT pêche directement
    setBagKey(quick.id)
    setBagOpen(true)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const k = e.key.toLowerCase()
      if ((k !== 'e' && k !== 'v') || e.repeat || isDialogOpen() || bagChoose !== null) return
      if (Object.values(getBindings()).some((b) => b.code === e.keyCode)) return // E ou V choisie pour une autre action
      if (scriptScreen || settingsOpen || battleOpen || duelOpen || pcOpen || !!pcItems || teamOpen || bagOpen || dexOpen || mapHere !== undefined || shop || menu || choice || trainerFight || scriptedWild || nicknameFor || ending) return
      if (k === 'v') {
        // V : vélo direct (si on l'a), même sans l'avoir enregistré ; ignoré si V sert déjà à une autre action
        void window.api.getBag().then((b) => {
          const bike = b.find((i) => bikeOfKey(i.id) && i.count > 0)
          if (bike) toggleBike(bike.id)
        })
        return
      }
      if (quick) openQuick()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Touches de menus choisies dans les réglages (Équipe, Sac, Badges, {#Dex}, Carte)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const a = menuActionOf(e.keyCode)
      if (!a || e.repeat || e.ctrlKey || e.altKey || isDialogOpen() || isPaused()) return
      if (scriptScreen || settingsOpen || battleOpen || duelOpen || pcOpen || !!pcItems || teamOpen || bagOpen || dexOpen || badgeFlags || mapHere !== undefined || shop || menu || choice || trainerFight || scriptedWild || nicknameFor || ending) return
      if ((document.activeElement as HTMLElement | null)?.tagName === 'INPUT') return
      e.preventDefault()
      if (a === 'team') setTeamOpen(true)
      else if (a === 'bag') setBagOpen(true)
      else if (a === 'badges') openBadges()
      else if (a === 'dex' && hasDex) setDexOpen(true)
      else if (a === 'map' && hasMap) openMap()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // beforeShow : appelé quand tout est chargé, juste avant l'affichage (onglets : l'ancien menu se ferme au même moment, sans trou)
  const openBadges = (beforeShow?: () => void): void => {
    void loadStory().then((st) => {
      beforeShow?.()
      setBadgeFlags([...st.flags])
    })
  }
  // Sinnoh : carte de la région (images de la ROM) ; faux si elle manque, la liste des villes prend le relais
  const openSinnohMap = async (beforeShow?: () => void): Promise<boolean> => {
    const t = sceneRef.current?.getTile()
    const here = destRef.current && t ? { group: destRef.current.group, index: destRef.current.index, x: t.x, y: t.y } : null
    const friends = Object.entries(coopRt.table)
      .filter(([name, v]) => name !== coop?.me && !v.state.spectator)
      .map(([name, v]) => ({ id: name, group: v.state.group, index: v.state.map, x: v.state.x, y: v.state.y }))
    const data = await window.api.sinnohTownMap(here ? [{ id: 'me', ...here }, ...friends] : friends).catch(() => null)
    if (!data) return false
    const slot = await flyer(sinnohMoves())
    flySlot.current = slot ?? 6
    beforeShow?.()
    setCanFly(slot !== null && !(await window.api.nzStatus()).noFly)
    setSinnohMap(data)
    setMapHere(here)
    return true
  }
  // ce qu'un appel de Johto change dans la partie (revanche demandée, cadeau promis)
  const applyCall = (set: number[], clear: number[], vars: Record<number, number>): void => {
    const st = story.current
    if (!st || (!set.length && !clear.length && !Object.keys(vars).length)) return
    st.flags = [...st.flags.filter((f) => !clear.includes(f) && !set.includes(f)), ...set]
    Object.assign(st.vars, vars)
    void window.api.setStory(st)
  }
  const openMap = (beforeShow?: () => void): void => {
    if ((getMapRegion() as string) === 'sinnoh') {
      void openSinnohMap(beforeShow).then((shown) => {
        if (shown) return
        beforeShow?.()
        void fly({ ...sinnohMoves(), openMap: undefined })
      })
      return
    }
    setSinnohMap(null)
    const t = sceneRef.current?.getTile()
    void (async () => {
      // Vol : badge + un monstre qui connaît l'attaque (checkpartymove renvoie 6 si personne)
      const st = await loadStory()
      const who = await window.api.storyOp('checkpartymove', [19])
      flySlot.current = who
      const nz = await window.api.nzStatus()
      const here = dest && t ? { group: dest.group, index: dest.index, x: t.x, y: t.y } : null
      mapPre.current = await window.api.getTownMap(here).catch(() => null) // carte chargée avant l'affichage : pas de « Chargement… »
      beforeShow?.()
      setCanFly(st.flags.includes(fieldBadgeFlag('fly', sys.current)) && who < 6 && !nz.noFly && !st.flags.includes(UNYS_PAIRED)) // Nuzlocke : Vol interdit ; Unys : ni avec un partenaire
      setMapHere(here)
    })()
  }

  // Onglets des menus de la barre (step 566) : Équipe, Sac, Dresseur, Dex et Carte (ces deux-là avec le dex).
  // On passe de l'un à l'autre à la souris, avec la touche à gauche de W/Z (Q en QWERTY, A en AZERTY) et E, ou L / R à la manette.
  const curTab: MenuTabId | null =
    teamOpen && !teamPick ? 'team' : bagOpen ? 'bag' : badgeFlags ? 'badges' : dexOpen ? 'dex' : mapHere !== undefined ? 'map' : null
  const tabIds: MenuTabId[] = hasDex ? ['team', 'bag', 'badges', 'dex', 'map'] : hasMap ? ['team', 'bag', 'badges', 'map'] : ['team', 'bag', 'badges']
  const goTab = (id: MenuTabId): void => {
    // Dresseur et Carte lisent des données avant de s'afficher : l'ancien menu reste jusque-là (pas d'écran vide entre les deux)
    const closeAll = (): void => {
      setTeamOpen(false)
      setBagOpen(false)
      setBagKey(undefined)
      setBadgeFlags(null)
      setDexOpen(false)
      setMapHere(undefined)
    }
    if (id === 'badges') return openBadges(closeAll)
    if (id === 'map') return openMap(closeAll)
    closeAll()
    if (id === 'team') setTeamOpen(true)
    else if (id === 'bag') setBagOpen(true)
    else setDexOpen(true)
  }
  const tabLabel: Record<MenuTabId, string> = {
    team: tr('Équipe', 'Team'),
    bag: tr('Sac', 'Bag'),
    badges: tr('Dresseur', 'Trainer'),
    dex: word('Dex'),
    map: tr('Carte', 'Map')
  }
  const tabsValue: MenuTabsValue | null = curTab ? { tabs: tabIds.map((id) => ({ id, label: tabLabel[id] })), current: curTab, go: goTab } : null
  useEffect(() => {
    if (!curTab) return
    // capture : passe avant les touches des menus (dans les menus, cette touche Q / A comptait aussi pour « gauche »)
    const onKey = (e: KeyboardEvent): void => {
      const step = e.code === 'KeyQ' || e.code === 'PageUp' ? -1 : e.code === 'KeyE' || e.code === 'PageDown' ? 1 : 0
      if (!step || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
      const tag = (document.activeElement as HTMLElement | null)?.tagName
      // pas pendant une saisie (surnom), une boîte de texte ou une évolution / attaque à apprendre (data-menu-lock)
      if (tag === 'INPUT' || tag === 'TEXTAREA' || isDialogOpen() || document.querySelector('[data-menu-lock]')) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const i = tabIds.indexOf(curTab)
      goTab(tabIds[(i + step + tabIds.length) % tabIds.length])
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  // Manette : vélo / Sac / Équipe (boutons sans touche du clavier, voir src/renderer/src/input/gamepad.ts)
  useEffect(() => {
    const onPad = (e: Event): void => {
      const what = (e as CustomEvent<string>).detail
      if (isDialogOpen() || isPaused()) return
      if (what === 'bag') setBagOpen(true)
      else if (what === 'team') setTeamOpen(true)
      else if (what === 'bike')
        void window.api.getBag().then((b) => {
          const bike = b.find((i) => bikeOfKey(i.id) && i.count > 0)
          if (bike) toggleBike(bike.id)
        })
    }
    window.addEventListener(PAD_EVENT, onPad)
    return () => window.removeEventListener(PAD_EVENT, onPad)
  })

  // --- Émeraude : revanches des dresseurs et Match Call ---
  const emReady = (): boolean => sys.current === sysIds('emerald') && !!rematchEm.current.data && !!story.current
  const emStep = (): void => {
    const host = rematchEm.current
    const st = story.current
    if (!emReady() || !st) return
    stepTaken(host.state(st), new Set(st.flags))
    if (isDialogOpen() || isPaused() || !dest) return // jamais pendant un texte, un menu, un combat ou un script
    const text = host.walk(st, dest.group === 0, { group: dest.group, num: dest.index }, (n) => namesCache.current?.species[n] ?? '...')
    if (!text) return
    void window.api.setStory(st)
    openDialog('………………\n\n' + text)
  }
  const emMapEnter = (group: number, num: number): void => {
    void loadStory().then((st) => {
      const d = rematchEm.current.data
      if (d && sys.current === sysIds('emerald')) mapEntered(d, rematchEm.current.state(st), group, num, new Set(st.flags), () => Math.random() * 100)
    })
  }
  const emWild = (): void => {
    const st = story.current
    const d = rematchEm.current.data
    if (st && d && sys.current === sysIds('emerald')) wildEnded(d, rematchEm.current.state(st), new Set(st.flags), () => Math.random() * 100)
  }
  const openPokenav = async (): Promise<void> => {
    const st = await loadStory()
    if (!emReady()) return
    if (!st.flags.includes(HAS_MATCH_CALL_FLAG)) return openDialog(tr('Tu n’as pas encore de POKéNAV avec le Match Call.', 'You do not have the Match Call yet.'))
    setPokenav({ flags: new Set(st.flags), want: { ...rematchEm.current.state(st).want } })
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key.toLowerCase() !== 'n' || e.repeat || e.ctrlKey || e.altKey || isDialogOpen() || isPaused() || pokenav) return
      if (Object.values(getBindings()).some((b) => b.code === e.keyCode)) return
      if ((document.activeElement as HTMLElement | null)?.tagName === 'INPUT') return
      if (sys.current !== sysIds('emerald')) return
      e.preventDefault()
      void openPokenav()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const askYesNo =(): Promise<boolean> => new Promise((resolve) => setChoice(() => resolve))
  // Question puis OUI / NON : le texte reste affiché pendant le choix, comme la console.
  const askQuestion = async (text: string): Promise<boolean> => {
    await openDialogAuto(text)
    const yes = await askYesNo()
    closeScriptDialog()
    return yes
  }

  // Repousse dissipé : le message bloque la carte ; s'il en reste un dans le sac, on propose de l'utiliser.
  const repelEnded = (again?: { id: string; name: string }): void => {
    openDialog(tr('Les effets du REPOUSSE se sont dissipés.', 'The effects of REPEL have worn off.'), () => {
      if (!again) return
      void askQuestion(tr(`Utiliser un autre ${again.name} ?`, `Use another ${again.name}?`)).then(async (yes) => {
        if (!yes) return
        const res = await window.api.useBagItem(again.id, 0)
        if (res.ok) void window.api.repelStatus().then((s) => setRepel(s.steps > 0 ? s : null))
        refreshHotbar()
        openDialog(res.message)
      })
    })
  }

  // 10 raccourcis d'objets : touches physiques 1 à 0 (QWERTY 1234567890, AZERTY &é"'(-è_çà : mêmes touches)
  const refreshHotbar = (): void => {
    void window.api.getHotbar().then(setHotbar)
  }
  useEffect(() => {
    refreshHotbar()
    void window.api.repelStatus().then((s) => setRepel(s.steps > 0 ? s : null))
  }, [bagOpen, teamOpen, shop, battleOpen, pcOpen])

  // Johto : Corde Sortie ou Pierre Eau devant le mur d'une salle des Ruines d'Alpha
  const ruinsItem = (key: string): boolean => {
    const at = ruinsAt(sinnohMoves(), key)
    if (at === null) return false
    setBagOpen(false)
    setBagKey(undefined)
    void sinnohMoves().play(at)
    return true
  }

  const fireHotbar = (i: number): void => {
    const it = hotbar[i]
    if (!it || it.count < 1 || ruinsItem(it.id)) return
    if (bikeOfKey(it.id)) return toggleBike(it.id)
    if (isVsSeeker(it.id)) return seekVs()
    const rod = rodOfItem(it.num)
    if (rod !== null) return startFishing(rod)
    void window.api.getBag().then(async (bag) => {
      const info = bag.find((b) => b.id === it.id)
      if (info && info.usable && info.field && info.num !== itemFromDs(JOURNAL_ITEM_DS)) { // le Journal s'ouvre dans le Sac
        // objet de terrain : utilisé tout de suite, sans ouvrir le Sac
        const res = await window.api.useBagItem(it.id, 0)
        if (res.teleport) {
          bagWarp(res.teleport)
          return
        }
        if (res.ok) void window.api.repelStatus().then((s) => setRepel(s.steps > 0 ? s : null))
        refreshHotbar()
        openDialog(res.message)
        return
      }
      // objet à donner à un monstre (Potion...) : le Sac s'ouvre sur l'objet, il reste à choisir la cible
      setBagKey(it.id)
      setBagOpen(true)
    })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const m = /^Digit(\d)$/.exec(e.code)
      if (!m || e.repeat || e.ctrlKey || e.altKey || isDialogOpen()) return
      if (scriptScreen || settingsOpen || battleOpen || duelOpen || pcOpen || !!pcItems || teamOpen || bagOpen || bagChoose !== null || dexOpen || badgeFlags !== null || mapHere !== undefined || shop || menu || choice || trainerFight || scriptedWild || nicknameFor || ending) return
      if ((document.activeElement as HTMLElement | null)?.tagName === 'INPUT') return
      e.preventDefault()
      fireHotbar((Number(m[1]) + 9) % 10) // Digit1 -> case 0 ... Digit0 -> case 9
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // OUI / NON au clavier : haut/bas (ou W/S, Z/Q), Entrée / Espace pour valider, Échap = NON
  useEffect(() => {
    if (!choice) return
    setChoiceNo(false)
    const onKey = (e: KeyboardEvent): void => {
      // Mêmes touches que les autres menus (menuNav) : flèches, WASD, ZQSD.
      const d = menuDirection(e.keyCode)
      if (d) {
        e.preventDefault()
        setChoiceNo(yesNoCursor(d) === 1)
      } else if (isConfirmKey(e.keyCode) && !e.repeat) {
        e.preventDefault()
        e.stopPropagation()
        setChoiceNo((n) => {
          const answer = choice
          setChoice(null)
          answer(!n)
          return n
        })
      } else if (isBackKey(e)) {
        e.preventDefault()
        e.stopPropagation()
        const answer = choice
        setChoice(null)
        answer(false)
      }
    }
    window.addEventListener("keydown", onKey, true)
    return () => window.removeEventListener("keydown", onKey, true)
  }, [choice])

  useEffect(() => {
    setControlsPaused((sceneOk && !warm3d) || scriptScreen || quitAsk || (!!hofPopup && !ending) || !!quitFor || inviteOpen || roomPaused || spectating || settingsOpen || battleOpen || ending !== null || trainerFight !== null || scriptedWild !== null || nicknameFor !== null || catchRecap !== null || hatching !== null || pcOpen || !!pcItems || teamOpen || teamPick !== null || bagOpen || bagChoose !== null || dexOpen || badgeFlags !== null || mapHere !== undefined || shop !== null || menu !== null || choice !== null || tradeOpen || duelOpen)
  }, [catchRecap, scriptScreen, quitAsk, quitFor, hofPopup, inviteOpen, roomPaused, spectating, settingsOpen, battleOpen, pcOpen, pcItems, teamOpen, bagOpen, bagChoose, dexOpen, badgeFlags, mapHere, shop, menu, choice, trainerFight, scriptedWild, nicknameFor, hatching, teamPick, ending, tradeOpen, duelOpen, sceneOk, warm3d])

  // PvP automatique : murs entre deux joueurs vérifiés sur la carte affichée
  useEffect(() => {
    setSightCheck((ax, ay, bx, by) => sceneRef.current?.clearSight(ax, ay, bx, by) ?? false)
  }, [])

  // Mode spectateur : invisible pour les autres, la caméra suit un joueur encore en jeu (on change de carte avec lui).
  const watchable = Object.entries(coopRt.table).filter(([, v]) => !v.state.spectator).map(([n]) => n)
  useEffect(() => {
    coopRef.current.spectate(spectating)
  }, [spectating])
  useEffect(() => {
    if (!spectating) return
    if (!watch || !watchable.includes(watch)) {
      setWatch(watchable[0] ?? null)
      return
    }
    const f = coopRt.table[watch]?.state
    if (f && dest && (f.group !== dest.group || f.map !== dest.index)) setDest({ group: f.group, index: f.map, spawn: { x: f.x, y: f.y } })
  }, [spectating, watch, coopRt.table, dest])
  useEffect(() => {
    sceneRef.current?.setSpectate(spectating ? watch : null)
  }, [spectating, watch, sceneOk, dest, coopRt.table])
  // pas de « false » entre deux menus (ça oubliait les touches et rendait le clavier au jeu en plein menu) : seulement en quittant la partie
  useEffect(() => () => setControlsPaused(false), [])

  // Sons des menus, comme la ROM (menu Start 0x806F2A4 et menus de choix) : bip 5 pour chaque mouvement du curseur, valider et retour ;
  // ouvrir un écran = bip 5 (choix dans le menu Start), ouvrir les réglages (Échap, à la place du menu Start) = son 6.
  const screenOpen = teamOpen || teamPick !== null || bagOpen || bagChoose !== null || dexOpen || mapHere !== undefined || shop !== null || pcOpen
  const prevScreen = useRef(false)
  useEffect(() => {
    if (screenOpen && !prevScreen.current && !pcOpen) audio.se('select')
    prevScreen.current = screenOpen
  }, [screenOpen, pcOpen])
  const prevSettings = useRef(false)
  useEffect(() => {
    if (settingsOpen && !prevSettings.current) audio.se('winOpen')
    prevSettings.current = settingsOpen
  }, [settingsOpen])
  useEffect(() => {
    const picking = menu !== null || choice !== null
    if (!picking && !screenOpen) return
    if (battleOpen || nicknameFor || settingsOpen) return
    const onKey = (e: KeyboardEvent): void => {
      if (!picking && isDialogOpen()) return // texte d'un écran : la boîte de dialogue joue son propre bip
      if (e.repeat && !menuDirection(e.keyCode)) return
      if (menuDirection(e.keyCode) || isConfirmKey(e.keyCode) || isBackKey(e)) audio.se('select')
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [menu, choice, screenOpen, battleOpen, nicknameFor, settingsOpen])

  useEffect(() => {
    if (scriptScreen || settingsOpen || battleOpen || pcOpen || !!pcItems || teamOpen || bagOpen || dexOpen || badgeFlags || mapHere !== undefined || shop) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setSettingsOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [scriptScreen, settingsOpen, battleOpen, pcOpen, pcItems, teamOpen, bagOpen, dexOpen, badgeFlags, mapHere, shop])
  useEffect(() => {
    void window.api.getSaveStatus().then((st) => {
      setNameVars({ PLAYER: st.trainerName })
      if (isDsRegion(st.region) && st.rivalName) setNameVars({ RIVAL: st.rivalName })
    })
  }, [])
  // bouton de sauvegarde : vert tant que rien n'a changé depuis la dernière sauvegarde (pas, objet, combat...)
  useEffect(() => {
    const id = window.setInterval(() => {
      void window.api.getSaveStatus().then((st) => setSaved((s) => (s === 'busy' ? s : isUpToDate(st) ? 'ok' : 'idle')))
    }, 500)
    return () => window.clearInterval(id)
  }, [])
  // le temps de jeu ne compte que pendant que la partie est affichée
  useEffect(() => {
    window.api.setPlaying(true)
    return () => {
      window.api.setPlaying(false)
      // retour au launcher : musique et effets coupés (une chanson encore en préparation ne démarrera pas)
      audio.stopSong(300)
      audio.stopSe()
      audio.setMapMusicOverride(null)
      audio.setSavedMusic(null)
      audio.setSurfProbe(null)
    }
  }, [])

  // Départ : là où la dernière sauvegarde manuelle a été faite, sinon Bourg Palette.
  useEffect(() => {
    let alive = true
    void (async () => {
      const st = await window.api.getSaveStatus()
      if (!alive) return
      setMapRegion(st.region)
      // habillage du combat (et préparation du premier combat) lu pendant le chargement de la partie ; Ball de Platine / HeartGold
      void window.api.getBattleUi().catch(() => null)
      if (st.region === 'sinnoh' || st.region === 'johto') void window.api.getPlatineBall(4).catch(() => null)
      audio.setSurfProbe(isSurfing) // musique du Surf (DS) ; musique retenue oubliée à l'eau (GBA)
      sys.current = sysIds(st.region)
      setBikeMusic(sys.current.bike.song, sys.current.bike.quiet)
      setBikeGirl(st.girl === true)
      setHeroPronoun(st.pronoun)
      if (isDsRegion(st.region) && !st.location) {
        setError(st.region === 'unys' ? tr('Unys : il faut la ROM Blanc 2 (bouton ROM du lanceur).', 'Unova: you need the White 2 ROM (ROM button in the launcher).') : st.region === 'johto' ? tr('Johto : il faut la ROM HeartGold (bouton ROM du lanceur).', 'Johto: you need the HeartGold ROM (ROM button in the launcher).') : tr('Sinnoh : il faut la ROM Platine (bouton ROM du lanceur).', 'Sinnoh: you need the Platinum ROM (ROM button in the launcher).'))
        return
      }
      if (!st.introDone || isDsRegion(st.region)) {
        // nouvelle partie : le discours d'ouverture du Prof. d'abord (s'il a pu être lu dans la ROM).
        // Sinnoh, Johto : la partie est déjà placée, le programme principal dit si le discours reste à faire.
        const data = await window.api.getOakIntro()
        if (!alive) return
        if (data) {
          setIntro(data)
          return
        }
      }
      const l = st.location
      setDest(l ? { group: l.group, index: l.index, spawn: { x: l.x, y: l.y } } : firstDest())
    })()
    return () => {
      alive = false
    }
  }, [])

  // Les amis présents sur cette carte s'affichent (et bougent) dès que le réseau annonce du nouveau.
  useEffect(() => {
    if (dest) sceneRef.current?.setGhosts(onMapAround(coopRt.table, dest.group, dest.index, sceneRef.current?.neighborOrigins() ?? []).filter(([, s]) => (s.base ?? '') === baseOwnerHere()))
  }, [coopRt.table, dest, sceneOk])

  // Sinnoh, équipe vide : choix du premier monstre à l'arrivée (impossible à annuler).
  const starterAsked = useRef(false)
  useEffect(() => {
    if (!sceneOk || !dest || spectating || (getMapRegion() as string) !== 'sinnoh' || starterAsked.current) return
    starterAsked.current = true
    void window.api.sinnohStarter().then((options) => {
      if (!options) return void (starterAsked.current = false)
      const ask = (): void =>
        openDialog(tr('Choisis ton premier {#Mon}.', 'Choose your first {#Mon}.'), () =>
          setMenu({
            options,
            cancelable: false,
            resolve: (i) =>
              void window.api.sinnohStarter(i).then((left) => {
                if (left) return ask()
                starterAsked.current = false
                void refreshFollower()
              })
          })
        )
      ask()
    })
  }, [sceneOk, dest, spectating])

  // L'onglet Sauvegarde demande « où est le joueur ? » au moment de sauvegarder.
  useEffect(() => {
    setLocationProvider(() => {
      const t = sceneRef.current?.getTile()
      return dest && t ? { group: dest.group, index: dest.index, x: t.x, y: t.y } : null
    })
    return () => setLocationProvider(null)
  }, [dest])

  useEffect(() => {
    if (!dest) return
    fluteRate.current = 1
    void window.api.visitMap(dest.group, dest.index)
    // musique de la carte (numéro lu dans l'en-tête de la carte de la ROM) ; ne se relance pas si c'est la même chanson
    void audio.enterMap(dest.group, dest.index)
    stageOps.current = []
    sceneRef.current = null // l'ancienne scène va être remplacée : les scripts de chargement ne doivent plus la toucher
    const here: Dest = dest
    // nouvelle carte (pas la reprise d'une partie) : la musique retenue est oubliée, avant les scripts de la carte
    const newMap = curMap.current !== null && (curMap.current.group !== here.group || curMap.current.index !== here.index)
    if (newMap) audio.setSavedMusic(null)
    const entered = curMap.current !== null // tout sauf la reprise d'une partie (un retour sur la même carte compte)
    if (curMap.current?.group !== here.group || curMap.current?.index !== here.index) {
      fromMap.current = curMap.current
      curMap.current = { group: here.group, index: here.index }
    }
    vs.current.reset() // MapResetTrainerRematches
    emMapEnter(here.group, here.index) // Émeraude : TryUpdateRandomTrainerRematches
    let cancelled = false
    const t0 = performance.now()
    setError(null)

    async function start(): Promise<void> {
      try {
        const res = await getMapCached(here.group, here.index)
        if (cancelled) return
        if (res.status === 'error') {
          setError(res.message)
          return
        }
        // Vélo : interdit sur cette carte (intérieur...) = on repart à pied, comme la ROM ; musique vélo selon le lieu
        setBikeMap(here.group, here.index, res.map.mapsec)
        const placeLabel = placeName(here.group, here.index)
        // noms pas encore chargés : on réessaiera à la prochaine carte
        if (res.map.mapsec !== undefined && res.map.mapsec !== lastMapsec.current && placeLabel !== tr('lieu inconnu', 'unknown place')) {
          const resumed = lastMapsec.current === null
          lastMapsec.current = res.map.mapsec ?? null
          void unysStadium(3, 0, '') // Unys : le grand écran du stade s'éteint en changeant de carte
          if (unysPlaceShown(res.map.unysPlace, resumed)) setArrival((a) => ({ name: placeLabel, key: (a?.key ?? 0) + 1, unys: res.map.unysPlace })) // Unys : selon la zone
        }
        if (!keepRidingOnMap(isCycling(), res.map.bikeOk)) setCycling(false)
        // Images décodées en parallèle et gardées en cache : la voisine qu'on vient de traverser est déjà prête
        const m = res.map
        let gustDue: number | null = null
        windShown.current = 0
        /** Unys : le temps des ventilateurs passe à chaque image ; vrai quand une rafale est prête. */
        const windTick = (): boolean => {
          const at = sceneRef.current?.getTile()
          if (!res.map.unysWind || !at) return false
          gustDue ??= unysGust(res.map.unysWind, at.x, at.y, Date.now(), true)
          const stage = gustDue !== null ? 2 : unysWindStage(res.map.unysWind)
          if (stage !== windShown.current) void unysScriptMech(['wind', String((windShown.current = stage))])
          return gustDue !== null
        }
        const mt = m.scriptIr?.meta
        const spriteList = Object.entries(m.sprites ?? {})
        const [image, topImage, animImg, doorImg, metaImg, spriteImgs, neighbors, , borderImage] = await Promise.all([
          decodeCached(m.pngBase64),
          m.topPngBase64 ? decodeCached(m.topPngBase64) : null,
          m.anim ? decodeCached(m.anim.pngBase64) : null,
          m.doors ? decodeCached(m.doors.pngBase64).catch(() => null) : null, // image de porte illisible : pas d'animation
          mt?.pngBase64 ? decodeCached(mt.pngBase64) : null,
          Promise.all(spriteList.map(([, s]) => decodeCached(s.pngBase64))),
          loadNeighbors(m),
          prepareSkin(getPlayRegion()), // mon personnage et ceux des amis
          m.borderPngBase64 ? decodeCached(m.borderPngBase64).catch(() => null) : null // bordure illisible : fond noir
        ])
        const animData = m.anim && animImg ? { image: animImg, cells: m.anim.cells, phases: m.anim.phases, cols: m.anim.cols, slot: m.anim.slot, tickMs: m.anim.tickMs } : null
        const scenery = m.scenery ? await loadScenery(m, neighbors) : undefined
        const doorData = m.doors && doorImg ? { info: m.doors, image: doorImg } : null
        const rotPay = await loadRotGate(here.group, here.index) // portes tournantes (Émeraude) ; null hors de leurs cartes
        const rotPuzzle = rotGateOf(rotPay, here.group, here.index)
        const metaData = mt && metaImg ? { image: metaImg, ids: mt.ids, coll: mt.coll, beh: mt.beh } : null
        const sprites: Record<number, SpriteImage> = {}
        spriteList.forEach(([key, s], i) => {
          sprites[Number(key)] = { image: spriteImgs[i], width: s.width, height: s.height, frames: s.frames, still: s.still, drop: s.drop, flat: s.flat }
        })
        berryField.current = await loadBerryField(m.objects ?? [], m.scriptIr?.scripts)
        if (berryField.current) Object.assign(sprites, berryField.current.sprites)
        if (cancelled || !host.current) return
        // Un seul jeu Phaser pour toute la partie : changer de carte remplace la scène, sans recréer le canvas ni le contexte WebGL.
        let game = gameRef.current
        if (!game) {
          game = new Phaser.Game({
            type: Phaser.AUTO,
            parent: host.current,
            width: 240,
            height: 160,
            pixelArt: true,
            backgroundColor: '#000000',
            // NONE dès le départ : Phaser fige au démarrage le format du mode choisi (FIT gardait le 3:2 et écrasait l'image) ;
            // la taille réelle est réglée par bindGameScale (pixels de l'écran ou de la fenêtre)
            scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.CENTER_BOTH },
            scene: [],
            // garde la dernière image dessinée : la transition de combat la reprend pour la déformer
            render: { preserveDrawingBuffer: true, ...(unys3dWanted() ? { transparent: true } : null) }, // transparent : Unys en 3D, dessinée derrière
            audio: { noAudio: true } // le son passe par notre lecteur (audio/index.ts) : pas de second contexte audio par carte
          })
          gameRef.current = game
          setMapCanvas(game.canvas)
          const unbindScale = bindGameScale(game, host.current)
          const unbindFps = bindFps(game)
          unbindScaleRef.current = () => {
            unbindScale()
            unbindFps()
          }
        }
        if (inUnys()) res.map = unysWithPartner(res.map, sinnohZone(here.group, here.index), (await loadStory()).vars) // Unys : celui qui nous suit
        curObjects.current = res.map.objects ?? []
        mapObjects.current = res.map.objects ?? []
        res0.current = res.map
        const ir = res.map.scriptIr
        // Sinnoh : copie, un script peut déplacer un panneau sans toucher la carte en cache
        const events = getMapRegion() === 'sinnoh' ? { ...res.map.events } : res.map.events
        signEvents.current = events
        const firedFrames = new Set<number>()
        let replaced = false // Sinnoh : carte en cours de remplacement (héros choisi), plus aucune scène ici
        // Scripts de carte au chargement et à l'arrivée (sans texte : ils posent surtout des drapeaux).
        await loadWeatherData()
        enterMapWeather(res.map.weather ?? 0, res.map.dsAmbience) // météo de l'en-tête, avant les scripts (comme le jeu)
        const area = inUnys() ? unysEnterArea((await loadStory()).vars, res.map.unysRuins, !!res.map.dark) : null
        if (area?.changed) await window.api.setStory(await loadStory())
        enterMapFlash(!!res.map.dark, res.map.darkRadii, area?.lit) // obscurité de la grotte, avant les scripts (setflashlevel peut la changer)
        // jeux DS : PNJ bougés par un script, rejoués à la reprise seulement (avant l'effacement des variables locales)
        const spots = getMapRegion() === 'sinnoh' && !inUnys() ? arriveNpcSpots(await loadStory(), here, { resumed: !entered, platinum: getPlayRegion() === 'sinnoh', player: here.spawn }) : null
        if (spots?.forgot) await window.api.setStory(await loadStory())
        clearTempFieldData(await loadStory())
        if (entered && denArrive((await loadStory()).vars)) await window.api.setStory(await loadStory()) // Ébènelle : plateformes à leur place
        dsRoadArrive(await loadStory(), newMap) // piste cyclable de Platine : finie en changeant de carte
        if (newMap) delete (await loadStory()).savedMusic
        if (inUnys()) unysDaily(await loadStory()) // Unys : drapeaux du jour
        setFossil(null)
        setFloorWindow(null)
        setPowderWindow(null)
        leagueLight.current?.stop() // nouvelle carte : la boucle de lumières de l'ancienne s'arrête
        leagueLight.current = null
        // Îles Écume (Rouge Feu) : chute dans l'eau -> VAR_TEMP_1 = 1, le script de la carte fait suivre le courant
        if (takeHoleArrival() && sys.current !== sysIds('emerald') && here.spawn && res.map.collision?.[here.spawn.y * res.map.width + here.spawn.x] === 2 && story.current) story.current.vars[0x4001] = 1
        // monstre errant : il change de carte avec le joueur (Kanto distingue porte / vol et bord de carte)
        void roamerMoved(here.group, here.index, sys.current !== sysIds('emerald') && !isSeamlessPending())
        gridRef.current = res.map.blocks ? { width: res.map.width, height: res.map.height, blocks: res.map.blocks.slice() } : null
        resetCyclingChallenge() // ResetCyclingRoadChallengeData : à chaque carte
        setPyramidLight(null) // Pyramide : l'étage et le sommet la reposent dans leurs scripts
        if (ir) {
          holeWarp.current = null
          diveWarpRef.current = null
          stepCb.current = 0
          arrivalTile.current = here.spawn ? { x: here.spawn.x, y: here.spawn.y } : null
          for (const ptr of [events.scripts.load, events.scripts.transition, events.scripts.resume]) {
            if (ptr) await play(ir, ptr - ROM_BASE, true)
          }
          if (here.spawn) {
            const warp = warpScript(events, (await loadStory()).vars)
            if (warp !== null) await play(ir, warp - ROM_BASE, true)
          }
        }
        arrivalTile.current = null
        if (spots) stageOps.current.push(...spots.ops) // après les scripts d'arrivée, avant la scène
        // musique retenue (par la partie ou par les scripts de la carte) : elle remplace celle de la carte
        const kept = (await loadStory()).savedMusic
        if (kept !== undefined) {
          audio.setSavedMusic(kept)
          void audio.enterMap(here.group, here.index)
        }
        // arène d'Algatia : statues gardées entre téléporteurs et après un rechargement, remises au départ quand on sort
        const rotStory = await loadStory()
        const rotOps = rotSpotOps(rotStory.rotSpots, here.group, here.index, ir?.rotArrows)
        if (rotOps.length) stageOps.current.push(...rotOps)
        else delete rotStory.rotSpots
        // portes tournantes : gardées dans la partie (une partie rechargée les retrouve), remises au départ quand on sort
        const gateTurns = rotPay && rotPuzzle ? arrivalOrientations(rotPay.data, rotPuzzle, rotStory.rotGates, here.spawn, { width: res.map.width, height: res.map.height, collision: res.map.collision, entries: res.map.warps }) : null
        if (gateTurns) rotStory.rotGates = { group: here.group, map: here.index, orient: [...gateTurns] }
        else delete rotStory.rotGates
        // Tour des Dresseurs : défi quitté abandonné, mise en page des étages Double et K.O.
        if (getMapRegion() === 'kanto') await towerApplyFloor(destRef.current ? { group: destRef.current.group, index: destRef.current.index } : null, (c) => putMetatile(true, c.x, c.y, c.id, c.coll !== 0, c.attr, c.coll))
        if (sys.current === sysIds('emerald')) {
          const hillNow = (await window.api.hillCall('enter', destRef.current ? { group: destRef.current.group, index: destRef.current.index } : null)) as { running: boolean } // défi quitté sans la sortie : abandonné
          hillMap.current = await hillApplyFloor(destRef.current ? { group: destRef.current.group, index: destRef.current.index } : null, (x, y, id, imp) => putMetatile(true, x, y, id, imp)) // plan de l'étage
          setHillClock(hillNow.running)
          setDecorSpriteSpots([]) // poupées et coussins : seulement ceux de la base où l'on entre (sbDrawAll)
          const friends = friendBases()
          void announceBase() // équipe changée depuis le dernier envoi
          await sbOnMapEnter(res.map.width, res.map.wildAttr, sbDeps(true), Object.values(friends))
          const inBase = isBaseMap(here.group, here.index)
          const owner = inBase ? baseOwner(loadDynamic(), await sbBase(), friends) : null
          setBaseOwnerHere(isPyramidFloor(here.group, here.index) ? '' : owner) // Pyramide : l'étage est le mien, les amis n'y apparaissent pas
          if (inBase) await sbDrawAll(sbPcDeps(true), owner === '' ? undefined : owner ? (friends[owner]?.deco ?? []) : [])
          else if (roomHoldsDolls(res.map.wildAttr)) await sbRoomDraw({ group: here.group, index: here.index }) // chambre : poupées et coussins posés
        } // entrée de la base ouverte, sortie des bases toujours connue
        showSavedWeather() // météo choisie par les scripts d'arrivée (setweather sans doweather compris)
        // lus avant l'échange des scènes : entre l'ancienne et la nouvelle carte, plus aucune attente
        const startFlags = (await loadStory()).flags
        const truck = res.map.truck
        const playTruck = !!truck && !((await loadStory()).vars[truck.introVar] ?? 0) // camion : scène à la 1re arrivée
        const startObjects = await resolveObjects(res.map.objects)
        if (cancelled || !host.current) return
        if (inUnys()) await prepareUnysField(game, here.group, here.index, res.map, here.spawn)
        // Passage d'un bord : la carte s'est préparée pendant le pas ; on attend que le joueur ait posé le pied sur la voisine.
        await waitBorderStep()
        if (cancelled || !host.current) return
        sceneRef.current = null
        // L'ancienne carte reste affichée (et animée) jusqu'ici ; on l'échange contre la nouvelle dans la même image.
        if (!(await dropMapScene(game))) return
        if (cancelled) return
        game.scene.add('map', MapScene, true, {
          image,
          topImage,
          borderImage,
          width: res.map.width,
          height: res.map.height,
          collision: res.map.collision.slice(), // copie : setmetatile (portes, barrières) ne doit pas rester dans la carte en cache
          anim: animData,
          doors: doorData,
          gates: rotPay && rotPuzzle && gateTurns ? {
            pay: rotPay, puzzle: rotPuzzle, orient: gateTurns,
            onTurn: (orient) => {
              if (!story.current) return
              story.current.rotGates = { group: here.group, map: here.index, orient }
              void window.api.setStory(story.current)
            }
          } : null,
          meta: metaData,
          blocks: res.map.blocks,
          neighbors,
          owned: res.map.owned,
          lift: res.map.lift,
          liftOver: res.map.liftOver,
          reflect: res.map.reflect,
          scenery,
          daylight: res.map.daylight,
          sinnohAnim: res.map.sinnohAnim,
          sharp: getMapRegion() === 'sinnoh' && !res.map.dsUnder ? { group: here.group, index: here.index } : undefined,
          dsUnder: res.map.dsUnder,
          johtoDecor: res.map.johtoDecor,
          johtoState: () => story.current,
          view: res.map.view,
          pcs: res.map.pcs,
          pcFx: await pcEffect(),
          onGreet: (name: string) => void greetFriend(name),
          onWall: (x: number, y: number) => void underWall(here.group, here.index, x, y),
          onPc: () => {
            // « X allume le PC. » (texte de la ROM) puis le menu ; l'écran s'éteint à la fermeture
            void window.api.getNurse().then((t) => {
              if (t?.pcBoot) openDialog(t.pcBoot, () => setPcOpen(true))
              else setPcOpen(true)
            })
          },
          flags: startFlags,
          stageOps: stageOps.current,
          truck,
          playTruck,
          canSpot: async (o: ObjectEvent): Promise<boolean> => {
            if (hillMap.current && o.trainer) return hillCanSpot(destRef.current, o.localId)
            if (res.map.pyramid) return pyramidCanSpot(o.localId)
            const first = res.map.scriptIr?.scripts[String(o.script - ROM_BASE)]?.[0]
            // Arbre Creux d'Unys : les dresseurs battus sont gardés dans les variables
            if (first?.[0] === 'u_treespot') return !beatenBit((await loadStory()).vars, Number(first[1]), Number(first[2]))
            if (!first || first[0] !== 'trainerbattle') return false
            // dresseur double (types 4, 6, 7, 8) : il ne vous repère pas sans 2 monstres en forme (comme la ROM)
            if ([4, 6, 7, 8].includes(Number(first[1])) && !(await hasTwoFighters())) return false
            const flags = (await loadStory()).flags
            return !flags.includes(0x500 + first[2])
          },
          // Émeraude, Platine, HeartGold : deux dresseurs simples non battus qui voient le joueur ensemble (2 monstres en forme) = un combat double
          canPair: async (a: ObjectEvent, b: ObjectEvent): Promise<boolean> => {
            if (hillMap.current && b.trainer) return hillCanPair(destRef.current, a.localId, b.localId, hillDeps(false))
            if (res.map.pyramid) return false
            // Platine et HeartGold : même règle ; quelqu'un qui accompagne le joueur compte pour le deuxième monstre
            const ds = getMapRegion() === 'sinnoh' && !inUnys()
            if (!ds && sys.current !== sysIds('emerald')) return false
            const { flags } = await loadStory()
            const spot = (o: ObjectEvent): Spotter | null => {
              const i = res.map.scriptIr?.scripts[String(o.script - ROM_BASE)]?.[0]
              return i && i[0] === 'trainerbattle' ? { localId: o.localId, type: Number(i[1]), trainerId: Number(i[2]), beaten: flags.includes(0x500 + Number(i[2])) } : null
            }
            const sa = spot(a)
            const sb = spot(b)
            const two = (ds && flags.includes(SINNOH_PARTNER)) || (await hasTwoFighters())
            return !!sa && !!sb && pickOpponents([sa, sb], two ? 2 : 1).length === 2
          },
          onTalk: async (o: ObjectEvent, facePlayer: () => void, pair?: ObjectEvent): Promise<boolean> => {
            const ir = res.map.scriptIr
            const entry = o.script - ROM_BASE
            if (!ir || !ir.scripts[String(entry)]) {
              // Sinnoh : personnage sans script traduit, il se tourne et se tait (pas de texte de secours)
              if (getMapRegion() !== 'sinnoh') return false
              facePlayer()
              unysTurnBack(sceneRef.current, o)
              return true
            }
            const second = pair ? ir?.scripts[String(pair.script - ROM_BASE)]?.[0] : undefined
            pairArgs.current = second && second[0] === 'trainerbattle' ? (second.slice(1) as number[]) : null
            // le script a tourné : même sans texte (combat d'un légendaire, PNJ muet du Club Link), pas de texte de secours
            try {
              await play(ir, entry, false, facePlayer, o.localId)
            } finally {
              pairArgs.current = null
            }
            unysTurnBack(sceneRef.current, o)
            return true
          },
          onSign: async (x: number, y: number, facing: Direction): Promise<boolean> => {
            // Tour des Dresseurs : écran du chronomètre
            if (getMapRegion() === 'kanto' && (await towerSign(res.map.wildAttr?.[y * res.map.width + x], towerDeps(false).say))) return true
            if (sys.current === sysIds('emerald') && res.map.warps.some((w) => w.x === x && w.y === y && isClosedFacility(w))) {
              openDialog(tr('Ce bâtiment de la Zone de Combat n’est pas encore ouvert.', 'This Battle Frontier facility is not open yet.'))
              return true
            }
            const spotEv = sys.current === sysIds('emerald') ? events.bgs.find((b) => b.kind === 8 && b.x === x && b.y === y) : undefined
            if (spotEv?.secretBase && facing === 'up') {
              // emplacement de base secrète : base du joueur = on entre ; sinon le script de la ROM pose la question
              sbBegin(x, y, spotEv.secretBase)
              const st = await loadStory()
              st.vars[0x8004] = spotEv.secretBase
              if (((await sbBase())?.id ?? 0) === spotEv.secretBase) return sbEnterOwned(st.vars, sbDeps(false))
              const at = destRef.current
              const fr = at && friendBaseAt(friendBases(), at.group, at.index, spotEv.secretBase)
              if (fr) {
                await sbUi().say(tr(`C’est la base secrète de ${fr.name}. Entrer ?`, `This is ${fr.name}’s secret base. Go in?`))
                if (await askYesNo()) await sbEnterFriend(fr.base, st.vars, sbDeps(false))
                return true
              }
            }
            const hereMap = destRef.current
            if (sys.current === sysIds('emerald') && hereMap && isBaseMap(hereMap.group, hereMap.index)) {
              // base secrète : ordinateur, pose et retrait de décorations
              const beh = (res.map.wildAttr?.[y * res.map.width + x] ?? 0) & 0x1ff
              const owner = baseOwner(loadDynamic(), await sbBase(), friendBases())
              // décorations qui réagissent à A (chez soi comme chez un ami) : ornement de sable, télévisions et trophées
              const tile = sceneRef.current?.tileNow(x, y)
              if (tile?.beh === MB_SAND_ORNAMENT) {
                await sceneRef.current?.sandOrnament(x, y)
                return true
              }
              if (tile?.beh === MB_TV_SHIELD) {
                const k = showKind(tile.block)
                const text = k ? await showText(k) : null
                if (text) openDialog(text)
                return true
              }
              if (owner !== '') {
                // chez un ami : on regarde, on ne touche à rien
                if (beh !== MB_SB_PC) return false
                openDialog(owner ? tr(`C’est l’ordinateur de ${owner}.`, `This is ${owner}’s computer.`) : tr('Le propriétaire de cette base n’est pas là.', 'The owner of this base is away.'))
                return true
              }
              if (beh === MB_SB_PC) {
                await sbPcMenu(sbPcDeps(false), sbUi())
                void announceBase()
                return true
              }
              if (await sbDecoClick(x, y, sbPcDeps(false), sbUi())) {
                void announceBase()
                return true
              }
            }
            if (sys.current === sysIds('emerald') && hereMap && !isBaseMap(hereMap.group, hereMap.index) && roomHoldsDolls(res.map.wildAttr) && (await sbDecoClick(x, y, sbPcDeps(false), sbUi(), { group: hereMap.group, index: hereMap.index }))) return true // chambre : poser ou retirer une poupée
            const ptr = signScriptAt(events, x, y, facing)
            const dive = ptr === null ? unysDiveAt(res.map.unysRuins, sceneRef.current!.getTile()) : null // Unys : debout sur une fosse
            if (dive && ir) {
              audio.se('select')
              await play(ir, dive.script - ROM_BASE)
              return true
            }
            if (ptr === null && (await johtoBlocsSign(sceneRef.current, x, y, facing, isSurfing(), { say: (t) => new Promise<void>((done) => openDialog(t, done)), ask: askQuestion, choose: (options) => new Promise<number>((resolve) => setMenu({ options, cancelable: true, resolve })) }))) return true // Johto : Blocs du Parc Safari
            if (ptr === null && res.map.feeders?.some((f) => f.x === x && f.y === y)) {
              // mangeoire à blocs (comportement de case, pas un panneau) : script de la ROM, extrait avec les données du Parc
              const sd = (await window.api.safariGet()).data
              if (!sd?.em?.feeder) return false
              audio.se('select')
              await play(sd.ir, sd.em.feeder)
              return true
            }
            if (ptr === null || !ir) return false
            audio.se('select') // lire un panneau : même bip que parler (seulement s'il y a un script)
            await play(ir, ptr - ROM_BASE)
            return true
          },
          onStep:async (x: number, y: number): Promise<boolean> => {
            const state = await loadStory()
            // traversee du S.S. Maree (CountSSTidalStep) : un pas de plus ; au nombre du jeu, le script de fin joue (carte du couloir)
            if (cruiseOn(state)) {
              state.vars[CRUISE_STEPS_VAR] = (state.vars[CRUISE_STEPS_VAR] ?? 0) + 1
              if (state.vars[CRUISE_STEPS_VAR] >= CRUISE_MAX_STEPS && ir && events.scripts.cruiseEnd) {
                await play(ir, events.scripts.cruiseEnd - ROM_BASE)
                return true
              }
            }
            // Grotte de l'Île (Regice) : un pas de plus du tour ; le tour fini, de retour devant le mur, il s'ouvre
            const open = destRef.current && regiceWatchOn(destRef.current, state.flags) ? regiceStepOpens(destRef.current, x, y, state) : null
            if (open) {
              await openRegiWall(open)
              return true
            }
            const ptr = coordScriptAt(events, x, y, state.vars) ?? unysGust(res.map.unysWind, x, y) // Unys : vent de la 6e arène
              ?? unysRuinStep(res.map.unysRuins, state.vars) // Unys : pas comptés dans les Ruines des Abysses
            if (res.map.unysRuins?.steps) await window.api.setStory(state) // le compte des pas est dans la partie
            if (ptr === null || !ir) return false
            await play(ir, ptr - ROM_BASE)
            return true
          },
          // ROM 0x806DE94 : tout événement de case à cet endroit, quelle que soit sa variable
          boulderSwitch: (x: number, y: number) => {
            const c = events.coords.find((e) => e.x === x && e.y === y)
            if (c && ir) void play(ir, c.script - ROM_BASE)
          },
          onPush: inUnys()
            ? (x, y, dir) => {
                const ptr = story.current && ir ? unysPushScript(events, x, y, dir, story.current.vars) : null
                return ptr === null || !ir ? null : async () => (await play(ir, ptr - ROM_BASE), true)
              }
            : undefined,
          hasStepScript: (x: number, y: number) => !story.current || !!res.map.unysWind || !!res.map.unysRuins?.steps || cruiseOn(story.current) || (!!destRef.current && regiceWatchOn(destRef.current, story.current.flags)) || coordScriptAt(events, x, y, story.current.vars) !== null,
          stepWeather: (x: number, y: number) => {
            const t = coordWeatherAt(events, x, y)
            if (t !== null) coordWeather(t)
          },
          stepBehavior: (b: number, x: number, y: number) => {
            // sol fendu (Émeraude) : trou, ou sol fendu pris moins vite que le vélo Course lancé -> variable à 0, la table
            // « à chaque image » lance la chute (CrackedFloorPerStepCallback : GetPlayerSpeed() != PLAYER_SPEED_FASTEST)
            const cf = sys.current.crackedFloor
            const g = gridRef.current
            const k = y * (g?.width ?? 0) + x
            const crack = res.map.stepFx?.crack
            const hole = !!crack && !!g && b === EM_CRACKED_FLOOR && (g.blocks[k] === crack.hole || g.blocks[k] === crack.otherHole) // trou laissé par un passage
            if (cf && stepCb.current === cf.callback && story.current && (b === FALL_WARP || hole || (b === EM_CRACKED_FLOOR && !atMachTopSpeed()))) story.current.vars[cf.var] = 0
            // glace de l'arène d'Atalanopolis : fine -> fendue (compteur +1), fendue -> cassée (compteur 0 = chute par le script de la carte)
            const ice = story.current ? iceStep(res.map.stepFx, stepCb.current, b, story.current.vars, x, y) : null
            if (ice && story.current) {
              if (ice.mark) markIceVisited(story.current.vars, x, y)
              if (ice.flag && !story.current.flags.includes(ice.flag)) story.current.flags.push(ice.flag)
              window.setTimeout(() => putMetatile(false, x, y, ice.block, false), (ICE_DELAY_FRAMES * 1000) / 60)
              return
            }
            // fonctions « à chaque pas » (blocs de la ROM) : le sol fendu devient un trou, l'herbe cendrée redevient herbe
            const ch = g ? stepChange(res.map.stepFx, stepCb.current, b, g.blocks[k]) : null
            if (!ch) return
            window.setTimeout(() => putMetatile(false, x, y, ch.block, false), (ch.frames * 1000) / 60)
            const ash = res.map.stepFx?.ash
            if (ch.ash && ash) void collectAsh(ash, { storyOp: window.api.storyOp, loadStory, setStory: window.api.setStory })
          },
          hasFrameScript: () => !replaced && ((!!res.map.unysWind && windTick()) || !story.current || story.current.flags.includes(SINNOH_ASK_GENDER) || frameScript(events, story.current.vars, firedFrames) !== null),
          onFrame: async (): Promise<boolean> => {
            if (replaced) return false
            if (gustDue !== null && ir) { // Unys : le vent emporte aussi un joueur arrêté
              const due = gustDue
              gustDue = null
              await play(ir, due - ROM_BASE)
              return true
            }
            const state = await loadStory()
            // Sinnoh, nouvelle partie : garçon ou fille, avant la première scène ; la carte est refaite avec ce héros
            if (state.flags.includes(SINNOH_ASK_GENDER)) {
              await askSinnohGender(state)
              replaced = true
              return true
            }
            const ptr = frameScript(events, state.vars, firedFrames)
            if (ptr === null || !ir) return false
            firedFrames.add(ptr) // un script de carte ne se relance pas deux fois par visite
            await play(ir, ptr - ROM_BASE, false, undefined, undefined, true)
            if (inUnys() && frameScript(events, (await loadStory()).vars, new Set()) !== ptr) firedFrames.delete(ptr) // le jeu le relance si sa variable y revient
            return true
          },
          onNurse: sys.current === sysIds('emerald') ? undefined : () => { // Émeraude : le script de l'infirmière
            void window.api.getNurse().then((t) => {
              const texts = t ?? fallbackNurse()
              void askQuestion(texts.greeting).then((yes) => {
                if (!yes) return openDialog(texts.bye)
                if (nzNoCenters.current) return openDialog(tr('Les Centres {#Mon} sont interdits par le Nuzlocke.', '{#Mon} Centers are banned by the Nuzlocke rules.'))
                // « je prends vos monstres » -> machine de soin animée -> soin -> « merci d'avoir attendu » -> révérence
                openDialog(texts.taking, () => {
                  void (async () => {
                    const n = await window.api.storyOp('getpartysize', [])
                    const img = await healImage(texts)
                    const sc = sceneRef.current
                    if (sc) await sc.healEffect(n, img, texts.fxMeta)
                    await window.api.healParty()
                    openDialog(texts.done, () => void sceneRef.current?.nurseBow())
                  })()
                })
              })
            })
          },
          warps: sys.current === sysIds('emerald') ? res.map.warps.filter((w) => !isClosedFacility(w)) : res.map.warps, // Zone de Combat : bâtiments pas encore jouables fermés
          connections: res.map.connections,
          objects: startObjects,
          ledges: res.map.ledges,
          elevations: res.map.elevations,
          walls: res.map.walls,
          wildAttr: res.map.wildAttr?.slice(), // copie, comme la collision : la nature d'une case change avec setmetatile
          dsGym: res.map.dsGym,
          dsLift: res.map.dsLift,
          liftMemo: {
            get: () => story.current?.vars[SINNOH_LIFT],
            set: (memo) => { if (story.current) story.current.vars[SINNOH_LIFT] = memo }
          },
          dsVilla: res.map.dsVilla,
          iceBlocks: res.map.iceBlocks,
          dsFollow: res.map.dsFollow,
          boulderHoles: res.map.boulderHoles,
          dw: res.map.dw,
          wildRates: (getMapRegion() as string) === 'kanto' && tanobyAsleep(here.group, here.index, story.current?.flags ?? []) ? undefined : res.map.wildRates,
          unysWild: res.map.unysWild,
          dark: res.map.dark,
          bikeOk: res.map.bikeOk,
          bikeRoad: res.map.bikeRoad,
          runOk: res.map.runOk,
          runShoes: () => story.current?.flags.includes(sys.current.runShoes) ?? false,
          counters: res.map.counters,
          tide: res.map.tide,
          headbuttTrees: res.map.headbuttTrees,
          askHeadbutt: (x, y) => headbutt(sinnohMoves(), x, y), // HeartGold : sans effet sans arbres
          gymWon: () => story.current?.flags.includes(SINNOH_BADGE + 4) ?? false,
          gymClock: () => story.current?.vars[SINNOH_GYM_CLOCK] ?? 0,
          gymWater: {
            get: () => { const v = story.current?.vars[SINNOH_GYM_WATER]; return v ? v - 1 : undefined },
            set: (level) => { if (story.current) story.current.vars[SINNOH_GYM_WATER] = level + 1 }
          },
          dsMarsh: res.map.dsMarsh,
          tramStop: () => tramStop(story.current?.vars[SINNOH_TRAM_VAR]),
          dwState: () => story.current, // Monde Distorsion
          strengthOn: () => story.current?.flags.includes((getMapRegion() as string) === 'sinnoh' ? SINNOH_STRENGTH : sys.current === sysIds('emerald') ? 0x889 : 0x805) ?? false, // FLAG_SYS_USE_STRENGTH : 0x805 (Rouge Feu) / 0x860 + 0x29 (Émeraude)
          // chute d'un rocher (ROM 0x806DE4C) : drapeau de l'objet posé (caché ici), drapeau « révélation » effacé (il apparaît en dessous)
          boulderFell: (o: ObjectEvent) => {
            void loadStory().then((st) => {
              st.flags = st.flags.filter((f) => f !== o.flag && f !== o.reveal)
              if (o.flag) st.flags.push(o.flag)
              void window.api.setStory(st)
            })
          },
          underwater: res.map.underwater,
          diveTo: res.map.diveTo,
          emergeTo: res.map.emergeTo,
          askClimb: (getMapRegion() as string) === 'sinnoh' ? () => askClimb(sinnohMoves()) : undefined,
          dsBike: ({ sinnoh: 'gears', johto: 'fast' } as Record<string, 'gears' | 'fast'>)[getMapRegion() as string],
          dsGear: (high?: boolean) => {
            const st = story.current
            if (st && high !== undefined) {
              st.flags = st.flags.filter((f) => f !== SINNOH_HIGH_GEAR)
              if (high) st.flags.push(SINNOH_HIGH_GEAR)
              void window.api.setStory(st)
            }
            return st?.flags.includes(SINNOH_HIGH_GEAR) ?? false
          },
          askWhirlpool: () => askWhirlpool(sinnohMoves()), // Johto seulement : la case n'existe pas ailleurs
          askDive: async (kind: 'dive' | 'emerge', x: number, y: number, sure = false): Promise<TransitionRequest | null> => {
            // PLONGÉE (badge 7, move 291) : question de la ROM, puis connexion de l'en-tête ou script « plongée » de la carte (setdivewarp)
            const st = await loadStory()
            const who = await window.api.storyOp('checkpartymove', [291])
            const down = kind === 'dive'
            if (!st.flags.includes(0x86d) || who >= 6) {
              await new Promise<void>((done) => openDialog(down ? tr('La mer est profonde ici.', 'The sea is deep here.') : tr('De la lumière filtre d’en haut.', 'Light is filtering down from above.'), done))
              return null
            }
            const yes = sure || await askQuestion(down ? tr('La mer est profonde ici.\nVoulez-vous utiliser PLONGÉE ?', 'The sea is deep here.\nWould you like to use DIVE?') : tr('De la lumière filtre d’en haut.\nVoulez-vous utiliser PLONGÉE ?', 'Light is filtering down from above.\nWould you like to use DIVE?'))
            if (!yes) return null
            const moveFx = await playFieldMove(who) // bandeau « le monstre utilise sa CS » (effet de terrain 6)
            if (moveFx?.diveSe != null) void audio.playSe(moveFx.diveSe)
            const link = diveDestination(kind, { diveTo: res.map.diveTo, emergeTo: res.map.emergeTo }, x, y)
            if (link) return { kind: 'pos', ...link }
            const ptr = events.scripts.diveWarp // (une carte du fond pose sa sortie dans son script de reprise : déjà joué à l'arrivée)
            if (!diveWarpRef.current && ir && ptr) await play(ir, ptr - ROM_BASE, true)
            const w = diveWarpRef.current as { group: number; map: number; x: number; y: number } | null
            return w ? { kind: 'pos', group: w.group, index: w.map, x: w.x, y: w.y } : null
          },
          askWaterfall: async (): Promise<boolean> => {
            if ((getMapRegion() as string) === 'sinnoh') return askWaterfall(sinnohMoves())
            const st = await loadStory()
            const who = await window.api.storyOp('checkpartymove', [127])
            if (!st.flags.includes(0x86e) || who >= 6) {
              await new Promise<void>((done) => openDialog(tr('Un mur d’eau s’écrase avec un grondement.', 'A wall of water is crashing down with a mighty roar.'), done))
              return false
            }
            const yes = await askQuestion(tr('C’est une grande cascade.\nVoulez-vous utiliser CASCADE ?', 'It’s a large waterfall.\nWould you like to use WATERFALL?'))
            if (yes) await playFieldMove(who)
            return yes
          },
          canSurf: async (): Promise<boolean> => {
            if ((getMapRegion() as string) === 'sinnoh') return askSurf(sinnohMoves())
            const st = await loadStory()
            const who = await window.api.storyOp('checkpartymove', [57])
            if (!st.flags.includes(fieldBadgeFlag('surf', sys.current)) || who >= 6) {
              await new Promise<void>((done) => openDialog(tr("L'eau est profonde.", 'The water is deep.'), done))
              return false
            }
            return askQuestion(tr("L'eau est profonde.\nVoulez-vous utiliser SURF ?", 'The water is deep.\nWould you like to use SURF?'))
          },
          sprites,
          berryTrees: berryField.current?.trees,
          onVoyage: async (v: VoyageReq) => {
            // trajet scripté qui sort de la carte (bateau de M. Marco) : on charge la carte d'arrivée, la fin du trajet s'y joue, puis le script reprend
            const sc = sceneRef.current
            const plan = sc ? await planVoyagePath(here, v) : null
            if (!sc || !plan) return
            let finish: () => void = () => undefined
            const done = new Promise<void>((r) => (finish = r))
            const b = v.boat
            setVoyageCarry({ player: { ...plan.player, hidden: v.player.hidden }, boat: b && plan.boat ? { ...plan.boat, localId: b.localId, graphicsId: b.graphicsId, frames: b.frames, still: b.still, facing: b.facing } : undefined, tail: plan.tail, done: finish })
            await sc.scriptWarp({ kind: 'pos', group: plan.group, index: plan.index, x: plan.player.x, y: plan.player.y })
            await Promise.race([done, new Promise((r) => setTimeout(r, 40000))])
            setVoyageCarry(null)
          },
          emerald: sys.current === sysIds('emerald'),
          warpArrival: !!dest?.stepOut,
          surfBlobDirs: m.surfBlobDirs,
          spawn: here.spawn,
          onMoved: (x: number, y: number, dir: Direction, run?: boolean) => {
            coopRef.current.moved(here.group, here.index, x, y, dir, story.current?.flags ?? [], isSurfing(), isCycling(), run)
            if (res.map.dsUnder) void underStep(here.group, here.index, x, y)
          },
          onEncounter: (where: { kind: 'land' | 'water'; grass: boolean; beh?: number }) => {
            emWild()
            setWildBg({ grass: where.grass, water: where.kind === 'water', beh: sys.current === sysIds('emerald') || (getMapRegion() as string) === 'sinnoh' ? where.beh : undefined })
            setBattleOpen(true)
          },
          repelTick: async (): Promise<boolean> => {
            const here = sceneRef.current?.getTile()
            const r = await window.api.repelTick(here && curMap.current ? { map: curMap.current.index, x: here.x, y: here.y, group: curMap.current.group, busy: inUnys() ? sceneRef.current?.busyCells() : undefined } : undefined)
            if (inUnys() && curMap.current) unysSpotShow(sceneRef.current, r.spot, curMap.current.group, curMap.current.index)
            fluteRate.current = r.rate
            if (story.current && sys.current === sysIds('emerald') && (story.current.vars[VAR_ABNORMAL_LOCATION] ?? 0) !== 0) abnormalStep(story.current.vars) // météo anormale : 1000 pas
            if (story.current && sys.current === sysIds('firered')) massageStep(story.current.vars) // Daisy : 500 pas entre deux massages
            if (story.current && sys.current === sysIds('firered')) resortStep(story.current.vars) // Résidence Superbe : elle se lasse après 250 pas
            if (story.current && destRef.current && sys.current !== sysIds('emerald')) birthIslandStep(destRef.current.group, destRef.current.index, story.current.vars) // Île Aurore : pas comptés
            if (story.current && destRef.current && sys.current === sysIds('emerald')) emIslandStep(destRef.current, story.current, sceneRef.current) // roche, Mew
            emStep() // Émeraude : pas comptés pour les revanches, appel du Match Call
            if (vs.current.step()) void refreshRematch() // Cherche VS : 100 pas après, plus personne n'attend
            setSafari(r.safari)
            if (r.park) {
              // Parc de l'Amitié : une créature attendue sort des herbes (ou de l'eau)
              setWildBg({ grass: !r.park.water, water: r.park.water })
              setBattleOpen(true)
            }
            if (r.safariEnd) void runSafari('timeUp') // « Ding-dong! Le temps est écoulé! »
            setRepel(r.steps > 0 ? { steps: r.steps, max: r.max } : null)
            if (r.ended) repelEnded(r.again)
            // pension : un oeuf attend (drapeau du jeu, que le script de la carte lit) ; un oeuf de l'équipe éclot
            if (r.daycare?.eggReady && story.current && !story.current.flags.includes(FLAG_PENDING_EGG)) story.current.flags.push(FLAG_PENDING_EGG)
            if (r.daycare?.hatch) setHatching(r.daycare.hatch) // écran d'éclosion (animation de la ROM, texte, surnom)
            return r.active
          },
          encounterRate: () => fluteRate.current * johtoRadioRate(),
          fish: (rod: Rod, roll: boolean) => window.api.fish(dest?.group ?? 3, dest?.index ?? 0, rod, roll, inUnys() ? unysCastCell() : undefined),
          unysSpot: inUnys()
            ? async (x: number, y: number) => {
                const got = await unysSpotTake(here.group, here.index, x, y)
                if (!got) return false
                if ('battle' in got) {
                  setWildBg({ grass: !got.water, water: got.water })
                  setBattleOpen(true)
                }
                else if (ir && res.map.unysSpotScript) await play(ir, res.map.unysSpotScript - ROM_BASE)
                return true
              }
            : undefined,
          repelAllows: async (kind: 'land' | 'water') => {
            // monstre errant sur sa carte (une fois sur 4) ; combat comme un légendaire scripté
            if (dest) {
              const roam = await roamerEncounter(dest.group, dest.index)
              if (roam) {
                const outcome = await new Promise<number>((resolve) => setScriptedWild({ ...roam, item: 0, legendary: false, resolve }))
                const kept = await roamerResult(outcome)
                if (kept) {
                  const s = await loadStory()
                  s.vars[kept.id] = kept.value
                  await window.api.setStory(s)
                }
                return false
              }
            }
            return window.api.repelAllows(dest?.group ?? 3, dest?.index ?? 0, kind)
          },
          onTransition: async (asked: TransitionRequest): Promise<(() => void) | null> => {
            const req = resolveDynamic(asked, loadDynamic()) // sortie d'ascenseur : étage choisi ou porte d'entrée
            if (!req) {
              console.warn('[porte] destination dynamique inconnue')
              return null
            }
            const target = await getMapCached(req.group, req.index)
            if (target.status === 'error') {
              console.error(`[carte] ${req.group}-${req.index} : ${target.message}`) // sinon on reste sur place sans savoir pourquoi
              return null
            }
            const spawn = target.map.entrance ?? resolveSpawn(target.map, req)
            if (!spawn) return null
            const dyn = recordDynamic(req, { group: here.group, index: here.index, warps: res.map.warps }, target.map.warps)
            return () => {
              if (dyn) saveDynamic(dyn)
              if (req.kind === 'warp') fromGround.current = res.map.warps.some((w) => w.group !== req.group || w.index !== req.index)
              sceneRef.current = null // l'ancienne carte ne doit pas recevoir les amis de la nouvelle
              setDest({ group: req.group, index: req.index, spawn, stepOut: req.kind === 'warp' })
            }
          }
        } satisfies MapSceneData)
        // La scène peut n'exister qu'après le démarrage de Phaser : on attend un peu.
        for (let i = 0; i < 100 && !game.scene.getScene('map'); i++) await new Promise((r) => setTimeout(r, 20))
        sceneRef.current = (game.scene.getScene('map') as MapScene | null) ?? null
        sceneRef.current?.setGhosts(onMapAround(coopRef.current.table, here.group, here.index, sceneRef.current?.neighborOrigins() ?? []).filter(([, s]) => (s.base ?? '') === baseOwnerHere()))
        setSceneOk(true)
        // coop : les portes déjà ouvertes par les autres sur cette carte (jamais dans une base secrète)
        const room = isBaseMap(here.group, here.index) || (sys.current === sysIds('emerald') && isPyramidFloor(here.group, here.index)) ? null : roomOf({ region: getMapRegion(), group: here.group, index: here.index })
        const mine = sceneRef.current
        warpCells.current = res.map.warps
        const openDoors = (cells: MechCell[]): void => cells.forEach((c) => putMetatile(false, c.x, c.y, c.id, false))
        openDoors(keptDoors(room))
        if (room)
          getMechSync()?.enter(room, (cells) => {
            if (sceneRef.current !== mine) return
            keepDoors(room, cells)
            openDoors(cells)
          })
        const shown = sceneRef.current
        void showLabBalls(shown, here) // Johto : les Balls sur la machine d’Orme
        if (shown) void loadSinnohMoving(res.map, here.group, here.index, () => (sceneRef.current === shown ? shown : null))
        if (faceUp.current) {
          faceUp.current = false
          sceneRef.current?.turnObject(255, 'up')
        }
        void refreshRematch()
        console.info(`[carte] ${here.group}-${here.index} prête en ${Math.round(performance.now() - t0)} ms`)
        // pendant qu'on marche : prépare les cartes voisines du prochain passage de bord
        window.setTimeout(() => {
          if (!cancelled) void prefetchAround(m, (img, cell) => void (gameRef.current && mapTexture(gameRef.current.textures, img, cell, false)), () => sceneRef.current?.getTile() ?? null)
        }, 400)
      } catch (e) {
        console.error("Carte impossible à afficher", e)
        if (!cancelled) setError(tr("Impossible d'afficher la carte : ", 'Unable to display the map: ') + (e instanceof Error ? e.message : String(e)))
      }
    }

    void start()
    return () => {
      cancelled = true
      leagueLight.current?.stop()
      // Passage d'un bord relié : l'ancienne carte reste à l'écran (joueur bloqué) jusqu'à ce que la nouvelle la remplace.
      // Sinon (porte, vol, chargement...) on l'enlève tout de suite : plus personne ne doit pouvoir y marcher.
      const game = gameRef.current
      if (game && !isSeamlessPending()) void dropMapScene(game)
    }
  }, [dest])

  // Le jeu Phaser vit aussi longtemps que l'écran de jeu.
  useEffect(
    () => () => {
      unbindScaleRef.current?.()
      unbindScaleRef.current = null
      gameRef.current?.destroy(true)
      gameRef.current = null
      setMapCanvas(null)
    },
    []
  )

  const bareScreen = !!intro || !!wallClock || !!starterPick || digging // écrans plein cadre : l'ATH (boutons, lieu, aide, chat) est caché

  const finishIntro = async (r: { gender: 0 | 1; rivalName: string; playerName: string; pronoun?: 0 | 1 }): Promise<void> => {
    setNameVars({ RIVAL: r.rivalName, PLAYER: r.playerName })
    const st = await window.api.completeIntro(r)
    setBikeGirl(r.gender === 1)
    setHeroPronoun(st.pronoun)
    story.current = null // Sinnoh : la question « garçon ou fille » a sa réponse
    faceUp.current = isDsRegion(st.region)
    await loadStarterSwaps() // Random figé : image et nom des starters tirés au labo
    enterFrom(st)
  }
  const enterFrom = (st: SaveStatus): void => {
    const l = st.location
    setIntro(null)
    setDest(l ? { group: l.group, index: l.index, spawn: { x: l.x, y: l.y } } : firstDest())
  }

  return (
    <div className="relative h-full w-full bg-black">
      {intro?.kind === 'oak' && <OakIntro data={intro} onDone={(r) => void finishIntro(r)} />}
      {intro?.kind === 'birch' && <BirchIntro data={intro} onDone={(r) => void finishIntro(r)} />}
      {/* écran illisible : la chambre comme avant, « garçon ou fille » y est demandé */}
      {starterCase && <StarterCaseScreen data={starterCase.data} onDone={starterCase.done} onFail={() => starterCase.done(null)} />}
      {johtoCase && <JohtoStarterCaseScreen data={johtoCase.data} onDone={johtoCase.done} onFail={() => johtoCase.done(null)} />}
      {(intro?.kind === 'rowan' || intro?.kind === 'johto') && <RowanIntro data={intro} onDone={(r) => void finishIntro(r)} onFail={() => void window.api.getSaveStatus().then(enterFrom)} />}
      {!intro && !error && !(audioOk && sceneOk && warm3d) && <LoadingScreen pct={audioOk ? 1 : audioPct} />}
      <div ref={host} className="h-full w-full" />
      <div className={`absolute left-3 top-3 hud-bar flex gap-2 [&>.px-3>svg]:h-5 [&>.px-3>svg]:w-5 ${spectating || bareScreen ? 'hidden' : ''}`}>
        <button
          type="button"
          tabIndex={-1}
          title="Menu"
          onClick={(e) => {
            e.currentTarget.blur()
            setQuitAsk(true)
          }}
          className="hud-key inline-flex items-center gap-1.5 rounded-lg bg-slate-800/80 px-3 py-1 text-sm text-slate-100 hover:bg-slate-700"
        >
          <HudIcon name="back" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          data-save
          disabled={saved === 'busy' || !dest}
          title={saved === 'ok' ? tr('Sauvegardé', 'Saved') : tr('Sauvegarder la partie', 'Save the game')}
          onClick={(e) => {
            e.currentTarget.blur()
            setSaved('busy')
            void window.api.saveGame(currentLocation()).then(
              () => setSaved('ok'),
              () => setSaved('idle')
            )
          }}
          className={`hud-key inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-sm font-semibold disabled:opacity-60 ${saved === 'ok' ? 'hud-key-ok bg-emerald-500 text-slate-900' : 'hud-key-on bg-[var(--accent)] text-slate-950 hover:brightness-110'}`}
        >
          {saved === 'ok' ? <HudIcon name="check" plain /> : <HudIcon name="save" plain />}
        </button>
        <button
          type="button"
          tabIndex={-1}
          title={tr('Paramètres', 'Settings')}
          onClick={(e) => {
            e.currentTarget.blur()
            setSettingsOpen(true)
          }}
          className="hud-key inline-flex items-center gap-1.5 rounded-lg bg-slate-800/80 px-3 py-1 text-sm text-slate-100 hover:bg-slate-700"
        >
          <HudIcon name="settings" />
        </button>
        {onInvite && (
          <button
            type="button"
            tabIndex={-1}
            title={tr('Inviter un ami dans cette partie', 'Invite a friend to this game')}
            onClick={(e) => {
              e.currentTarget.blur()
              setInviteOpen(true)
            }}
            className="hud-key inline-flex items-center gap-1.5 rounded-lg bg-slate-800/80 px-3 py-1 text-sm text-slate-100 hover:bg-slate-700"
          >
            <HudIcon name="invite" />
          </button>
        )}
        {sceneOk && res0.current?.pyramid && (
          <PyramidMenu
            info={res0.current.pyramid}
            onRest={() => void pyramidRest(currentLocation()).then(onExit)}
            onQuit={() => {
              const m = res0.current
              if (m?.pyramid && m.scriptIr) void play(m.scriptIr, m.pyramid.retire - ROM_BASE)
            }}
          />
        )}
        {safari && (
          <>
            <span className="hud-key hud-key-ok rounded-lg bg-emerald-900/80 px-3 py-1 text-sm text-emerald-100" title={tr('Parc Safari', 'Safari Zone')}>
              {safari.label ?? (safari.steps < 0 ? `Safari: ${safari.balls} balls` : tr(`Safari : ${safari.balls} balls · ${safari.steps} pas`, `Safari: ${safari.balls} balls · ${safari.steps} steps`))}
            </span>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur()
                void runSafari('retire') // « Voulez-vous quitter le PARC SAFARI tout de suite? »
              }}
              className="hud-key inline-flex items-center gap-1.5 rounded-lg bg-slate-800/80 px-3 py-1 text-sm text-slate-100 hover:bg-slate-700"
            >
              {safari.quit ?? tr('Quitter le Safari', 'Leave the Safari')}
            </button>
          </>
        )}
        {quick && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur()
              openQuick()
            }}
            className="hud-key hud-key-on inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1 text-sm font-semibold text-slate-950 hover:brightness-110"
            title={`${quick.name} ×${quick.count} (${tr('touche E', 'E key')})`}
          >
            <HudIcon name="star" plain />
          </button>
        )}
        {repel && (
          <span className="hud-key inline-flex items-center gap-1.5 rounded-lg bg-slate-800/80 px-3 py-1 text-sm text-slate-100" title={tr("Pas restants de l'effet Repousse", 'Steps left on the Repel effect')}>
            <HudIcon name="repel" />{repel.steps}
          </span>
        )}
      </div>
      <FieldRail hidden={bareScreen} top={<>
      {coopRt.active && dest && (
        <CoopPanel
          here={dest}
          friends={coopRt.players.filter((p) => p !== coop?.me)}
          table={coopRt.table}
          live={coopRt.live}
          placeName={placeName}
          onJoin={(name) => {
            const f = coopRef.current.table[name]?.state
            if (!f) return
            void window.api.coopCanJoin(f.group, f.map).then((ok) => {
              if (ok) setDest({ group: f.group, index: f.map, spawn: { x: f.x, y: f.y } })
            })
          }}
        />
      )}
      {hasMap && !bareScreen && !spectating && !fieldCovered && !screenOpen && !scriptScreen && !settingsOpen && !duelOpen && ending === null && (
        <MiniMap
          getWho={() => {
            const at = destRef.current
            const t = sceneRef.current?.getTile()
            if (!at || !t) return []
            const names = coopRef.current.players.filter((p) => p !== coop?.me)
            const friends = names.flatMap((id) => {
              const f = coopRef.current.table[id]?.state
              return f && !f.spectator ? [{ id, group: f.group, index: f.map, x: f.x, y: f.y, color: friendColor(f.nameColor, names.indexOf(id)) }] : []
            })
            return [{ id: 'me', group: at.group, index: at.index, x: t.x, y: t.y, color: '' }, ...friends]
          }}
        />
      )}
      <ChainBadge />
      </>}>
      {!spectating && (
        <FieldMenu
          entries={[
            { icon: 'team', label: tr('Équipe', 'Team'), open: () => setTeamOpen(true) },
            { icon: 'bag', label: tr('Sac', 'Bag'), open: () => setBagOpen(true) },
            { icon: 'card', label: tr('Dresseur', 'Trainer'), open: openBadges },
            ...(hasDex ? [{ icon: 'dex' as const, label: word('Dex'), open: () => setDexOpen(true) }] : []),
            ...(hasMap ? [{ icon: 'map' as const, label: tr('Carte', 'Map'), open: () => openMap() }] : [])
          ]}
        />
      )}
      </FieldRail>
      <HotbarBand slots={hotbar} fire={fireHotbar} hidden={bareScreen || spectating || fieldCovered || screenOpen || scriptScreen || settingsOpen || duelOpen || menu !== null || choice !== null || ending !== null} />
      <SinnohWatch hidden={bareScreen || battleOpen || duelOpen || trainerFight !== null || scriptedWild !== null || ending !== null} story={() => story.current} here={currentLocation} />
      <JohtoGear idle={() => !!sceneRef.current?.isIdle()} apply={applyCall} hasMap={hasMap} openMap={() => openMap()} hidden={bareScreen || battleOpen || duelOpen || trainerFight !== null || scriptedWild !== null || ending !== null} story={() => story.current} at={() => destRef.current} />
      <ShinyHuntPanel hidden={bareScreen || battleOpen || duelOpen || trainerFight !== null || scriptedWild !== null || ending !== null} />
      <p className={`absolute bottom-3 left-3 text-xs text-slate-400 ${bareScreen ? 'hidden' : ''}`}>
        {res0.current?.underwater && <span className="text-slate-100">{tr(`${getBindings().back.label} : remonter à la surface · `, `${getBindings().back.label}: surface · `)}</span>}
        {tr('Espace : parler · Échap : paramètres', 'Space: talk · Esc: settings')}{import.meta.env.DEV ? <>{tr(' · F3 : collisions', ' · F3: collisions')}<DevMoveHint /></> : null}{coopRt.active ? tr(' · T : chat', ' · T: chat') : ''}
      </p>
      {coopRt.active && <ChatBox hidden={bareScreen || battleOpen || duelOpen || trainerFight !== null || scriptedWild !== null || ending !== null} />}
      {error && <p className="absolute inset-x-0 top-1/2 text-center text-red-400">{error}</p>}
      {arrival && !bareScreen && (
        <JohtoPlaceSign key={arrival.key} group={dest?.group ?? 0} index={dest?.index ?? 0} name={arrival.name}>
          <UnysArrival name={arrival.name} place={arrival.unys}>
            <div className="place-popup pointer-events-none absolute left-3 top-12 z-20 rounded-lg border-2 border-slate-200/80 bg-slate-900/90 px-4 py-1.5 text-base font-bold tracking-wide text-slate-50 shadow-lg">
              {arrival.name}
            </div>
          </UnysArrival>
        </JohtoPlaceSign>
      )}
      {fieldMove && (
        <FieldMoveBand
          band={fieldMove.band}
          mon={fieldMove.mon}
          onCry={() => {
            if (fieldMove.num) void audio.playCry(fieldMove.num)
          }}
          onDone={() => {
            const f = fieldMove
            setFieldMove(null)
            f.done()
          }}
        />
      )}
      <SinnohMoneyBox />
      {monPic && (
        <div className="pointer-events-none absolute left-6 top-6 z-10 rounded-xl border-4 border-slate-600 bg-slate-100 p-2">
          <img src={monPic} alt="" style={{ imageRendering: 'pixelated', width: 128, height: 128 }} />
        </div>
      )}
      <DialogBox />
      {starterPick && (
        <StarterChooseScreen
          onChosen={(i) => {
            const s = starterPick
            setStarterPick(null)
            s.done(i)
          }}
        />
      )}
      {fossil && <MuseumFossil pic={fossil} />}
      {floorWindow && <KantoFloorWindow win={floorWindow} />}
      {powderWindow && <PowderWindow {...powderWindow} />}
      {crushScreen && (
        <BerryCrushScreen
          onDone={() => {
            const c = crushScreen
            setCrushScreen(null)
            if (destRef.current) void audio.restoreMapMusic(destRef.current.group, destRef.current.index)
            c.done()
          }}
        />
      )}
      {slotScreen && (
        <SlotScreen
          luck={slotScreen.luck}
          onDone={() => {
            const s = slotScreen
            setSlotScreen(null)
            s.done()
          }}
        />
      )}
      {contestScreen && (
        <ContestScreen
          slot={contestScreen.slot}
          category={contestScreen.category}
          rank={contestScreen.rank}
          gameCleared={contestScreen.gameCleared}
          fromScript={contestScreen.fromScript}
          onDone={(r) => {
            const s = contestScreen
            setContestScreen(null)
            s.done(r)
          }}
        />
      )}
      {resultsScreen && (
        <ContestResultsScreen
          onDone={() => {
            const r = resultsScreen
            setResultsScreen(null)
            r.done()
          }}
        />
      )}
      {paintingScreen && (
        <ContestPaintingScreen
          n={paintingScreen.n}
          onDone={() => {
            const p = paintingScreen
            setPaintingScreen(null)
            p.done()
          }}
        />
      )}
      {blenderScreen && (
        <BlenderScreen
          opponents={blenderScreen.opponents}
          master={blenderScreen.master}
          friends={coopRt.active && dest ? onMap(coopRt.table, dest.group, dest.index).map(([n]) => n) : []}
          onDone={() => {
            const b = blenderScreen
            setBlenderScreen(null)
            b.done()
          }}
        />
      )}
      {rouletteScreen && (
        <RouletteScreen
          vars={rouletteScreen.vars}
          onDone={(broke) => {
            const r = rouletteScreen
            setRouletteScreen(null)
            r.done(broke)
          }}
        />
      )}
      {wallClock && (
        <WallClockScreen
          mode={wallClock.mode}
          gender={wallClock.gender}
          onDone={() => {
            const w = wallClock
            setWallClock(null)
            w.done()
          }}
        />
      )}
      {settingsOpen && <SettingsMenu inGame onClose={() => setSettingsOpen(false)} onRestart={onRestart} onInvite={onInvite} />}
      <UnysFieldMenu
        free={!(scriptScreen || settingsOpen || battleOpen || duelOpen || pcOpen || !!pcItems || teamOpen || bagOpen || dexOpen || badgeFlags || mapHere !== undefined || shop || menu || choice || trainerFight || scriptedWild || nicknameFor || ending)}
        player={fillText('{PLAYER}')}
        actions={{
          team: () => setTeamOpen(true),
          dex: hasDex ? () => setDexOpen(true) : undefined,
          bag: () => setBagOpen(true),
          card: () => openBadges(),
          save: () => document.querySelector<HTMLButtonElement>('[data-save]')?.click(),
          options: () => setSettingsOpen(true)
        }}
      />
      {choice && (
        <DialogChoice
          options={[tr('OUI', 'YES'), tr('NON', 'NO')]}
          cursor={choiceNo ? 1 : 0}
          onHover={(i) => setChoiceNo(i === 1)}
          onPick={(i) => {
            const answer = choice
            setChoice(null)
            answer(i === 0)
          }}
        />
      )}
      {hatching && (
        <HatchScreen
          hatch={hatching}
          onDone={() => {
            setHatching(null)
            if (dest) void audio.enterMap(dest.group, dest.index) // la carte reprend sa musique
            void refreshFollower()
          }}
        />
      )}
      {teamPick && (
        <TeamScreen
          pick={{ noEgg: teamPick.noEgg, exclude: teamPick.exclude, hint: teamPick.hint }}
          onPick={(slot) => {
            const p = teamPick
            setTeamPick(null)
            p.resolve(slot)
          }}
          onClose={() => {
            const p = teamPick
            setTeamPick(null)
            p.resolve(-1)
          }}
        />
      )}
      {teamOpen && !teamPick && (
        <MenuTabsContext.Provider value={tabsValue}>
        <TeamScreen
          onClose={() => setTeamOpen(false)}
          extraMoves={(getMapRegion() as string) === 'sinnoh' ? teamMoves() : getMapRegion() === 'hoenn' ? ['dive'] : cutDoorHere() ? ['cut'] : undefined}
          onFieldMove={(id) => {
            void (async () => {
              if ((getMapRegion() as string) === 'sinnoh') {
                setTeamOpen(false)
                if (inUnys() && id === 'cut' && isUnysCutTree(sceneRef.current?.facingObject())) return void sceneRef.current?.useFacing() // Unys : comme un appui sur A
                return fromTeam(sinnohMoves(), id)
              }
              if (id === 'dive') {
                setTeamOpen(false)
                if (!sceneRef.current?.diveFromTeam()) openDialog(tr("Ça n'aurait aucun effet ici.", 'It would have no effect here.'))
                return
              }
              if (await tryPuzzleMove(id)) return
              if (await tryCutDoor(id)) return
              if (id === 'flash') {
                const st = await loadStory()
                setTeamOpen(false)
                // badge de Flash : 1er à Kanto (Roche), 2e à Hoenn (Poing ; sFieldMoveBadgeRequirements d'Émeraude)
                const flashBadge = sys.current.badgeBase + (sys.current.badgeBase === 0x820 ? 0 : 1)
                if (!st.flags.includes(flashBadge)) openDialog(tr('Il faut un nouveau badge pour utiliser Flash.', 'You need a new Badge to use Flash.'))
                else if (!sceneRef.current?.isDark() || isFlashOn()) openDialog(tr("Ça n'aurait aucun effet ici.", 'It would have no effect here.'))
                else {
                  const slot = await window.api.storyOp('checkpartymove', [148])
                  const moveFx = slot < 6 ? await playFieldMove(slot) : null
                  if (moveFx?.flashSe != null) void audio.playSe(moveFx.flashSe)
                  setFlash(true)
                  openDialog(tr('FLASH éclaire la grotte !', 'FLASH lights up the cave!'))
                }
              } else {
                setTeamOpen(false) // Éclate-Roc, Creusement : seulement aux murs des Régis
                openDialog(tr('Ça n\'aurait aucun effet ici.', 'It would have no effect here.'))
              }
            })()
          }}
        />
        </MenuTabsContext.Provider>
      )}
      {shop && (
        <ShopScreen
          items={shop.items}
          onClose={() => {
            const s = shop
            setShop(null)
            s.done()
          }}
        />
      )}
      {menu?.blocks && (
        <BlockCaseScreen
          onClose={() => undefined}
          onPick={(i) => {
            const m = menu
            setMenu(null)
            m.resolve(i)
          }}
        />
      )}
      {menu && !menu.blocks && (
        <ChoiceMenu
          options={menu.options.map((o) => labelTmOption(o, namesCache.current?.items))} // lots du Casino : CT + attaque
          cancelable={menu.cancelable}
          initial={menu.initial}
          onPick={(i) => {
            const m = menu
            setMenu(null)
            m.resolve(i)
          }}
        />
      )}
      {bagChoose && (
        <BagScreen
          choose={{
            pocket: bagChoose.pocket,
            onPick: (num) => {
              const b = bagChoose
              setBagChoose(null)
              b.resolve(num)
            }
          }}
          onClose={() => {
            const b = bagChoose
            setBagChoose(null)
            b.resolve(null)
          }}
        />
      )}
      {dexOpen && (
        <MenuTabsContext.Provider value={tabsValue}>
          <DexScreen onClose={() => setDexOpen(false)} />
        </MenuTabsContext.Provider>
      )}
      {pokenav && rematchEm.current.data && story.current && (
        <PokenavScreen
          data={rematchEm.current.data}
          flags={pokenav.flags}
          want={pokenav.want}
          call={(row) => rematchEm.current.message(story.current!, row, dest ? { group: dest.group, num: dest.index } : null, (n) => namesCache.current?.species[n] ?? '...')}
          onClose={() => setPokenav(null)}
        />
      )}
      {badgeFlags && (
        <MenuTabsContext.Provider value={tabsValue}>
          <BadgeScreen flags={badgeFlags} base={(getMapRegion() as string) === 'sinnoh' ? SINNOH_BADGE : sys.current.badgeBase} onClose={() => setBadgeFlags(null)} />
        </MenuTabsContext.Provider>
      )}
      {mapHere !== undefined && sinnohMap && (
        <MenuTabsContext.Provider value={tabsValue}>
          <SinnohMapScreen
            data={sinnohMap}
            canFly={canFly}
            onClose={() => setMapHere(undefined)}
            onFly={(f) => {
              setMapHere(undefined)
              if (inUnys()) void window.api.unysSpot({ op: 'reset' }) // le jeu oublie la tache et ses pas
              void window.api.storyOp('journal', [20, f.group, f.index]) // Platine : « Vol » au Journal (sans effet ailleurs)
              if (sinnohMap.geo && !inUnys()) void roamerMoved(f.group, f.index | 0x200) // Johto : voler redistribue les errants
              // Vol animé à Platine et HeartGold ; ailleurs (Unys) le changement de carte seul
              void playFieldMove(flySlot.current).then(() => dsFly(() => sceneRef.current, () => setDest({ group: f.group, index: f.index, spawn: { x: f.x, y: f.y } })))
            }}
          />
        </MenuTabsContext.Provider>
      )}
      {mapHere !== undefined && !sinnohMap && <MenuTabsContext.Provider value={tabsValue}><TownMapScreen
          here={mapHere}
          preload={mapPre.current}
          canFly={canFly}
          onClose={() => setMapHere(undefined)}
          onFly={(f) => {
            setMapHere(undefined)
            // comme le jeu : le monstre qui vole passe dans le bandeau avant le départ ; bruit au départ et à l'arrivée
            void playFieldMove(flySlot.current).then((moveFx) => {
              const se = moveFx?.flySe
              if (se != null) {
                void audio.playSe(se)
                window.setTimeout(() => void audio.playSe(se), 900)
              }
              setDest({ group: f.group, index: f.index, spawn: { x: f.x, y: f.y } })
            })
          }}
        /></MenuTabsContext.Provider>}
      {bagOpen && (
        <MenuTabsContext.Provider value={tabsValue}>
        <BagScreen
          initialKey={bagKey}
          onRuins={ruinsItem}
          onPoffins={() => {
            setBagOpen(false)
            setBagKey(undefined)
            const scene = sceneRef.current
            void scene?.runLocked(() => playPoffinBox(scene))
          }}
          onTeleport={(t) => {
            setBagOpen(false)
            setBagKey(undefined)
            bagWarp(t)
          }}
          onTownMap={(getMapRegion() as string) === 'sinnoh' ? () => openMap(() => {
            setBagOpen(false)
            setBagKey(undefined)
          }) : undefined}
          onBike={(key) => {
            // comme la ROM : le Sac se ferme, puis on monte / descend (ou le refus s'affiche sur la carte)
            setBagOpen(false)
            setBagKey(undefined)
            toggleBike(key)
          }}
          onFish={(rod) => {
            setBagOpen(false)
            setBagKey(undefined)
            startFishing(rod)
          }}
          onPail={() => {
            setBagOpen(false)
            setBagKey(undefined)
            waterTreeFromBag()
          }}
          onDowsing={() => {
            setBagOpen(false)
            setBagKey(undefined)
            dowse()
          }}
          onJuiceBox={() => {
            setBagOpen(false)
            setBagKey(undefined)
            juiceBox()
          }}
          onVsSeeker={() => {
            setBagOpen(false)
            setBagKey(undefined)
            seekVs()
          }}
          onClose={() => {
            setBagOpen(false)
            setBagKey(undefined)
          }}
        />
        </MenuTabsContext.Provider>
      )}
      {pcItems && (
        <PcItemsScreen
          onClose={() => {
            const s = pcItems
            setPcItems(null)
            s.done()
          }}
        />
      )}
      {pcOpen && (
        <PcScreen
          onSeals={getMapRegion() !== 'sinnoh' ? undefined : () => {
            setPcOpen(false)
            const scene = sceneRef.current
            void scene?.runLocked(() => playSealEditor(scene)).finally(() => scene.pcTurnOff())
          }}
          onClose={() => {
            setPcOpen(false)
            sceneRef.current?.pcTurnOff()
          }}
        />
      )}
      {catchRecap && (
        <CaptureRecapScreen
          recap={catchRecap.recap}
          onDone={() => {
            const c = catchRecap
            setCatchRecap(null)
            c.done()
          }}
        />
      )}
      {nicknameFor && (
        <NicknameDialog
          species={nicknameFor.species}
          initial={nicknameFor.name}
          title={nicknameFor.title}
          onDone={(nick) => {
            const cur = nicknameFor
            setNicknameFor(null)
            if (cur.save) return cur.save(nick)
            void (nick ? (cur.uid ? window.api.nzNick(cur.uid, nick) : window.api.setNickname(cur.slot, nick)) : Promise.resolve()).then(cur.done)
          }}
        />
      )}
      <CoopSessionLayer
        quitAsk={quitAsk || !!quitFor}
        quitReason={quitFor ?? undefined}
        onAskQuit={() => setQuitAsk(true)}
        onCancelQuit={() => {
          setQuitAsk(false)
          onCancelQuitFor?.()
        }}
        onExit={onExit}
        save={() => window.api.saveGame(currentLocation())}
        inviteOpen={inviteOpen}
        onCloseInvite={() => setInviteOpen(false)}
        onInvite={onInvite}
      />
      {gameOver && !spectating && <GameOverScreen onExit={onExit} onSpectate={coopRt.active ? () => setSpectating(true) : undefined} onRestart={onRestart} />}
      {spectating && <SpectatorBar players={watchable} watch={watch} onWatch={setWatch} onExit={onExit} />}
      {domeScreen && (
        <DomeScreen
          key={domeScreen.mode}
          mode={domeScreen.mode}
          onDone={(ok) => {
            domeScreen.done(ok)
            setDomeScreen(null)
          }}
        />
      )}
      {confetti && <DomeConfetti onDone={() => setConfetti(false)} />}
      {tentScreen && (
        <TentScreen
          mode={tentScreen.mode}
          onDone={(ok) => {
            tentScreen.done(ok)
            setTentScreen(null)
          }}
        />
      )}
      {hofPopup && !inBattle && !ending && evoQueue.length === 0 && (
        <HallOfFamePopup popup={hofPopup} group={dest?.group ?? 3} index={dest?.index ?? 0} onClose={closeHofPopup} />
      )}
      {easyChat && (
        <EasyChatScreen
          request={easyChat.request}
          onDone={(words) => {
            easyChat.done(words)
            setEasyChat(null)
          }}
        />
      )}
      {diploma && (
        <DiplomaScreen
          page={diploma.page}
          onDone={() => {
            diploma.done()
            setDiploma(null)
          }}
        />
      )}
      {ending && (
        <EndingScreen
          onDone={() => {
            // comme la ROM après le générique : on repart du lieu de réapparition (Bourg Palette), équipe soignée
            void window.api.endingFinish().then((r) => {
              ending.resolve()
              setEnding(null)
              setDest({ group: r.group, index: r.index, spawn: { x: r.x, y: r.y } })
            })
          }}
        />
      )}
      {trainerFight && (
        <BattleScreen
          group={dest?.group ?? 3}
          index={dest?.index ?? 0}
          onTallGrass={false}
          trainerId={trainerFight.id}
          trainerId2={trainerFight.id2}
          defeatText={trainerFight.defeat}
          onClose={(result) => {
            const t = trainerFight
            setTrainerFight(null)
            void afterBattle().then((over) => {
              if (over) return
              t.resolve(result === 'win')
              if (result === 'lose' && !t.tent) blackout(true) // Tente : monstres loués, le script ramène à l'accueil
            })
          }}
        />
      )}
      {scriptedWild && (
        <BattleScreen
          group={dest?.group ?? 3}
          index={dest?.index ?? 0}
          onTallGrass={false}
          forced={scriptedWild}
          onClose={(result) => {
            const w = scriptedWild
            setScriptedWild(null)
            // résultat comme le jeu : 1 gagné, 4 fuite (ou défaite), 7 capturé
            void afterBattle().then((over) => {
              if (over) return
              // Sinnoh : la défaite (2) se distingue de la fuite, le script de la zone s'arrête
              w.resolve(result === 'win' ? 1 : result === 'caught' ? 7 : result === 'lose' && ((getMapRegion() as string) === 'sinnoh' || inUnys()) ? 2 : 4)
              // 1er combat d'Émeraude perdu : le script continue quand même (il soigne l'équipe puis va au labo), jamais de retour au Centre
              if (result === 'lose' && !w.firstBattle) blackout(false)
            })
          }}
        />
      )}
      {/* échange entre joueurs : menu du clic droit sur un ami (+ « Proposer un combat »), fenêtre d'échange */}
      <HillTimer on={hillClock} />
      {pointsBox && (
        <div className="pointer-events-none absolute left-6 top-6 z-10">
          <ChoiceBox options={[pointsBox]} cursor={-1} onHover={() => {}} onPick={() => {}} />
        </div>
      )}
      <UnysCallScreen />{/* Unys : appel du Vokit */}
      <UnysStadiumCard />{/* Unys : grand écran du stade */}
      <UnysStadiumBoard />{/* Unys : tableau des matchs */}
      {placeBanner && <PlaceBanner text={placeBanner} onDone={hidePlaceBanner} />}
      <TradeLayer coop={coop} blocked={inBattle || evoQueue.length > 0 || ending !== null} onOpenChange={setTradeOpen} onEvolve={(e) => setEvoQueue((q) => [...q, e])} />
      <TowerLinkLayer group={dest?.group ?? 3} index={dest?.index ?? 0} blocked={battleOpen || !!trainerFight || !!scriptedWild || duelOnly || scriptScreen || settingsOpen || pcOpen || !!pcItems || teamOpen || bagOpen || dexOpen || !!shop || !!menu || !!choice || !!nicknameFor || !!ending} onOpenChange={setTowerOpen} />
      <DuelLayer group={dest?.group ?? 3} index={dest?.index ?? 0} blocked={battleOpen || !!trainerFight || !!scriptedWild || evoQueue.length > 0 || ending !== null || tradeOpen} onOpenChange={setDuelOpen} />
      {evoQueue.length > 0 && !inBattle && (
        <EvolutionScreen key={evoQueue[0].uid + evoQueue[0].to} evo={evoQueue[0]}
          onDone={() => {
            setEvoQueue((q) => q.slice(1))
            // fin de l'évolution : la musique de la carte revient (la suivante relancera la sienne)
            if (dest) void audio.enterMap(dest.group, dest.index)
          }}
        />
      )}
      {battleOpen && (
        <BattleScreen
          group={dest?.group ?? 3}
          index={dest?.index ?? 0}
          onTallGrass={wildBg.grass}
          onWater={wildBg.water}
          tileBeh={wildBg.beh}
          onClose={(result) => {
            setBattleOpen(false)
            void afterBattle().then((over) => {
              // Pyramide de Combat : défaite = le script d'abandon de la ROM (retour à l'accueil, rien de perdu)
              const info = res0.current?.pyramid
              if (!over && result === 'lose') {
                if (info && res0.current?.scriptIr) void play(res0.current.scriptIr, info.retire - ROM_BASE)
                else blackout()
              }
              // rocher cassé (script) : le script reprend après le combat
              wildDone.current?.()
              wildDone.current = null
            })
            // Parc Safari : plus de balles -> fin de la partie de Safari (scripts de la ROM selon l'issue)
            void window.api.safariGet().then(async (r) => {
              if (r.status?.swap) await window.api.storyOp('johtobugswap', [(await askQuestion(r.status.swap)) ? 1 : 0]) // concours d'insectes : deuxième prise
              setSafari(r.status)
              if (r.status && r.status.balls === 0) void runSafari(result === 'caught' ? 'outAfterCatch' : 'outInBattle')
            })
          }}
        />
      )}
    </div>
  )
}