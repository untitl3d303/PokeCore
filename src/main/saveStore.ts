import { EGG_DEX } from '@shared/team'
import { contestSafeLocation } from './sinnohContestSafe'
import { noteWatchHistory } from './sinnohWatchHistory'
import { pruneSeals } from '@shared/sinnohSeals'
import { isUnys } from './sinnohPlay'
import { unysStampMet } from './unysMet'
import { unysSafeLocation } from '@shared/unysSubway'
import { tr } from '@shared/lang/tr'
import { formOf } from '@shared/unown'
import { localDay } from '@shared/gameClock'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { existsSync } from 'fs'
import { readdir, rename, unlink } from 'fs/promises'
import { join } from 'path'
import { Dex } from '@pkmn/dex'
import { newSave, STARTER_ITEMS, type SaveData, type SaveLocation, type SaveStatus, type SlotSummary, type StoredMon } from '@shared/mon'
import { normalizePc } from '@shared/pcStorage'
import { dsFrontierLoad } from '@shared/sinnohFrontier'
import { saveKey } from '@shared/saveKey'
import { emptyScriptState } from '@shared/scriptVm'
import { START_MONEY } from '@shared/shop'
import { cleanName, getProfile } from './profileStore'
import { gameDex, rulesGen, setPlayGens, setUltraRules } from './gameData'
import { rescaledHp, setRulesTouched } from './rulesAdapt'
import { computeStats } from './dex'
import { hasRecentGens, type BattleRules } from '@shared/battleRules'
import { megaPossible } from '@shared/mega'
import { setMegaOn } from './megaState'
import type { GameNames } from '@shared/names'
import type { VaultMonView } from '@shared/vault'
import { vaultEntries, vaultSyncSlot, vaultView } from './vaultStore'
import type { VaultEntry } from '@shared/vault'
import type { LegitContext } from '@shared/arena/legit'
import { activeRom, followRoms, listRoms, setActiveRegion } from './romStore'
import { dsView } from './nds/dsStore'
import { savesDir } from './twin/playerDir'
import { followPark, keepWaiting } from './sinnohParkMirror'
import { parkRecover, type ParkMirror } from './sinnohParkStore'
import { claimSave, releaseSave, saveTaken, withShared } from './twin/shared'
import { clampRandom, genCap } from '@shared/randomizer/gens'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { locateUltraSun } from './n3ds/dexRom'
import { sinnohInitialState, sinnohNewGame } from './sinnohData'
import { restartAtBedroom, SINNOH_HOME_SEEN } from './sinnohRestart'
import { SINNOH_ASK_GENDER } from '@shared/sinnohLooks'
import { setSinnohGirl } from './sinnohPlay'
import { unysNewGame } from './unysData'
import { setUnysPronoun } from './unysPronoun'
import { UNYS_FLAG_BASE } from '@shared/unysFlags'
import { isDsRegion, type Region } from '@shared/game'
import { sysIds } from '@shared/gameProfile'
import { cacheDirFor } from './mapCache'
import type { NewGameState } from './gbaNewGame'
import { getRun } from './runStore'
import { cleanRandom, type RandomOptions } from '@shared/randomizer/options'
import type { TrainerCard } from '@shared/api'
import { isPermadeath, nuzlockeOf, type GameRules } from '@shared/rules'
import { newNuzlockeState } from '@shared/nuzlocke'
import { taint } from '@shared/trust'
import { RARE_CANDY_ITEM } from '@shared/itemUse'
import { countBadges } from '@shared/coop/levelCap'
import { freeEterna, freeHearthome } from '@shared/sinnohRepair'

