// Butte d'entraînement d'Émeraude, côté processus principal : données (trainer-hill.json, lues dans la ROM si le cache n'en a pas),
// état du défi dans la sauvegarde (save.hill), specials CallTrainerHillFunction / ShowTrainerHillRecords, équipes adverses,
// chronomètre. C'est la vraie équipe du joueur qui combat : PV et PP changent, mais ni expérience ni argent (comme le jeu).
import { readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import type { SpecialResult } from '@shared/daycare'
import type { StoredMon } from '@shared/mon'
import { speechText } from '@shared/battleTent'
import {
  HF, HILL_FLOORS, HILL_MAX_TIME, HILL_MON_SLOTS, HILL_PER_FLOOR, floorOfMap, hillClock, hillElapsed, hillFlagBit, hillPrize, hillTrainerOf, newHillState, type HillData, type HillMon, type HillState
} from '@shared/trainerHill'
import { computeStats } from './dex'
import { cacheDirFor } from './mapCache'
import { activeRom, activeRomPath } from './romStore'
import { createReader } from './gbaMaps'
import { extractTrainerHill } from './gbaTrainerHill'
import { loadGameNames } from './frNames'
import { loadSave, writeSave } from './saveStore'
import { itemKey } from './storyOps'
import { loadTentData, rentalMon } from './battleTent'

let cache: { sha1: string; data: HillData } | null = null

export async function loadHill(): Promise<HillData | null> {
  const rom = await activeRom()
  if (!rom) return null
  if (cache?.sha1 === rom.sha1) return cache.data
  const file = join(cacheDirFor(rom.sha1), 'trainer-hill.json')
  try {
    const data = JSON.parse(await readFile(file, 'utf-8')) as HillData
    if (!data.maps || !data.modes?.length) throw new Error('fichier incomplet')
    cache = { sha1: rom.sha1, data }
    return data
  } catch {
    // pas encore dans le cache : lu dans la ROM une fois
  }
  try {
    const path = await activeRomPath()
    const data = path ? extractTrainerHill(createReader(await readFile(path))) : null
    if (!data) return null
    await writeFile(file, JSON.stringify(data)).catch(() => undefined)
    cache = { sha1: rom.sha1, data }
    return data
  } catch {
    return null
  }
}

// Copie vivante de l'état (le chronomètre de l'écran la lit souvent : jamais de lecture de la sauvegarde pour lui).
let live: HillState | null = null

export async function hillState(): Promise<HillState> {
  const s = { ...newHillState(), ...(await loadSave()).hill }
  if (!live) {
    s.since = null // le programme vient de démarrer : le chronomètre reprend à la reprise de la carte
    live = s
  }
  return s
}
// Le chronomètre affiché suit la sauvegarde en cours ; au premier appel après un démarrage, il attend la reprise du script.
export function setHillLive(s: HillState | undefined): void {
  live = s ? { ...s, since: live ? s.since : null } : newHillState()
}
export async function storeHill(s: HillState): Promise<void> {
  const save = await loadSave()
  save.hill = s
  live = s
  await writeSave(save)
}

const stop = (s: HillState, now: number): void => {
  s.timer = hillElapsed(s, now)
  s.since = null
}

// Chronomètre de l'écran : images de 1/60 s et état courant.
export function hillTime(): { frames: number; running: boolean; active: boolean } {
  return live ? { frames: hillElapsed(live, Date.now()), running: live.since !== null, active: live.active } : { frames: 0, running: false, active: false }
}

export const pad = (n: number, c = ' '): string => String(n).padStart(2, c)

export async function hillSpecial(v: [number, number, number], here: { group: number; index: number } | null, lastTalked: number): Promise<SpecialResult | null> {
  const d = await loadHill()
  if (!d) return { result: 0, vars: {} }
  const s = await hillState()
  const now = Date.now()
  const out: SpecialResult = { result: 0, vars: {} }
  const mode = d.modes[s.mode] ?? d.modes[0]
  const sub = v[0]
  switch (sub) {
    case HF.START:
      Object.assign(s, { active: true, timer: 0, since: now, spokeToOwner: false, checkedFinalTime: false, receivedPrize: false, flags: 0, hasLost: false })
      break
    case HF.OWNER_STATE:
      stop(s, now) // ClearTrainerHillVBlankCounter : le temps est figé
      out.result = (s.spokeToOwner ? 1 : 0) + (s.receivedPrize && s.checkedFinalTime ? 1 : 0)
      s.spokeToOwner = true
      break
    case HF.PRIZE: {
      if (mode.numFloors !== HILL_FLOORS || s.receivedPrize) out.result = 2
      else {
        const item = hillPrize(mode, s.mode, d.prizes, s.timer, true)
        const save = await loadSave()
        save.items[itemKey(item)] = (save.items[itemKey(item)] ?? 0) + 1 // le sac du jeu n'est jamais plein chez nous
        save.hill = s
        await writeSave(save)
        out.str = { 1: (await loadGameNames())?.items?.[item] ?? '' }
        s.receivedPrize = true
        out.result = 0
      }
      break
    }
    case HF.FINAL_TIME:
      if (s.checkedFinalTime) out.result = 2
      else if (s.best[s.mode] > s.timer) {
        s.best[s.mode] = s.timer
        out.result = 0
      } else out.result = 1
      s.checkedFinalTime = true
      break
    case HF.RESUME:
      if (s.active && !s.spokeToOwner) {
        if (s.timer >= HILL_MAX_TIME) s.timer = HILL_MAX_TIME
        else if (s.since === null) s.since = now
      }
      break
    case HF.LOST:
      s.hasLost = true
      break
    case HF.STATUS:
      out.result = s.hasLost ? 0 : 2 // 0 perdu, 2 normal
      s.hasLost = false
      break
    case HF.TIME: {
      const c = hillClock(hillElapsed(s, now))
      out.str = { 0: pad(c.min), 1: pad(c.sec), 2: pad(c.frac, '0') }
      break
    }
    case HF.ALL_FLOORS:
      out.result = mode.numFloors === HILL_FLOORS ? 1 : 0
      if (mode.numFloors !== HILL_FLOORS) out.str = { 0: String(mode.numFloors) }
      break
    case HF.EREADER:
      break
    case HF.IN_CHALLENGE:
      out.result = s.active && !s.spokeToOwner ? 1 : 0
      break
    case HF.POST_TEXT: {
      const t = d.modes[s.mode]?.floors[here ? floorOfMap(d.maps, here.group, here.index) : -1]?.trainers[Math.max(0, lastTalked - 1)]
      const names = await loadGameNames()
      out.str = { 3: t ? speechText(t.after, (n) => names?.moves[n] ?? '', (n) => names?.species[n] ?? '') : '' }
      break
    }
    case HF.ALL_FLAGS:
      s.flags = 0xff
      break
    case HF.GET_SAVED:
      out.result = s.saved ? 1 : 0
      break
    case HF.SET_SAVED:
      s.saved = true
      break
    case HF.CLEAR_SAVED:
      s.saved = false
      break
    case HF.WON:
      out.result = s.hasLost ? 0 : 1
      break
    case HF.SET_MODE:
      s.mode = Math.max(0, Math.min(d.modes.length - 1, v[1]))
      break
  }
  await storeHill(s)
  return out
}

// Tableau des records : un temps par mode (HILL_MAX_TIME = jamais fini).
export async function hillRecords(): Promise<number[]> {
  return (await hillState()).best
}

// --- combat ---
const GENDER_BYTE = 128 // limite de l'octet de personnalité pour une femelle (rapport 1/1)

export function toMon(hm: HillMon, level: number, uid: string): StoredMon | null {
  const m = rentalMon({ mons: [{ species: hm.species, moves: hm.moves, item: hm.item, evSpread: 0, nature: hm.personality % 25 }] }, { id: 0, ability: hm.ability === 1 ? 1 : 0, female: (hm.personality & 0xff) < GENDER_BYTE }, uid, level)
  if (!m) return null
  const [hp, atk, def, spe, spa, spd] = hm.ivs
  const [ehp, eatk, edef, espe, espa, espd] = hm.evs
  const mon: StoredMon = { ...m, ivs: { hp, atk, def, spa, spd, spe }, evs: { hp: ehp, atk: eatk, def: edef, spa: espa, spd: espd, spe: espe }, friendship: hm.moves.includes(218) ? 0 : hm.friendship }
  mon.currentHp = computeStats(mon)?.hp ?? 1
  return mon
}

export interface HillFoe {
  name: string
  cls: number // classe de dresseur (noms de battle-text.json)
  pic: number
  foes: StoredMon[]
}

// Niveau des adversaires : le plus haut niveau de l'équipe du joueur (GetHighestLevelInPlayerParty).
export const highestLevel = (party: StoredMon[]): number => Math.max(1, ...party.filter((m) => m.egg === undefined).map((m) => m.level))

export async function hillFoe(floor: number, i: number): Promise<HillFoe | null> {
  const d = await loadHill()
  const t = await loadTentData()
  const s = await hillState()
  const tr = d?.modes[s.mode]?.floors[floor]?.trainers[i]
  if (!d || !tr || !t) return null
  const level = highestLevel((await loadSave()).party)
  const foes = HILL_MON_SLOTS[i].map((k, n) => toMon(tr.mons[k], level, `hill-${floor}-${i}-${n}`)).filter((m): m is StoredMon => m !== null)
  return foes.length > 0 ? { name: tr.name, cls: t.trainerClass[tr.cls] ?? 0, pic: t.trainerPic[tr.cls] ?? 0, foes } : null
}

// Image et classe du dresseur d'un pseudo-numéro (image de combat, musique).
export async function hillOpponent(id: number): Promise<{ pic: number; cls: number } | null> {
  const h = hillTrainerOf(id)
  const f = h ? await hillFoe(h.floor, h.i) : null
  return f ? { pic: f.pic, cls: f.cls } : null
}

// Textes d'un dresseur de l'étage (avant, battu, après).
export async function hillTalk(floor: number, localId: number): Promise<{ before: string; lose: string; after: string; beaten: boolean } | null> {
  const d = await loadHill()
  const s = await hillState()
  const tr = d?.modes[s.mode]?.floors[floor]?.trainers[localId - 1]
  if (!d || !tr) return null
  const names = await loadGameNames()
  const say = (w: Parameters<typeof speechText>[0]): string => speechText(w, (n) => names?.moves[n] ?? '', (n) => names?.species[n] ?? '')
  return { before: say(tr.before), lose: say(tr.lose), after: say(tr.after), beaten: (s.flags & hillFlagBit(floor, localId - 1)) !== 0 }
}

// Fin d'un combat : gagné = ces dresseurs sont battus ; perdu = défi perdu, tous les dresseurs comptés battus, retour à l'accueil.
export async function hillEnd(floor: number, locals: number[], won: boolean): Promise<void> {
  const s = await hillState()
  if (won) for (const l of locals) s.flags |= hillFlagBit(floor, l - 1)
  else {
    s.flags = 0xff
    s.hasLost = true
    s.active = false
    stop(s, Date.now())
  }
  await storeHill(s)
}

// Dresseur déjà battu ? (sert à ne pas redéfier)
export async function hillBeaten(floor: number, localId: number): Promise<boolean> {
  return ((await hillState()).flags & hillFlagBit(floor, localId - 1)) !== 0
}

export const HILL_TRAINERS = HILL_FLOORS * HILL_PER_FLOOR
