import { localDay } from '@shared/gameClock'
import { app } from 'electron'
import { mkdir, readFile, writeFile } from 'fs/promises'
import { existsSync } from 'fs'
import { readdir, rename, unlink } from 'fs/promises'
import { join } from 'path'
import { newSave, STARTER_ITEMS, type SaveData, type SaveLocation, type SaveStatus, type SlotSummary, type StoredMon } from '@shared/mon'
import { normalizePc } from '@shared/pcStorage'
import { saveKey } from '@shared/saveKey'
import { emptyScriptState } from '@shared/scriptVm'
import { START_MONEY } from '@shared/shop'
import { cleanName, getProfile } from './profileStore'
import { gameDex, setPlayGens } from './gameData'
import type { GameNames } from '@shared/names'
import type { VaultMonView } from '@shared/vault'
import { vaultEntries, vaultSyncSlot, vaultView } from './vaultStore'
import type { VaultEntry } from '@shared/vault'
import type { LegitContext } from '@shared/arena/legit'
import { activeRom, getActiveRegion, setActiveRegion } from './romStore'
import { sinnohStart } from './sinnohData'
import { setSinnohGirl } from './sinnohPlay'
import { sysIds } from '@shared/gameProfile'
import { BICYCLE_ITEM, MACH_BIKE_ITEM } from '@shared/bike'
import type { Region } from '@shared/game'
import { cacheDirFor } from './mapCache'
import type { NewGameState } from './gbaNewGame'
import { getRun } from './runStore'
import type { RandomOptions } from '@shared/randomizer/options'
import type { TrainerCard } from '@shared/api'
import { isPermadeath, nuzlockeOf, type GameRules } from '@shared/rules'
import { newNuzlockeState } from '@shared/nuzlocke'
import { taint } from '@shared/trust'
import { RARE_CANDY_ITEM } from '@shared/itemUse'
import { countBadges } from '@shared/coop/levelCap'

// Ajoute les champs absents des anciennes sauvegardes (sac et dex).
function migrateSave(data: SaveData & { box?: StoredMon[] }): SaveData {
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
  return data
}