// Ajoute les champs absents des anciennes sauvegardes (sac et dex).
function migrateSave(data: SaveData & { box?: StoredMon[] }): SaveData {
  dsFrontierLoad(data) // Sinnoh et Johto : jeu fermé en plein combat de la Zone = série perdue
  // Anciennes sauvegardes : la liste plate `box` est rangée dans le PC.
  data.pc = normalizePc(data.pc, data.box)
  delete data.box
  if (!data.items || typeof data.items !== 'object') data.items = { ...STARTER_ITEMS }
  if (typeof data.money !== 'number') data.money = START_MONEY
  data.story = data.story && Array.isArray(data.story.flags) ? data.story : emptyScriptState()
  const dex = data.dex ?? { seen: [], caught: [] }
  dex.seen = Array.isArray(dex.seen) ? dex.seen : []
  dex.caught = Array.isArray(dex.caught) ? dex.caught : []
  data.dex = dex
  // Random d'avant le choix des générations (pas de `gens`) : mêmes valeurs par défaut qu'une partie neuve.
  if (data.random) data.random = cleanRandom(data.random) ?? undefined
  if (data.region === 'sinnoh') {
    freeEterna(data.story)
    freeHearthome(data.story)
  }
  return data
}

// Script de nouvelle partie de la ROM (drapeaux qui cachent des PNJ au départ, ex. le Prof. Chen dans Bourg Palette).
// Appliqué une fois ; une ancienne sauvegarde qui a déjà un monstre est laissée telle quelle (son histoire a avancé sans).
async function initNewGame(d: SaveData): Promise<SaveData> {
  if (d.region === 'sinnoh') return initSinnoh(d)
  if (d.region === 'johto') return initJohto(d)
  if (d.region === 'unys') return initUnys(d)
  if (d.newGameInit) return d
  if (d.party.length > 0) {
    d.newGameInit = true
    return d
  }
  const rom = await activeRom()
  if (!rom) return d
  try {
    const ng = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'newgame.json'), 'utf-8')) as NewGameState
    for (const f of ng.flags) if (!d.story.flags.includes(f)) d.story.flags.push(f)
    for (const [k, v] of Object.entries(ng.vars)) if (d.story.vars[Number(k)] === undefined) d.story.vars[Number(k)] = v
    d.newGameInit = true
  } catch {
    // cache pas encore construit : on réessaiera au prochain chargement
  }
  return d
}

// Marque « état de départ de Sinnoh posé » : hors des plages de shared/sinnohFlags et du moteur.
const SINNOH_STARTED = 0x2ffff

// Drapeaux et variables d'une nouvelle partie de la ROM (PNJ cachés au départ) : une seule fois, même sur une partie
// commencée avant leur lecture. Ce que la partie a déjà changé est gardé.
async function applySinnohStart(d: SaveData): Promise<void> {
  if (d.story.flags.includes(SINNOH_STARTED)) return
  const start = await sinnohInitialState()
  if (!start) return
  for (const f of [...start.flags, SINNOH_STARTED]) if (!d.story.flags.includes(f)) d.story.flags.push(f)
  for (const [k, v] of Object.entries(start.vars)) d.story.vars[Number(k)] ??= v
}

// Sinnoh : pas de discours d'ouverture. Vrai début du jeu, dans la chambre : chaussures et vélo viennent de l'histoire.
// Sans ROM Platine, on réessaiera au prochain chargement.
async function initSinnoh(d: SaveData): Promise<SaveData> {
  setSinnohGirl(d.intro?.gender === 1)
  await applySinnohStart(d)
  if (d.newGameInit && d.story.flags.includes(SINNOH_HOME_SEEN)) return d
  const start = await sinnohNewGame()
  if (!start) return d
  // commencée avant l'histoire : une fois, retour dans la chambre
  if (d.newGameInit) {
    const state = await sinnohInitialState()
    if (state) restartAtBedroom(d, { ...state, location: start.location, introVar: start.introVar })
    return d
  }
  await lockRules(d)
  d.story.flags.push(SINNOH_HOME_SEEN)
  if (!d.intro) d.story.flags.push(SINNOH_ASK_GENDER) // demandé en jeu avant la première scène
  d.intro = { gender: d.intro?.gender ?? 0, rivalName: start.rivalName ?? 'Blue' }
  d.location = start.location
  d.newGameInit = true
  return d
}

