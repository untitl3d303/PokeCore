// Tour des Dresseurs (Rouge Feu / Vert Feuille), côté processus principal : données (trainer-tower.json, lues dans la ROM si le cache
// n'en a pas), état dans la sauvegarde (save.trainerTower), special CallTrainerTowerFunc, équipes adverses au niveau de la vôtre,
// chronomètre, records, lot, mises en page des étages. C'est la vraie équipe qui combat : ni expérience ni argent (comme le jeu).
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import type { SpecialResult } from '@shared/daycare'
import { speechText } from '@shared/battleTent'
import type { LayoutCell } from '@shared/maps'
import type { StoredMon } from '@shared/mon'
import { pad2, hillClock, hillClockText } from '@shared/trainerHill'
import {
  TF, TOWER_DOUBLE, TOWER_FLOORS, TOWER_KNOCKOUT, TOWER_MAX_TIME, TOWER_NO_TYPE, TOWER_SINGLE, TOWER_STACK_MAX, TOWER_TEXT, TOWER_TYPES,
  inTower, newTowerState, towerElapsed, towerFloorOf, towerTrainerId, towerTrainerOf, type TowerData, type TowerFloor, type TowerState
} from '@shared/trainerTower'
import { cacheDirFor } from './mapCache'
import { activeRom, activeRomPath } from './romStore'
import { createReader, renderMap } from './gbaMaps'
import { layoutCells } from './gbaLayouts'
import { extractTrainerTower } from './gbaTrainerTower'
import { encodePngRgba } from './png'
import { loadGameNames } from './frNames'
import { loadSave, writeSave } from './saveStore'
import { itemKey } from './storyOps'
import { highestLevel, toMon } from './trainerHill'

export type Here = { group: number; index: number } | null
const BOOT = 1 + Math.floor(Math.random() * 0x7fffffff)
const VAR_GFX = 0x4010

const cache = new Map<string, TowerData | null>()
export async function loadTower(): Promise<TowerData | null> {
  const rom = await activeRom()
  if (!rom) return null
  const hit = cache.get(rom.sha1)
  if (hit !== undefined) return hit
  const file = join(cacheDirFor(rom.sha1), 'trainer-tower.json')
  let data: TowerData | null = null
  try {
    const read = JSON.parse(await readFile(file, 'utf-8')) as TowerData
    if (read.maps && read.floors?.length === TOWER_TYPES) data = read
  } catch {
    // pas encore dans le cache : lu dans la ROM une fois
  }
  if (!data) {
    try {
      const path = await activeRomPath()
      data = path ? extractTrainerTower(createReader(await readFile(path))) : null
      if (data) await writeFile(file, JSON.stringify(data)).catch(() => undefined)
    } catch {
      data = null
    }
  }
  cache.set(rom.sha1, data)
  return data
}

const stateOf = (save: { trainerTower?: TowerState }): TowerState => ({ ...newTowerState(), ...save.trainerTower })

// Compte le temps écoulé : appelé à chaque passage, une fermeture du programme ne perd que les dernières secondes.
function bank(s: TowerState, now: number, running: boolean): void {
  s.timer = towerElapsed(s, BOOT, now)
  s.since = running ? now : null
  s.boot = BOOT
}
const running = (s: TowerState): boolean => s.since !== null && s.boot === BOOT

const floorOfState = (d: TowerData, s: TowerState, floor: number): TowerFloor => d.floors[s.type]?.[floor] ?? d.floors[0][0]

// Images des dresseurs d'un étage (variables 0x4010 à 0x4013), comme le jeu les choisit selon le défi.
export function floorGfx(d: TowerData, f: TowerFloor): Record<number, number> {
  const single = (cls: number): number => d.singles.find((t) => t.cls === cls)?.gfx ?? d.singles[0]?.gfx ?? 0
  if (f.type === TOWER_DOUBLE) {
    const t = d.doubles.find((x) => x.cls === f.trainers[0].cls) ?? d.doubles[0]
    return { [VAR_GFX]: t.gfx[0], [VAR_GFX + 3]: t.gfx[1] }
  }
  if (f.type === TOWER_KNOCKOUT) return { [VAR_GFX + 2]: single(f.trainers[0].cls), [VAR_GFX]: single(f.trainers[1].cls), [VAR_GFX + 1]: single(f.trainers[2].cls) }
  return { [VAR_GFX + 1]: single(f.trainers[0].cls) }
}

async function speech(words: TowerFloor['trainers'][number]['before'] | undefined): Promise<string> {
  const names = await loadGameNames()
  return words ? speechText(words, (n) => names?.moves[n] ?? '', (n) => names?.species[n] ?? '') : ''
}

const usable = (m: StoredMon): boolean => m.egg === undefined && (m.currentHp ?? 1) > 0

export interface TowerCall {
  func: number
  arg: number // VAR_0x8005
  trainer: number // VAR_0x8006 (texte) ou VAR_TEMP_1 (musique)
  here: Here
}