// Script de nouvelle partie de la ROM (drapeaux qui cachent des PNJ au départ, ex. le Prof. Chen dans Bourg Palette).
// Appliqué une fois ; une ancienne sauvegarde qui a déjà un monstre est laissée telle quelle (son histoire a avancé sans).
async function initNewGame(d: SaveData): Promise<SaveData> {
  if (d.region === 'sinnoh') return initSinnoh(d)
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

// Sinnoh : pas de discours d'ouverture. On part devant la maison, avec les Chaussures de course et un vélo
// (l'objet vélo de la ROM GBA d'appui). Sans ROM Platine, on réessaiera au prochain chargement.
async function initSinnoh(d: SaveData): Promise<SaveData> {
  setSinnohGirl(d.intro?.gender === 1)
  if (d.newGameInit) return d
  const location = await sinnohStart()
  if (!location) return d
  lockRules(d)
  d.intro = { gender: 0, rivalName: 'Blue' }
  d.location = location
  const shoes = sysIds(d.region).runShoes
  if (!d.story.flags.includes(shoes)) d.story.flags.push(shoes)
  const bike = `item:${getActiveRegion() === 'hoenn' ? MACH_BIKE_ITEM : BICYCLE_ITEM}`
  d.items[bike] = 1
  d.quickItem = bike
  d.newGameInit = true
  return d
}

// Random, mode de jeu, Mode K.O. et règles du Nuzlocke : figés au début de l'aventure, pour toute la partie.
function lockRules(d: SaveData): void {
  if (d.random === undefined) {
    const r = getRun().random
    if (r) d.random = r
  }
  if (!d.lockedRules) {
    const run = getRun()
    const nz = nuzlockeOf(run)
    d.gameMode = run.mode
    d.lockedRules = { permadeath: isPermadeath(run), koMode: run.permadeath, nuzlocke: nz }
    d.nuzlocke = newNuzlockeState(nz)
    if (nz?.rareCandies) d.items[`item:${RARE_CANDY_ITEM}`] = 999 // mode Super Bonbon (objet 68 de la 3e génération)
  }
}

const saveDir = (): string => join(app.getPath('userData'), 'pokecoop-save')
const slotsDir = (): string => join(saveDir(), 'slots')
const slotFile = (id: string): string => join(slotsDir(), `${id}.json`)

// Emplacement actif (partie en cours). Les identifiants sont des chiffres : jamais de chemin venant du renderer.
let activeId: string | null = null
const validId = (id: string): boolean => /^[0-9]{1,16}$/.test(id)

// L'ancienne sauvegarde unique (save.json) devient l'emplacement 1.
async function migrateLegacy(): Promise<void> {
  const old = join(saveDir(), 'save.json')
  if (!existsSync(old)) return
  await mkdir(slotsDir(), { recursive: true })
  if (!existsSync(slotFile('1'))) await rename(old, slotFile('1'))
}

async function readSlot(id: string): Promise<SaveData | null> {
  try {
    const data = JSON.parse(await readFile(slotFile(id), 'utf-8')) as SaveData
    if (data.version === 1 && Array.isArray(data.party)) return migrateSave(data)
  } catch {
    // illisible ou absent
  }
  return null
}

async function slotIds(): Promise<string[]> {
  await migrateLegacy()
  try {
    return (await readdir(slotsDir())).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter(validId)
  } catch {
    return []
  }
}

// La partie en cours vit en mémoire : rien n'est écrit sur le disque sans une sauvegarde manuelle (disquette du HUD ou onglet Sauvegarde).
let mem: SaveData | null = null

// Random de la partie active (lu à chaque rencontre : pas de copie de la sauvegarde).
export function activeRandom(): RandomOptions | null {
  return mem?.random ?? null
}
setPlayGens(() => mem?.random?.gens ?? null)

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
  return { name: m.trainerName, playSeconds: Math.round((m.playSeconds ?? 0) + pending), money: m.money, badges, caught: m.dex.caught.length, seen: m.dex.seen.length, steps: m.steps ?? 0, wildBattles: m.wildBattles ?? 0, wildKos: m.wildKos ?? 0, gender: m.intro?.gender ?? 0, flags: [...flags] }
}

// Le jeu dit s'il est affiché (le temps de jeu ne compte que dans la partie, pas dans le menu).
export function setPlaying(on: boolean): void {
  flushPlayTime()
  playing = on
  playStart = Date.now()
}

async function ensureLoaded(trainerName = getProfile().trainerName): Promise<SaveData> {
  if (mem) {
    await setActiveRegion(mem.region) // les lectures de ROM suivent la région de la partie
    return initNewGame(mem)
  }
  if (!activeId) {
    // pas de choix fait : la sauvegarde la plus récente, sinon une nouvelle partie
    let best: { id: string; at: string } | null = null
    for (const id of await slotIds()) {
      const d = await readSlot(id)
      if (d && (!best || (d.savedAt ?? '') > best.at)) best = { id, at: d.savedAt ?? '' }
    }
    activeId = best?.id ?? String(Date.now())
  }
  mem = (await readSlot(activeId)) ?? newSave(trainerName)
  savedKey = saveKey(mem)
  await setActiveRegion(mem.region)
  return initNewGame(mem)
}

export async function loadSave(trainerName = getProfile().trainerName): Promise<SaveData> {
  const m = await ensureLoaded(trainerName)
  return structuredClone(m)
}

// Met à jour la partie EN MÉMOIRE seulement.
export async function writeSave(data: SaveData): Promise<void> {
  mem = structuredClone(data)
  dirty = true
}