// Johto : départ dans la chambre. Les personnages cachés au début le restent. L'histoire n'est pas encore lue :
// SINNOH_HOME_SEEN n'est pas posé, pour qu'elle puisse reprendre ces parties au vrai début.
async function initJohto(d: SaveData): Promise<SaveData> {
  setSinnohGirl(d.intro?.gender === 1)
  await applySinnohStart(d) // aussi sur les parties commencées avant sa lecture
  if (d.newGameInit) return d
  const start = await sinnohNewGame()
  if (!start) return d // sans ROM HeartGold, on réessaiera au prochain chargement
  await lockRules(d)
  if (!d.intro) d.story.flags.push(SINNOH_ASK_GENDER)
  d.intro = { gender: d.intro?.gender ?? 0, rivalName: start.rivalName ?? 'Silver' }
  d.location = start.location
  d.newGameInit = true
  return d
}

// Unys : départ dans la chambre, avec l'argent, les drapeaux et les variables de la ROM.
async function initUnys(d: SaveData): Promise<SaveData> {
  setSinnohGirl(d.intro?.gender === 1)
  setUnysPronoun(d.intro?.pronoun)
  const hasStory = d.story.flags.some((f) => f >= UNYS_FLAG_BASE) // une partie d'avant les habitants n'en a pas
  if (d.newGameInit && hasStory) return d
  const start = await unysNewGame()
  if (!start) return d // sans ROM Blanc 2, on réessaiera au prochain chargement
  d.story.flags.push(...start.flags)
  d.story.vars = { ...start.vars, ...d.story.vars }
  if (d.newGameInit) return d
  await lockRules(d)
  if (!d.intro) d.story.flags.push(SINNOH_ASK_GENDER)
  d.intro = { gender: d.intro?.gender ?? 0, rivalName: start.rivalName }
  d.money = start.money
  d.location = start.location
  d.newGameInit = true
  return d
}

// Random, mode de jeu, Mode K.O. et règles du Nuzlocke : figés au début de l'aventure, pour toute la partie.
async function lockRules(d: SaveData): Promise<void> {
  if (d.random === undefined) {
    const r = getRun().random
    // générations rognées à celles dont les ROM donnent les images
    if (r) d.random = clampRandom(r, genCap(await listRoms(), (await dsView()).status === 'ok', GEN7_PLAYABLE && locateUltraSun().path !== null))
  }
  if (!d.lockedRules) {
    const run = getRun()
    const nz = nuzlockeOf(run)
    d.gameMode = run.mode
    d.lockedRules = { permadeath: isPermadeath(run), koMode: run.permadeath, nuzlocke: nz }
    d.nuzlocke = newNuzlockeState(nz)
    // sans choix du joueur, la 6 ou la 7 cochée place la partie neuve sur Ultra-Soleil
    if ((run.battleRules ?? (hasRecentGens(d.random) ? 'ultra' : 'game')) === 'ultra' && ultraReady()) d.battleRules = 'ultra'
    // bouton jamais touché : allumé dans une partie neuve qui remplit les deux autres conditions
    if (run.mega ?? megaPossible(d.random, d.battleRules === 'ultra')) d.mega = true
    if (nz?.rareCandies) d.items[`item:${RARE_CANDY_ITEM}`] = 999 // mode Super Bonbon (objet 68 de la 3e génération)
  }
}

const saveDir = savesDir
const slotsDir = (): string => join(saveDir(), 'slots')
const slotFile = (id: string, dir = slotsDir()): string => join(dir, `${id}.json`)

// Emplacement actif (partie en cours). Les identifiants sont des chiffres : jamais de chemin venant du renderer.
let activeId: string | null = null
const validId = (id: string): boolean => /^[0-9]{1,16}$/.test(id)

// Mode 2J scindé : une sauvegarde ouverte dans l'autre partie ne s'ouvre pas ici (chacune écraserait l'autre).
const busyError = (): Error => new Error(tr('Cette sauvegarde est déjà ouverte dans l’autre partie.', 'This save is already open in the other game.'))
const claim = (id: string): Promise<boolean> => claimSave(slotFile(id))
async function claimNew(): Promise<string> {
  let n = Date.now()
  while (!(await claim(String(n)))) n++ // les deux parties créées à la même milliseconde
  return String(n)
}

// L'ancienne sauvegarde unique (save.json) devient l'emplacement 1.
async function migrateLegacy(): Promise<void> {
  const old = join(saveDir(), 'save.json')
  if (!existsSync(old)) return
  await mkdir(slotsDir(), { recursive: true })
  if (!existsSync(slotFile('1'))) await rename(old, slotFile('1'))
}

