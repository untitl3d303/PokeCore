import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type PreloadApi } from '@shared/api'
import { battle7Bridge } from '@shared/battle7Ipc'
import { dex7Bridge } from '@shared/n3ds/dex'
import { sound7Bridge } from '@shared/n3ds/sound'
import { still7Bridge } from '@shared/n3ds/still'
import { effect7Bridge } from '@shared/n3ds/effectIpc'
import type { BattleView } from '@shared/battle'

const api: PreloadApi = {
  sound7: sound7Bridge((channel, ...args) => ipcRenderer.invoke(channel, ...args)),
  dex7: dex7Bridge((channel, ...args) => ipcRenderer.invoke(channel, ...args)),
  still7: still7Bridge(
    (channel, listener) => {
      const handler = (_e: unknown, payload: unknown): void => listener(payload)
      ipcRenderer.on(channel, handler)
      return () => ipcRenderer.removeListener(channel, handler)
    },
    (channel, ...args) => ipcRenderer.send(channel, ...args)
  ),
  effect7: effect7Bridge((channel, ...args) => ipcRenderer.invoke(channel, ...args)),
  battle7: battle7Bridge((channel, ...args) => ipcRenderer.invoke(channel, ...args)),
  platform: process.platform,
  importRom: (kind) => ipcRenderer.invoke(IPC.romImport, kind),
  onRomExtract: (cb) => {
    const handler = (): void => cb()
    ipcRenderer.on(IPC.romExtract, handler)
    return () => {
      ipcRenderer.removeListener(IPC.romExtract, handler)
    }
  },
  listRoms: () => ipcRenderer.invoke(IPC.romList),
  romFolder: () => ipcRenderer.invoke(IPC.romFolderGet),
  pickRomFolder: () => ipcRenderer.invoke(IPC.romFolderPick),
  rescanRomFolder: () => ipcRenderer.invoke(IPC.romFolderRescan),
  useFoundRom: (path) => ipcRenderer.invoke(IPC.romFolderUse, path),
  onRomFolderProgress: (cb) => {
    const handler = (_e: unknown, p: Parameters<typeof cb>[0]): void => cb(p)
    ipcRenderer.on(IPC.romFolderProgress, handler)
    return () => {
      ipcRenderer.removeListener(IPC.romFolderProgress, handler)
    }
  },
  romEntries: () => ipcRenderer.invoke(IPC.romEntries),
  removeRom: (region) => ipcRenderer.invoke(IPC.romRemove, region),
  getDsRom: () => ipcRenderer.invoke(IPC.dsGet),
  removeDsRom: () => ipcRenderer.invoke(IPC.dsRemove),
  setSpriteSource: (v) => ipcRenderer.invoke(IPC.dsSprites, v),
  getUltraRom: () => ipcRenderer.invoke(IPC.ultraGet),
  removeUltraRom: () => ipcRenderer.invoke(IPC.ultraRemove),
  getDsCry: (num) => ipcRenderer.invoke(IPC.dsCry, num),
  getDsTerrain: (terrain, style) => ipcRenderer.invoke(IPC.dsTerrain, terrain, style),
  battleStyleView: () => ipcRenderer.invoke(IPC.battleStyleView),
  framePackView: () => ipcRenderer.invoke(IPC.framePackView),
  framePack: (game) => ipcRenderer.invoke(IPC.framePack, game),
  battleStyleSet: (choice) => ipcRenderer.invoke(IPC.battleStyleSet, choice),
  battleStyleScreen: (pvp) => ipcRenderer.invoke(IPC.battleStyleScreen, pvp),
  battleStyleSound: (style, id) => ipcRenderer.invoke(IPC.battleStyleSound, style, id),
  getDsMoveAnim: (req) => ipcRenderer.invoke(IPC.dsMoveAnim, req),
  getMap: (region, group, index) => ipcRenderer.invoke(IPC.mapGet, region, group, index),
  startTrainerBattle: (id: number, second?: number) => ipcRenderer.invoke(IPC.trainerStart, id, second),
  startWildBattle: (group, index, forced) => ipcRenderer.invoke(IPC.battleStart, group, index, forced),
  battleAct: (action) => ipcRenderer.invoke(IPC.battleAct, action),
  duelCall: (req) => ipcRenderer.invoke(IPC.duelCall, req),
  towerLink: (req) => ipcRenderer.invoke(IPC.towerLink, req),
  onTowerLink: (cb) => {
    const handler = (_e: unknown, u: import('@shared/towerLink').LinkUpdate): void => cb(u)
    ipcRenderer.on(IPC.towerLinkUpdate, handler)
    return () => {
      ipcRenderer.removeListener(IPC.towerLinkUpdate, handler)
    }
  },
  onDuelUpdate: (cb) => {
    const handler = (_event: IpcRendererEvent, u: Parameters<typeof cb>[0]): void => cb(u)
    ipcRenderer.on(IPC.duelUpdate, handler)
    return () => {
      ipcRenderer.removeListener(IPC.duelUpdate, handler)
    }
  },
  onBattleUpdate: (cb) => {
    const handler = (_event: IpcRendererEvent, view: BattleView): void => cb(view)
    ipcRenderer.on(IPC.battleUpdate, handler)
    return () => {
      ipcRenderer.removeListener(IPC.battleUpdate, handler)
    }
  },
  getBattleSprites: (dexNum, shiny, look) => ipcRenderer.invoke(IPC.battleSprites, dexNum, shiny, look),
  getBattleUi: (style) => ipcRenderer.invoke(IPC.battleUi, style),
  getGbaEvolution: () => ipcRenderer.invoke(IPC.gbaEvolution),
  getDsUi: () => ipcRenderer.invoke(IPC.dsUi),
  getUserFrames: (region) => ipcRenderer.invoke(IPC.userFrames, region),
  getGen4Scene: (q) => ipcRenderer.invoke(IPC.g4Scene, q),
  getPlatineAnim: (r) => ipcRenderer.invoke(IPC.platineAnim, r),
  getPlatineBall: (n, style) => ipcRenderer.invoke(IPC.platineBall, n, style),
  getDsItem: (n: number) => ipcRenderer.invoke(IPC.dsItem, n),
  getDsMonIcon: (n: number) => ipcRenderer.invoke(IPC.dsMonIcon, n),
  getMenuScreens: () => ipcRenderer.invoke(IPC.menuScreens),
  getHudFont: () => ipcRenderer.invoke(IPC.hudFont),
  getItemIcon: (n: number) => ipcRenderer.invoke(IPC.itemIcon, n),
  getMonIcon: (id: number, form?: number, gba?: boolean) => ipcRenderer.invoke(IPC.monIcon, id, form, gba),
  getJohtoFollower: (who) => ipcRenderer.invoke(IPC.johtoFollower, who),
  johtoFollowerTalk: (uid) => ipcRenderer.invoke(IPC.johtoFollowerTalk, uid),
  sinnohWatch: () => ipcRenderer.invoke(IPC.sinnohWatch),
  sinnohPlants: (seen) => ipcRenderer.invoke(IPC.sinnohPlants, seen),
  sinnohWatchData: (at) => ipcRenderer.invoke(IPC.sinnohWatchData, at),
  sinnohWatchMarks: (marks) => ipcRenderer.invoke(IPC.sinnohWatchMarks, marks),
  sinnohPark: (ask) => ipcRenderer.invoke(IPC.sinnohPark, ask),
  sinnohWatchPrefs: (patch) => ipcRenderer.invoke(IPC.sinnohWatchPrefs, patch),
  sinnohWatchIcon: (species) => ipcRenderer.invoke(IPC.sinnohWatchIcon, species),
  sinnohWatchSteps: (reset) => ipcRenderer.invoke(IPC.sinnohWatchSteps, reset),
  sinnohSignBoard: (group, index, type, icon, local) => ipcRenderer.invoke(IPC.sinnohSignBoard, group, index, type, icon, local),
  getJohtoPlaceSign: (group, index, name) => ipcRenderer.invoke(IPC.johtoPlaceSign, group, index, name),
  getEggGfx: () => ipcRenderer.invoke(IPC.eggGfx),
  getBadgeImage: (n: number) => ipcRenderer.invoke(IPC.badgeImage, n),
  getMoveAnim: (style) => ipcRenderer.invoke(IPC.moveAnim, style),
  getRomBytes: (style) => ipcRenderer.invoke(IPC.romBytes, style),
  getSkinSheets: (region) => ipcRenderer.invoke(IPC.skinSheets, region),
  getSaveStatus: () => ipcRenderer.invoke(IPC.saveStatus),
  getTrainerCard: () => ipcRenderer.invoke(IPC.trainerCard),
  openLogs: () => ipcRenderer.invoke(IPC.openLogs),
  appVersion: () => ipcRenderer.invoke(IPC.appVersion),
  checkUpdate: () => ipcRenderer.invoke(IPC.updateCheck),
  romWords: () => ipcRenderer.invoke(IPC.romWords),
  installUpdate: () => ipcRenderer.invoke(IPC.updateInstall),
  onUpdateProgress: (cb) => {
    const handler = (_event: IpcRendererEvent, p: number): void => cb(p)
    ipcRenderer.on(IPC.updateProgress, handler)
    return () => {
      ipcRenderer.removeListener(IPC.updateProgress, handler)
    }
  },
  partySlot: (slot: number) => ipcRenderer.invoke(IPC.partySlot, slot),
  getFieldFx: (group: number, index: number) => ipcRenderer.invoke(IPC.fieldFx, group, index),
  getStepFx: () => ipcRenderer.invoke(IPC.stepFx),
  setNickname: (slot: number, nickname: string) => ipcRenderer.invoke(IPC.setNickname, slot, nickname),
  storyOp: (op: string, args: number[]) => ipcRenderer.invoke(IPC.storyOp, op, args),
  underDig: (req) => ipcRenderer.invoke(IPC.underDig, req),
  getNames: () => ipcRenderer.invoke(IPC.namesGet),
  getOakIntro: () => ipcRenderer.invoke(IPC.oakIntro),
  completeIntro: (r: unknown) => ipcRenderer.invoke(IPC.introDone, r),
  getWallClock: (mode, gender) => ipcRenderer.invoke(IPC.wallClock, mode, gender),
  getSlotMachine: (machine) => ipcRenderer.invoke(IPC.slotMachine, machine),
  slotLuck: (machine) => ipcRenderer.invoke(IPC.slotLuck, machine),
  getKantoSlotMachine: () => ipcRenderer.invoke(IPC.kantoSlot),
  setSlotCoins: (coins) => ipcRenderer.invoke(IPC.slotCoins, coins),
  blenderGet: () => ipcRenderer.invoke(IPC.blenderGet),
  berryCrushGet: () => ipcRenderer.invoke(IPC.berryCrushGet),
  berryCrushFinish: (id, seat, res) => ipcRenderer.invoke(IPC.berryCrushFinish, id, seat, res),
  blenderFinish: (items, rpm, block) => ipcRenderer.invoke(IPC.blenderFinish, items, rpm, block),
  getRoulette: () => ipcRenderer.invoke(IPC.rouletteGet),
  contestGet: (slot, fromScript) => ipcRenderer.invoke(IPC.contestGet, slot, fromScript),
  contestSpecial: (id, v) => ipcRenderer.invoke(IPC.contestSpecial, id, v),
  contestSession: () => ipcRenderer.invoke(IPC.contestSession),
  contestOutcome: (o) => ipcRenderer.invoke(IPC.contestOutcome, o),
  contestResults: () => ipcRenderer.invoke(IPC.contestResults),
  contestHall: () => ipcRenderer.invoke(IPC.contestHall),
  contestPainting: (n) => ipcRenderer.invoke(IPC.contestPainting, n),
  contestDev: (req) => ipcRenderer.send(IPC.contestDev, req),
  onContestDev: (cb) => {
    const handler = (_event: IpcRendererEvent, req: Parameters<typeof cb>[0]): void => cb(req)
    ipcRenderer.on(IPC.contestDev, handler)
    return () => {
      ipcRenderer.removeListener(IPC.contestDev, handler)
    }
  },
  setClock: () => ipcRenderer.invoke(IPC.clockSet),
  getWeather: () => ipcRenderer.invoke(IPC.weather),
  getRotGate: () => ipcRenderer.invoke(IPC.rotGate),
  setFieldWeather: (n) => ipcRenderer.invoke(IPC.weatherSet, n),
  getStarterChoose: () => ipcRenderer.invoke(IPC.starterChoose),
  getProfile: () => ipcRenderer.invoke(IPC.profileGet),
  flushStorage: () => ipcRenderer.invoke(IPC.storageFlush),
  setProfile: (p: unknown) => ipcRenderer.invoke(IPC.profileSet, p),
  getFriends: () => ipcRenderer.invoke(IPC.friendsGet),
  setFriends: (list: unknown) => ipcRenderer.invoke(IPC.friendsSet, list),
  getMulti: () => ipcRenderer.invoke(IPC.multiGet),
  setMulti: (list: unknown) => ipcRenderer.invoke(IPC.multiSet, list),
  getRun: () => ipcRenderer.invoke(IPC.runGet),
  coopCanJoin: (group, map) => ipcRenderer.invoke(IPC.coopCanJoin, group, map),
  setCoop: (positions, friendBadges) => ipcRenderer.invoke(IPC.coopSet, positions, friendBadges),
  setRun: (r: unknown) => ipcRenderer.invoke(IPC.runSet, r),
  forceGroupRules: (r: unknown) => ipcRenderer.invoke(IPC.runForceGroup, r),
  saveGame: (location: unknown) => ipcRenderer.invoke(IPC.saveNow, location),
  reloadSave: () => ipcRenderer.invoke(IPC.saveReload),
  resetSave: () => ipcRenderer.invoke(IPC.saveReset),
  levelCapNow: () => ipcRenderer.invoke(IPC.levelCapNow),
  setBattleRules: (v: 'game' | 'ultra') => ipcRenderer.invoke(IPC.runBattleRules, v),
  setSaveMega: (v: boolean) => ipcRenderer.invoke(IPC.runMega, v),
  megaBadges: () => ipcRenderer.invoke(IPC.megaBadges),
  megaAfter: (req) => ipcRenderer.invoke(IPC.megaAfter, req),
  megaTake: (key) => ipcRenderer.invoke(IPC.megaTake, key),
  ultraReady: () => ipcRenderer.invoke(IPC.runUltraReady),
  listSlots: () => ipcRenderer.invoke(IPC.slotList),
  selectSlot: (id, region) => ipcRenderer.invoke(IPC.slotSelect, id, region),
  listVault: () => ipcRenderer.invoke(IPC.vaultList),
  arenaCaught: () => ipcRenderer.invoke(IPC.arenaCaught),
  arenaTeamsGet: () => ipcRenderer.invoke(IPC.arenaTeamsGet),
  arenaTeamsSet: (teams) => ipcRenderer.invoke(IPC.arenaTeamsSet, teams),
  arenaCatalog: (rules) => ipcRenderer.invoke(IPC.arenaCatalog, rules),
  arenaLearn: (species, rules) => ipcRenderer.invoke(IPC.arenaLearn, species, rules),
  arenaCheck: (pick, rules) => ipcRenderer.invoke(IPC.arenaCheck, pick, rules),
  arenaWire: (pick) => ipcRenderer.invoke(IPC.arenaWire, pick),
  arenaStart: (req) => ipcRenderer.invoke(IPC.arenaStart, req),
  arenaPreview: (req) => ipcRenderer.invoke(IPC.arenaPreview, req),
  arenaNames: (list) => ipcRenderer.invoke(IPC.arenaNames, list),
  arenaAct: (id, side, action) => ipcRenderer.invoke(IPC.arenaAct, id, side, action),
  arenaForfeit: (id, side, reason) => ipcRenderer.invoke(IPC.arenaForfeit, id, side, reason),
  arenaStop: (id) => ipcRenderer.invoke(IPC.arenaStop, id),
  arenaForceDs: (on, gens) => ipcRenderer.invoke(IPC.arenaForceDs, on, gens),
  onArenaUpdate: (cb) => {
    const handler = (_event: IpcRendererEvent, u: Parameters<typeof cb>[0]): void => cb(u)
    ipcRenderer.on(IPC.arenaUpdate, handler)
    return () => {
      ipcRenderer.removeListener(IPC.arenaUpdate, handler)
    }
  },
  deleteSlot: (id) => ipcRenderer.invoke(IPC.slotDelete, id),
  openDevWindow: () => ipcRenderer.send(IPC.devOpen),
  devCatalog: () => ipcRenderer.invoke(IPC.devCatalog),
  devGet: (slotId) => ipcRenderer.invoke(IPC.devGet, slotId),
  devAct: (slotId, action) => ipcRenderer.invoke(IPC.devAct, slotId, action),
  devRules: (r) => ipcRenderer.invoke(IPC.devRules, r),
  devTaint: () => ipcRenderer.invoke(IPC.devTaint),
  setPlaying: (on) => ipcRenderer.send(IPC.setPlaying, on),
  getPc: () => ipcRenderer.invoke(IPC.pcGet),
  pcAct: (action) => ipcRenderer.invoke(IPC.pcAct, action),
  getTeam: () => ipcRenderer.invoke(IPC.teamGet),
  getShop: (items) => ipcRenderer.invoke(IPC.shopGet, items),
  shopAct: (items, act) => ipcRenderer.invoke(IPC.shopAct, items, act),
  getDexInfo: () => ipcRenderer.invoke(IPC.dexInfo),
  getPcItems: () => ipcRenderer.invoke(IPC.pcItemsGet),
  lastPcMon: () => ipcRenderer.invoke(IPC.pcLastMon),
  pcItemsAct: (act) => ipcRenderer.invoke(IPC.pcItemsAct, act),
  getPcEffect: () => ipcRenderer.invoke(IPC.pcEffect),
  getRegionalDex: () => ipcRenderer.invoke(IPC.dexRegional),
  unysHabitats: () => ipcRenderer.invoke(IPC.unysHabitats),
  unysBall: (ball) => ipcRenderer.invoke(IPC.unysBall, ball),
  unysDexEntry: (dex, form) => ipcRenderer.invoke(IPC.unysDexEntry, dex, form),
  unysDexOrders: () => ipcRenderer.invoke(IPC.unysDexOrders),
  getDex: () => ipcRenderer.invoke(IPC.dexGet),
  getTownMap: (here) => ipcRenderer.invoke(IPC.townMap, here),
  miniMapPlace: (who) => ipcRenderer.invoke(IPC.miniMapPlace, who),
  miniMapRoads: (key) => ipcRenderer.invoke(IPC.miniMapRoads, key),
  getFerryDest: (port) => ipcRenderer.invoke(IPC.ferryDest, port),
  getCableCarDest: (towardRoute) => ipcRenderer.invoke(IPC.cableCarDest, towardRoute),
  getCableCarScene: () => ipcRenderer.invoke(IPC.cableCarScene),
  getLavaFx: () => ipcRenderer.invoke(IPC.lavaFx),
  getSbSparkle: () => ipcRenderer.invoke(IPC.sbSparkle),
  getMapLabels: () => ipcRenderer.invoke(IPC.mapLabels),
  visitMap: (group, index) => ipcRenderer.invoke(IPC.townVisit, group, index),
  getTrainerPic: (id) => ipcRenderer.invoke(IPC.trainerPic, id),
  getTrainerMusic: (id) => ipcRenderer.invoke(IPC.trainerMusic, id),
  getWildMusic: () => ipcRenderer.invoke(IPC.wildMusic),
  getPlayerBack: (who?: 'wally' | 'steven') => ipcRenderer.invoke(IPC.playerBack, who),
  swapTeam: (a, b) => ipcRenderer.invoke(IPC.teamSwap, a, b),
  swapMoves: (slot, a, b) => ipcRenderer.invoke(IPC.teamMoveSwap, slot, a, b),
  giveItem: (slot, key) => ipcRenderer.invoke(IPC.teamGive, slot, key),
  takeItem: (slot) => ipcRenderer.invoke(IPC.teamTake, slot),
  evoPending: () => ipcRenderer.invoke(IPC.evoPending),
  evoCheck: (uid) => ipcRenderer.invoke(IPC.evoCheck, uid),
  evoDo: (uid, to, item) => ipcRenderer.invoke(IPC.evoDo, uid, to, item),
  evoDecline: (uid) => ipcRenderer.invoke(IPC.evoDecline, uid),
  tradeOffers: () => ipcRenderer.invoke(IPC.tradeOffers),
  tradeOp: (req, location) => ipcRenderer.invoke(IPC.tradeOp, req, location),
  assignItem: (key) => ipcRenderer.invoke(IPC.bagAssign, key),
  getQuickItem: () => ipcRenderer.invoke(IPC.quickGet),
  getHotbar: () => ipcRenderer.invoke(IPC.hotbarGet),
  setHotbar: (slot, key) => ipcRenderer.invoke(IPC.hotbarSet, slot, key),
  repelStatus: () => ipcRenderer.invoke(IPC.repelStatus),
  getBag: () => ipcRenderer.invoke(IPC.bagGet),
  repelTick: (pos) => ipcRenderer.invoke(IPC.repelTick, pos),
  unysSpot: (ask) => ipcRenderer.invoke(IPC.unysSpot, ask),
  safariFeederFront: (map, x, y) => ipcRenderer.invoke(IPC.safariFeederFront, map, x, y),
  safariFeederPlace: (map, x, y, slot) => ipcRenderer.invoke(IPC.safariFeederPlace, map, x, y, slot),
  safariBlocks: () => ipcRenderer.invoke(IPC.safariBlocks),
  vsSeekerGet: () => ipcRenderer.invoke(IPC.vsSeekerGet),
  vsSeekerCheck: (group, index) => ipcRenderer.invoke(IPC.vsSeekerCheck, group, index),
  vsSeekerDrain: () => ipcRenderer.invoke(IPC.vsSeekerDrain),
  safariGet: () => ipcRenderer.invoke(IPC.safariGet),
  johtoScene: (ask) => ipcRenderer.invoke(IPC.johtoScene, ask),
  sinnohSeals: (ask) => ipcRenderer.invoke(IPC.sinnohSeals, ask),
  sinnohPoffins: (ask) => ipcRenderer.invoke(IPC.sinnohPoffins, ask),
  sinnohContest: (ask) => ipcRenderer.invoke(IPC.sinnohContest, ask),
  dsPhoto: (ask) => ipcRenderer.invoke(IPC.dsPhoto, ask),
  dsFlight: () => ipcRenderer.invoke(IPC.dsFlight),
  daycareSpecial: (id, v8004, v8005) => ipcRenderer.invoke(IPC.daycareSpecial, id, v8004, v8005),
  tentSpecial: (id, v, here) => ipcRenderer.invoke(IPC.tentSpecial, id, v, here),
  annexSpecial: (id, v, vals) => ipcRenderer.invoke(IPC.annexSpecial, id, v, vals),
  tentView: () => ipcRenderer.invoke(IPC.tentView),
  domeView: () => ipcRenderer.invoke(IPC.domeView),
  domePick: (picks) => ipcRenderer.invoke(IPC.domePick, picks),
  towerCall: (op, ...args) => ipcRenderer.invoke(IPC.towerCall, op, ...args),
  hillCall: (op, ...args) => ipcRenderer.invoke(IPC.hillCall, op, ...args),
  sbCall: (op, ...args) => ipcRenderer.invoke(IPC.sbCall, op, ...args),
  pyramidCall: (op, ...args) => ipcRenderer.invoke(IPC.pyramidCall, op, ...args),
  tentPick: (mode, picks) => ipcRenderer.invoke(IPC.tentPick, mode, picks),
  sinnohTower: (req) => ipcRenderer.invoke(IPC.sinnohTower, req),
  stateSpecial: (id, st) => ipcRenderer.invoke(IPC.stateSpecial, id, st),
  gridSpecial: (id, grid, v8004) => ipcRenderer.invoke(IPC.gridSpecial, id, grid, v8004),
  cyclingResults: (frames, collisions) => ipcRenderer.invoke(IPC.cyclingResults, frames, collisions),
  cyclingRoadState: (from, vars) => ipcRenderer.invoke(IPC.cyclingRoadState, from, vars),
  pokenavTutorial: () => ipcRenderer.invoke(IPC.pokenavTutorial),
  rematchData: () => ipcRenderer.invoke(IPC.rematchData),
  berryView: () => ipcRenderer.invoke(IPC.berryView),
  berryWater: (tree) => ipcRenderer.invoke(IPC.berryWater, tree),
  blockCaseView: () => ipcRenderer.invoke(IPC.blockCaseView),
  blockGive: (slot, uid) => ipcRenderer.invoke(IPC.blockGive, slot, uid),
  blockToss: (slot) => ipcRenderer.invoke(IPC.blockToss, slot),
  rockSmash: (group, index, buff, flute) => ipcRenderer.invoke(IPC.rockSmash, group, index, buff, flute),
  repelAllows: (group, index, kind) => ipcRenderer.invoke(IPC.repelAllows, group, index, kind),
  sinnohStarter: (pick) => ipcRenderer.invoke(IPC.sinnohStarter, pick),
  sinnohStarterCase: () => ipcRenderer.invoke(IPC.sinnohStarterCase),
  johtoStarterCase: () => ipcRenderer.invoke(IPC.johtoStarterCase),
  johtoLabBalls: (group, index) => ipcRenderer.invoke(IPC.johtoLabBalls, group, index),
  johtoPhoneCaller: (who) => ipcRenderer.invoke(IPC.johtoPhoneCaller, who),
  johtoJuice: (op, a) => ipcRenderer.invoke(IPC.johtoJuice, op, a ?? 0),
  johtoGear: () => ipcRenderer.invoke(IPC.johtoGear),
  johtoGearCall: (contact, ctx, incoming) => ipcRenderer.invoke(IPC.johtoGearCall, contact, ctx, incoming),
  johtoCallRing: (ctx, skip) => ipcRenderer.invoke(IPC.johtoCallRing, ctx, skip),
  sinnohHealed: (at) => ipcRenderer.invoke(IPC.sinnohHealed, at),
  sinnohFly: () => ipcRenderer.invoke(IPC.sinnohFly),
  sinnohTownMap: (who) => ipcRenderer.invoke(IPC.sinnohTownMap, who),
  sinnohMoving: (group, index) => ipcRenderer.invoke(IPC.sinnohMoving, group, index),
  sinnohSharp: (group, index, at, options) => ipcRenderer.invoke(IPC.sinnohSharp, group, index, at, options),
  sinnohRelief: (group, index, at, options) => ipcRenderer.invoke(IPC.sinnohRelief, group, index, at, options),
  decorPreview: (options) => ipcRenderer.invoke(IPC.decorPreview, options),
  unysField: (group, index, blocks, have) => ipcRenderer.invoke(IPC.unysField, group, index, blocks, have),
  sinnohGender: (pick, pronoun, name) => ipcRenderer.invoke(IPC.sinnohGender, pick, pronoun, name),
  fish: (group, index, rod, roll, front) => ipcRenderer.invoke(IPC.fish, group, index, rod, roll, front),
  useBagItem: (key, slot, forget) => ipcRenderer.invoke(IPC.bagUse, key, slot, forget),
  captureRecap: () => ipcRenderer.invoke(IPC.captureRecap),
  moveDetails: (keys) => ipcRenderer.invoke(IPC.moveDetails, keys),
  moveLearnGet: (uid, only) => ipcRenderer.invoke(IPC.moveLearnGet, uid, only),
  moveLearnDo: (uid, moveId, forget) => ipcRenderer.invoke(IPC.moveLearnDo, uid, moveId, forget),
  tutorView: (index) => ipcRenderer.invoke(IPC.tutorView, index),
  tutorTeach: (index, slot, forget) => ipcRenderer.invoke(IPC.tutorTeach, index, slot, forget),
  relearnInfo: (slot) => ipcRenderer.invoke(IPC.relearnInfo, slot),
  relearnTeach: (slot, moveId, forget) => ipcRenderer.invoke(IPC.relearnTeach, slot, moveId, forget),
  getWindow: () => ipcRenderer.invoke(IPC.windowGet),
  setWindow: (s) => ipcRenderer.invoke(IPC.windowSet, s),
  setWindowMode: (mode) => ipcRenderer.invoke(IPC.windowMode, mode),
  getTwin: () => ipcRenderer.invoke(IPC.twinGet),
  onTwin: (cb) => {
    const handler = (_event: IpcRendererEvent, s: Parameters<typeof cb>[0]): void => cb(s)
    ipcRenderer.on(IPC.twinState, handler)
    return () => {
      ipcRenderer.removeListener(IPC.twinState, handler)
    }
  },
  twinSettings: (change) => ipcRenderer.invoke(IPC.twinSettings, change),
  twinTyping: (on) => ipcRenderer.send(IPC.twinTyping, on),
  twinSwap: () => ipcRenderer.send(IPC.twinSwap),
  twinOpen: (o) => ipcRenderer.invoke(IPC.twinOpen, o),
  twinBoot: () => ipcRenderer.invoke(IPC.twinBoot),
  twinLeave: () => ipcRenderer.invoke(IPC.twinLeave),
  twinNet: (data) => ipcRenderer.send(IPC.twinNet, data),
  onTwinNet: (cb) => {
    const handler = (_e: unknown, data: unknown): void => cb(data)
    ipcRenderer.on(IPC.twinNet, handler)
    return () => {
      ipcRenderer.removeListener(IPC.twinNet, handler)
    }
  },
  listGuests: () => ipcRenderer.invoke(IPC.guestList),
  saveGuest: (id, g) => ipcRenderer.invoke(IPC.guestSave, id, g),
  deleteGuest: (id) => ipcRenderer.invoke(IPC.guestDelete, id),
  guestSlots: (id) => ipcRenderer.invoke(IPC.guestSlots, id),
  getPerf: () => ipcRenderer.invoke(IPC.perfGet),
  setPerf: (s) => ipcRenderer.invoke(IPC.perfSet, s),
  getLang: () => ipcRenderer.invoke(IPC.langGet),
  setLang: (v) => ipcRenderer.invoke(IPC.langSet, v),
  relaunch: () => ipcRenderer.invoke(IPC.relaunch),
  getNurse: () => ipcRenderer.invoke(IPC.nurseGet),
  getStory: () => ipcRenderer.invoke(IPC.storyGet),
  setStory: (state) => ipcRenderer.invoke(IPC.storySet, state),
  healParty: () => ipcRenderer.invoke(IPC.healParty),
  nzNotice: () => ipcRenderer.invoke(IPC.nzNotice),
  nzStatus: () => ipcRenderer.invoke(IPC.nzStatus),
  getShinyHunt: () => ipcRenderer.invoke(IPC.shinyHunt),
  soulLinkSync: (partners) => ipcRenderer.invoke(IPC.soulLinkSync, partners),
  nzNick: (uid, nickname) => ipcRenderer.invoke(IPC.nzNick, uid, nickname),
  blackout: (vsTrainer) => ipcRenderer.invoke(IPC.blackout, vsTrainer),
  endingData: () => ipcRenderer.invoke(IPC.endingData),
  endingFinish: () => ipcRenderer.invoke(IPC.endingFinish),
  hofGet: () => ipcRenderer.invoke(IPC.hofGet),
  hofRecord: (entry) => ipcRenderer.invoke(IPC.hofRecord, entry),
  getAudioIndex: (style) => ipcRenderer.invoke(IPC.audioIndex, style),
  platineSound: (req) => ipcRenderer.invoke('platine:sound', req),
  getBattleTransition: (group, index, trainerId, forcedLevel, where) => ipcRenderer.invoke(IPC.battleTransition, group, index, trainerId, forcedLevel, where),
  getBattleBackground: (group, index, onTallGrass, onWater, trainerId, species, tileBeh, style) =>
    ipcRenderer.invoke(IPC.battleBackground, group, index, onTallGrass, onWater, trainerId, species, tileBeh, style)
}

contextBridge.exposeInMainWorld('api', api)

