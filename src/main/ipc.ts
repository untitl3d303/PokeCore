import { WEATHER, type WeatherData, type WeatherPayload } from '@shared/weather'
import { moveDetails } from './moveDetail'
import { captureRecap, noteCapture } from './captureRecap'
import { UNYS_PAIRED } from '@shared/unysFlags'
import { isDsItem, itemFromDs } from '@shared/sinnohItems'
import { EXPLORER_KIT_DS, UNDER_KIT_GROUP } from '../shared/sinnohUnder'
import { sinnohItemIcon } from './sinnohItemData'
import { sinnohBallContext } from './sinnohBallContext'
import type { RotGateData } from '@shared/rotatingGate'
import type { WallClockMeta, WallClockPayload } from '@shared/wallClock'
import type { StarterChooseMeta, StarterChooseView } from '@shared/starterChoose'
import { tr } from '@shared/lang/tr'
import { cleanRules } from '@shared/rules'
import { rematchView } from './rematchData'
import { readFile } from 'fs/promises'
import { isOutdoorType, type FieldFxMeta } from '@shared/fieldFx'
import { readStepFx } from './gbaStepFxCache'
import { skinSheets } from './skinSheets'
import { isSkinRegion } from '@shared/skin/skins'
import { join } from 'path'
import { app, BrowserWindow, dialog, ipcMain, type OpenDialogOptions } from 'electron'
import { IPC, type BattleStartResult, type BirchIntroPayload, type IntroPayload, type OakIntroPayload } from '@shared/api'
import type { ShopAct } from '@shared/shopTypes'
import type { BattleAction, BattleResult, BattleSprites, PartyResult } from '@shared/battle'
import type { BattleUi, FontData, MonCoords } from '@shared/battleUi'
import { MENU_IMAGES, type MenuScreenInfo, type MenuScreens } from '@shared/menuScreens'
import { chooseTerrain, chooseVariant, type BattleBackground, type BattleBgMeta } from '@shared/battleBg'
import { isDsRegion, isRegion, type Region } from '@shared/game'
import type { SaveData, SaveLocation, StoredMon } from '@shared/mon'
import { logEvent, stampNew } from '@shared/trust'
import type { RomImportResult } from '@shared/rom'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { dsBattleScene } from './nds/dsTerrain'
import { dsMoveAnim } from './nds/dsMoveScript'
import { dsAnimInOldest } from '@shared/moveAnimBorrow'
import { anyCry, anyNames, anySpecies, monImageRom } from './nds/dsFallback'
import { dsRom, dsView, removeDs, setSpriteSource, spriteSource } from './nds/dsStore'
import { ultraSunReady } from './battle3d'
import { isGbaStyle, isGen4Style, type BattleStyle } from '@shared/battleStyle'
import { gameRegion } from './battleStyle'
import { gbaStyleRom, gen4StylePath, styleBackground, styleSprites, styleUi } from './battleStyleAssets'
import { registerBattleStyleIpc } from './battleStyleIpc'
import { registerFramePackIpc } from './framePack'
import { readGbaUi } from './gbaUiFiles'
import { gbaBattleSprites } from './gbaMonImage'
import { dsBattleSprites, dsMonIcon } from './nds/dsSprites'
import { withDsDex } from './nds/dsMerge'
import { with7Dex } from './n3ds/gen7Merge'
import { gen7Icon, gen7Sprites, isGen7Num } from './n3ds/stills'
import { gen7Path } from './n3ds/gen7Data'
import { removeUltra, ultraView } from './n3ds/ultraStore'
import { syncUltra } from './ultraSync'
import type { DexEntry } from './gbaDex'
import { BattleSession } from './battle'
import { frenchView, loadGameNames, speciesName } from './frNames'
import { getRomWords } from '@shared/lang/words'
import { buildMapCache, cacheDirFor } from './mapCache'
import { gbaMonIcon } from './gbaMonIcon'
import { loadRegionalDex } from './regionalDex'
import { pcItemsAct, pcItemStoryOp, pcItemsView } from './pcItems'
import type { PcItemsAction } from '@shared/pcItems'
import { getMapData } from './mapData'
import { PARK_BALLS } from '@shared/sinnohPark'
import { parkCaught, parkFoe, parkGet, parkHud, parkStep, sinnohParkScreen } from './sinnohPark'
import { SinnohParkBattle } from './sinnohParkBattle'
import { canJoinMap, getTownMap, markVisited } from './townMapData'
import { miniMapPlace, miniMapRoads } from './miniMapData'
import { ferryDest } from './gbaFerry'
import { cableCarDest } from './gbaCableCar'
import { gbaEvolutionArt } from './gbaEvolution'
import type { LavaFxMeta, LavaSheet } from '@shared/lavaFx'
import type { CableCarMeta } from '@shared/cableCarScene'
import { getMapLabels, getMapZones } from './mapLabels'
import { canJoin } from '@shared/coop/seenZones'
import { computeStats, createWithMoves, perfectShiny } from './dex'
import { importRomFile } from './romImport'
import { registerRomFolderIpc } from './romFolderIpc'
import { unysRespawn, unysRom } from './unysData'
import { gen5WeatherPayload } from './nds/gen5/gen5Weather'
import { unysTreeFoe, unysTreeLoss } from './unysTreeHost'
import { unysCupBattle } from './unysCup'
import type { SubwayBattle } from './unysSubwayTeams'
import { unysMoving } from './unysMoving'
import { unysField } from './unysField'
import { unysDex, unysNurse } from './unysSource'
import { unysEnding, unysEndingFinish } from './unysEnding'
import { unysBackground, unysBallContext, unysBites, unysRate, unysStep, unysWildFoes, unysWildTraits } from './unysWild'
import { unysWalk } from './unysHollows'
import type { UnysSpotAsk } from '@shared/unysSpots'
import { unysSpotAsk, unysSpotDrop, unysSpotEnter, unysSpotFish, unysSpotStep, unysSpotsReset } from './unysSpots'
import { unysBall, unysEncounter, unysBattleSprites, unysMonIcon, unysScene } from './unysScene'
import { takeUnysAlly, unysPairHeal } from './unysAlly'
import { unysDropPartner } from '@shared/unysAlly'
import { dsRegion, isDsPlay, isSinnoh, isJohto, isUnys } from './sinnohPlay'
import { SINNOH_PARTNER } from '@shared/sinnohFlags'
import { currentAllyBack, demoBack, takeSinnohAlly } from './sinnohPartner'
import { johtoShiny } from './johtoPeople'
import { sinnohHealed, sinnohStarter } from './sinnohStarter'
import { starterCaseData } from './starterCaseData'
import { johtoStarterCaseData } from './johtoStarterCaseData'
import { johtoLabBalls } from './johtoLabBallsData'
import { johtoPhoneCaller } from './johtoPhoneData'
import type { CallContext } from '../shared/johtoCall'
import { johtoCallRing, johtoGearCall, johtoGearOpen } from './johtoGearData'
import { johtoRivalName } from './johtoRivalName'
import { johtoFollower, johtoFollowerTalk } from './johtoFollower'
import { johtoPlaceSign } from './johtoPlaceSign'
import { sinnohSignBoard } from './sinnohSign'
import { sinnohWatch, sinnohWatchData, sinnohWatchIcon, sinnohWatchMarks, sinnohWatchPrefs, sinnohWatchSteps } from './sinnohWatch'
import { sinnohPlants } from './sinnohBerries'
import { sinnohGender } from './sinnohGender'
import { johtoIntroData } from './johtoIntroData'
import { rowanIntroData } from './rowanIntroData'
import { sinnohFly, sinnohStart } from './sinnohData'
import { sinnohTownMap, type TownMapWho } from './sinnohTownMapData'
import { unysFly, unysHabitats, unysTownMap } from './unysTownMap'
import { unysDexEntry, unysDexOrders } from './unysDexData'
import { sinnohMoving } from './sinnohMovingData'
import { sinnohRelief, sinnohSharp } from './sinnohSharpData'
import { decorPreview } from './decorPreview'
import { activeRom, activeRomPath, getActiveRegion, getPlayRegion, listRomEntries, listRoms, removeRom, romPathOf } from './romStore'
import { loadGrowth } from './growthStore'
import { addCaptured, markSeen } from './captureSave'
import { throwFromBag } from './ballThrow'
import { gbaBallContext } from './gbaBallContext'
import { getProfile, setProfile, type Profile } from './profileStore'
import { getFriends, setFriends } from './friendsStore'
import { getMulti, setMulti } from './multiStore'
import { currentDifficulty, getRun, setRun, shinyOddsFor } from './runStore'
import { balancedPrice, pickupTable, randomShop, randomStarters, randomStatic, starterSwaps as randomStarterSwaps } from './randomizer'
import { rollPickup } from '@shared/randomizer/itemsRandom'
import { boostCatchRates, boostedShinyOdds, coopBonusInfo, currentLevelCap, LOCAL_ID, setCoopState, xpPolicyFor } from './coopState'
import type { PlayerPos } from '@shared/coop/proximity'
import { setXpPolicy } from './battleExp'
import { loadAi } from './aiStore'
import { warmBattle } from './battleWarm'
import { getMugshot, getPlayerBack, getTransitionArt, getTrainerMusic, getTrainerPic, getWildMusic } from './trainerPicStore'
import { STEVEN_FOE_A, STEVEN_FOE_B } from '@shared/stevenBattle'
import { stevenDone, stevenPartner, stevenPending, stevenSelection } from './stevenBattle'
import { TENT_PARTNER } from '@shared/battleTent'
import { TENT_TRAINER, tentBattle, tentPick, tentSpecial, tentDomeKeep, tentDomePick, tentDomeView, tentView } from './battleTent'
import { dsTowerBattle, dsTowerCall } from './sinnohFrontierDesk'
import { johtoHouseBattle } from './johtoTrials'
import { fromTree } from './johtoHeadbutt'
import { dsBpShop, dsBpShopKind } from './sinnohFrontierBp'
import { unysBpShop } from './unysPointShop'
import { unysKeepSim } from './unysTrialHost'
import { dsRunLocked } from '@shared/sinnohFrontier'
import type { DsTowerAsk } from '@shared/sinnohFrontierFlow'
import { hillCall } from './trainerHillIpc'
import { towerCall } from './trainerTowerIpc'
import { towerFoe } from './trainerTower'
import { hillFoe } from './trainerHill'
import { sbCall, sbFoeSetup } from './sbBattle'
import { SB_TRAINER } from '@shared/secretBaseBattle'
import { hillTrainerOf } from '@shared/trainerHill'
import { loadBattleTexts } from './battleTextStore'
import { fillText } from '@shared/battleTexts'
import { scaleLevel, type Difficulty } from '@shared/difficulty'
import { itemKey, storyOp } from './storyOps'
import { underDig } from './sinnohUnderDig'
import { underResume } from './sinnohUnderData'
import { journalFight, journalPc, journalShop, journalVisit, type JournalFight } from './sinnohJournal'
import type { GameNames } from '@shared/names'
import { daycareSpecial, daycareTick } from './daycare'
import { annexSpecial } from './frontierAnnex'
import { keepRoamer, takeRoamer } from './roamerKanto'
import { RoamerFlight } from './roamerBattle'
import { berryView, waterFromBag } from './berries'
import { blockCaseView, blockGive, tossBlock } from './pokeblockCase'
import { extractPokeblock } from './gbaPokeblock'
import { activeReader } from './romSpecials'
import { vsSeekerCheck, vsSeekerData, vsSeekerDrain, vsSeekerStep } from './vsSeeker'
import { EGG_DEX } from '@shared/team'
import { GEN_ENDS } from '@shared/randomizer/options'
import { formOf, formSuffix, letterOf, UNOWN_NUM } from '@shared/unown'
import { devAct, devCatalog, devGet, devRules } from './devTools'
import { openDevWindow } from './devWindow'
import { openLogFolder } from './logFile'
import { checkForUpdate, installUpdate } from './updater'
import type { DevAction } from '@shared/dev'
import { sinnohTrainerId } from '@shared/sinnohFlags'
import { sinnohGymLeaders, sinnohTrainerPic } from './sinnohTrainers'
import { platinumRom } from './sinnohData'
import { platineDex, platineNurse } from './source/platine'
import { noteEvoPlace } from './source/evoData'
import { sinnohBattleSprites, sinnohMonImageIcon } from './sinnohMonImage'
import { monLook, type MonLook } from '@shared/monLook'
import type { G4SceneQuery } from '@shared/gen4Scene'
import { sinnohScene, sinnohTransition } from './sinnohScene'
import type { BattleWhere, SoonMon } from '@shared/api'
import { sinnohBattleUi } from './sinnohBattleUi'
import { sinnohWildDouble } from './sinnohWildDouble'
import { sinnohBadge, sinnohEggGfx, sinnohEnding, dsFishSounds, sinnohFieldFx, sinnohStepImages, sinnohWeather } from './source/platineImages'
import { platineAnim, platineBall } from './platineAnim'
import type { G4Request } from '@shared/gen4Effect/types'
import { dsBagItem, dsPartyIcon } from './sinnohBattleIcons'
import { userFrames } from './userFrames'
import { readDsSkin } from './dsSkin'
import { loadTrainer,speciesId as romSpeciesId, type TrainerSetup } from './trainerBattle'
import { loadWallyBattle } from './wallyStart'
import { oldManView } from './kantoOldMan'
import { mergeSetups } from './battleTwo'
import { ownerOfUid } from '@shared/twoTrainers'
import { WALLY_ATTACK_TURNS } from '@shared/wallyBattle'
import { registerArenaBattleIpc } from './arenaBattle'
import { registerBattle7Ipc } from './battle7Ipc'
import { registerDex7Ipc } from './n3ds/dexIpc'
import { registerSound7Ipc } from './n3ds/soundIpc'
import { registerEffect7Ipc } from './n3ds/effectIpc'
import { registerTowerLinkIpc } from './towerLinkIpc'
import { arenaCaught, arenaCatalog, arenaCheck, arenaLearn, arenaTeamsGet, arenaTeamsSet } from './arenaTeams'
import { activeRandom, activeSeen, devTaint, setClockStart, finishIntro, forceGroupRules, countStep, trainerCard, commitSave, deleteSlot, listSlots, listVault, loadSave, newSlot, reloadSave, saveStatus, selectSlot, setPlaying, writeSave, setSaveBattleRules, setSaveMega, ultraReady } from './saveStore'
import { cleanBattleRules } from '@shared/battleRules'
import { isMegaItem } from '@shared/mega'
import { megaOn } from './megaState'
import { isBoss, withFoeMega, type MegaGame } from './megaFoes'
import { megaItemIcon } from './megaRom'
import { registerMegaIpc } from './megaIpc'
import { gameDex, holdGameRules } from './gameData'
import { loadFishTexts, dsRodRate, pickEncounter, rockRate, sinnohBattleTerrain, noteStep, type Encounter } from './wildStore'
import { rateTest, type FluteState } from '@shared/wild'
import { stateSpecial } from './romStateSpecials'
import type { Grid } from './romMauville'
import { cyclingResults, cyclingRoadState, gridSpecial } from './mauvilleActive'
import type { WildKind } from '@shared/wild'
import type { StoryStateIn } from '@shared/stateSpecials'
import type { PokenavTutorial } from '@shared/pokenav'
import type { Rod } from '@shared/fishing'
import { palNotice, type DsFishInfo } from '@shared/fishingDs'
import { applyPcAction, type PcAction, type PcView } from '@shared/pcStorage'
import { buildPcView, sortInfo } from './pcView'
import { withWallpapers } from './johtoWallpapers'
import { buildTeamView } from './teamView'
import { unysTeamView } from './unysTeamView'
import { pikeBlackout, pikeKeep, pikeWildEncounter, pikeWildSetup } from './frontierPikeBattle'
import { pyramidCallIpc, pyramidKeep, pyramidWildEncounter, pyramidWildSetup } from './pyramidBattle'
import { inPyramidRun, pyramidBagUse, pyramidBagView, pyramidGive, pyramidTake, battleBag } from './pyramidBag'
import { bagAsItems, bagTake } from '@shared/frontierPyramid'
import { loadFrontier } from './frontierTower'
import { RUN_LOCK_EN, RUN_LOCK_FR } from '@shared/frontierRun'
import { buildBagFull, itemLabel, useBagItem } from './bagUse'
import { johtoJuiceBox, johtoJuiceStep } from './johtoJuice'
import { itemNumber, REPEL_STEPS } from '@shared/itemUse'
import { learnMove, moveLearnView } from './moveTutor'
import { tutorTeach, tutorView } from './tutorSpecial'
import { relearnInfo, relearnTeach } from './moveRelearner'
import { applyEvolution, declineEvolution, gainFriendship, manualEvolution, pendingEvolutions } from './evolve'
import { consumeTradeEvo, journalView, tradeOp, tradeOffers } from './playerTrade'
import type { TradeOpRequest } from '@shared/coop/tradeProtocol'
import { giveHeldItem, swapMoves, swapParty, takeHeldItem } from './teamActions'
import { buildShop, shopAct } from './shopView'
import { withTmInfo } from './shopTm'
import { applyWindowSettings, currentWindowSettings, setWindowMode } from './windowSettings'
import { DEFAULT_WINDOW, type WindowSettings } from '@shared/settings'
import { healParty } from './heal'
import { endingData } from './endingStore'
import { resetEliteFour } from '@shared/leagueSpecials'
import { cleanHofEntry } from '@shared/coop/hallOfFame'
import { feederInFront, feederPlace, feederWildNature, loadSafariData, loadSafariTexts, safariBlocks, safariStep } from './safari'
import { NATURE_ORDER } from '@shared/safariEm'
import { johtoSafariTakeCall, johtoSafariData, johtoSafariStatus, johtoSafariPark, johtoSafariResume, johtoHudStatus } from './johtoSafari'
import { johtoBugAbort, johtoBugBalls, johtoBugCatch } from './johtoBug'
import { sinnohZone } from '@shared/sinnoh'
import { johtoScene } from './johtoScenes'
import { sealScreen, wornByUid } from './sinnohSeals'
import { poffinScreen } from './sinnohPoffins'
import { contestScreen } from './sinnohContestShow'
import { dsPhotoScreen } from './dsPhoto'
import { dsFlightArt } from './dsFlight'
import { johtoNewDay } from './johtoDaily'
import { startJohtoSafari, type JohtoSafariBattle } from './johtoSafariBattle'
import { SAFARI_ZONE } from '@shared/johtoSafari'
import { SafariBattle, type SafariSetup } from './safariBattle'
import { perfStatus, relaunchApp, setPerf } from './perfSettings'
import { refreshLang, setLangSetting } from './gameLang'
import { moneyLost, type HealInfo } from './gbaHeal'
import { type ScriptState } from '@shared/scriptVm'
import { saveStory } from './storySave'
import type { NurseTexts } from '@shared/nurse'
import { canFight, healRevived, nzSafariRule, nzSession, nzSettle, nzStatus, nzWildStart } from './nuzlocke'
import { registerNuzlockeIpc } from './nuzlockeIpc'
import { registerSlotIpc } from './slotIpc'
import { registerRouletteIpc } from './rouletteIpc'
import { registerBlenderIpc } from './blenderIpc'
import { registerBerryCrushIpc } from './berryCrushIpc'
import { registerContestIpc } from './contestIpc'
import { registerPlatineSound } from './platineSound'
import { loadHudFont } from './winFont'
import { countBadges } from '@shared/coop/levelCap'
import { registerSoulLinkIpc } from './soulLink'
import { noteShinyGift, registerShinyHuntIpc, settleShiny, wildShinyOdds } from './shinyHunt'
import { engineOfCode } from '@shared/gameProfile'
import type { DsAnimRequest } from '@shared/dsEffect/bundle'