async function readSlot(id: string, dir?: string): Promise<SaveData | null> {
  try {
    const data = JSON.parse(await readFile(slotFile(id, dir), 'utf-8')) as SaveData
    if (data.version === 1 && Array.isArray(data.party)) return migrateSave(data)
  } catch {
    // illisible ou absent
  }
  return null
}

async function slotIds(dir = slotsDir()): Promise<string[]> {
  if (dir === slotsDir()) await migrateLegacy()
  try {
    return (await readdir(dir)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter(validId)
  } catch {
    return []
  }
}

// La partie en cours vit en mémoire : rien n'est écrit sur le disque sans une sauvegarde manuelle (disquette du HUD ou onglet Sauvegarde).
let mem: SaveData | null = null
// Parc de l'Amitié : la partie en mémoire suit le fichier écrit par un passage (créatures en attente, retours).
export const parkMirror: ParkMirror = (id, after, before) => {
  if (!mem || activeId !== id) return
  followPark(mem, before, after)
  dirty = true
}
export const activeSlot = (): string | null => activeId
// Partie vierge créée faute de sauvegarde (personne ne l'a choisie) : sa région suit les ROM présentes.
let blank = false

// Random de la partie active (lu à chaque rencontre : pas de copie de la sauvegarde).
export function activeRandom(): RandomOptions | null {
  return mem?.random ?? null
}
setPlayGens(() => mem?.random?.gens ?? null)

// ROM d'Ultra-Soleil présente (porte ouverte) : revue toutes les 3 s au plus, les règles sont relues à chaque accès.
let ultraSeen = { at: 0, ok: false }
export function ultraReady(): boolean {
  if (!GEN7_PLAYABLE) return false
  if (Date.now() - ultraSeen.at > 3000) ultraSeen = { at: Date.now(), ok: locateUltraSun().path !== null }
  return ultraSeen.ok
}
setUltraRules(() => mem?.battleRules === 'ultra' && ultraReady())
setRulesTouched(() => mem?.battleRules !== undefined)
// les trois conditions : bouton, règles de 6e génération ou plus (hors lieux aux règles fixes), 6 ou 7 cochée
setMegaOn(() => mem?.mega === true && rulesGen() >= 6 && megaPossible(mem.random, true))

export async function setSaveMega(v: boolean): Promise<SaveStatus> {
  const d = await ensureLoaded()
  if (d.lockedRules && (d.mega ?? false) !== v) {
    d.mega = v
    dirty = true
  }
  return saveStatus()
}

// Change la règle de la partie ouverte. Attaques et talents gardés ; PV ajustés sur les nouvelles statistiques.
function applyBattleRules(d: SaveData, v: BattleRules): boolean {
  if ((d.battleRules ?? 'game') === v) return false
  const mons = [...d.party, ...d.pc.boxes.flat()].filter((m): m is StoredMon => !!m && m.egg === undefined)
  const maxHp = (): (number | undefined)[] => mons.map((m) => computeStats(m, Dex.forGen(rulesGen() as 3))?.hp)
  const before = maxHp()
  d.battleRules = v // « comme le jeu » reste écrit : les talents pris sous Ultra-Soleil se relisent
  const after = maxHp()
  mons.forEach((m, i) => (m.currentHp = rescaledHp(m.currentHp, before[i] ?? 0, after[i] ?? 0)))
  return true
}

export async function setSaveBattleRules(v: BattleRules): Promise<SaveStatus> {
  const d = await ensureLoaded()
  if (d.lockedRules && applyBattleRules(d, v)) dirty = true // partie pas commencée : le choix du lanceur suffit
  return saveStatus()
}

// Traces de passage de la partie en cours, sans copier toute la sauvegarde (lu à chaque pas d'un ami en coop).
export function activeSeen(): Pick<SaveData, 'visited' | 'visitedZones' | 'location'> {
  return { visited: mem?.visited, visitedZones: mem?.visitedZones, location: mem?.location }
}

// Mode K.O. + Nuzlocke figés dans la partie active (undefined = pas encore figés : on lit run.json).
export function activeLockedRules(): SaveData['lockedRules'] {
  return mem?.lockedRules
}
let dirty = false // écrit depuis la dernière sauvegarde (peut-être à l'identique : voir unsaved)
let savedKey: string | null = null // empreinte de la dernière sauvegarde (null = jamais sauvegardée)

// Vrai seulement si le contenu a changé : un script de carte réécrit souvent la même chose.
function unsaved(): boolean {
  if (dirty && mem && savedKey !== null && saveKey(mem) === savedKey) dirty = false
  return dirty
}
let playing = false
let playStart = 0
let pending = 0 // secondes de jeu écoulées pas encore ajoutées à la sauvegarde

function flushPlayTime(): void {
  if (playing) {
    pending += (Date.now() - playStart) / 1000
    playStart = Date.now()
  }
}

// Un pas sur la carte (compteur de la carte Dresseur) : en mémoire, enregistré à la prochaine sauvegarde.
export function countStep(): void {
  if (!mem) return
  mem.steps = (mem.steps ?? 0) + 1
  dirty = true
}

// Carte Dresseur : temps de jeu (y compris la séance en cours), argent, badges, captures, pas.
export async function trainerCard(): Promise<TrainerCard> {
  const m = await ensureLoaded()
  flushPlayTime()
  const flags = m.story?.flags ?? []
  const badges = countBadges((f) => flags.includes(f), m.region)
  return { name: m.trainerName, playSeconds: Math.round((m.playSeconds ?? 0) + pending), money: m.money, badges, caught: m.dex.caught.length, seen: m.dex.seen.length, steps: m.steps ?? 0, wildBattles: m.wildBattles ?? 0, wildKos: m.wildKos ?? 0, gender: m.intro?.gender ?? 0, trainerId: m.trainerId, flags: [...flags] }
}

// Le jeu dit s'il est affiché (le temps de jeu ne compte que dans la partie, pas dans le menu).
export function setPlaying(on: boolean): void {
  flushPlayTime()
  playing = on
  playStart = Date.now()
}

async function ensureLoaded(trainerName = getProfile().trainerName): Promise<SaveData> {
  if (mem) {
    if (blank) {
      const region = await followRoms()
      if (region !== mem.region) {
        mem = newSave(mem.trainerName, region)
        savedKey = saveKey(mem)
      }
    } else await setActiveRegion(mem.region) // les lectures de ROM suivent la région de la partie
    return initNewGame(mem)
  }
  await withShared('palpark', () => parkRecover(parkMirror))
  if (!activeId) {
    // pas de choix fait : la sauvegarde la plus récente, sinon une nouvelle partie
    const all: { id: string; at: string }[] = []
    for (const id of await slotIds()) {
      const d = await readSlot(id)
      if (d) all.push({ id, at: d.savedAt ?? '' })
    }
    all.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    let found: string | null = null
    for (const s of all) {
      if (await claim(s.id)) {
        found = s.id
        break
      }
    }
    activeId ??= found ?? (await claimNew())
  }
  const stored = await readSlot(activeId)
  blank = !stored
  mem = stored ?? newSave(trainerName, await followRoms())
  savedKey = saveKey(mem)
  if (stored) await setActiveRegion(mem.region)
  return initNewGame(mem)
}

export async function loadSave(trainerName = getProfile().trainerName): Promise<SaveData> {
  const m = await ensureLoaded(trainerName)
  return structuredClone(m)
}

// Met à jour la partie EN MÉMOIRE seulement.
export async function writeSave(data: SaveData): Promise<void> {
  blank = false
  keepWaiting(data, mem) // Parc de l'Amitié : une vieille copie n'efface pas les créatures en attente
  noteWatchHistory(data) // Sinnoh : historique de la montre
  pruneSeals(data) // Sinnoh : sortie de l'équipe = capsule retirée
  if (isUnys()) unysStampMet(data) // niveau de rencontre
  mem = structuredClone(data)
  dirty = true
}

// Sauvegarde manuelle : écrit la partie en cours dans son emplacement.
export async function commitSave(location: SaveLocation | null): Promise<SaveStatus> {
  const m = await ensureLoaded()
  blank = false
  if (location) m.location = isUnys() ? unysSafeLocation(location, m.story) : contestSafeLocation(location, m.story) // Platine : jamais enregistré sur la scène d'un concours
  flushPlayTime()
  m.playSeconds = Math.round((m.playSeconds ?? 0) + pending)
  pending = 0
  m.savedAt = new Date().toISOString()
  await mkdir(slotsDir(), { recursive: true })
  const key = saveKey(m) // pris avant l'écriture : un pas fait pendant ce temps reste « non sauvegardé »
  await writeFile(slotFile(activeId!), JSON.stringify(m, null, 2), 'utf-8')
  savedKey = key
  dirty = true // unsaved() compare
  return saveStatus()
}

// Abandonne les changements : relit la dernière sauvegarde de l'emplacement (ou repart de zéro s'il est vide).
export async function reloadSave(): Promise<SaveStatus> {
  const cur = await ensureLoaded()
  mem = (await readSlot(activeId!)) ?? newSave(getProfile().trainerName, cur.region)
  savedKey = saveKey(mem)
  dirty = false
  pending = 0
  return saveStatus()
}

// Nouvelle partie dans un NOUVEL emplacement (créé sur le disque à la première sauvegarde).
export async function newSlot(region: Region = 'kanto'): Promise<SaveStatus> {
  activeId = await claimNew()
  blank = false
  mem = newSave(getProfile().trainerName, region)
  savedKey = null
  dirty = true
  pending = 0
  return saveStatus()
}

// Choisit l'emplacement à jouer.
export async function selectSlot(id: string): Promise<SaveStatus> {
  if (!validId(id)) return saveStatus()
  if (!(await readSlot(id))) return saveStatus()
  if (!(await claim(id))) throw busyError()
  // lue sous le verrou du parc : un passage en cours (autre partie) ou coupé est d'abord fini
  const d = await withShared('palpark', async () => (await parkRecover(parkMirror), readSlot(id)))
  if (!d) return saveStatus()
  activeId = id
  blank = false
  mem = d
  savedKey = saveKey(d)
  dirty = false
  pending = 0
  return saveStatus()
}

// Recopie les monstres (équipe + PC) d'une sauvegarde dans le PC général du lanceur.
async function syncVault(id: string, d: SaveData): Promise<void> {
  const mons = [...d.party, ...(d.johtoBug?.run?.held ?? []), ...(d.parkWaiting ?? []), ...d.pc.boxes.flat().filter((m): m is StoredMon => m !== null)]
  await vaultSyncSlot(id, d.trainerName, mons)
}

export async function listVault(names: GameNames | null): Promise<VaultMonView[]> {
  const ids = await slotIds()
  for (const id of ids) {
    const d = await readSlot(id)
    if (d) await syncVault(id, d)
  }
  return vaultView(names, new Set(ids))
}

// Arène : PC général à jour + ce qui juge la légitimité des monstres de chaque sauvegarde encore présente.
export async function arenaVault(): Promise<{ entries: VaultEntry[]; ctx: Map<string, LegitContext> }> {
  const ctx = new Map<string, LegitContext>()
  for (const id of await slotIds()) {
    const d = await readSlot(id)
    if (!d) continue
    await syncVault(id, d)
    ctx.set(id, { saveOdds: d.shinyOdds || undefined, saveCandy: !!d.lockedRules?.nuzlocke?.rareCandies, saveTainted: d.tainted === true })
  }
  return { entries: await vaultEntries(), ctx }
}

export async function deleteSlot(id: string): Promise<void> {
  if (!validId(id)) return
  if (await saveTaken(slotFile(id))) throw busyError()
  await withShared('palpark', () => parkRecover(parkMirror))
  const last = await readSlot(id)
  if (last) await syncVault(id, last) // les monstres restent dans le PC général
  try {
    await unlink(slotFile(id))
  } catch {
    // déjà absent
  }
  if (activeId === id) {
    activeId = null
    mem = null
    savedKey = null
    dirty = false
    await releaseSave()
  }
}

// Menu développeur : lit une sauvegarde quelconque (la partie ouverte en mémoire si c'est elle, sinon le fichier).
export async function devLoad(id: string): Promise<{ data: SaveData; active: boolean } | null> {
  if (!validId(id)) return null
  if (mem && activeId === id) return { data: structuredClone(mem), active: true }
  const d = await readSlot(id)
  return d ? { data: d, active: false } : null
}

// Menu développeur : écrit sur le disque, et dans la mémoire si la partie est ouverte (changement en direct).
export async function devStore(id: string, data: SaveData): Promise<void> {
  if (!validId(id)) return
  if (await saveTaken(slotFile(id))) throw busyError()
  if (mem && activeId === id) {
    mem = structuredClone(data)
    blank = false
  }
  await mkdir(slotsDir(), { recursive: true })
  await writeFile(slotFile(id), JSON.stringify(data, null, 2), 'utf-8')
  if (mem && activeId === id) {
    savedKey = saveKey(data)
    dirty = true // unsaved() compare
  }
}

// `saves` : le dossier de sauvegardes d'un autre joueur (invité du mode 2J scindé), lu seulement.
export async function listSlots(names: GameNames | null, saves = saveDir()): Promise<SlotSummary[]> {
  const out: SlotSummary[] = []
  const dir = join(saves, 'slots')
  for (const id of await slotIds(dir)) {
    const d = await readSlot(id, dir)
    if (!d) continue
    const party: SlotSummary['party'] = []
    for (const p of d.party) {
      const sp = gameDex.species.get(p.species)
      if (!sp.exists) continue
      if (p.egg !== undefined) party.push({ dex: EGG_DEX, shiny: false, level: p.level, name: tr('OEUF', 'EGG') }) // espèce cachée
      else party.push({ dex: sp.num, form: formOf(sp.num, p), shiny: p.shiny, level: p.level, name: p.nickname ?? (names?.species[sp.num] || sp.name) })
    }
    const flags = d.story?.flags ?? []
    const badges = countBadges((f) => flags.includes(f), d.region)
    out.push({ id, trainerName: d.trainerName, savedAt: d.savedAt ?? null, playSeconds: d.playSeconds ?? 0, badges, dexCaught: d.dex.caught.length, party, introDone: d.intro !== undefined, random: d.random ?? null, region: d.region ?? 'kanto', ...((await saveTaken(slotFile(id, dir))) ? { busy: true } : {}) })
  }
  return out.sort((a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? ''))
}

export async function saveStatus(): Promise<SaveStatus> {
  const m = await ensureLoaded()
  return {
    exists: existsSync(slotFile(activeId!)),
    dirty: unsaved(),
    savedAt: m.savedAt ?? null,
    location: m.location ?? null,
    party: m.party.length,
    introDone: m.intro !== undefined,
    rivalName: m.intro?.rivalName,
    girl: m.intro?.gender === 1,
    pronoun: m.intro?.pronoun,
    trainerName: m.trainerName,
    dexCaught: m.dex.caught.length,
    slotId: activeId!,
    random: m.random ?? null,
    gameMode: m.gameMode,
    lockedRules: m.lockedRules,
    battleRules: m.battleRules,
    mega: m.mega,
    region: m.region ?? 'kanto'
  }
}

// Coop : rejoindre une sauvegarde multi impose les règles figées du groupe (mode, Mode K.O., Nuzlocke),
// même si cette sauvegarde avait été commencée avec d'autres. Avant la fin du discours du Prof., setRun suffit.
// Le Random (la graine) ne change plus jamais une fois la partie commencée : seule une histoire neuve prend celui du groupe.
export async function forceGroupRules(r: GameRules, reseed = false): Promise<boolean> {
  const mem = await ensureLoaded()
  if (mem.intro === undefined) return false
  const nz = nuzlockeOf(r)
  const locked = { permadeath: isPermadeath(r), koMode: r.permadeath, nuzlocke: nz }
  const now = JSON.stringify([mem.gameMode ?? 'classic', mem.lockedRules ?? null, mem.random ?? null])
  const begun = existsSync(slotFile(activeId!)) || mem.party.length > 0 || mem.dex.caught.length > 0
  const random = begun && !reseed ? mem.random : (r.random ?? undefined)
  let changed = applyBattleRules(mem, r.battleRules ?? 'game')
  if ((mem.mega ?? false) !== (r.mega ?? false)) {
    mem.mega = r.mega ?? false
    changed = true
  }
  if (changed) dirty = true
  if (now === JSON.stringify([r.mode, locked, random ?? null])) return changed
  mem.gameMode = r.mode
  mem.lockedRules = locked
  if (random) mem.random = random
  else delete mem.random
  if (nz && !mem.nuzlocke) mem.nuzlocke = newNuzlockeState(nz)
  dirty = true
  return true
}

// Menu développeur : change les règles figées de la partie ouverte (faux = discours du Prof. pas fini, rien de figé).
export async function devForceRules(r: GameRules): Promise<boolean> {
  const mem = await ensureLoaded()
  if (mem.intro === undefined) return false
  const revives = mem.lockedRules?.nuzlocke?.revives
  await forceGroupRules({ ...r, battleRules: r.battleRules ?? mem.battleRules, mega: r.mega ?? mem.mega }, true)
  const nz = nuzlockeOf(r)
  if (mem.nuzlocke) {
    delete mem.nuzlocke.gameOver // une run perdue repart avec les nouvelles règles
    if (nz && nz.revives !== revives) mem.nuzlocke.revivesLeft = nz.revives
  }
  await devTaint()
  return true
}

// Outil de test utilisé sur la partie ouverte : plus rien n'y est certifiable.
export async function devTaint(): Promise<void> {
  const mem = await ensureLoaded()
  if (mem.tainted) return
  taint(mem)
  dirty = true
}

// Fin du discours d'ouverture : on retient le genre et le nom du rival, et on commence dans la chambre du joueur
// (Rouge Feu) ou à la carte de départ lue dans la ROM (newgame.json : le camion d'Émeraude).
export const START_LOCATION: SaveLocation = { group: 4, index: 1, x: 6, y: 6 }

async function startLocation(): Promise<SaveLocation | null> {
  const rom = await activeRom()
  if (!rom) return null
  try {
    const ng = JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'newgame.json'), 'utf-8')) as NewGameState
    return ng.start ?? null
  } catch {
    return null
  }
}