export async function towerSpecial(c: TowerCall): Promise<SpecialResult> {
  const out: SpecialResult = { result: 0, vars: {} }
  const d = await loadTower()
  if (!d) return out
  const save = await loadSave()
  const s = stateOf(save)
  const now = Date.now()
  const floor = towerFloorOf(d.maps, c.here)
  const won = s.active && s.floorsCleared >= TOWER_FLOORS
  bank(s, now, running(s))
  switch (c.func) {
    case TF.INIT_FLOOR: {
      if (!s.active || floor < 0) {
        out.result = TOWER_NO_TYPE
        break
      }
      const f = floorOfState(d, s, floor)
      out.result = f.type
      out.vars = floorGfx(d, f)
      break
    }
    case TF.SPEECH: {
      const t = floor < 0 ? undefined : floorOfState(d, s, floor).trainers[c.trainer]
      const words = !t ? undefined : c.arg === TOWER_TEXT.INTRO ? t.before : c.arg === TOWER_TEXT.PLAYER_LOST ? t.win : c.arg === TOWER_TEXT.PLAYER_WON ? t.lose : t.after
      out.str = { 3: await speech(words) }
      break
    }
    case TF.TYPE:
      out.result = floor < 0 ? TOWER_NO_TYPE : floorOfState(d, s, floor).type
      break
    case TF.CLEARED:
      if (s.active && floor === s.floorsCleared) s.floorsCleared++
      break
    case TF.IS_CLEARED:
      out.result = floor >= 0 && floor === s.floorsCleared ? 0 : 1
      break
    case TF.START:
      Object.assign(s, { type: c.arg >= 0 && c.arg < TOWER_TYPES ? c.arg : 0, active: true, floorsCleared: 0, timer: 0, since: now, boot: BOOT, spokeToOwner: false, checkedFinalTime: false, hasLost: false })
      break
    case TF.OWNER_STATE:
      bank(s, now, false) // le temps est figé
      if (!won) out.result = 2 // arrivé sans avoir tout battu (téléportation) : rien à recevoir
      else {
        out.result = (s.spokeToOwner ? 1 : 0) + (s.prized[s.type] && s.checkedFinalTime ? 1 : 0)
        s.spokeToOwner = true
      }
      break
    case TF.PRIZE: {
      const item = d.prizes[d.floors[s.type]?.[0]?.prize ?? 0]
      if (!won || s.prized[s.type] || !item) out.result = 2
      else if ((save.items[itemKey(item)] ?? 0) >= TOWER_STACK_MAX) out.result = 1 // il reste à prendre
      else {
        save.items[itemKey(item)] = (save.items[itemKey(item)] ?? 0) + 1
        s.prized = s.prized.map((p, i) => p || i === s.type)
        out.str = { 1: (await loadGameNames())?.items?.[item] ?? '' }
      }
      break
    }
    case TF.FINAL_TIME:
      if (!won || s.checkedFinalTime) out.result = 2
      else {
        if (s.best[s.type] > s.timer) s.best = s.best.map((b, i) => (i === s.type ? s.timer : b))
        else out.result = 1
        s.checkedFinalTime = true
      }
      break
    case TF.RESUME:
      if (s.active && !s.spokeToOwner && s.timer < TOWER_MAX_TIME && !running(s)) Object.assign(s, { since: now, boot: BOOT })
      break
    case TF.LOST:
      bank(s, now, false)
      Object.assign(s, { hasLost: true, active: false })
      break
    case TF.STATUS:
      out.result = s.hasLost ? 0 : 2 // 0 perdu, 2 normal
      s.hasLost = false
      break
    case TF.TIME: {
      const t = hillClock(s.timer)
      out.str = { 0: String(t.min).padStart(2, ' '), 1: String(t.sec).padStart(2, ' '), 2: pad2(t.frac) }
      break
    }
    case TF.DOUBLES: {
      const fit = save.party.filter(usable).length
      out.result = fit >= 2 ? 0 : save.party.filter((m) => m.egg === undefined).length < 2 ? 1 : 2
      break
    }
    case TF.MUSIC: {
      const t = floor < 0 ? undefined : floorOfState(d, s, floor).trainers[c.trainer]
      const cls = t ? d.trainerClass[t.cls] : 0
      out.result = d.songs[d.encounter.find((e) => e.cls === cls)?.music ?? 0] ?? d.songs[0]
      break
    }
    case TF.BEATEN:
      out.result = s.spokeToOwner ? 1 : 0
      break
    // nombre d'étages (tous utilisés), sortie forcée (jamais), panneau : 0
  }
  save.trainerTower = s
  await writeSave(save)
  return out
}

// Combat à lancer : pseudo-numéro du dresseur et phrase dite quand il perd.
export async function towerBattle(here: Here, trainer: number): Promise<{ id: number; defeat: string } | null> {
  const d = await loadTower()
  const save = await loadSave()
  const s = stateOf(save)
  const floor = d ? towerFloorOf(d.maps, here) : -1
  if (!d || floor < 0 || !s.active) return null
  const f = floorOfState(d, s, floor)
  const i = f.type === TOWER_KNOCKOUT ? Math.max(0, Math.min(2, trainer)) : 0
  const lose = f.type === TOWER_DOUBLE ? [await speech(f.trainers[0].lose), await speech(f.trainers[1].lose)].join('\n') : await speech(f.trainers[i].lose)
  return { id: towerTrainerId(floor, i), defeat: lose }
}