// Badges du joueur qui combat (bonus de niveau des adversaires selon la difficulté).
const saveBadges = (save: { story: { flags: number[] }; region?: Parameters<typeof countBadges>[1] }): number => countBadges((f) => save.story.flags.includes(f), save.region)

let current: BattleSession | null = null
let fieldWeather = 0 // météo affichée sur le terrain (envoyée par le jeu : en-tête, scripts, cases météo)
let safariPos: { map: number; x: number; y: number } | null = null // dernier pas du joueur (Hoenn : mangeoires à portée)
const safariNature = (save: SaveData, forced: boolean): string | undefined => {
  const n = safariPos && !forced && save.safari ? feederWildNature(save, safariPos.map, safariPos.x, safariPos.y) : null
  return n === null ? undefined : NATURE_ORDER[n]
}
// Hoenn : données du combat Safari (menu, textes, nature du monstre, blocs du Coffret) ; absent en Kanto
async function safariEmSetup(foe: StoredMon, save: SaveData): Promise<SafariSetup['em']> {
  const data = (await loadSafariData())?.em
  const r = await activeReader()
  return data ? { data, nature: Math.max(0, NATURE_ORDER.indexOf(foe.nature)), blocks: save.pokeblocks ?? [], colors: (r && extractPokeblock(r)?.colors) || undefined } : undefined
}
let safariCur: SafariBattle | JohtoSafariBattle | SinnohParkBattle | null = null // combat du Parc Safari en cours (à la place de `current`)
let soonWild: { species: string; gender: 'M' | 'F'; at: number } | null = null // sexe du sauvage tiré dès la transition (son modèle 3D est préparé)
let pendingEnc: { group: number; index: number; enc: Encounter; water?: boolean; fished?: boolean } | null = null // tirée par le contrôle du Repousse (water : sur l'eau ou à la canne)
let lastWildStart: { group: number; index: number; enc: Encounter; at: number } | null = null // dernier combat lancé

// Écrit dans la sauvegarde l'état de l'équipe à la fin du combat (PV, statut, PP).
// Provisoire : en cas de défaite totale, l'équipe est soignée (le Centre de soins arrivera à l'étape 43).
async function saveBattleResult(result: BattleResult, results: PartyResult[], captured?: StoredMon, prize = 0, wild = false, journal?: JournalFight): Promise<void> {
  const save = await loadSave()
  if (result === 'win') save.money += prize
  if (wild && result === 'win') save.wildKos = (save.wildKos ?? 0) + 1 // sauvage mis K.O. (carte Dresseur)
  if (captured) noteCapture(captured)
  if (captured && !johtoBugCatch(save, captured)) addCaptured(save, captured) // concours d'insectes : gardé à part
  if (journal || captured) journalFight(save, result, journal ?? {}, captured) // Platine : Journal
  settleShiny(save, result, captured) // Shiny Hunt : chaîne de captures, dex Shiny
  await nzSettle(save, result, results, captured) // Nuzlocke / Mode K.O. : zone, capture, morts (avant le soin de défaite)
  for (const p of save.party) {
    const r = results.find((x) => x.uid === p.uid)
    // expérience, niveaux et attaques : gardés même en cas de défaite (gagnés sur les adversaires déjà vaincus)
    if (r) {
      if (r.exp !== undefined) p.exp = r.exp
      if (r.level !== undefined) {
        for (let lv = p.level + 1; lv <= r.level; lv++) {
          logEvent(p, 'level', `niveau ${lv}`)
          gainFriendship(p)
        }
        p.level = r.level
      }
      if (r.moves) p.moves = r.moves
    }
    if (result === 'lose') {
      p.currentHp = computeStats(p)?.hp ?? p.currentHp
      p.status = undefined
      p.pp = undefined
    } else if (r) {
      p.currentHp = r.hp
      p.status = r.status
      p.pp = r.pp
    }
  }
  if (result !== 'lose') await applyPickup(save)
  if (isUnys()) unysPairHeal(save) // un partenaire suit : équipe soignée après chaque combat
  await writeSave(save)
}

// Talent Ramassage (gen 3) : après le combat, 10 % par monstre au talent Ramassage sans objet tenu (table de la ROM).
async function applyPickup(save: SaveData): Promise<void> {
  const holders = save.party.filter((p) => p.egg === undefined && !p.heldItem && gameDex.abilities.get(p.ability).id === 'pickup')
  if (holders.length === 0) return
  const table = await pickupTable()
  for (const p of holders) {
    const item = rollPickup(table, Math.random, p.level)
    if (item) p.heldItem = itemKey(item)
  }
}

const ESCAPE_ROPE = 'item:85' // Corde Sortie (vérifié dans names.json)
const EXPLORER_KIT = `item:${itemFromDs(EXPLORER_KIT_DS)}`

async function loadHealInfo(): Promise<HealInfo | null> {
  const rom = isSinnoh() || isUnys() ? null : await activeRom() // les Centres de la ROM GBA ne sont pas à Sinnoh
  try {
    if (rom) return JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'heal.json'), 'utf-8')) as HealInfo
  } catch {
    // pas de table : Bourg Palette
  }
  return null
}

function spotOf(info: HealInfo | null, save: SaveData): { group: number; map: number; x: number; y: number } {
  return info?.heal[(save.respawn ?? 1) - 1] ?? { group: 3, map: 0, x: 6, y: 8 }
}

async function respawnSpot(save: SaveData): Promise<{ group: number; map: number; x: number; y: number }> {
  return (await sinnohSpot(save)) ?? spotOf(await loadHealInfo(), save)
}

// À Sinnoh : retour au dernier Centre qui a soigné, sinon devant la maison.
async function sinnohSpot(save: SaveData): Promise<{ group: number; map: number; x: number; y: number } | null> {
  const home = isUnys() ? await unysRespawn(save) : isSinnoh() ? save.sinnohRespawn ?? (await sinnohStart()) : null
  return home && { group: home.group, map: home.index, x: home.x, y: home.y }
}

const gbaDirOf = async (style: unknown): Promise<{ sha1: string; dir: string; path: string; gameCode: string } | null> => {
  if (isGbaStyle(style as BattleStyle)) {
    const rom = await gbaStyleRom(style as 'kanto' | 'hoenn')
    return rom ? { ...rom, gameCode: (await listRoms())[style as 'kanto' | 'hoenn']!.gameCode } : null
  }
  const rom = await activeRom()
  const path = await activeRomPath()
  return rom && path ? { sha1: rom.sha1, dir: cacheDirFor(rom.sha1), path, gameCode: rom.gameCode } : null
}

// Clé « groupe-carte » dans les tables de la ROM GBA ; rien à Sinnoh (ces numéros y désignent d'autres lieux).
const mapKey = (group: number, index: number): string => (isSinnoh() || isUnys() ? '' : `${group}-${index}`)

// Objet de combat (Attaque +, poupée...) : consommé seulement s'il a eu un effet.
async function useItemFromBag(key: string, target?: number, move?: number): Promise<void> {
  const session = current
  if (!session || !session.canAct()) return
  if (session.refuse('item', key)) return
  const save = await loadSave()
  if (inPyramidRun(save)) {
    // Pyramide : l'objet vient du Sac de combat
    const bag = battleBag(save)
    if (!bag.some((b) => b.key === key) || !session.useItem(key, target, move)) return
    bagTake(bag, key)
    await writeSave(save)
    session.setBalls(bagAsItems(bag))
    return
  }
  if ((save.items[key] ?? 0) < 1) return
  if (!session.useItem(key, target, move)) return
  save.items[key] -= 1
  if (save.items[key] <= 0) delete save.items[key]
  await writeSave(save)
  session.setBalls(save.items)
}

async function readPngDataUrl(path: string): Promise<string | null> {
  try {
    const buf = await readFile(path)
    return `data:image/png;base64,${buf.toString('base64')}`
  } catch {
    return null
  }
}

