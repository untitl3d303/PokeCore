// Journal de Platine dans la partie : note ce que le jeu sait déjà (cartes, combats, boutique, PC, scripts) et rend les pages.
// Rien à HeartGold. Toutes les notes sont facultatives : une erreur ne bloque jamais le jeu.
import type { SaveData, StoredMon } from '@shared/mon'
import { itemFromDs } from '@shared/sinnohItems'
import { sinnohZone } from '@shared/sinnoh'
import { isUnderZone } from '../shared/sinnohUnder'
import { SINNOH_BADGE } from '@shared/sinnohFlags'
import { dsTimeOfDay } from '@shared/sinnohOps'
import { addEvent, isMartEvent, JEV, JOURNAL_ITEM_DS, journalDay, martEvent, SCRIPT_EVENTS, todayPage, type JournalPage } from '@shared/sinnohJournal'
import { journalImages } from './nds/gen4/gen4Journal'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { gameDex } from './gameData'
import { loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { isJohto, isSinnoh } from './sinnohPlay'

export const JOURNAL_ITEM = itemFromDs(JOURNAL_ITEM_DS)

// Numéros relevés dans la décompilation (supposés) : classes de dresseurs, maisons, ordre des arènes.
const GYM_CLASS: Record<number, number> = { 62: 0, 74: 1, 75: 2, 76: 3, 77: 4, 78: 5, 64: 6, 79: 7 }
const ELITE_CLASS = new Set([65, 66, 67, 68])
const CHAMPION_CLASS = 69
const RIVAL_CLASS = 63
const HOME_HOUSE = 414
const LAB = 422
const WILD_BEFORE_NOTE = 5
// arène (nom interne de la zone) -> rang du nom ; rang -> drapeau de badge
const GYM_ZONE: Record<string, number> = { C03: 0, C04: 1, C06: 2, C07: 3, C05: 4, C09: 5, C02: 6, C08: 7 }
const GYM_BADGE = [0, 1, 3, 2, 4, 6, 5, 7]

// visite de la carte en cours (perdu à la fermeture, comme la console au rechargement)
let here: number | undefined
let wild = 0
let bought = 0
let sold = 0

const active = (save: SaveData): boolean => isSinnoh() && !isJohto() && (!!save.sinnohJournal || (save.items[`item:${JOURNAL_ITEM}`] ?? 0) > 0)

/** La page du jour, créée au besoin ; null si la partie n'a pas de Journal. */
function pageOf(save: SaveData, zone = here): JournalPage | null {
  if (!active(save)) return null
  const loc = isUnderZone(zone ?? -1) || !save.location || !isUnderZone(sinnohZone(save.location.group, save.location.index)) ? save.location : (save.sinnohUnder?.back ?? save.location)
  const at = zone ?? (loc ? sinnohZone(loc.group, loc.index) : 0) // sous terre : le lieu d'où l'on est descendu
  const r = todayPage(save.sinnohJournal ?? [], journalDay(new Date()), at)
  save.sinnohJournal = r.pages
  return r.page
}

async function change(edit: (page: JournalPage, save: SaveData) => void): Promise<void> {
  try {
    const save = await loadSave()
    const page = pageOf(save)
    if (!page) return
    edit(page, save)
    await writeSave(save)
  } catch (e) {
    console.error('Journal :', e)
  }
}

/** Demande d'un script (ou de la carte pour Vol) : [] = le Journal vient d'être donné, sinon [évènement, précision]. */
export async function journalStory(a: number[]): Promise<number> {
  if (!isSinnoh() || isJohto()) return 0
  const [type, param = 0] = a
  if (!type) {
    const save = await loadSave()
    save.sinnohJournal ??= []
    pageOf(save)
    await writeSave(save)
    return 1
  }
  if (!SCRIPT_EVENTS.has(type)) return 0
  // Vol : la carte donne (groupe, numéro) au lieu d'une zone
  const move = type >= JEV.cut && type <= JEV.softboiled
  const where = type === JEV.flew && a.length > 2 ? sinnohZone(a[1], a[2]) : move ? param || (here ?? 0) : param
  await change((page) => addEvent(page, type, where))
  return 1
}

/** Arrivée sur une carte : à appeler avant de la marquer visitée. */
export async function journalVisit(group: number, index: number): Promise<void> {
  if (!isSinnoh() || isJohto()) return
  const zone = sinnohZone(group, index)
  const prev = here
  if (prev === zone || isUnderZone(zone)) return // le Souterrain n’est pas un lieu du Journal
  here = zone
  wild = bought = sold = 0
  try {
    const save = await loadSave()
    if (!active(save)) return
    const rom = await platinumRom()
    if (!rom) return
    const zones = readZoneHeaders(rom)
    const to = zones[zone]
    const page = pageOf(save, prev ?? zone)
    if (!page || !to) return
    const type = (z: number): number => (zones[z]?.flags ?? 0) & 0x7f // 1 ville, 2 dehors, 3 grotte, 4 intérieur, 5 Centre
    const outdoors = type(zone) === 1 || type(zone) === 2
    // première venue dans une ville
    if (type(zone) === 1 && save.visitedZones && !save.visitedZones.includes(to.place)) addEvent(page, JEV.arrived, zone)
    if (prev !== undefined && zones[prev]) {
      if (type(prev) === 3) {
        if (outdoors) addEvent(page, JEV.leftCave, prev)
      } else if (type(prev) === 4 || type(prev) === 5) {
        if (outdoors) {
          if (prev === HOME_HOUSE) addEvent(page, JEV.rested)
          else if (prev === LAB) addEvent(page, JEV.lab)
          else if (zones[prev].place !== to.place) addEvent(page, JEV.leftBuilding, prev) // bâtiment qui a son propre nom
        }
      } else if (type(prev) === 1 || type(prev) === 2) {
        const city = /^(C0\d)GYM0101$/.exec(to.name)?.[1]
        const gym = city ? GYM_ZONE[city] : undefined
        if (gym !== undefined && !save.story.flags.includes(SINNOH_BADGE + GYM_BADGE[gym])) addEvent(page, JEV.gymTooTough, gym)
      }
    }
    await writeSave(save)
  } catch (e) {
    console.error('Journal :', e)
  }
}

export interface JournalFight {
  foe?: StoredMon // sauvage
  trainer?: { cls: number; name: string }
}

/** Fin d'un combat gagné ou d'une capture, dans la partie déjà chargée (l'appelant l'écrit). */
export function journalFight(save: SaveData, result: string, fight: JournalFight, captured?: StoredMon): void {
  try {
    const page = pageOf(save)
    if (!page) return
    const t = fight.trainer
    if (t) {
      if (result !== 'win') return
      const gym = GYM_CLASS[t.cls]
      if (gym !== undefined) addEvent(page, JEV.gym, gym, t.name)
      else if (ELITE_CLASS.has(t.cls)) addEvent(page, JEV.elite, 0, t.name)
      else if (t.cls === CHAMPION_CLASS) addEvent(page, JEV.champion, 0, t.name)
      else page.trainer = { zone: here ?? page.from, name: t.name, rival: t.cls === RIVAL_CLASS }
      return
    }
    const mon = captured ?? fight.foe
    // un sauvage mis K.O. n'est noté qu'à partir du cinquième sur la même carte
    if (!mon || (!captured && (result !== 'win' || ++wild < WILD_BEFORE_NOTE))) return
    const tens = Math.floor((Math.floor((save.playSeconds ?? 0) / 60) % 60) / 10)
    const variant = captured ? (tens % 2 === 0 ? 0 : tens < 5 ? 1 : 2) : tens % 2 === 1 ? 0 : tens === 2 || tens === 4 ? 1 : 2
    page.mon = { species: gameDex.species.get(mon.species).num, gender: mon.gender, time: dsTimeOfDay(new Date().getHours()), caught: !!captured, variant }
  } catch (e) {
    console.error('Journal :', e)
  }
}

export const journalPc = (): Promise<void> => change((page) => addEvent(page, JEV.pc))

/** Un achat ou une vente : la ligne de cette visite est remplacée par son résumé. */
export function journalShop(kind: 'buy' | 'sell'): Promise<void> {
  if (kind === 'buy') bought++
  else sold++
  return change((page) => {
    const type = martEvent(bought, sold)
    if (type === null) return
    const last = page.events[page.events.length - 1]
    if (bought + sold > 1 && last && isMartEvent(last[0])) page.events.pop()
    addEvent(page, type)
  })
}

/** Les pages à montrer (la plus récente d'abord) ; vide si rien ou ROM illisible. */
export async function journalView(save: SaveData): Promise<string[]> {
  try {
    const rom = await platinumRom()
    if (!rom || !pageOf(save)) return []
    return journalImages(rom, save.sinnohJournal ?? [], save.intro?.gender === 1)
  } catch (e) {
    console.error('Journal illisible :', e)
    return []
  }
}
