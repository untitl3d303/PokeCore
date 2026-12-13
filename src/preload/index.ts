import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type PreloadApi } from '@shared/api'
import type { BattleView } from '@shared/battle'

const api: PreloadApi = {
  platform: process.platform,
  importRom: () => ipcRenderer.invoke(IPC.romImport),
  listRoms: () => ipcRenderer.invoke(IPC.romList),
  romEntries: () => ipcRenderer.invoke(IPC.romEntries),
  removeRom: (region) => ipcRenderer.invoke(IPC.romRemove, region),
  getMap: (region, group, index) => ipcRenderer.invoke(IPC.mapGet, region, group, index),
  startTrainerBattle: (id: number) => ipcRenderer.invoke(IPC.trainerStart, id),
  startWildBattle: (group, index, forced) => ipcRenderer.invoke(IPC.battleStart, group, index, forced),
  battleAct: (action) => ipcRenderer.invoke(IPC.battleAct, action),
  duelCall: (req) => ipcRenderer.invoke(IPC.duelCall, req),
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
  getBattleSprites: (dexNum, shiny) => ipcRenderer.invoke(IPC.battleSprites, dexNum, shiny),
  getBattleUi: () => ipcRenderer.invoke(IPC.battleUi),
  getItemIcon: (n: number) => ipcRenderer.invoke(IPC.itemIcon, n),
  getMonIcon: (id: number) => ipcRenderer.invoke(IPC.monIcon, id),
  getBadgeImage: (n: number) => ipcRenderer.invoke(IPC.badgeImage, n),
  getMoveAnim: () => ipcRenderer.invoke(IPC.moveAnim),
  getRomBytes: () => ipcRenderer.invoke(IPC.romBytes),
  getAvatarParts: () => ipcRenderer.invoke(IPC.avatarParts),
  getSaveStatus: () => ipcRenderer.invoke(IPC.saveStatus),
  getTrainerCard: () => ipcRenderer.invoke(IPC.trainerCard),
  openLogs: () => ipcRenderer.invoke(IPC.openLogs),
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
  setNickname: (slot: number, nickname: string) => ipcRenderer.invoke(IPC.setNickname, slot, nickname),
  storyOp: (op: string, args: number[]) => ipcRenderer.invoke(IPC.storyOp, op, args),
  getNames: () => ipcRenderer.invoke(IPC.namesGet),
  getOakIntro: () => ipcRenderer.invoke(IPC.oakIntro),
  completeIntro: (r: unknown) => ipcRenderer.invoke(IPC.introDone, r),
  getProfile: () => ipcRenderer.invoke(IPC.profileGet),
  setProfile: (p: unknown) => ipcRenderer.invoke(IPC.profileSet, p),
  getFriends: () => ipcRenderer.invoke(IPC.friendsGet),
  setFriends: (list: unknown) => ipcRenderer.invoke(IPC.friendsSet, list),
  getMulti: () => ipcRenderer.invoke(IPC.multiGet),
  setMulti: (list: unknown) => ipcRenderer.invoke(IPC.multiSet, list),
  getRun: () => ipcRenderer.invoke(IPC.runGet),
  setCoop: (positions, friendBadges) => ipcRenderer.invoke(IPC.coopSet, positions, friendBadges),
  setRun: (r: unknown) => ipcRenderer.invoke(IPC.runSet, r),
  forceGroupRules: (r: unknown) => ipcRenderer.invoke(IPC.runForceGroup, r),
  saveGame: (location: unknown) => ipcRenderer.invoke(IPC.saveNow, location),
  reloadSave: () => ipcRenderer.invoke(IPC.saveReload),
  resetSave: () => ipcRenderer.invoke(IPC.saveReset),
  levelCapNow: () => ipcRenderer.invoke(IPC.levelCapNow),
  listSlots: () => ipcRenderer.invoke(IPC.slotList),
  selectSlot: (id) => ipcRenderer.invoke(IPC.slotSelect, id),
  listVault: () => ipcRenderer.invoke(IPC.vaultList),
  deleteSlot: (id) => ipcRenderer.invoke(IPC.slotDelete, id),
  openDevWindow: () => ipcRenderer.send(IPC.devOpen),
  devCatalog: () => ipcRenderer.invoke(IPC.devCatalog),
  devGet: (slotId) => ipcRenderer.invoke(IPC.devGet, slotId),
  devAct: (slotId, action) => ipcRenderer.invoke(IPC.devAct, slotId, action),
  setPlaying: (on) => ipcRenderer.send(IPC.setPlaying, on),
  getPc: () => ipcRenderer.invoke(IPC.pcGet),
  pcAct: (action) => ipcRenderer.invoke(IPC.pcAct, action),
  getTeam: () => ipcRenderer.invoke(IPC.teamGet),
  getShop: (items) => ipcRenderer.invoke(IPC.shopGet, items),
  shopAct: (items, act) => ipcRenderer.invoke(IPC.shopAct, items, act),
  getDexInfo: () => ipcRenderer.invoke(IPC.dexInfo),
  getDex: () => ipcRenderer.invoke(IPC.dexGet),
  getTownMap: (here) => ipcRenderer.invoke(IPC.townMap, here),
  getFerryDest: (port) => ipcRenderer.invoke(IPC.ferryDest, port),
  getMapLabels: () => ipcRenderer.invoke(IPC.mapLabels),
  visitMap: (group, index) => ipcRenderer.invoke(IPC.townVisit, group, index),
  getTrainerPic: (id) => ipcRenderer.invoke(IPC.trainerPic, id),
  getTrainerMusic: (id) => ipcRenderer.invoke(IPC.trainerMusic, id),
  getPlayerBack: () => ipcRenderer.invoke(IPC.playerBack),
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
  repelTick: () => ipcRenderer.invoke(IPC.repelTick),
  safariGet: () => ipcRenderer.invoke(IPC.safariGet),
  daycareSpecial: (id, v8004, v8005) => ipcRenderer.invoke(IPC.daycareSpecial, id, v8004, v8005),
  repelAllows: (group, index, kind) => ipcRenderer.invoke(IPC.repelAllows, group, index, kind),
  fish: (group, index, rod, roll) => ipcRenderer.invoke(IPC.fish, group, index, rod, roll),
  useBagItem: (key, slot, forget) => ipcRenderer.invoke(IPC.bagUse, key, slot, forget),
  moveLearnGet: (uid, only) => ipcRenderer.invoke(IPC.moveLearnGet, uid, only),
  moveLearnDo: (uid, moveId, forget) => ipcRenderer.invoke(IPC.moveLearnDo, uid, moveId, forget),
  getWindow: () => ipcRenderer.invoke(IPC.windowGet),
  setWindow: (s) => ipcRenderer.invoke(IPC.windowSet, s),
  setWindowMode: (mode) => ipcRenderer.invoke(IPC.windowMode, mode),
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
  getAudioIndex: () => ipcRenderer.invoke(IPC.audioIndex),
  getBattleTransition: (group, index, trainerId, forcedLevel) => ipcRenderer.invoke(IPC.battleTransition, group, index, trainerId, forcedLevel),
  getBattleBackground: (group, index, onTallGrass, onWater) =>
    ipcRenderer.invoke(IPC.battleBackground, group, index, onTallGrass, onWater)
}

contextBridge.exposeInMainWorld('api', api)