// Horloge murale réglée (Émeraude) : on retient le jour, une seule fois (l'heure du jeu reste celle du PC).
export async function setClockStart(): Promise<void> {
  const mem = await ensureLoaded()
  if (mem.clockStart) return
  mem.clockStart = localDay(new Date())
  dirty = true
}

/** Régions DS : apparence et pronom d'une nouvelle partie (planches et partenaire suivent). */
export async function setSinnohGender(gender: 0 | 1, pronoun?: 0 | 1, playerName?: string): Promise<void> {
  const mem = await ensureLoaded()
  if (!isDsRegion(mem.region) || !mem.intro) return
  mem.intro = { ...mem.intro, gender, ...(pronoun === 0 || pronoun === 1 ? { pronoun } : {}) }
  if (playerName !== undefined) mem.trainerName = cleanName(playerName) || mem.trainerName // début d'Unys : le nom saisi
  if (mem.region === 'unys') setUnysPronoun(mem.intro.pronoun)
  mem.story.flags = mem.story.flags.filter((f) => f !== SINNOH_ASK_GENDER)
  setSinnohGirl(gender === 1)
  dirty = true
}

export async function finishIntro(gender: 0 | 1, rivalName: string, playerName?: string, pronoun?: 0 | 1): Promise<SaveStatus> {
  const mem = await ensureLoaded()
  if (playerName !== undefined) mem.trainerName = cleanName(playerName) || 'Red'
  mem.intro = { gender, rivalName: rivalName.trim().slice(0, 10) || 'Blue', ...(pronoun === 0 || pronoun === 1 ? { pronoun } : {}) }
  if (isDsRegion(mem.region)) {
    // la partie est déjà placée dans la chambre et ses règles figées : seuls le héros et les noms changent
    mem.story.flags = mem.story.flags.filter((f) => f !== SINNOH_ASK_GENDER)
    setSinnohGirl(gender === 1)
  } else {
    await lockRules(mem)
    mem.location = (await startLocation()) ?? START_LOCATION
  }
  dirty = true
  return saveStatus()
}