export function registerIpc(): void {
  void refreshLang()
  registerNuzlockeIpc()
  registerArenaBattleIpc()
  registerBattle7Ipc()
  registerDex7Ipc()
  registerSound7Ipc()
  registerEffect7Ipc()
  registerTowerLinkIpc()
  registerSlotIpc()
  registerRouletteIpc()
  registerBlenderIpc()
  registerBerryCrushIpc()
  registerContestIpc()
  registerPlatineSound(ipcMain)
  ipcMain.handle(IPC.hudFont, () => loadHudFont())
  registerShinyHuntIpc()
  registerSoulLinkIpc()
  ipcMain.handle(IPC.romImport, async (event, kind?: unknown): Promise<RomImportResult> => {
    const [title, filter] =
      kind === 'gba'
        ? [tr('Choisir une ROM GBA', 'Choose a GBA ROM'), { name: 'ROM GBA', extensions: ['gba'] }]
        : kind === 'ds'
          ? [tr('Choisir une ROM DS', 'Choose a DS ROM'), { name: 'ROM DS', extensions: ['nds'] }]
          : !GEN7_PLAYABLE
            ? [tr('Choisir une ROM GBA ou DS', 'Choose a GBA or DS ROM'), { name: 'ROM GBA, DS', extensions: ['gba', 'nds'] }]
            : kind === '3ds'
              ? [tr('Choisir une ROM 3DS', 'Choose a 3DS ROM'), { name: 'ROM 3DS', extensions: ['3ds', 'cci'] }]
              : [tr('Choisir une ROM GBA, DS ou 3DS', 'Choose a GBA, DS or 3DS ROM'), { name: 'ROM GBA, DS, 3DS', extensions: ['gba', 'nds', '3ds', 'cci'] }]
    const options: OpenDialogOptions = { title, properties: ['openFile'], filters: [filter] }
    const win = BrowserWindow.fromWebContents(event.sender)
    const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    if (res.canceled || res.filePaths.length === 0) return { status: 'canceled' }
    return importRomFile(res.filePaths[0], () => event.sender.send(IPC.romExtract))
  })
  registerRomFolderIpc()

  // Au lancement : si le cache de la ROM date d'une ancienne version, on le reconstruit (sans réimporter la ROM).
  let cacheCheck: Promise<unknown> | null = null
  ipcMain.handle(IPC.romList, async () => {
    const roms = await listRoms()
    // une ROM par fil : les deux se préparent en même temps, la fenêtre reste libre ; un 2e appel attend la même préparation
    cacheCheck ??= Promise.all(
      (['kanto', 'hoenn'] as const).map(async (region) => {
        const rom = roms[region]
        const path = rom ? await romPathOf(region) : null
        if (rom && path) await buildMapCache(path, rom.sha1)
      })
    )
    await cacheCheck
    return roms
  })
  ipcMain.handle(IPC.romEntries, () => listRomEntries())
  ipcMain.handle(IPC.romRemove, async (_event, region: Region) => {
    if (isRegion(region)) await removeRom(region)
    await refreshLang()
    return listRomEntries()
  })

  ipcMain.handle(IPC.dsGet, async () => ({ ...(await dsView()), usum: ultraSunReady() }))
  ipcMain.handle(IPC.dsRemove, async () => ({ ...(await removeDs()), usum: ultraSunReady() }))
  ipcMain.handle(IPC.dsSprites, async (_e, v: unknown) => ({ ...(await setSpriteSource(v)), usum: ultraSunReady() }))
  ipcMain.handle(IPC.ultraGet, () => ultraView())
  ipcMain.handle(IPC.ultraRemove, async () => {
    removeUltra()
    await syncUltra()
    return ultraView()
  })
  void syncUltra() // ROM 3DS arrivée ou partie depuis la dernière fois
  ipcMain.handle(IPC.dsCry, (_e, num: unknown) => (typeof num === 'number' ? anyCry(num) : null))
  registerBattleStyleIpc()
  ipcMain.handle(IPC.dsTerrain, async (_e, terrain: unknown, style?: unknown) => {
    // style demandé par le combat : décor 3D seulement pour Blanc 2 ; sinon le réglage habituel
    const wanted = style ? style === 'unys' : (await spriteSource()) === 'ds'
    if (!wanted || !Number.isInteger(terrain)) return null
    const rom = await dsRom()
    if (!rom) return tr('ROM Blanc 2 introuvable ou modifiée', 'White 2 ROM missing or changed') // raison affichée en Arène
    try {
      return isUnys() ? unysScene(rom, terrain as number) : dsBattleScene(rom, terrain as number)
    } catch (e) {
      console.error('ROM DS, décor 3D :', e)
      return tr('lecture impossible : ', 'unreadable: ') + (e instanceof Error ? e.message : String(e))
    }
  })

  ipcMain.handle(IPC.dsMoveAnim, async (_e, req: DsAnimRequest) => {
    if (!req || !Array.isArray(req.present)) return null
    // Blanc 2 uniquement : toutes les attaques ; plus ancienne génération : seulement 355-559
    const all = req.style ? req.style === 'unys' : (await spriteSource()) === 'ds'
    const rom = all || dsAnimInOldest(req.move) ? await dsRom() : null
    if (!rom) return null
    try {
      return dsMoveAnim(rom, req)
    } catch (e) {
      console.error('ROM DS, anim d attaque :', e)
      return null
    }
  })

  ipcMain.handle(IPC.mapGet, (_event, region: Region, group: number, index: number) =>
    getMapData(region, group, index)
  )

  ipcMain.handle(
    IPC.battleStart,
    async (event, group: number, index: number, forced?: { species: number; level: number; noCatch?: boolean; firstBattle?: boolean; wally?: boolean }): Promise<BattleStartResult> => {
      const valid = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= 255
      if (!valid(group) || !valid(index)) return { status: 'error', message: tr('Carte invalide.', 'Invalid map.') }
      // Parc de l'Amitié : la créature qui attend au parc, telle quelle ; ni équipe du joueur, ni rangement ici
      const parked = forced ? null : await parkFoe(group, index)
      if (parked) {
        const save = await loadSave()
        const num = gameDex.species.get(parked.species).num
        const maxHp = computeStats(parked)?.hp ?? parked.currentHp
        const named = parked.nickname ?? speciesName(await loadGameNames(), parked.species) ?? parked.species
        const bs = event.sender
        const fight: SinnohParkBattle = new SinnohParkBattle(
          { name: named, level: parked.level, hp: maxHp, maxHp, dexNum: num, look: formOf(num, parked) ? { form: formOf(num, parked) } : undefined, shiny: parked.shiny, gender: parked.gender === 'M' || parked.gender === 'F' ? parked.gender : undefined },
          PARK_BALLS - (save.park?.order.length ?? 0),
          save.trainerName,
          (view) => { if (safariCur === fight && !bs.isDestroyed()) bs.send(IPC.battleUpdate, view) },
          () => parkCaught(parked.uid)
        )
        current = null
        safariCur = fight
        fight.start()
        return { status: 'ok' }
      }
      // combat sauvage scripté (légendaire, monstre statique) : espèce et niveau imposés par le script
      let enc: Encounter | null
      let onWater = false // Scuba Ball à Sinnoh
      let fished = false // Appât Ball à Johto
      // capture guidée de Timmy (Émeraude) : monstre prêté à Timmy contre le monstre sauvage de la ROM (wally-battle.json)
      const wally = forced?.wally ? await loadWallyBattle() : null
      if (forced?.wally && !wally) return { status: 'error', message: tr('Combat de Timmy introuvable (réimporte ta ROM).', 'Wally battle not found (re-import your ROM).') }
      if (wally) enc = wally.foe
      else if (forced) {
        const id = Number.isInteger(forced.species) ? romSpeciesId(randomStatic(forced.species)) : null
        if (!id || !Number.isInteger(forced.level) || forced.level < 1 || forced.level > 100) return { status: 'error', message: tr('Combat scripté invalide.', 'Invalid scripted battle.') }
        enc = { species: id, level: forced.level }
      } else {
        const p = pendingEnc
        pendingEnc = null // rencontre déjà tirée par le contrôle du Repousse (ou la canne)
        const again = lastWildStart && lastWildStart.group === group && lastWildStart.index === index && Date.now() - lastWildStart.at < 3000
        if (p && p.group === group && p.index === index) {
          enc = p.enc
          onWater = p.water === true
          fished = p.fished === true
          lastWildStart = { ...p, at: Date.now() }
        } else if (again) enc = lastWildStart!.enc // 2e démarrage du même combat (React StrictMode relance l'effet) : même monstre
        else enc = await pickEncounter(getActiveRegion(), group, index)
      }
      if (!enc) return { status: 'error', message: tr('Aucun {#Mon} sauvage ici (réimporte ta ROM).', 'No wild {#Mon} here (re-import your ROM).') }
      const save = await loadSave()
      const growth = await loadGrowth()
      const rateOf = (species: string): number | undefined => growth?.growthRate[gameDex.species.get(species).num]
      if (save.party.length === 0 && !save.lockedRules?.permadeath && !isSinnoh() && !isUnys()) { // starter de secours (à Sinnoh, choisi à l'arrivée), sauf si l'équipe est morte (Mode K.O.)
        const starter = await createWithMoves('charmander', 5, { originTrainer: save.trainerName, growthRate: rateOf('charmander'), shinyOdds: shinyOddsFor(save.shinyOdds) })
        if (starter) {
          perfectShiny(starter, getRun().shinyPerfectIvs)
          stampNew(starter, save, 'starter', 'niveau 5')
          save.party.push(starter)
          noteShinyGift(save, starter)
          await writeSave(save)
        }
      }
      const names = await loadGameNames()
      const label = (mon: StoredMon): StoredMon => {
        const fr = mon.nickname ? null : speciesName(names, mon.species)
        return fr ? { ...mon, nickname: fr } : mon
      }
      const diff = currentDifficulty()
      holdGameRules(true) // Fosse et Pyramide : équipes bâties avec les règles du jeu
      const pyrW = !forced && !wally ? await pyramidWildSetup(group, index) : null // étage de la Pyramide : monstre du tour, équipe = copies du défi
      const pikeW = pyrW ?? (!forced && !wally ? await pikeWildSetup(group, index) : null) // salle sauvage de la Fosse : monstre de la table, équipe = copies du défi
      holdGameRules(!!(pyrW || pikeW))
      const built = pikeW?.foe ?? await createWithMoves(enc.species, wally ? enc.level : scaleLevel(enc.level, diff, saveBadges(save)), { nature: safariNature(save, !!forced), growthRate: rateOf(enc.species), shinyOdds: boostedShinyOdds(wildShinyOdds(save, enc.species, shinyOddsFor(save.shinyOdds))), letter: enc.letter })
      if (built && !pikeW && soonWild?.species === built.species && Date.now() - soonWild.at < 20000 && !gameDex.species.get(built.species).gender) built.gender = soonWild.gender
      if (built) perfectShiny(built, getRun().shinyPerfectIvs)
      if (built && isUnys()) await unysWildTraits(built, !forced && enc.kind === 'dark', undefined, forced ? rateOf(enc.species) : undefined)
      if (built && forced && johtoShiny()) built.shiny = true // Johto : chromatique voulu par le script
      const roam = built && forced && !wally ? takeRoamer(save, forced.species, built) : null // errant de Kanto : toujours le même
      const foe = roam ?? built
      if (save.party.length === 0 || !foe) return { status: 'error', message: tr('Impossible de créer le combat.', 'Could not create the battle.') }
      if (!wally && !pikeW && !save.party.some((p) => canFight(p))) return { status: 'error', message: tr('Aucun {#Mon} en état de combattre.', 'No {#Mon} able to battle.') }
      const johtoPark = !forced && !!johtoSafariStatus(save) && sinnohZone(group, index) === SAFARI_ZONE
      const nzMsg = wally || pikeW ? '' : await nzWildStart(save, group, index, foe, forced && !fromTree(forced.species, forced.level) ? 'forced' : save.safari || johtoPark ? 'safari' : 'wild')
      if (!wally && !pikeW) save.wildBattles = (save.wildBattles ?? 0) + 1 // carte Dresseur (écrit avec markSeen plus bas)
      const sender = event.sender
      if (save.safari && !forced) {
        // Parc Safari : combat sans monstre du joueur (BALL / APPAT / PIERRE / FUITE)
        const num = gameDex.species.get(foe.species).num
        const maxHp = computeStats(foe)?.hp ?? foe.currentHp
        const named = label(foe)
        const safari: SafariBattle = new SafariBattle(
          {
            foe,
            foeMon: { name: named.nickname ?? foe.species, level: foe.level, hp: maxHp, maxHp, dexNum: num, look: formOf(num, foe) ? { form: formOf(num, foe) } : undefined, shiny: foe.shiny, gender: foe.gender === 'M' || foe.gender === 'F' ? foe.gender : undefined },
            catchRate: boostCatchRates(growth?.catchRate ?? null)?.[num] ?? 45,
            fleeRate: growth?.fleeRate?.[num] ?? 0,
            balls: save.safari.balls,
            player: save.trainerName,
            texts: await loadSafariTexts(),
            em: await safariEmSetup(foe, save)
          },
          (view) => {
            if (safariCur === safari && !sender.isDestroyed()) sender.send(IPC.battleUpdate, view)
          },
          async (balls) => {
            const s = await loadSave()
            if (s.safari) s.safari.balls = balls
            await writeSave(s)
          },
          (result, captured) => void saveBattleResult(result, [], captured),
          async (i) => {
            const s = await loadSave()
            s.pokeblocks?.splice(i, 1) // le bloc lancé quitte le Coffret
            await writeSave(s)
          }
        )
        safari.rule = nzSafariRule(save) // Nuzlocke : 1re rencontre du Parc (une zone, ou une par carte en sous-zones)
        markSeen(save, foe.species, foe)
        await writeSave(save)
        current = null
        safariCur = safari
        safari.start(nzMsg)
        return { status: 'ok' }
      }
      safariCur = null
      if (johtoPark) { // Parc Safari de Johto : BALL / APPÂT / BOUE / FUITE
        const num = gameDex.species.get(foe.species).num
        markSeen(save, foe.species, foe)
        await writeSave(save)
        const park = await startJohtoSafari({
          foe, name: label(foe).nickname ?? foe.species, notice: nzMsg, rule: nzSafariRule(save),
          catchRate: boostCatchRates(growth?.catchRate ?? null)?.[num] ?? 45, fleeRate: growth?.fleeRate?.[num] ?? 0,
          update: (view) => { if (!sender.isDestroyed()) sender.send(IPC.battleUpdate, view) },
          finish: (result, captured) => saveBattleResult(result, [], captured)
        })
        if (!park) return { status: 'error', message: tr('Impossible de créer le combat.', 'Could not create the battle.') }
        current = null
        safariCur = park
        return { status: 'ok' }
      }
      const session: BattleSession = new BattleSession(
        (view) => {
          if (current === session && !sender.isDestroyed()) sender.send(IPC.battleUpdate, wally?.oldMan ? oldManView(frenchView(view, names)) : frenchView(view, names))
        },
        (result, party, captured) => {
          holdGameRules(false)
          if (pyrW) void pyramidKeep(party, result, false)
          else if (pikeW) void pikeKeep(party, result, true) // Fosse : PV, PP et statut des copies gardés
          else if (!wally) { // combat de Timmy : rien ne change pour le joueur
            const state = roam ? session.foeState() : null
            const saved = saveBattleResult(result, party, captured, 0, true, { foe })
            if (roam) void saved.then(() => keepRoamer(state))
          }
        }
      )
      session.wally = wally ? { attackTurns: wally.attackTurns ?? WALLY_ATTACK_TURNS } : null
      if (roam) session.roamer = new RoamerFlight()
      session.catchRates = boostCatchRates((await loadGrowth())?.catchRate ?? null)
      session.texts = await loadBattleTexts()
      if (wally?.texts && session.texts) session.texts = { ...session.texts, wally: wally.texts }
      setXpPolicy(xpPolicyFor(save))
      session.trainer = save.trainerName
      if (isUnys()) unysSpotDrop() // un combat efface la tache
      session.aiSkill = 0 // sauvages : comme la ROM (attaque au hasard), quelle que soit la difficulté
      const aiData = await loadAi()
      session.aiSetup = aiData ? { data: aiData, flags: 0 } : null
      session.itemNames = names?.items ?? []
      if (isSinnoh() && !wally && !pikeW) session.ballContext = { ...(await sinnohBallContext(save, group, index, onWater, foe.species)), fishing: fished }
      if (isUnys()) session.ballContext = await unysBallContext(save, group, index, onWater, foe.species)
      if (!isSinnoh() && !isUnys() && !wally && !pikeW) session.ballContext = await gbaBallContext(save, group, index, onWater, foe.species)
      session.setBalls(johtoBugBalls(save) ?? save.items)
      session.noCatch = forced?.noCatch === true || forced?.firstBattle === true || !!pikeW // Fosse : capture impossible // Ossatueur de la Tour de Lavanville (combat GHOST de la ROM : balle esquivée)
      session.firstBattle = forced?.firstBattle === true // 1er combat d'Émeraude (sac du Prof. Seko)
      session.fieldWeather = fieldWeather
      if (pikeW) {
        session.noExp = true
        session.noMega = true
        if (pyrW) session.setBalls(bagAsItems(battleBag(save))) // Pyramide : les objets du Sac de combat servent
        else session.rule = () => tr('Les objets du Sac ne peuvent pas servir ici.', "Items from the Bag can't be used here.")
      }
      if (!wally && !pikeW) nzSession(session, save, true)
      const foes = isUnys() ? await unysWildFoes(session, save, { group, index, foe, blocked: !!forced || enc.kind !== 'dark', rate: rateOf }, forced ? undefined : enc.kind) : await sinnohWildDouble(session, save, { group, index, foe, blocked: !!(forced || wally || pikeW), rate: rateOf })
      if (!wally && !pikeW) {
        // capture guidée de Timmy : le dex du joueur ne change pas (le monstre vu est celui de Timmy)
        markSeen(save, foe.species, foe)
        await writeSave(save)
      }
      current = session
    safariCur = null
      if (isSinnoh()) session.seals = wornByUid(save)
      await session.start(wally ? [label(wally.ally)] : pikeW ? pikeW.team.map(label) : save.party.filter((p) => canFight(p)).map(label), foes.map(label), growth)
      session.notice(nzMsg)
      return { status: 'ok' }
    }
  )

  ipcMain.handle(IPC.trainerStart, async (event, id: number, id2?: number): Promise<BattleStartResult> => {
    if (isUnys()) unysSpotDrop()
    const rom = await activeRom()
    if ((!rom && !isDsPlay()) || !Number.isInteger(id) || id < 0) return { status: 'error', message: tr('Dresseur invalide.', 'Invalid Trainer.') }
    const growth = await loadGrowth()
    const rateOf = (species: string): number | undefined => growth?.growthRate[gameDex.species.get(species).num]
    holdGameRules(true) // lieux aux règles fixes (Tours, Zone de Combat, Tentes) : bâtis avec les règles du jeu
    // Tour de Combat de Sinnoh : copies de l'équipe ; la série est écrite « en combat » avant de lire la partie
    const tower = isSinnoh() ? (await johtoHouseBattle(id, rateOf)) ?? (await dsTowerBattle(id, rateOf)) : isUnys() ? await unysCupBattle(id, rateOf) : null // Unys : le tournoi
    const tree = isUnys() ? await unysTreeFoe(id) : null // Arbre Creux : la vraie équipe, sans soin
    if (tower === 'refused') return holdGameRules(false), { status: 'error', message: tr('Impossible de créer le combat de dresseur.', 'Could not create the Trainer battle.') }
    const save = await loadSave()
    const diff = currentDifficulty()
    // Tente de combat de Poivressel : monstres loués contre le dresseur tiré (battle-tent.json), rien ne change pour l'équipe
    const tent = id === TENT_TRAINER ? await tentBattle() : null
    // Centre spatial d'Algatia : combat multi avec Pierre contre Max et Kelvin (3 monstres choisis, rien ne change pour l'équipe)
    const steven = !tent && stevenPending() && id === STEVEN_FOE_A && id2 === STEVEN_FOE_B ? await stevenPartner() : null
    const picked = steven ? (stevenSelection() ?? []).map((i) => save.party[i]).filter((m): m is StoredMon => !!m && canFight(m)) : null
    if (stevenPending()) stevenDone()
    // Sinnoh : un personnage combat à côté du joueur contre les deux dresseurs
    const ally = isUnys() ? await takeUnysAlly(id, id2) : await takeSinnohAlly(id, id2)
    // Butte d'entraînement : dresseurs de l'étage (pseudo-numéros), vraie équipe du joueur, ni argent ni expérience
    const hillOf = async (n: number | undefined): Promise<TrainerSetup | null> => {
      const h = n === undefined ? null : hillTrainerOf(n)
      const f = h ? await hillFoe(h.floor, h.i) : null
      return f ? { name: f.name, foes: f.foes, prize: 0, ai: 7, cls: f.cls, items: [], double: false } : null
    }
    // Tour des Dresseurs : même règle (vraie équipe, ni argent ni expérience), duo = un combat double
    const floor = await towerFoe(id)
    const hill = floor ? { name: floor.name, foes: floor.foes, prize: 0, ai: 7, cls: floor.cls, items: [] as number[], double: floor.double } : await hillOf(id)
    // base secrète d'un ami : copie de son équipe (expérience et argent comme un dresseur, rien chez l'ami)
    const sbFoe = id === SB_TRAINER ? await sbFoeSetup() : null
    // équipes louées et combat joué pour un ami : la règle du jeu ; la Butte et la Tour des Dresseurs suivent la partie
    holdGameRules(!!(tower || tent || sbFoe))
    const setup = sbFoe ? sbFoe : tent ? { name: tent.name, foes: tent.foes, prize: 0, ai: 0, cls: tent.cls, items: [] as number[], double: !!tent.double } : hill ?? tower?.setup ?? tree ?? await loadTrainer(rom?.sha1 ?? '', id, save.intro?.rivalName ?? 'Blue', rateOf, diff, { badges: saveBadges(save), league: !!(await getMugshot(id)) })
    if (!setup || (!tent && !tower && !save.party.some((p) => canFight(p)))) return holdGameRules(false), { status: 'error', message: tr('Impossible de créer le combat de dresseur.', 'Could not create the Trainer battle.') }
    const names = await loadGameNames()
    const label = (mon: StoredMon): StoredMon => {
      const fr = mon.nickname ? null : speciesName(names, mon.species)
      return fr ? { ...mon, nickname: fr } : mon
    }
    // Émeraude : deux dresseurs simples qui voient le joueur ensemble = un combat double à deux adversaires
    // Tour de Combat, combat multi : second adversaire et partenaire préparés avec le premier
    const multi = tent?.multi
    const train = tower && 'multi' in tower ? (tower as SubwayBattle).multi : undefined // Unys : train Multi
    const setup2 = train ? train.b : multi ? { ...multi.b, prize: 0, ai: 0, items: [] as number[], double: false, clsName: undefined } : !tent && !tower && id2 !== undefined && Number.isInteger(id2) && id2 >= 0 && id2 !== id && !setup.double && !setup.shape ? (hill ? await hillOf(id2) : await loadTrainer(rom?.sha1 ?? '', id2, save.intro?.rivalName ?? 'Blue', rateOf, diff, { badges: saveBadges(save) })) : null
    const pair = setup2 && !setup2.double && (multi || train || steven || ally || save.party.filter((p) => canFight(p)).length >= 2) ? mergeSetups(setup, setup2) : null
    let foesAll = pair ? pair.foes : setup.foes
    // Tours, Zone de Combat, Butte, équipes louées : jamais de Méga ; ailleurs les adversaires importants ont la leur
    const noMega = !!(tower || tent || sbFoe || hill || tree)
    if (megaOn() && !noMega) {
      const game: MegaGame = isUnys() ? 'unys' : isJohto() ? 'johto' : isSinnoh() ? 'sinnoh' : getActiveRegion() === 'hoenn' ? 'hoenn' : 'kanto'
      const armed: StoredMon[] = []
      for (const [k, t] of (pair && setup2 ? [setup, setup2] : [setup]).entries()) {
        const team = foesAll.filter((m) => !pair || ownerOfUid(pair.owners, m.uid) === k)
        const boss = await isBoss(game, t.cls)
        armed.push(...(boss ? await withFoeMega(team, { difficulty: diff.id, badges: saveBadges(save), seed: id + k }) : team))
      }
      foesAll = foesAll.map((m) => armed.find((x) => x.uid === m.uid) ?? m)
    }
    const sender = event.sender
    if (setup.shape) holdGameRules(true) // triples et rotatifs : la 7e génération n'en a pas
    const session: BattleSession = new BattleSession(
      (view) => {
        if (current === session && !sender.isDestroyed()) sender.send(IPC.battleUpdate, frenchView(view, names))
      },
      (result, party, captured) => {
        holdGameRules(false)
        if (isUnys()) unysKeepSim(session) // Trial House : la note se lit dans le combat
        if (tower) tower.end(result, party) // Unys : le tournoi compte les monstres debout
        else if (tent?.pyramid) void pyramidKeep(party, result, true)
        else if (tent?.dome) void tentDomeKeep(session.tied, session.lastMoves)
        else if (tent?.keep) void pikeKeep(party, result, false) // Fosse : PV, PP et statut des copies gardés
        else if (tree) void saveBattleResult(result, party, captured, session.prizeMoney).then(() => (result === 'lose' ? unysTreeLoss() : undefined))
        else if (!tent && !steven) void saveBattleResult(result, party, captured, session.prizeMoney, false, { trainer: { cls: setup.cls, name: setup.name } })
      }
    )
    session.catchRates = growth?.catchRate ?? null
    setXpPolicy(xpPolicyFor(save))
    session.trainer = save.trainerName
    session.trainerName = setup.name
    const texts = await loadBattleTexts()
    session.texts = texts
    const cls = setup.clsName ?? texts?.classNames[setup.cls]
    session.trainerLabel = cls ? `${cls} ${setup.name}` : ''
    session.aiSkill = diff.trainerAi === 'rom' ? 0 : 1 // IA de secours si la ROM n'a pas de données d'IA
    const aiData = await loadAi()
    session.aiSetup = aiData ? { data: aiData, flags: setup.ai >>> 0 } : null // Difficile / Hardcore : IA smart d'abord (battle.ts)
    session.prizeMoney = pair ? pair.prize : setup.prize
    session.doubles = setup.double || !!pair
    if (isUnys()) session.shape = setup.shape
    if (pair && setup2) {
      const lbl = (t: { cls: number; clsName?: string; name: string }): string => {
        const c = t.clsName ?? texts?.classNames[t.cls]
        return c ? `${c} ${t.name}` : t.name
      }
      session.two = { owners: pair.owners, labels: [lbl(setup), lbl(setup2)], aiB: aiData ? { data: aiData, flags: setup2.ai >>> 0 } : null }
    }
    session.fieldWeather = fieldWeather
    session.noMega = noMega
    if (tower && 'opening' in tower) session.opening = tower.opening
    session.foeItems = setup.items
    session.itemNames = names?.items ?? []
    session.difficulty = diff
    session.setBalls(save.items)
    if (steven && picked && picked.length > 0) {
      session.partner = { mons: steven.mons, name: steven.name }
      session.noExp = true // l'équipe est restaurée après le combat (LoadPlayerParty) : ni expérience ni changement
      session.rule = () => tr('Les objets du Sac ne peuvent pas servir ici.', "Items from the Bag can't be used here.")
    } else if (ally && pair) {
      session.partner = ally
      nzSession(session, save, false)
    } else if (tower) {
      if (train) session.partner = train.partner
      session.noExp = true // Tour de Combat : ni expérience, ni argent, ni Sac ; l'équipe ne change pas
      session.rule = () => tr('Les objets du Sac ne peuvent pas servir ici.', "Items from the Bag can't be used here.")
    } else if (tent) {
      if (multi) session.partner = { ...multi.partner, pic: TENT_PARTNER } // image de face, comme le jeu
      session.noExp = true // combat de la Tente : ni expérience, ni objets du sac
      session.palace = tent.palace ?? null // Vergazon : style Palais, les monstres choisissent seuls leur attaque
      session.arena = !!tent.arena // Autéquia : style Arène (3 tours, jugement)
      if (tent.pyramid) session.setBalls(bagAsItems(battleBag(save)))
      else session.rule = () => tr('Les objets du Sac ne peuvent pas servir ici.', "Items from the Bag can't be used here.")
    } else if (hill) {
      session.noExp = true // ni expérience ni argent dans la Butte (les PV, PP et objets du Sac restent réels)
    } else nzSession(session, save, false)
    if (tree) session.rule = () => tr('Les objets du Sac ne peuvent pas servir ici.', "Items from the Bag can't be used here.") // Arbre Creux : Sac fermé par le jeu
    if (!(isUnys() && (tower || tree))) for (const f of foesAll) markSeen(save, f.species, f) // Blanc 2 : lieux de combat hors Dex
    await writeSave(save)
    current = session
    safariCur = null
    if (isSinnoh()) session.seals = wornByUid(save)
    await session.start(tower ? tower.team.map(label) : tent ? tent.team.map(label) : picked && steven ? picked.map(label) : save.party.filter((p) => canFight(p)).map(label), foesAll.map(label), growth)
    return { status: 'ok' }
  })
  ipcMain.handle(IPC.domeView, () => tentDomeView())
  ipcMain.handle(IPC.domePick, (_e, picks: unknown) => (Array.isArray(picks) ? tentDomePick(picks.map(Number)) : false))
  ipcMain.handle(IPC.tentSpecial, (_e, id: number, v: unknown, here: SaveLocation | null) => {
    const vs = Array.isArray(v) ? [0, 1, 2].map((i) => Number(v[i]) || 0) : [0, 0, 0]
    return Number.isInteger(id) ? tentSpecial(id, vs as [number, number, number], here && typeof here === 'object' ? here : null) : null
  })
  ipcMain.handle(IPC.tentView, () => tentView())
  ipcMain.handle(IPC.annexSpecial, (_e, id: unknown, v: unknown, vals: unknown) => {
    const nums = [0, 1, 2].map((i) => (Array.isArray(v) ? Number(v[i]) || 0 : 0))
    const map: Record<number, number> = {}
    if (vals && typeof vals === 'object') for (const [k, x] of Object.entries(vals)) map[Number(k)] = Number(x) || 0
    return typeof id === 'number' && Number.isInteger(id) ? annexSpecial(id, nums, map) : null
  })
  ipcMain.handle(IPC.pyramidCall, (_e, op: unknown, ...args: unknown[]) => (typeof op === 'string' ? pyramidCallIpc(op, args) : null))
  ipcMain.handle(IPC.towerCall, (_e, op: unknown, ...args: unknown[]) => (typeof op === 'string' ? towerCall(op, args) : null))
  ipcMain.handle(IPC.sbCall, (_e, op: unknown, ...args: unknown[]) => (typeof op === 'string' ? sbCall(op, args) : null))
  ipcMain.handle(IPC.sinnohTower, (_e, req: DsTowerAsk) => (isSinnoh() && req && typeof req === 'object' ? dsTowerCall(req) : null))
  ipcMain.handle(IPC.hillCall, (_e, op: unknown, ...args: unknown[]) => (typeof op === 'string' ? hillCall(op, args) : null))
  ipcMain.handle(IPC.tentPick, (_e, mode: unknown, picks: unknown) =>
    (mode === 'rent' || mode === 'swap' || mode === 'own') && Array.isArray(picks) ? tentPick(mode, picks.map(Number)) : false
  )

  ipcMain.handle(IPC.battleAct, (_event, action: BattleAction) => {
    if (!action || typeof action !== 'object') return
    if (action.type === 'safari') return ['ball', 'bait', 'rock', 'run', 'block', 'near'].includes(action.act) ? safariCur?.act(action.act, action.slot) : undefined
    if ((action.type === 'move' || action.type === 'switch') && !(Number.isInteger(action.index) && action.index >= 0 && action.index < 6)) return
    if (action.type === 'ball') return throwFromBag(current, action.ball, { loadSave, writeSave })
    if (action.type === 'item') return useItemFromBag(action.key, Number.isInteger(action.target) && action.target! >= 0 && action.target! < 6 ? action.target : undefined, Number.isInteger(action.move) && action.move! >= 0 && action.move! < 4 ? action.move : undefined)
    if (action.type === 'target' && !(Number.isInteger(action.index) && action.index >= -1 && action.index < 4)) return
    if (action.type === 'move' || action.type === 'switch' || action.type === 'run' || action.type === 'bag' || action.type === 'learn' || action.type === 'askSwitch' || action.type === 'target' || action.type === 'shift') current?.act(action)
  })

  ipcMain.handle(IPC.battleSprites, async (event, dexNum: number, shiny: boolean, look?: MonLook): Promise<BattleSprites> => {
    // forme prise en combat (Méga...) : image fixe tirée du modèle d'Ultra-Soleil ; sans elle, l'image habituelle
    if (look?.forme && gen7Path()) {
      const still = await gen7Sprites(event.sender, dexNum, Boolean(shiny), look.female === true, look.forme)
      if (still.front) return still
    }
    if (isGen7Num(dexNum)) return gen7Sprites(event.sender, dexNum, Boolean(shiny), look?.female === true) // modèles d'Ultra-Soleil
    // style d'un autre jeu ; ce qu'il n'a pas reste comme d'habitude
    const styled = look?.style && Number.isInteger(dexNum) ? await styleSprites(look.style, dexNum, Boolean(shiny), look) : null
    if (styled) return styled
    const own = await sinnohBattleSprites(dexNum, Boolean(shiny), look ?? {})
    if (own) return own
    if (isUnys()) return unysBattleSprites(dexNum, Boolean(shiny), look?.form)
    const rom = await activeRom()
    if (!rom || !Number.isInteger(dexNum) || dexNum < 0) return { front: null, back: null }
    const dir = cacheDirFor(rom.sha1)
    if (dexNum === EGG_DEX) return gbaBattleSprites(dir, null, dexNum, false)
    const form = formSuffix(dexNum, look?.form) // Zarbi : une image par lettre
    const ds = await monImageRom(dexNum)
    if (ds) return dsBattleSprites(ds, dexNum, Boolean(shiny), (await spriteSource()) === 'ds', form ? look!.form : 0)
    return gbaBattleSprites(dir, await activeRomPath(), dexNum, Boolean(shiny), look)
  })

  // Transition d'entrée en combat : type de carte et niveaux comparés (comme le jeu). Le monstre sauvage est tiré ici,
  // puis gardé pour le combat qui suit (même mécanisme que le contrôle du Repousse).
  ipcMain.handle(IPC.battleTransition, async (_e, group: number, index: number, trainerId: number | null, forcedLevel: number | null, where?: BattleWhere) => {
    if (!Number.isInteger(group) || !Number.isInteger(index)) return null
    const rom = await activeRom()
    if (!rom && !isDsPlay()) return null
    let mapType = 0
    try {
      if (!rom) throw new Error('sans ROM GBA')
      const meta = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'battle-bg.json'), 'utf-8')) as BattleBgMeta
      mapType = meta.maps[mapKey(group, index)]?.type ?? 0
    } catch {
      // pas d'infos de carte : lieu « normal »
    }
    const save = await loadSave()
    const lead = save.party.find((p) => p.currentHp > 0 && p.egg === undefined)
    let playerLevel = lead?.level ?? 1
    const diff = currentDifficulty()
    let foeLevel = 1
    let double = false
    let species = where?.species
    const soon: SoonMon[] = []
    const soonOf = (m: StoredMon): SoonMon => {
      const sp = gameDex.species.get(m.species)
      return { dexNum: sp.num, shiny: m.shiny, gender: m.gender === 'M' || m.gender === 'F' ? m.gender : undefined, look: monLook(sp.id, sp.num, m.uid, m.letter) }
    }
    if (Number.isInteger(trainerId) && (trainerId as number) >= 0) {
      const setup = trainerId === SB_TRAINER ? await sbFoeSetup() : await loadTrainer(rom?.sha1 ?? '', trainerId as number, 'Blue', () => undefined, diff, { badges: saveBadges(save), league: !!(await getMugshot(trainerId as number)) })
      soon.push(...(setup?.foes ?? []).slice(0, setup?.double ? 2 : 1).map(soonOf))
      foeLevel = setup?.foes[0]?.level ?? 1 // combat simple : premier monstre de chaque côté
      if (setup?.double || setup?.shape === 'triple') {
        double = true
        // combat double : somme des niveaux des 2 premiers monstres de chaque côté (GetSumOfEnemyPartyLevel / GetSumOfPlayerPartyLevel avec 2)
        foeLevel = setup.foes.slice(0, 2).reduce((n, m) => n + m.level, 0)
        playerLevel = save.party.filter((p) => p.currentHp > 0 && p.egg === undefined).slice(0, 2).reduce((n, m) => n + m.level, 0) || playerLevel
      }
    } else if (Number.isInteger(forcedLevel) && (forcedLevel as number) > 0) foeLevel = forcedLevel as number
    else {
      const enc = pendingEnc && pendingEnc.group === group && pendingEnc.index === index ? pendingEnc.enc : await pickEncounter(getActiveRegion(), group, index)
      if (enc) {
        pendingEnc = { group, index, enc }
        foeLevel = scaleLevel(enc.level, diff, saveBadges(save))
        species ??= gameDex.species.get(enc.species).num
      }
    }
    // sauvage : la couleur n'est pas encore tirée, un modèle ordinaire en attendant
    if (!soon.length) {
      const imposed = Number.isInteger(where?.species) ? romSpeciesId(randomStatic(where!.species!)) : null
      const sp = gameDex.species.get(imposed ?? (pendingEnc && pendingEnc.group === group && pendingEnc.index === index ? pendingEnc.enc.species : ''))
      if (sp.exists) {
        // même tirage que createMon ; un second appel pour le même combat garde le premier
        if (soonWild?.species !== sp.id || Date.now() - soonWild.at > 3000) soonWild = { species: sp.id, gender: Math.random() < sp.genderRatio.M ? 'M' : 'F', at: Date.now() }
        const gender = sp.gender === 'M' || sp.gender === 'F' ? sp.gender : sp.gender === 'N' ? undefined : soonWild.gender
        soon.push({ dexNum: sp.num, shiny: false, gender })
      }
    }
    if (lead) soon.push(soonOf(lead))
    const mugshot = Number.isInteger(trainerId) ? await getMugshot(trainerId as number) : null
    if (isUnys()) {
      const unys = await unysEncounter({ group, index, species, trainerId: Number.isInteger(trainerId) ? (trainerId as number) : undefined, grass: where?.grass, water: where?.water, double }, { name: save.trainerName, female: save.intro?.gender === 1, rival: save.intro?.rivalName })
      if (unys) return { mapType, foeLevel, playerLevel, soon, unys }
    }
    const platine = await sinnohTransition({ group, index, ...where, species, trainerId: Number.isInteger(trainerId) ? (trainerId as number) : undefined, ownLevel: playerLevel, foeLevel, double })
    if (platine) return { mapType, foeLevel, playerLevel, soon, platine }
    return { mapType, foeLevel, playerLevel, soon, mugshot, ...(await getTransitionArt(Number.isInteger(trainerId) ? (trainerId as number) : null)) }
  })

  ipcMain.handle(
    IPC.battleBackground,
    async (_event, group: number, index: number, onTallGrass: boolean, onWater?: boolean, trainerId?: number, species?: number, tileBeh?: number, style?: BattleStyle): Promise<BattleBackground> => {
      const none: BattleBackground = { terrain: 9, image: null }
      noteEvoPlace({ group, index })
      if (style && style !== gameRegion()) return styleBackground(style, group, index, onTallGrass === true, onWater === true, Number.isInteger(tileBeh) ? tileBeh : undefined)
      if (isUnys()) return { terrain: (await unysBackground(group, index, onWater === true)) ?? 9, image: null }
      if (isSinnoh()) return { terrain: (await sinnohBattleTerrain(group, index, onTallGrass === true, onWater === true, Number.isInteger(tileBeh) ? tileBeh : undefined)) ?? 9, image: null }
      const rom = await activeRom()
      if (!rom || !Number.isInteger(group) || !Number.isInteger(index)) return none
      const dir = cacheDirFor(rom.sha1)
      try {
        const meta = JSON.parse(await readFile(join(dir, 'battle-bg.json'), 'utf-8')) as BattleBgMeta
        const info = meta.maps[mapKey(group, index)]
        const beh = Number.isInteger(tileBeh) ? tileBeh : undefined
        const terrain = (isSinnoh() ? await sinnohBattleTerrain(group, index, onTallGrass === true, onWater === true, beh) : undefined) ?? chooseTerrain(info, onTallGrass === true, onWater === true, beh)
        const variant = chooseVariant(meta, info, Number.isInteger(trainerId) ? trainerId : undefined, Number.isInteger(species) ? species : undefined)
        if (variant) {
          const v = await readPngDataUrl(join(dir, `bg-v-${variant}.png`)).catch(() => null)
          if (v) return { terrain, variant, image: v, entry: null, wide: await readPngDataUrl(join(dir, `bg-wide-v-${variant}.png`)).catch(() => null) }
        }
        const image = terrain < meta.count ? await readPngDataUrl(join(dir, `bg-${terrain}.png`)) : null
        const entry = terrain < meta.count ? await readPngDataUrl(join(dir, `bg-entry-${terrain}.png`)).catch(() => null) : null
        const wide = terrain < meta.count ? await readPngDataUrl(join(dir, `bg-wide-${terrain}.png`)).catch(() => null) : null
        return { terrain, image, entry, wide }
      } catch {
        return none
      }
    }
  )

  ipcMain.handle(IPC.pcGet, async (): Promise<PcView> => {
    const save = await loadSave()
    return withWallpapers(buildPcView(save, await loadGameNames()), save)
  })
  ipcMain.handle(IPC.pcItemsGet, () => pcItemsView())
  ipcMain.handle(IPC.pcLastMon, async () => {
    const save = await loadSave()
    const mon = save.lastToPc ? save.pc.boxes.flat().find((m) => m?.uid === save.lastToPc) : undefined
    if (!mon) return null
    const species = speciesName(await loadGameNames(), mon.species) ?? mon.species
    return { uid: mon.uid, name: mon.nickname || species, species }
  })
  ipcMain.handle(IPC.pcItemsAct, (_e, act: PcItemsAction) => pcItemsAct(act))
  ipcMain.handle(IPC.pcEffect, async () => {
    if (isSinnoh()) return null
    const rom = await activeRom()
    if (!rom) return null
    return readFile(join(cacheDirFor(rom.sha1), 'pcEffect.json'), 'utf-8').then((s) => JSON.parse(s) as unknown).catch(() => null)
  })

  ipcMain.handle(IPC.nurseGet, async (): Promise<NurseTexts | null> => {
    const t = (await platineNurse()) ?? (await unysNurse())
    if (t) return t
    const rom = await activeRom()
    if (!rom) return null
    try {
      const dir = cacheDirFor(rom.sha1)
      const texts = JSON.parse(await readFile(join(dir, 'nurse.json'), 'utf-8')) as NurseTexts
      try {
        texts.fxPngBase64 = (await readFile(join(dir, 'healfx.png'))).toString('base64') // images de la machine de soin
        texts.fxMeta = JSON.parse(await readFile(join(dir, 'healfx.json'), 'utf-8')) as NurseTexts['fxMeta']
      } catch {
        // pas d'images : soin sans animation
      }
      return texts
    } catch {
      return null
    }
  })

  ipcMain.handle(IPC.storyGet, async (): Promise<ScriptState> => johtoNewDay(await loadSave())) // DS : drapeaux du jour

  ipcMain.handle(IPC.storySet, (_event, state: ScriptState) => saveStory(state))

  // Défaite totale : on perd de l'argent, l'équipe est soignée et on se réveille au dernier Centre de soins visité.
  ipcMain.handle(IPC.blackout, async (_event, vsTrainer?: boolean) => {
    if (isUnys()) unysSpotsReset() // le jeu oublie la tache et ses pas
    const save = await loadSave()
    const pike = await pikeBlackout(save) // défaite dans la salle sauvage de la Fosse : retour à l'accueil, ni argent perdu ni soin de la vraie équipe
    if (pike) return { lost: 0, ...pike, text: tr('Ton équipe de défi est à bout...', 'Your challenge team is spent...') }
    const info = await loadHealInfo()
    const badges = countBadges((f) => save.story.flags.includes(f), save.region)
    const top = save.party.reduce((m, p) => Math.max(m, p.level), 1)
    const lost = moneyLost(info, badges, top, save.money)
    save.money -= lost
    johtoBugAbort(save) // concours d'insectes : l'équipe confiée revient
    healParty(save)
    save.story.flags = save.story.flags.filter((f) => f !== SINNOH_PARTNER) // Sinnoh : le partenaire repart
    unysDropPartner(save.story) // Unys aussi
    if (save.region === 'hoenn') resetEliteFour(save.story)
    const h = (await sinnohSpot(save)) ?? spotOf(info, save)
    await writeSave(save)
    // phrase de la ROM (paye / panique et perd ... est hors-jeu) ; vide si le texte n'est pas dans le cache
    const bt = await loadBattleTexts()
    const tpl = lost > 0 ? (vsTrainer ? bt?.lostPay : bt?.lostPanic) : bt?.lostOut
    const text = tpl ? fillText(tpl, { player: save.trainerName || 'Red', money: lost }) : ''
    return { lost, group: h.group, index: h.map, x: h.x, y: h.y, text }
  })

  // Fin du jeu : données du Panthéon et du générique (ROM), puis retour au lieu de réapparition (setrespawn), équipe soignée
  ipcMain.handle(IPC.endingData, async () => {
    if (isUnys()) return unysEnding(await loadSave())
    if (isSinnoh()) return sinnohEnding((await loadSave()).trainerName || '')
    const data = await endingData()
    if (!data) return null
    const save = await loadSave()
    const names = await loadGameNames()
    const nameOf = (n: number): string => names?.species[n] || ''
    const starterSwaps = randomStarterSwaps().map((s) => ({ ...s, fromName: nameOf(s.from), toName: nameOf(s.to) }))
    return { hofSong: data.hofSong, creditsSong: data.creditsSong ?? null, credits: data.credits, starters: randomStarters(data.starters), starterSwaps, player: save.trainerName || 'Red' }
  })
  ipcMain.handle(IPC.endingFinish, async () => {
    const save = await loadSave()
    const home = isUnys() ? await unysEndingFinish(save) : null
    if (home) return home
    healParty(save)
    const h = await respawnSpot(save)
    await writeSave(save)
    return { group: h.group, index: h.map, x: h.x, y: h.y }
  })
  // Panthéon coop : 1re victoire sur la Ligue gardée dans la sauvegarde (équipe + temps de jeu), jamais remplacée
  ipcMain.handle(IPC.hofGet, async () => (await loadSave()).hallOfFame ?? null)
  ipcMain.handle(IPC.hofRecord, async (_e, raw: unknown) => {
    const save = await loadSave()
    save.hofClears = (save.hofClears ?? (save.hallOfFame ? 1 : 0)) + 1
    if (save.hallOfFame) {
      await writeSave(save)
      return { entry: save.hallOfFame, first: false }
    }
    const clean = cleanHofEntry(raw)
    const card = await trainerCard()
    const entry = { player: clean?.player || save.trainerName || 'Red', playSeconds: card.playSeconds, at: Date.now(), team: clean?.team ?? [] }
    save.hallOfFame = entry
    await writeSave(save)
    return { entry, first: true }
  })

  ipcMain.handle(IPC.healParty, async () => {
    const save = await loadSave()
    if (nzStatus(save).noCenters) return // Nuzlocke : Centres de soins interdits
    healParty(save)
    await writeSave(save)
  })

  ipcMain.handle(IPC.windowGet, (event): WindowSettings => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return win ? currentWindowSettings(win) : DEFAULT_WINDOW
  })

  ipcMain.handle(IPC.windowMode, (event, mode: 'launcher' | 'game') => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (win) setWindowMode(win, mode === 'game' ? 'game' : 'launcher')
  })

  ipcMain.handle(IPC.windowSet, (event, s: WindowSettings): WindowSettings => {
    const win = BrowserWindow.fromWebContents(event.sender)
    return win ? applyWindowSettings(win, s) : DEFAULT_WINDOW
  })

  ipcMain.handle(IPC.perfGet, () => perfStatus())
  ipcMain.handle(IPC.langGet, () => refreshLang())
  ipcMain.handle(IPC.langSet, (_e, v: unknown) => setLangSetting(v))
  ipcMain.handle(IPC.perfSet, (_e, s: unknown) => setPerf(s))
  ipcMain.handle(IPC.relaunch, () => relaunchApp())

  // Random : boutique spéciale remplacée (même calcul à chaque appel), prix équilibrés si demandé
  const shopFor = async (rom: number[]): Promise<{ items: number[]; names: GameNames | null }> => {
    const names = await loadGameNames()
    const r = await randomShop(Array.isArray(rom) ? rom : [])
    if (!r.balance || !names?.itemPrices) return { items: r.items, names }
    const itemPrices = [...names.itemPrices]
    for (const i of r.items) itemPrices[i] = balancedPrice(i, itemPrices[i] ?? 0)
    return { items: r.items, names: { ...names, itemPrices } }
  }
  ipcMain.handle(IPC.shopGet, async (_e, rom: number[]) => {
    const bp = isSinnoh() || isUnys() ? dsBpShopKind(rom) : null // guichets en PCo (Sinnoh, Unys)
    if (bp !== null) return isUnys() ? unysBpShop(bp) : dsBpShop(bp)
    const { items, names } = await shopFor(rom)
    const save = await loadSave()
    return withTmInfo(buildShop(save, names, items), save, names)
  })

  ipcMain.handle(IPC.shopAct, async (_e, rom: number[], act: ShopAct) => {
    const bp = isSinnoh() || isUnys() ? dsBpShopKind(rom) : null
    if (bp !== null) return isUnys() ? unysBpShop(bp, act) : dsBpShop(bp, act)
    const { items, names } = await shopFor(rom)
    const save = await loadSave()
    const reason = shopAct(save, names, items, act)
    if (!reason) await writeSave(save)
    if (!reason) await journalShop(act.type)
    return withTmInfo(buildShop(save, names, items, reason ?? undefined), save, names)
  })

  ipcMain.handle(IPC.audioIndex, async (_e, style?: unknown) => {
    const rom = await gbaDirOf(style)
    if (!rom) return null
    try {
      return { ...JSON.parse(await readFile(join(rom.dir, "audio.json"), "utf-8")), sha1: rom.sha1, engine: engineOfCode(rom.gameCode) } // sha1 : le son suit la ROM de la partie
    } catch {
      return null
    }
  })

  const regionDex = async (): Promise<DexEntry[] | null> => {
    const d = (await platineDex()) ?? (await unysDex())
    if (d) return d
    const rom = await activeRom()
    if (!rom) return null
    try {
      return withDsDex(JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'dex.json'), 'utf-8')), await anyNames(), await anySpecies())
    } catch {
      return null
    }
  }
  ipcMain.handle(IPC.dexInfo, async () => with7Dex(await regionDex()))

  ipcMain.handle(IPC.dexRegional, () => loadRegionalDex())
  ipcMain.handle(IPC.unysHabitats, () => (isUnys() ? unysHabitats() : []))
  ipcMain.handle(IPC.unysBall, (_e, ball: unknown) => unysBall(ball))
  ipcMain.handle(IPC.unysDexEntry, (_e, dex: number, form?: number) => (isUnys() ? unysDexEntry(dex, form) : null))
  ipcMain.handle(IPC.unysDexOrders, () => (isUnys() ? unysDexOrders() : null))
  ipcMain.handle(IPC.dexGet, async () => {
    const save = await loadSave()
    // lettre montrée par le Dex : la première vue, sinon celle d'un Zarbi déjà possédé (ancienne sauvegarde)
    const owned = [...save.party, ...save.pc.boxes.flat()].find((m) => m && m.egg === undefined && gameDex.species.get(m.species).num === UNOWN_NUM)
    // générations 6 et 7 cochées : toutes leurs espèces figurent dans le {#Dex}, vues ou non
    const gens = activeRandom()?.gens ?? []
    const listed = GEN_ENDS.flatMap((end, i) => (i >= 5 && gens.includes(i + 1) ? Array.from({ length: end - GEN_ENDS[i - 1] }, (_, k) => GEN_ENDS[i - 1] + 1 + k) : []))
    return { ...save.dex, unownSeen: save.dex.unownSeen ?? (owned ? letterOf(owned) : undefined), listed }
  })
  ipcMain.handle(IPC.townMap, (_e, here: unknown) => {
    const h = here as { group?: unknown; index?: unknown; x?: unknown; y?: unknown } | null
    const ok = h && [h.group, h.index, h.x, h.y].every((v) => typeof v === 'number' && Number.isFinite(v))
    return getTownMap(ok ? (h as { group: number; index: number; x: number; y: number }) : null)
  })
  ipcMain.handle(IPC.miniMapPlace, (_e, who: unknown) => {
    const list = Array.isArray(who) ? (who as TownMapWho[]) : []
    return miniMapPlace(list.filter((w) => typeof w?.id === 'string' && [w.group, w.index, w.x, w.y].every(Number.isInteger)).slice(0, 8))
  })
  ipcMain.handle(IPC.miniMapRoads, (_e, key: unknown) => (typeof key === 'string' ? miniMapRoads(key) : null))
  ipcMain.handle(IPC.ferryDest, (_e, port: unknown) => ferryDest(typeof port === 'number' ? port : 0))
  ipcMain.handle(IPC.gbaEvolution, () => gbaEvolutionArt())
  ipcMain.handle(IPC.cableCarDest, (_e, up: unknown) => cableCarDest(up === true))
  // Scène du téléphérique : tables et images lues dans la ROM (cache cablecar.json) ; absente d'un vieux cache : scène sautée
  ipcMain.handle(IPC.cableCarScene, async () => {
    const rom = await activeRom()
    if (!rom) return null
    const dir = cacheDirFor(rom.sha1)
    try {
      const meta = JSON.parse(await readFile(join(dir, 'cablecar.json'), 'utf-8')) as CableCarMeta
      const tiles = await readPngDataUrl(join(dir, meta.tilesFile))
      const sprites = await readPngDataUrl(join(dir, meta.spritesFile))
      return tiles && sprites ? { meta, tiles, sprites } : null
    } catch {
      return null
    }
  })
  // Nuage de cendre et geyser de l'arène de Vermilava (cache lavafx.json) ; absent d'un vieux cache : passage simple
  ipcMain.handle(IPC.lavaFx, async () => {
    const rom = await activeRom()
    if (!rom) return null
    const dir = cacheDirFor(rom.sha1)
    try {
      const meta = JSON.parse(await readFile(join(dir, 'lavafx.json'), 'utf-8')) as LavaFxMeta
      const puff = await readPngDataUrl(join(dir, meta.puff.png))
      const launch = await readPngDataUrl(join(dir, meta.launch.png))
      return puff && launch ? { meta, puff, launch } : null
    } catch {
      return null
    }
  })
  // Paillettes du tapis brillant des bases secrètes (cache sbsparkle.json) ; absent d'un vieux cache : pas d'image
  ipcMain.handle(IPC.sbSparkle, async () => {
    const rom = await activeRom()
    if (!rom) return null
    const dir = cacheDirFor(rom.sha1)
    try {
      const sheet = JSON.parse(await readFile(join(dir, 'sbsparkle.json'), 'utf-8')) as LavaSheet
      const png = await readPngDataUrl(join(dir, sheet.png))
      return png ? { sheet, png } : null
    } catch {
      return null
    }
  })
  ipcMain.handle(IPC.mapLabels, () => getMapLabels())
  ipcMain.handle(IPC.sinnohWatch, () => sinnohWatch())
  ipcMain.handle(IPC.sinnohPlants, (_e, seen: number[]) => sinnohPlants(seen))
  ipcMain.handle(IPC.sinnohWatchData, (_e, at: SaveLocation | null) => sinnohWatchData(at))
  ipcMain.handle(IPC.sinnohWatchMarks, (_e, marks: { x: number; y: number }[]) => sinnohWatchMarks(marks))
  ipcMain.handle(IPC.sinnohWatchPrefs, (_e, patch: import('../shared/sinnohWatchAppState').WatchPrefs) => sinnohWatchPrefs(patch))
  ipcMain.handle(IPC.sinnohWatchIcon, (_e, species: number) => sinnohWatchIcon(species))
  ipcMain.handle(IPC.sinnohWatchSteps, (_e, reset: boolean) => sinnohWatchSteps(reset === true))
  ipcMain.handle(IPC.sinnohSignBoard, (_e, group: number, index: number, type: number, icon: number, local: number) => sinnohSignBoard(group, index, type, icon, local))
  ipcMain.handle(IPC.johtoPlaceSign, (_e, group: number, index: number, name: string) => johtoPlaceSign(group, index, name))
  ipcMain.handle(IPC.trainerPic, async (_e, id: number) => {
    const ds = sinnohTrainerId(id)
    if (ds === null) return getTrainerPic(id)
    const rom = await platinumRom()
    return rom ? sinnohTrainerPic(rom, ds) : null
  })
  ipcMain.handle(IPC.trainerMusic, (_e, id: number) => getTrainerMusic(id))
  ipcMain.handle(IPC.wildMusic, () => getWildMusic())
  ipcMain.handle(IPC.playerBack, (_e, who?: unknown) => (who && isSinnoh() ? (who === 'wally' ? demoBack() : currentAllyBack()) : getPlayerBack(who === 'wally' || who === 'steven' ? who : undefined)))
  ipcMain.handle(IPC.townVisit, async (_e, g: number, i: number) => {
    await journalVisit(g, i) // Platine : Journal (avant que le lieu soit noté visité)
    await markVisited(g, i)
    // changement de carte : l'effet des Flûtes Noire / Blanche prend fin
    const save = await loadSave()
    if (save.flute) {
      save.flute = undefined
      await writeSave(save)
    }
  })

  ipcMain.handle(IPC.teamSwap, async (_e, a: number, b: number) => {
    const save = await loadSave()
    if (save.tent?.run || dsRunLocked(save)) return { ok: false, message: tr(RUN_LOCK_FR, RUN_LOCK_EN) }
    const res = swapParty(save, a, b)
    if (res.ok) await writeSave(save)
    return res
  })

  ipcMain.handle(IPC.teamMoveSwap, async (_e, slot: number, a: number, b: number) => {
    const save = await loadSave()
    if (save.tent?.run || dsRunLocked(save)) return { ok: false, message: tr(RUN_LOCK_FR, RUN_LOCK_EN) }
    const res = swapMoves(save, slot, a, b)
    if (res.ok) await writeSave(save)
    return res
  })

  ipcMain.handle(IPC.teamGive, async (_e, slot: number, key: string) => {
    const save = await loadSave()
    if (inPyramidRun(save)) {
      const r = pyramidGive(save, slot, key, await loadGameNames()) // Pyramide : objet du Sac de combat donné à une copie
      if (r.ok) await writeSave(save)
      return r
    }
    if (save.tent?.run || dsRunLocked(save)) return { ok: false, message: tr(RUN_LOCK_FR, RUN_LOCK_EN) }
    const res = giveHeldItem(save, slot, key, itemLabel(key, await loadGameNames()))
    if (res.ok) await writeSave(save)
    return res
  })

  ipcMain.handle(IPC.teamTake, async (_e, slot: number) => {
    const save = await loadSave()
    if (inPyramidRun(save)) {
      const r = pyramidTake(save, slot)
      if (r.ok) await writeSave(save)
      return r
    }
    if (save.tent?.run || dsRunLocked(save)) return { ok: false, message: tr(RUN_LOCK_FR, RUN_LOCK_EN) }
    const res = takeHeldItem(save, slot)
    if (res.ok) await writeSave(save)
    return res
  })

  ipcMain.handle(IPC.bagAssign, async (_e, key: string | null) => {
    const save = await loadSave()
    save.quickItem = key && (save.items[key] ?? 0) > 0 ? key : undefined
    await writeSave(save)
  })

  ipcMain.handle(IPC.quickGet, async () => {
    const save = await loadSave()
    const k = save.quickItem
    if (!k || (save.items[k] ?? 0) < 1) return null
    return { id: k, name: itemLabel(k, await loadGameNames()), count: save.items[k] }
  })

  // Repousse : un pas décompte ; une rencontre est refusée si le monstre sauvage est plus faible que celui de tête.
  // Un pas : décompte du Repousse, expérience des monstres de la pension, oeuf, éclosion.
  ipcMain.handle(IPC.repelTick, async (_e, pos?: { map: number; x: number; y: number; group?: number; busy?: { x: number; y: number }[] }) => {
    if (pos) noteStep((safariPos = pos)), unysStep(pos)
    countStep()
    const save = await loadSave()
    const left = save.repelSteps ?? 0
    const rate = (save.flute === 'black' ? 0.5 : save.flute === 'white' ? 1.5 : 1) * (isUnys() ? unysRate(save.party.find((p) => p.egg === undefined)) : 1)
    const daycare = (await daycareTick(save)) ?? undefined
    const vsCharge = vsSeekerStep(save) // Cherche VS : la batterie se recharge en marchant
    if (left > 0) save.repelSteps = left - 1
    // Parc Safari : un pas de moins ; au dernier, le script « temps écoulé » de la ROM est joué par la carte
    const inSafari = save.safari !== undefined
    const safariEnd = safariStep(save)
    const park = (await parkStep(save, pos)) ?? undefined // Parc de l'Amitié : un pas de l'épreuve
    const safari = save.safari ? { ...save.safari } : (parkHud(save) ?? (await johtoHudStatus(save)))
    const johtoCall = await johtoSafariTakeCall(save, pos) // Johto : Baoba rappelle, dit par le script « timeUp »
    const walked = isUnys() && (await unysWalk(save, unysRom))
    const juiced = await johtoJuiceStep(save) // HeartGold : le Shaker secoué en marchant
    if (left > 0 || daycare || inSafari || vsCharge || johtoCall || walked || juiced) await writeSave(save)
    const spotRom = isUnys() && pos?.group !== undefined ? await unysRom() : null
    const spot = spotRom ? unysSpotStep(save, spotRom, pos!.group!, pos!.map, pos!.x, pos!.y, undefined, pos!.busy) : undefined // Unys : les taches
    const max = save.repelMax ?? left
    if (left <= 0) return { park, active: false, ended: false, steps: 0, max, rate, daycare, safari, safariEnd: safariEnd || johtoCall, spot }
    const ended = left - 1 === 0
    // effet dissipé : propose le même Repousse s'il en reste, sinon un autre du sac
    let again: { id: string; name: string } | undefined
    if (ended) {
      const keys = [save.repelItem, ...Object.keys(REPEL_STEPS).map((n) => `item:${n}`)]
      const k = keys.find((x): x is string => !!x && (save.items[x] ?? 0) > 0)
      if (k) again = { id: k, name: itemLabel(k, await loadGameNames()) }
    }
    return { park, active: left - 1 > 0, ended, steps: left - 1, max, again, rate, daycare, safari, safariEnd: safariEnd || johtoCall, spot }
  })
  ipcMain.handle(IPC.johtoJuice, (_e, op: string, a: number) => johtoJuiceBox(String(op), Number(a)))
  ipcMain.handle(IPC.vsSeekerGet, () => vsSeekerData())
  ipcMain.handle(IPC.vsSeekerCheck, (_e, group: number, index: number) => vsSeekerCheck(Number(group), Number(index)))
  ipcMain.handle(IPC.vsSeekerDrain, () => vsSeekerDrain())
  ipcMain.handle(IPC.repelStatus, async () => {
    const save = await loadSave()
    return { steps: save.repelSteps ?? 0, max: save.repelMax ?? save.repelSteps ?? 0 }
  })

  // 10 raccourcis d'objets (touches 1 à 0)
  ipcMain.handle(IPC.hotbarGet, async () => {
    const save = await loadSave()
    const names = await loadGameNames()
    return Array.from({ length: 10 }, (_, i) => {
      const k = save.hotbar?.[i]
      if (!k) return null
      return { id: k, name: itemLabel(k, names), num: itemNumber(k) ?? 0, count: save.items[k] ?? 0 }
    })
  })
  ipcMain.handle(IPC.hotbarSet, async (_e, slot: number, key: string | null) => {
    if (!Number.isInteger(slot) || slot < 0 || slot > 9) return
    const save = await loadSave()
    const bar = Array.from({ length: 10 }, (_, i) => save.hotbar?.[i] ?? null)
    if (key) for (let i = 0; i < 10; i++) if (bar[i] === key) bar[i] = null // un objet sur une seule touche
    bar[slot] = key && (save.items[key] ?? 0) > 0 ? key : null
    save.hotbar = bar
    await writeSave(save)
  })
  ipcMain.handle(IPC.safariFeederFront, (_e, map: number, x: number, y: number) => feederInFront(map, x, y))
  ipcMain.handle(IPC.safariFeederPlace, (_e, map: number, x: number, y: number, slot: number) => feederPlace(map, x, y, slot))
  ipcMain.handle(IPC.safariBlocks, () => safariBlocks())
  ipcMain.handle(IPC.johtoScene, (_e, ask) => johtoScene(ask))
  ipcMain.handle(IPC.sinnohSeals, (_e, ask) => sealScreen(ask))
  ipcMain.handle(IPC.sinnohPoffins, (_e, ask) => poffinScreen(ask))
  ipcMain.handle(IPC.sinnohContest, (_e, ask) => contestScreen(ask))
  ipcMain.handle(IPC.dsPhoto, (_e, ask) => dsPhotoScreen(ask))
  ipcMain.handle(IPC.dsFlight, () => dsFlightArt())
  ipcMain.handle(IPC.sinnohPark, (_e, ask) => sinnohParkScreen(ask))
  ipcMain.handle(IPC.safariGet, async () => (await parkGet()) ?? (isJohto()
    ? { status: await johtoHudStatus(await loadSave()), data: await johtoSafariData(), park: await johtoSafariPark() }
    : { status: (await loadSave()).safari, data: await loadSafariData() }))
  ipcMain.handle(IPC.daycareSpecial, (_e, id: number, v8004: number, v8005: number) =>
    Number.isInteger(id) ? daycareSpecial(id, Number(v8004) || 0, Number(v8005) || 0) : null
  )
  // Tire la rencontre (terre ou eau) au moment où le pas la déclenche, puis le contrôle du Repousse : le combat reprend ce tirage.
  ipcMain.handle(IPC.repelAllows, async (_e, group: number, index: number, kind?: WildKind) => {
    if (!Number.isInteger(group) || !Number.isInteger(index)) return true
    const pyr = await pyramidWildEncounter(group, index) // étage de la Pyramide : table du tour
    if (pyr !== undefined) {
      if (pyr) pendingEnc = { group, index, enc: pyr, water: false }
      return !!pyr
    }
    const pike = await pikeWildEncounter(await loadFrontier(), group, index) // Fosse de Combat : table de la ROM selon la série
    if (pike === null) return false
    const enc = pike ?? (await pickEncounter(getActiveRegion(), group, index, kind === 'water' ? 'water' : 'land'))
    if (!enc) return false // table vide pour ce type de case : pas de combat
    const save = await loadSave()
    if (!save.party.some((p) => canFight(p))) return false // équipe vide (morts) : pas de rencontre
    if ((save.repelSteps ?? 0) <= 0) {
      pendingEnc = { group, index, enc, water: kind === 'water' }
      return true
    }
    const lead = save.party.find((p) => p.currentHp > 0 && p.egg === undefined)
    if (lead && enc.level < lead.level) return false
    pendingEnc = { group, index, enc, water: kind === 'water' }
    return true
  })

  // Rocher cassé (RockSmashWildEncounter) : test du taux de la table Éclate-Roc (bonus des pas en Rouge Feu, plafond
  // 1600 ; Émeraude 2880 sans bonus), tirage, puis Repousse ; la rencontre est reprise par le combat sauvage.
  ipcMain.handle(IPC.rockSmash, async (_e, group: number, index: number, buff: number, flute: number) => {
    if (!Number.isInteger(group) || !Number.isInteger(index)) return false
    const region = getActiveRegion()
    const rate = await rockRate(region, group, index)
    if (!rate) return false
    const hoenn = region === 'hoenn'
    const f = (flute === 1 || flute === 2 ? flute : 0) as FluteState
    // DS : le taux est un pourcentage, sans bonus
    if (isSinnoh() ? Math.random() * 100 >= rate : !rateTest(rate, hoenn ? 0 : Number(buff) || 0, f, hoenn ? 2880 : 1600, (n) => Math.floor(Math.random() * n))) return false
    const enc = await pickEncounter(region, group, index, 'rock')
    if (!enc) return false
    const save = await loadSave()
    if (!save.party.some((p) => canFight(p))) return false
    const lead = save.party.find((p) => p.currentHp > 0 && p.egg === undefined)
    if ((save.repelSteps ?? 0) > 0 && lead && enc.level < lead.level) return false
    pendingEnc = { group, index, enc }
    return true
  })
  // arbres à baies (Émeraude) : états mis à l'heure du PC, images de la ROM
  ipcMain.handle(IPC.berryView, () => berryView().catch(() => null))
  ipcMain.handle(IPC.berryWater, (_e, tree: number | null) => waterFromBag(tree).catch(() => ({ ok: false, message: '' })))
  ipcMain.handle(IPC.blockCaseView, () => blockCaseView().catch(() => null))
  ipcMain.handle(IPC.blockGive, (_e, slot: number, uid: string) => blockGive(slot, uid).catch(() => ({ ok: false, message: '' })))
  ipcMain.handle(IPC.blockToss, (_e, slot: number) => tossBlock(slot).catch(() => null))
  ipcMain.handle(IPC.rematchData, () => rematchView().catch(() => null))
  // tutoriel du PokéNav (Émeraude) : faux menu Start et M. Rochard, textes de la ROM
  ipcMain.handle(IPC.pokenavTutorial, async () => {
    const rom = await activeRom()
    if (!rom) return null
    try {
      return JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'pokenav.json'), 'utf-8')) as PokenavTutorial
    } catch {
      return null
    }
  })
  // Lavandia : barrières de l'arène de Voltère et note de la Piste Cyclable, exécutées dans la ROM (romMauville)
  ipcMain.handle(IPC.gridSpecial, (_e, id: number, grid: Grid, v8004: number) =>
    Number.isInteger(id) && grid && Array.isArray(grid.blocks) && grid.blocks.length === grid.width * grid.height && grid.blocks.length < 0x10000
      ? gridSpecial(id, grid, Number(v8004) & 0xffff)
      : null
  )
  ipcMain.handle(IPC.cyclingResults, (_e, frames: number, collisions: number) =>
    Number.isFinite(frames) && Number.isFinite(collisions) ? cyclingResults(Math.max(0, Math.floor(frames)) >>> 0, Math.max(0, Math.floor(collisions))) : null
  )
  ipcMain.handle(IPC.cyclingRoadState, (_e, from: { group: number; index: number }, vars: Record<number, number>) =>
    !isSinnoh() && from && Number.isInteger(from.group) && Number.isInteger(from.index) && vars && typeof vars === 'object' ? cyclingRoadState(from, vars) : null
  )
  // specials Émeraude qui lisent drapeaux / variables / carte : exécutés dans la ROM (romStateSpecials)
  ipcMain.handle(IPC.stateSpecial, (_e, id: number, st: StoryStateIn) =>
    Number.isInteger(id) && st && Array.isArray(st.flags) ? stateSpecial(id, st) : null
  )

  // Pêche : la carte a-t-elle des monstres dans l'eau (0x8082F9C) ; roll : tire celui qui mord selon la canne, repris par le combat.
  // Le Repousse ne joue pas à la pêche (comme le jeu).
  const dsFish = async (group: number, index: number, rod: Rod): Promise<DsFishInfo | undefined> => {
    const se = isSinnoh() && !isUnys() ? await dsFishSounds() : null
    if (!se) return undefined
    const lead = isJohto() ? (await loadSave()).party.find((m) => m.egg === undefined && m.currentHp > 0) : undefined
    return { ...se, rate: (await dsRodRate(group, index, rod)) ?? 50, pal: lead ? palNotice(lead.friendship ?? 70) : null } // Parc Safari : 50 supposé
  }
  ipcMain.handle(IPC.fish, async (_e, group: number, index: number, rod: number, roll: boolean, front?: { x: number; y: number }) => {
    const texts = await loadFishTexts()
    if (!Number.isInteger(group) || !Number.isInteger(index)) return { ok: false, texts }
    const r = (rod === 1 || rod === 2 ? rod : 0) as Rod
    const rare = isUnys() && front ? await unysSpotFish(group, index, front.x, front.y, roll) : false // Unys : canne sur l'eau qui bouge
    if (rare === true) return { ok: true, texts, sure: true }
    if (rare) return (pendingEnc = { group, index, enc: rare, water: true, fished: true }), { ok: true, texts }
    if (roll && isUnys() && !(await unysBites(group, index))) return { ok: false, texts }
    const enc = await pickEncounter(getActiveRegion(), group, index, 'fish', r)
    if (!enc) return { ok: false, texts, ds: await dsFish(group, index, r) }
    if (roll) pendingEnc = { group, index, enc, water: true, fished: true }
    return { ok: true, texts, ds: await dsFish(group, index, r) }
  })

  ipcMain.handle(IPC.unysSpot, async (_e, ask: UnysSpotAsk) => {
    if (!isUnys()) return null
    if (ask.op !== 'enter') return unysSpotAsk(ask)
    const got = await unysSpotEnter(ask.group, ask.index, ask.x, ask.y)
    if (got?.enc) pendingEnc = { group: ask.group, index: ask.index, enc: got.enc, water: 'water' in got && got.water }
    return got
  })
  ipcMain.handle(IPC.sinnohFly, () => (isUnys() ? unysFly() : sinnohFly()))
  ipcMain.handle(IPC.sinnohMoving, (_e, group: unknown, index: unknown) => (Number.isInteger(group) && Number.isInteger(index) ? (isUnys() ? unysMoving : sinnohMoving)(group as number, index as number) : null))
  ipcMain.handle(IPC.unysField, (_e, group: unknown, index: unknown, blocks: unknown, have: unknown) => (isUnys() ? unysField(group, index, blocks, have) : null))
  ipcMain.handle(IPC.sinnohSharp, (_e, group: unknown, index: unknown, at: unknown, options: unknown) => sinnohSharp(group, index, at, options))
  ipcMain.handle(IPC.sinnohRelief, (_e, group: unknown, index: unknown, at: unknown, options: unknown) => sinnohRelief(group, index, at, options))
  ipcMain.handle(IPC.decorPreview, (_e, options: unknown) => decorPreview(options))
  ipcMain.handle(IPC.sinnohTownMap, (_e, who: unknown) => {
    const list = Array.isArray(who) ? (who as TownMapWho[]) : []
    if (isUnys()) return unysTownMap(list)
    return sinnohTownMap(list.filter((w) => typeof w?.id === 'string' && [w.group, w.index, w.x, w.y].every(Number.isInteger)).slice(0, 8))
  })
  ipcMain.handle(IPC.sinnohGender, (_e, pick?: number, pronoun?: number, name?: unknown) => sinnohGender(pick === 0 || pick === 1 ? pick : undefined, pronoun === 0 || pronoun === 1 ? pronoun : undefined, typeof name === 'string' ? name : undefined))
  ipcMain.handle(IPC.sinnohStarterCase, () => starterCaseData())
  ipcMain.handle(IPC.johtoStarterCase, () => johtoStarterCaseData())
  ipcMain.handle(IPC.johtoLabBalls, (_e, group: unknown, index: unknown) => (Number.isInteger(group) && Number.isInteger(index) ? johtoLabBalls(group as number, index as number) : null))
  ipcMain.handle(IPC.johtoPhoneCaller, (_e, who: number) => johtoPhoneCaller(who))
  ipcMain.handle(IPC.johtoGear, () => johtoGearOpen())
  ipcMain.handle(IPC.johtoGearCall, (_e, id: unknown, ctx: CallContext, incoming: unknown) => (Number.isInteger(id) ? johtoGearCall(id as number, ctx, incoming === true) : null))
  ipcMain.handle(IPC.johtoCallRing, (_e, ctx: CallContext, skip: number[]) => johtoCallRing(ctx, skip))
  ipcMain.handle(IPC.sinnohStarter, (_e, pick?: number) => sinnohStarter(Number.isInteger(pick) ? pick : undefined))
  ipcMain.handle(IPC.sinnohHealed, (_e, at: SaveLocation) => sinnohHealed(at))

  ipcMain.handle(IPC.bagGet, async () => {
    const save = await loadSave()
    return inPyramidRun(save) ? pyramidBagView(save, await loadGameNames()) : buildBagFull(save, await loadGameNames()) // Pyramide : le Sac de combat
  })

  ipcMain.handle(IPC.bagUse, async (_e, key: string, slot: number, forget?: number) => {
    const save = await loadSave()
    if (inPyramidRun(save)) {
      const r = await pyramidBagUse(save, key, slot, await loadGameNames(), forget) // Pyramide : soins et PP du Sac de combat sur les copies
      if (r.ok) await writeSave(save)
      return r
    }
    if (save.tent?.run || dsRunLocked(save)) return { ok: false, message: tr(RUN_LOCK_FR, RUN_LOCK_EN) } // défi de la Fosse : le Sac ne soigne pas, ne donne rien à la vraie équipe
    if (key === ESCAPE_ROPE && (save.items[key] ?? 0) >= 1) {
      // Corde Sortie : retour au dernier Centre de soins visité (sans soin ni perte d'argent)
      if (isUnys() && save.story?.flags.includes(UNYS_PAIRED)) return { ok: false, message: tr('Ça n’aurait aucun effet ici.', 'It would have no effect here.') } // le jeu refuse avec un partenaire
      if (isUnys()) unysSpotsReset()
      const h = await respawnSpot(save)
      save.items[key] -= 1
      if (save.items[key] <= 0) delete save.items[key]
      await writeSave(save)
      return { ok: true, message: tr("Tu t'échappes !", 'You escaped!'), teleport: { group: h.group, index: h.map, x: h.x, y: h.y } }
    }
    if (key === EXPLORER_KIT && (save.items[key] ?? 0) >= 1 && !isJohto()) return { ok: true, message: '', teleport: { group: UNDER_KIT_GROUP, index: 0, x: 0, y: 0 } } // Souterrain : l'écran s'en charge
    const fl = key === 'item:42' ? 'black' : key === 'item:43' ? 'white' : null
    if (fl && (save.items[key] ?? 0) >= 1) {
      // Flûtes Noire / Blanche (descriptions de la ROM : repousse / attire les monstre sauvages)
      if (save.flute === fl) return { ok: false, message: tr("Cela n'aurait aucun effet.", 'It would have no effect.') }
      save.flute = fl
      await writeSave(save)
      return { ok: true, message: fl === 'black' ? tr('Les {#MON} sauvages se font plus rares...', 'Wild {#MON} will appear less often...') : tr('Les {#MON} sauvages sont attirés !', 'Wild {#MON} are attracted!') }
    }
    const res = await useBagItem(save, key, slot, await loadGameNames(), forget)
    if (res.ok) await writeSave(save)
    return res
  })

  ipcMain.handle(IPC.captureRecap, async () => captureRecap(await loadSave(), await loadGameNames()))
  ipcMain.handle(IPC.moveDetails, (_e, keys: (string | number)[]) => moveDetails(Array.isArray(keys) ? keys : []))
  ipcMain.handle(IPC.moveLearnGet, async (_e, uid: string, only?: string[]) => moveLearnView(await loadSave(), uid, await loadGameNames(), only))
  ipcMain.handle(IPC.moveLearnDo, async (_e, uid: string, moveId: string, forget?: number) => {
    const save = await loadSave()
    const res = await learnMove(save, uid, moveId, forget, await loadGameNames())
    if (res.ok) await writeSave(save)
    return res
  })

  ipcMain.handle(IPC.tutorView, async (_e, index: number) => tutorView(index))
  ipcMain.handle(IPC.tutorTeach, async (_e, index: number, slot: number, forget?: number) => tutorTeach(index, slot, forget))
  ipcMain.handle(IPC.relearnInfo, async (_e, slot: number) => (Number.isInteger(slot) ? relearnInfo(slot) : null))
  ipcMain.handle(IPC.relearnTeach, async (_e, slot: number, moveId: string, forget?: number) => (Number.isInteger(slot) && typeof moveId === 'string' ? relearnTeach(slot, moveId, forget) : { ok: false, message: '' }))

  ipcMain.handle(IPC.evoPending, async () => pendingEvolutions(await loadSave(), await loadGameNames()))
  ipcMain.handle(IPC.evoCheck, async (_e, uid: string) => manualEvolution(await loadSave(), uid, await loadGameNames()))
  ipcMain.handle(IPC.evoDo, async (_e, uid: string, to: string, item?: string) => {
    const save = await loadSave()
    const res = await applyEvolution(save, uid, to, item, await loadGameNames(), consumeTradeEvo(uid)) // trade : monstre reçu d'un autre joueur
    if (res.ok) await writeSave(save)
    return res
  })
  // Échange entre joueurs coop (déroulé réseau : @shared/coop/tradeState) : mon équipe, puis l'échange dans la sauvegarde.
  ipcMain.handle(IPC.tradeOffers, async () => tradeOffers(await loadSave(), await loadGameNames()))
  // Chaque étape du journal est écrite sur le disque (comme un échange en Link : la partie est sauvegardée).
  ipcMain.handle(IPC.tradeOp, async (_e, req: TradeOpRequest, location: SaveLocation | null) => {
    if (!req || typeof req !== 'object') return { ok: false, message: '' }
    const names = await loadGameNames()
    const save = await loadSave()
    const before = structuredClone(save)
    const { changed, ...res } = tradeOp(save, req, names)
    if (changed) {
      await writeSave(save)
      const ok = location && [location.group, location.index, location.x, location.y].every(Number.isInteger)
      try {
        await commitSave(ok ? location : null)
      } catch {
        await writeSave(before) // pas écrit sur le disque : l'étape n'a pas eu lieu (jamais de demi-échange)
        return { ok: false, message: tr("Sauvegarde impossible : l'échange n'a pas eu lieu.", 'Could not save: the trade did not happen.'), journal: journalView(before, names) }
      }
    }
    return { ...res, journal: journalView(save, names) }
  })
  ipcMain.handle(IPC.evoDecline, async (_e, uid: string) => {
    const save = await loadSave()
    declineEvolution(save, uid)
    await writeSave(save)
  })

  ipcMain.handle(IPC.teamGet,async () => {
    const save = await loadSave()
    const shown = save.tent?.run ? { ...save, party: save.tent.run.mons } : save // défi de la Fosse : les 3 copies, jamais la vraie équipe
    const views = buildTeamView(shown, await loadGameNames())
    return isUnys() ? unysTeamView(views, shown) : views
  })

  ipcMain.handle(IPC.pcAct, async (_event, action: PcAction): Promise<PcView> => {
    const save = await loadSave()
    const names = await loadGameNames()
    const res = applyPcAction(save, action, (m) => sortInfo(m, names))
    if (res.ok && action.type === 'revive') healRevived(save, action.box, action.slot)
    if (res.ok) await writeSave(save)
    if (res.ok) await journalPc()
    return withWallpapers(buildPcView(save, names, res.ok ? undefined : res.reason), save)
  })

  // La ROM du joueur reste sur sa machine : elle sert à exécuter le code des animations (jamais copiée ni envoyée).
  ipcMain.handle(IPC.romBytes, async (_e, style?: unknown) => {
    const p = isGbaStyle(style as BattleStyle) ? (await gbaDirOf(style))?.path : await activeRomPath()
    if (!p) return null
    try {
      const b = await readFile(p)
      return new Uint8Array(b.buffer, b.byteOffset, b.byteLength)
    } catch {
      return null
    }
  })

  ipcMain.handle(IPC.skinSheets, (_e, region: unknown) => (isSkinRegion(region) ? skinSheets(region) : null))

  ipcMain.handle(IPC.partySlot, async (_e, slot: number) => {
    const mon = (await loadSave()).party[slot]
    if (!mon) return null
    if (mon.egg !== undefined) return { name: tr('OEUF', 'EGG'), species: tr('OEUF', 'EGG'), num: EGG_DEX }
    const names = await loadGameNames()
    const species = speciesName(names, mon.species) ?? mon.species
    return { name: mon.nickname || species, species, num: gameDex.species.get(mon.species).num }
  })
  ipcMain.handle(IPC.stepFx, async () => {
    if (isSinnoh()) return sinnohStepImages()
    const rom = await activeRom()
    return rom ? readStepFx(cacheDirFor(rom.sha1)) : null
  })
  // Bandeau « montrer le monstre » des CS : noir dehors (types de carte 1, 2, 3, 5, 6 : test de la ROM), bleu à l'intérieur.
  ipcMain.handle(IPC.fieldFx, async (_e, group: number, index: number) => {
    if (isSinnoh()) return sinnohFieldFx()
    const rom = await activeRom()
    if (!rom) return null
    const dir = cacheDirFor(rom.sha1)
    try {
      const meta = JSON.parse(await readFile(join(dir, 'fieldfx.json'), 'utf-8')) as FieldFxMeta
      let type = 0
      try {
        const bg = JSON.parse(await readFile(join(dir, 'battle-bg.json'), 'utf-8')) as BattleBgMeta
        type = bg.maps[mapKey(group, index)]?.type ?? 0
      } catch {
        // type inconnu : intérieur
      }
      const name = isOutdoorType(type) ? 'fieldmove-band.png' : 'fieldmove-band-in.png'
      let band: string | null = null
      try {
        band = `data:image/png;base64,${(await readFile(join(dir, name))).toString('base64')}`
      } catch {
        // bandeau absent : le monstre passe sans bandeau
      }
      return { meta, band }
    } catch {
      return null
    }
  })
  ipcMain.handle(IPC.setNickname, async (_e, slot: number, nickname: string) => {
    const save = await loadSave()
    const mon = save.party[slot]
    if (!mon || typeof nickname !== 'string') return
    mon.nickname = nickname.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 10) || undefined
    await writeSave(save)
  })
  ipcMain.handle(IPC.storyOp, (_e, op: string, args: number[]) =>
    op === 'johtorivalname' ? johtoRivalName(args) : op === 'addpcitem' || op === 'checkpcitem' ? pcItemStoryOp(op, args[0] ?? 0, args[1] ?? 1) : storyOp(op, args))
  ipcMain.handle(IPC.underDig, (_e, req) => underDig(req))
  ipcMain.handle(IPC.namesGet, () => loadGameNames())
  ipcMain.handle(IPC.oakIntro, async (): Promise<IntroPayload | null> => {
    const sinnoh = (await rowanIntroData()) ?? (await johtoIntroData()) // Sinnoh, Johto : leur discours vient de la ROM DS
    if (sinnoh || isDsRegion((await loadSave()).region)) return sinnoh
    const rom = await activeRom()
    if (!rom) return null
    const dir = cacheDirFor(rom.sha1)
    const png = (n: string): Promise<string | null> => readPngDataUrl(join(dir, n))
    // Émeraude : discours du Prof. Seko (birch-intro.json), sinon celui du Prof. Chen
    try {
      const { texts, meta } = JSON.parse(await readFile(join(dir, 'birch-intro.json'), 'utf-8')) as Pick<BirchIntroPayload, 'texts' | 'meta'>
      const [birch, boy, girl, ball] = await Promise.all(['birch-intro-birch.png', 'birch-intro-boy.png', 'birch-intro-girl.png', 'ui-balls.png'].map(png))
      const bg = await Promise.all([0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => png(`birch-intro-bg-${k}.png`)))
      if (birch && boy && girl && texts.length === 9) return { kind: 'birch', texts, birch, boy, girl, bg: bg.every((b) => b) ? (bg as string[]) : null, ball, meta }
    } catch {
      // pas de discours de Seko dans ce cache
    }
    try {
      const { texts, meta } = JSON.parse(await readFile(join(dir, 'oak-intro.json'), 'utf-8')) as Pick<OakIntroPayload, 'texts' | 'meta'>
      const [oak, red, leaf, rival, bg, platform, ball] = await Promise.all(
        ['oak-intro-oak.png', 'oak-intro-red.png', 'oak-intro-leaf.png', 'oak-intro-rival.png', 'oak-intro-bg.png', 'oak-intro-platform.png', 'ui-balls.png'].map(png)
      )
      if (!oak || !red || !leaf || !meta || texts.length !== 12) return null
      return { kind: 'oak', texts, oak, red, leaf, rival, bg, platform, ball, meta }
    } catch {
      return null
    }
  })
  ipcMain.handle(IPC.introDone, (_e, r: { gender: 0 | 1; rivalName: string; playerName?: string; pronoun?: 0 | 1 }) => finishIntro(r.gender, r.rivalName, r.playerName, r.pronoun))
  // Horloge murale d'Émeraude : cadran (réglage ou lecture, couleur du joueur) et aiguilles lus dans le cache
  ipcMain.handle(IPC.wallClock, async (_e, mode: unknown, gender: unknown): Promise<WallClockPayload | null> => {
    const rom = await activeRom()
    if (!rom || (mode !== 'start' && mode !== 'view')) return null
    const dir = cacheDirFor(rom.sha1)
    try {
      const meta = JSON.parse(await readFile(join(dir, 'wallclock.json'), 'utf-8')) as WallClockMeta
      const [bg, hands] = await Promise.all([readPngDataUrl(join(dir, `wallclock-${mode}-${gender === 1 ? 1 : 0}.png`)), readPngDataUrl(join(dir, 'wallclock-hands.png'))])
      return bg && hands ? { meta, bg, hands } : null
    } catch {
      return null
    }
  })
  ipcMain.handle(IPC.clockSet, () => setClockStart())
  ipcMain.handle(IPC.weatherSet, (_e, n: unknown) => {
    fieldWeather = Number.isInteger(n) && (n as number) >= 0 && (n as number) < 256 ? (n as number) : 0
  })
  // Météo du terrain : tables de teinte, brouillard, cases météo (cache weather.json + feuille du brouillard)
  ipcMain.handle(IPC.weather, async (): Promise<WeatherPayload | null> => {
    if (isSinnoh()) return sinnohWeather()
    if (isUnys()) return unysRom().then((r) => r && gen5WeatherPayload(r))
    const rom = await activeRom()
    if (!rom) return null
    const dir = cacheDirFor(rom.sha1)
    try {
      const data = JSON.parse(await readFile(join(dir, 'weather.json'), 'utf-8')) as WeatherData
      const png = data.effects[WEATHER.fogHorizontal]?.fog?.png
      const sand = data.effects[WEATHER.sandstorm]?.sand?.png
      const ash = data.effects[WEATHER.volcanicAsh]?.ash?.png
      const rain = data.rain?.png
      const clouds = data.effects[WEATHER.sunnyClouds]?.clouds?.png
      const bubbles = data.effects[WEATHER.bubbles]?.bubbles?.png
      return { data, fog: png ? await readPngDataUrl(join(dir, png)) : null, sand: sand ? await readPngDataUrl(join(dir, sand)) : null, ash: ash ? await readPngDataUrl(join(dir, ash)) : null, rain: rain ? await readPngDataUrl(join(dir, rain)) : null, clouds: clouds ? await readPngDataUrl(join(dir, clouds)) : null, bubbles: bubbles ? await readPngDataUrl(join(dir, bubbles)) : null }
    } catch {
      return null
    }
  })
  // Portes tournantes (Cimetronelle) : tables lues dans la ROM (cache rotgate.json) et feuille de tuiles
  ipcMain.handle(IPC.rotGate, async () => {
    const rom = await activeRom()
    if (!rom) return null
    const dir = cacheDirFor(rom.sha1)
    try {
      const data = JSON.parse(await readFile(join(dir, 'rotgate.json'), 'utf-8')) as RotGateData
      const image = await readPngDataUrl(join(dir, data.png))
      return image ? { data, image } : null
    } catch {
      return null
    }
  })
  // Sac du Prof. Seko (Émeraude) : données et images de l'écran du choix du starter, lues dans le cache
  ipcMain.handle(IPC.starterChoose, async (): Promise<StarterChooseView | null> => {
    const rom = await activeRom()
    if (!rom) return null
    const dir = cacheDirFor(rom.sha1)
    try {
      const meta = JSON.parse(await readFile(join(dir, 'starter-choose.json'), 'utf-8')) as StarterChooseMeta
      const names = [...new Set(Object.values(meta.sprites).map((s) => s.file)), 'starter-bg.png']
      const urls = await Promise.all(names.map((n) => readPngDataUrl(join(dir, n))))
      if (urls.some((u) => !u)) return null
      return { ...meta, original: meta.starters, starters: randomStarters(meta.starters), images: Object.fromEntries(names.map((n, i) => [n, urls[i] as string])) }
    } catch {
      return null
    }
  })
  ipcMain.handle(IPC.profileGet, () => getProfile())
  ipcMain.handle(IPC.profileSet, (_e, p: Partial<Profile> & { rename?: boolean }) => setProfile(p))
  ipcMain.handle(IPC.storageFlush, (e) => e.sender.session.flushStorageData())
  ipcMain.handle(IPC.friendsGet, () => getFriends())
  ipcMain.handle(IPC.friendsSet, (_e, list: unknown) => setFriends(list))
  ipcMain.handle(IPC.multiGet, () => getMulti())
  ipcMain.handle(IPC.multiSet, (_e, list: unknown) => setMulti(list))
  ipcMain.handle(IPC.runGet, () => getRun())
  ipcMain.handle(IPC.coopSet, async (_e, positions: PlayerPos[], badges: number[]) => {
    const zones = await getMapZones()
    const list = Array.isArray(positions) ? positions : []
    setCoopState(list, Array.isArray(badges) ? badges : [], zones)
    if (list.length === 0) return { bonus: null, join: [] }
    const save = activeSeen()
    return { bonus: coopBonusInfo(), join: list.filter((p) => p?.id !== LOCAL_ID && canJoin(save, zones, p?.group, p?.map)).map((p) => p.id) }
  })
  ipcMain.handle(IPC.coopCanJoin, (_e, g: number, m: number) => canJoinMap(g, m))
  ipcMain.handle(IPC.runSet, (_e, r: unknown) => setRun(r ?? {}))
  ipcMain.handle(IPC.runForceGroup, (_e, r: unknown) => forceGroupRules(cleanRules(r)))
  registerMegaIpc()
  ipcMain.handle(IPC.runMega, (_e, v: unknown) => setSaveMega(v === true))
  ipcMain.handle(IPC.runBattleRules, (_e, v: unknown) => setSaveBattleRules(cleanBattleRules(v) ?? 'game'))
  ipcMain.handle(IPC.runUltraReady, () => ultraReady())
  ipcMain.handle(IPC.saveStatus, async () => {
    const status = await saveStatus() // Souterrain illisible : on reprend en surface
    return isSinnoh() ? underResume(status, await loadSave(), (g, i) => getMapData('sinnoh', g, i)) : status
  })
  ipcMain.handle(IPC.trainerCard, async () => {
    const card = await trainerCard()
    const rom = isSinnoh() ? await platinumRom() : null
    return rom ? { ...card, gymLeaders: sinnohGymLeaders(rom) } : card
  })
  ipcMain.handle(IPC.openLogs, () => openLogFolder())
  // En dev, package.json n'a pas de version (ajoutée par tools/prepare-build.mjs) : getVersion donnerait celle d'Electron.
  ipcMain.handle(IPC.appVersion, () => (app.isPackaged ? app.getVersion() : ''))
  ipcMain.handle(IPC.updateCheck, () => checkForUpdate())
  ipcMain.handle(IPC.romWords, async () => (await loadGameNames(), getRomWords())) // mots du jeu lus dans la ROM
  ipcMain.handle(IPC.updateInstall, () => installUpdate())
  ipcMain.handle(IPC.saveNow, (_e, location: SaveLocation | null) => commitSave(location))
  ipcMain.handle(IPC.saveReload, () => reloadSave())
  ipcMain.handle(IPC.saveReset, () => newSlot(getPlayRegion()))
  ipcMain.handle(IPC.levelCapNow, async () => currentLevelCap(await loadSave()))
  ipcMain.handle(IPC.slotList, async () => listSlots(await loadGameNames()))
  ipcMain.handle(IPC.slotSelect, async (_e, id: string | null, region?: Region) => {
    const st = id ? await selectSlot(String(id)) : await newSlot(isRegion(region) ? region : 'kanto')
    await refreshLang() // langue auto = celle de la ROM de la partie choisie
    if (isJohto()) await johtoSafariResume()
    return st
  })
  ipcMain.handle(IPC.vaultList, async () => listVault(await loadGameNames()))
  ipcMain.handle(IPC.arenaCaught, async () => arenaCaught(await loadGameNames()))
  ipcMain.handle(IPC.arenaTeamsGet, () => arenaTeamsGet())
  ipcMain.handle(IPC.arenaTeamsSet, (_e, teams: unknown) => arenaTeamsSet(teams))
  ipcMain.handle(IPC.arenaCatalog, async (_e, rules: unknown) => arenaCatalog(rules, await loadGameNames()))
  ipcMain.handle(IPC.arenaLearn, async (_e, species: unknown, rules: unknown) => arenaLearn(String(species), rules, await loadGameNames()))
  ipcMain.handle(IPC.arenaCheck, async (_e, pick: unknown, rules: unknown) => arenaCheck(pick, rules, await loadGameNames()))
  ipcMain.handle(IPC.slotDelete, (_e, id: string) => deleteSlot(String(id)))
  // Outils de développement (F9) : jamais dans l'exe installé des joueurs (step 391).
  if (!app.isPackaged) {
    ipcMain.on(IPC.devOpen, () => openDevWindow())
    ipcMain.handle(IPC.devCatalog, () => devCatalog())
    ipcMain.handle(IPC.devGet, (_e, id: string) => devGet(String(id)))
    ipcMain.handle(IPC.devAct, (_e, id: string, action: DevAction) => devAct(String(id), action))
    ipcMain.handle(IPC.devRules, (_e, r: unknown) => devRules(r))
    ipcMain.handle(IPC.devTaint, () => devTaint())
  }
  ipcMain.on(IPC.setPlaying, (_e, on: boolean) => setPlaying(Boolean(on)))

  ipcMain.handle(IPC.moveAnim, async (_e, style?: unknown) => {
    const rom = await gbaDirOf(style)
    if (!rom) return null
    const dir = rom.dir
    try {
      const data = JSON.parse(await readFile(join(dir, 'moveanim.json'), 'utf-8'))
      const gfx = JSON.parse(await readFile(join(dir, 'moveanim-gfx.json'), 'utf-8'))
      return { data, gfx }
    } catch {
      return null
    }
  })

  ipcMain.handle(IPC.itemIcon, async (_e, n: number): Promise<string | null> => {
    if (isMegaItem(n)) return megaItemIcon(n)
    if (isDsPlay() || isDsItem(n)) return sinnohItemIcon(n)
    const rom = await activeRom()
    if (!rom || !Number.isInteger(n) || n < 0 || n > 999) return null
    return readPngDataUrl(join(cacheDirFor(rom.sha1), `item-icon-${n}.png`))
  })

  ipcMain.handle(IPC.johtoFollower, (_e, who: unknown) => johtoFollower((who ?? {}) as Parameters<typeof johtoFollower>[0]))
  ipcMain.handle(IPC.johtoFollowerTalk, (_e, uid: unknown) => johtoFollowerTalk(String(uid)))

  ipcMain.handle(IPC.monIcon, async (_e, id: number, form?: number, gba?: boolean): Promise<string | null> => {
    if (isGen7Num(id)) return gen7Icon(id)
    const fromGba = gba === true ? await gbaMonIcon(id, form) : null // créature qui suit : icônes GBA partout
    if (fromGba) return fromGba
    const own = await sinnohMonImageIcon(id, formSuffix(id, form) ? form : 0)
    if (own) return own
    if (isUnys()) return unysMonIcon(id, formSuffix(id, form) || id === 646 ? form : 0)
    const rom = await activeRom()
    if (!rom || !Number.isInteger(id) || id < 1 || id > 999) return null
    const ds = await monImageRom(id)
    if (ds) return dsMonIcon(ds, id, formSuffix(id, form) ? form : 0)
    return readPngDataUrl(join(cacheDirFor(rom.sha1), `mon-icon-${id}${formSuffix(id, form)}.png`))
  })

  ipcMain.handle(IPC.eggGfx, async () => {
    if (isSinnoh()) return { ...(await sinnohEggGfx()), front: (await sinnohBattleSprites(EGG_DEX, false))?.front ?? null }
    if (isUnys()) return { hatch: null, shard: null, front: (await unysBattleSprites(EGG_DEX, false)).front } // éclosion : U16c
    const rom = (await listRoms()).kanto
    if (!rom) return { hatch: null, shard: null, front: null }
    const dir = cacheDirFor(rom.sha1)
    return { hatch: await readPngDataUrl(join(dir, 'egg-hatch.png')), shard: await readPngDataUrl(join(dir, 'egg-shard.png')), front: await readPngDataUrl(join(dir, 'egg-front.png')) }
  })

  ipcMain.handle(IPC.badgeImage, async (_e, n: number): Promise<string | null> => {
    if (isSinnoh()) return sinnohBadge(n)
    const rom = await activeRom()
    if (!rom || !Number.isInteger(n) || n < 0 || n > 7) return null
    return readPngDataUrl(join(cacheDirFor(rom.sha1), `badge-${n}.png`))
  })

  ipcMain.handle(IPC.menuScreens, async (): Promise<MenuScreens | null> => {
    const rom = await activeRom()
    if (!rom) return null
    const dir = cacheDirFor(rom.sha1)
    try {
      const info = JSON.parse(await readFile(join(dir, 'menu-screens.json'), 'utf-8')) as MenuScreenInfo
      const girl = (await loadSave().catch(() => null))?.intro?.gender === 1 ? 'f' : 'm' // fond et sac selon le personnage
      const images: MenuScreens['images'] = {}
      for (const n of MENU_IMAGES) {
        const file = n.startsWith('bag') ? `${n}-${girl}` : n
        images[n] = (await readPngDataUrl(join(dir, `${file}.png`))) ?? undefined
      }
      return { info, images }
    } catch {
      return null
    }
  })

  ipcMain.handle(IPC.dsUi, () => readDsSkin())
  registerFramePackIpc()
  ipcMain.handle(IPC.userFrames, (_e, region: unknown) => userFrames(region))
  ipcMain.handle(IPC.g4Scene, (_e, q: G4SceneQuery) => sinnohScene(q))
  const platinumPath = async (): Promise<string | null> => (isSinnoh() ? await romPathOf(dsRegion()) : null)
  const animPath = async (style?: BattleStyle): Promise<string | null> => (isGen4Style(style) ? gen4StylePath(style) : platinumPath())
  ipcMain.handle(IPC.platineAnim, async (_e, r: G4Request) => {
    const path = await animPath(r?.style)
    return path ? platineAnim(path, r) : null
  })
  ipcMain.handle(IPC.platineBall, async (_e, item: number, style?: BattleStyle) => {
    const path = await animPath(style)
    return path ? platineBall(path, item) : null
  })
  ipcMain.handle(IPC.dsItem, (_e, n: number) => dsBagItem(n))
  ipcMain.handle(IPC.dsMonIcon, (_e, n: number) => (isGen7Num(n) ? gen7Icon(n) : dsPartyIcon(n)))

  ipcMain.handle(IPC.battleUi, async (_e, style?: BattleStyle): Promise<BattleUi | null> => {
    const ui = await habitualUi()
    return style ? styleUi(style, ui) : ui
  })
  async function habitualUi(): Promise<BattleUi | null> {
    void warmBattle() // demandé au chargement de la partie : le premier combat ne paie pas ces lectures
    const rom = await activeRom()
    if (!rom) return sinnohBattleUi()
    return readGbaUi(cacheDirFor(rom.sha1), rom.game)
  }
}