export interface TowerFoe {
  name: string
  cls: number // classe de dresseur
  pic: number
  double: boolean
  foes: StoredMon[]
}

export async function towerFoe(id: number): Promise<TowerFoe | null> {
  const h = towerTrainerOf(id)
  const d = h ? await loadTower() : null
  if (!h || !d) return null
  const save = await loadSave()
  const s = stateOf(save)
  const f = floorOfState(d, s, h.floor)
  const level = highestLevel(save.party)
  const row = Math.min(s.floorsCleared, TOWER_FLOORS - 1) // fiches jouées : selon le nombre d'étages passés
  const picks: [number, number][] =
    f.type === TOWER_SINGLE ? d.idx.single[row].map((k) => [h.i, k]) : f.type === TOWER_DOUBLE ? d.idx.double[row].map((k, t) => [t, k]) : [[h.i, d.idx.knockout[row][h.i]]]
  const foes = picks
    .map(([t, k], n) => {
      const hm = f.trainers[t]?.mons[k]
      return hm ? toMon(hm, level, `tower-${h.floor}-${h.i}-${n}`) : null
    })
    .filter((m): m is StoredMon => m !== null)
  const t = f.trainers[h.i]
  if (!t || foes.length === 0) return null
  return { name: t.name, cls: d.trainerClass[t.cls] ?? 0, pic: d.trainerPic[t.cls] ?? 0, double: f.type === TOWER_DOUBLE, foes }
}

// Arrivée sur une carte : défi quitté sans passer par la sortie (téléportation, menu développeur) = abandonné, sans rien perdre.
export async function towerEnter(here: Here): Promise<LayoutCell[] | null> {
  const d = await loadTower()
  if (!d || !here) return null
  const save = await loadSave()
  if (save.trainerTower && (save.trainerTower.active || save.trainerTower.since !== null) && !inTower(d.maps, here)) {
    const s = stateOf(save)
    bank(s, Date.now(), false)
    s.active = false
    save.trainerTower = s
    await writeSave(save)
    return null
  }
  return (await towerFloorArt(here.group, here.index))?.cells ?? null
}

interface FloorArt { cells: LayoutCell[]; meta: { ids: number[]; coll: number[]; beh: number[]; pngBase64: string }; gfx: number[] }
const art = new Map<string, Omit<FloorArt, 'gfx'> | null>()

// Étage affiché : images des dresseurs, et pour un défi Double ou K.O. les cases de l'autre mise en page (blocs dessinés à la volée).
export async function towerFloorArt(group: number, index: number): Promise<FloorArt | { gfx: number[]; cells: null; meta: null } | null> {
  const d = await loadTower()
  const floor = d ? towerFloorOf(d.maps, { group, index }) : -1
  if (!d || floor < 0) return null
  const s = stateOf(await loadSave())
  if (!s.active) return null
  const f = floorOfState(d, s, floor)
  const gfx = Object.values(floorGfx(d, f))
  const rom = await activeRom()
  if (f.type === TOWER_SINGLE || !rom) return { gfx, cells: null, meta: null }
  const key = `${rom.sha1}:${floor}:${f.type}`
  if (!art.has(key)) {
    let made: Omit<FloorArt, 'gfx'> | null = null
    const path = await activeRomPath()
    if (path) {
      const r = createReader(await readFile(path))
      const cells = layoutCells(r, d.headers[floor], d.layouts[floor][f.type])
      const m = cells ? renderMap(r, d.headers[floor], [...new Set(cells.map((c) => c.id))].sort((a, b) => a - b))?.meta : null
      if (cells && m) made = { cells, meta: { ids: m.ids, coll: m.coll, beh: m.beh, pngBase64: encodePngRgba(m.width, m.height, m.pixels).toString('base64') } }
    }
    art.set(key, made)
  }
  const a = art.get(key)
  return a ? { gfx, ...a } : { gfx, cells: null, meta: null }
}

// Écran du chronomètre aux murs (texte de la ROM), temps en cours.
export async function towerPanel(): Promise<string> {
  const d = await loadTower()
  const t = hillClock(towerElapsed(stateOf(await loadSave()), BOOT, Date.now()))
  const v = [String(t.min).padStart(2, ' '), String(t.sec).padStart(2, ' '), pad2(t.frac)]
  return (d?.timeText ?? '').replace(/\{STR([1-3])\}/g, (_m, n: string) => v[Number(n) - 1])
}

// Records : un temps par défi (TOWER_MAX_TIME = jamais fini), déjà mis en forme.
export async function towerRecords(): Promise<string[]> {
  return stateOf(await loadSave()).best.map((f) => (f >= TOWER_MAX_TIME ? '--:--.--' : hillClockText(f)))
}