// Sauvegarde manuelle : écrit la partie en cours dans son emplacement.
export async function commitSave(location: SaveLocation | null): Promise<SaveStatus> {
  const m = await ensureLoaded()
  if (location) m.location = location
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
  activeId = String(Date.now())
  mem = newSave(getProfile().trainerName, region)
  savedKey = null
  dirty = true
  pending = 0
  return saveStatus()
}

// Choisit l'emplacement à jouer.
export async function selectSlot(id: string): Promise<SaveStatus> {
  if (!validId(id)) return saveStatus()
  const d = await readSlot(id)
  if (!d) return saveStatus()
  activeId = id
  mem = d
  savedKey = saveKey(d)
  dirty = false
  pending = 0
  return saveStatus()
}

// Recopie les monstres (équipe + PC) d'une sauvegarde dans le PC général du lanceur.
async function syncVault(id: string, d: SaveData): Promise<void> {
  const mons = [...d.party, ...d.pc.boxes.flat().filter((m): m is StoredMon => m !== null)]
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
  if (mem && activeId === id) mem = structuredClone(data)
  await mkdir(slotsDir(), { recursive: true })
  await writeFile(slotFile(id), JSON.stringify(data, null, 2), 'utf-8')
  if (mem && activeId === id) {
    savedKey = saveKey(data)
    dirty = true // unsaved() compare
  }
}

export async function listSlots(names: GameNames | null): Promise<SlotSummary[]> {
  const out: SlotSummary[] = []
  for (const id of await slotIds()) {
    const d = await readSlot(id)
    if (!d) continue
    const party: SlotSummary['party'] = []
    for (const p of d.party) {
      const sp = gameDex.species.get(p.species)
      if (!sp.exists) continue
      party.push({ dex: sp.num, shiny: p.shiny, level: p.level, name: p.nickname ?? (names?.species[sp.num] || sp.name) })
    }
    const flags = d.story?.flags ?? []
    const badges = countBadges((f) => flags.includes(f), d.region)
    out.push({ id, trainerName: d.trainerName, savedAt: d.savedAt ?? null, playSeconds: d.playSeconds ?? 0, badges, dexCaught: d.dex.caught.length, party, introDone: d.intro !== undefined, random: d.random ?? null, region: d.region ?? 'kanto' })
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
    girl: m.intro?.gender === 1,
    trainerName: m.trainerName,
    dexCaught: m.dex.caught.length,
    slotId: activeId!,
    random: m.random ?? null,
    gameMode: m.gameMode,
    lockedRules: m.lockedRules,
    region: m.region ?? 'kanto'
  }
}

// Coop : rejoindre une sauvegarde multi impose les règles figées du groupe (mode, Mode K.O., Nuzlocke, Random),
// même si cette sauvegarde avait été commencée avec d'autres. Avant la fin du discours du Prof., setRun suffit.
export async function forceGroupRules(r: GameRules): Promise<boolean> {
  const mem = await ensureLoaded()
  if (mem.intro === undefined) return false
  const nz = nuzlockeOf(r)
  const locked = { permadeath: isPermadeath(r), koMode: r.permadeath, nuzlocke: nz }
  const now = JSON.stringify([mem.gameMode ?? 'classic', mem.lockedRules ?? null, mem.random ?? null])
  if (now === JSON.stringify([r.mode, locked, r.random ?? null])) return false
  mem.gameMode = r.mode
  mem.lockedRules = locked
  if (r.random) mem.random = r.random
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
  await forceGroupRules(r)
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

export async function finishIntro(gender: 0 | 1, rivalName: string, playerName?: string): Promise<SaveStatus> {
  const mem = await ensureLoaded()
  if (playerName !== undefined) mem.trainerName = cleanName(playerName) || 'Red'
  mem.intro = { gender, rivalName: rivalName.trim().slice(0, 10) || 'Blue' }
  lockRules(mem)
  mem.location = (await startLocation()) ?? START_LOCATION
  dirty = true
  return saveStatus()
}
