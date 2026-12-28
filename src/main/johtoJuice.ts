// Jus de Noigrumes, côté partie : Boîte Noigrume, pas, comptoir du Dôme et étoiles du jour des performances.
import type { SaveData, StoredMon } from '@shared/mon'
import { ATHLON_STATS, athlonStars } from '@shared/johtoAthlon'
import {
  addApricorn, drinkMods, juiceDays, juicePrice, juiceStep, juiceStrength, juiceType, SHAKER_FLAG, shakeLine, takeServing, tasteLines,
  type Juice, type JuiceSave, type JuiceView
} from '@shared/johtoJuice'
import { APRICORN_COUNT, APRICORN_FIRST_DS } from '@shared/johtoApricorns'
import { todayNumber } from '@shared/dailyFlags'
import { itemFromDs } from '@shared/sinnohItems'
import { sinnohFlag } from '@shared/sinnohFlags'
import { tr } from '@shared/lang/tr'
import { athlonPerfData } from './nds/hgss/hgssAthlonRom'
import { juiceBoxImage, juiceStarsImage, juiceTables, juiceText, type StandJuice } from './nds/hgss/hgssJuiceRom'
import { isHgss } from './nds/hgss/hgssRom'
import type { NdsRom } from './nds/ndsRom'
import { loadGameNames, speciesName } from './frNames'
import { gameDex } from './gameData'
import { natureIndex } from './pokeblockCase'
import { johtoBoards } from './johtoAthlonView'
import { platinumRom } from './sinnohData'
import { loadSave, writeSave } from './saveStore'

const apricornKey = (color: number): string => `item:${itemFromDs(APRICORN_FIRST_DS + color)}`
const stockOf = (save: SaveData): number[] => Array.from({ length: APRICORN_COUNT }, (_, i) => save.items[apricornKey(i)] ?? 0)

async function hgRom(): Promise<NdsRom | null> {
  const rom = await platinumRom()
  return rom && isHgss(rom) ? rom : null
}

/** Personnalité stable tirée de l'identifiant (les monstres n'en gardent pas). */
export function uidPid(uid: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < uid.length; i++) h = Math.imul(h ^ uid.charCodeAt(i), 0x01000193)
  return h >>> 0
}

/** Un bonus de jus se perd quand le monstre quitte l'équipe. */
function prune(save: SaveData): void {
  const mods = save.johtoJuice?.mods
  if (!mods) return
  for (const uid of Object.keys(mods)) if (!save.party.some((m) => m.uid === uid)) delete mods[uid]
}

/** Étoiles du jour (Force, Technique, Vitesse, Saut, Endurance), jus compris ; null si la ROM ne les donne pas. */
export function johtoAthlonStarsOf(rom: NdsRom, save: SaveData, mon: StoredMon, date = new Date()): number[] | null {
  const perf = athlonPerfData(rom)
  const bases = perf?.of(gameDex.species.get(mon.species).num) // formes en plus : fiche de la forme de base
  if (!perf || !bases) return null
  prune(save)
  return athlonStars(bases, perf.natureMods[natureIndex(mon.nature)], uidPid(mon.uid), date.getDate(), save.johtoJuice?.mods?.[mon.uid])
}

/** Un pas ; vrai s'il faut écrire la partie. */
export async function johtoJuiceStep(save: SaveData): Promise<boolean> {
  const j = save.johtoJuice
  if (!j || (!j.colors?.length && !j.servings)) return false
  const rom = await hgRom()
  if (!rom) return false
  juiceDays(j, todayNumber())
  return juiceStep(j, juiceTables(rom)?.table ?? null)
}

function drink(save: SaveData, slot: number, juice: Juice): boolean {
  const mon = save.party[slot]
  if (!mon || mon.egg !== undefined) return false
  const j = (save.johtoJuice ??= {})
  ;(j.mods ??= {})[mon.uid] = drinkMods(juice)
  prune(save)
  return true
}

/** Jus du comptoir servi aujourd'hui à l'étagère `stand` (0 à 2). */
export const standIndex = (stand: number, date = new Date()): number => (date.getDay() + 2 * stand) % 5

export async function johtoJuiceService(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (!op.startsWith('johtojuice')) return null
  const rom = await hgRom()
  const stand = rom ? juiceTables(rom)?.stand : undefined
  const juice = (i: number): StandJuice | undefined => stand?.[i]
  if (op === 'johtojuicestand') return standIndex(a[0])
  const served = juice(a[0])
  if (!served) return 0
  if (op === 'johtojuiceinfo') { // [jus, 0 type / 1 prix / 2 force / 3 onctuosité / 4 base]
    return [juiceType(served.flavors), juicePrice(served.base, served.flavors), juiceStrength(served.flavors), served.mellow, served.base][a[1]] ?? 0
  }
  if (op === 'johtojuicedrink' && drink(save, a[1], served)) { // [jus, place dans l'équipe]
    await writeSave(save)
    return 1
  }
  return 0
}

const PERF_NAMES = (): string[] => [tr('Force', 'Power'), tr('Habileté', 'Skill'), tr('Vitesse', 'Speed'), tr('Saut', 'Jump'), tr('Endurance', 'Stamina')]

/** La Boîte Noigrume : 'view', 'add' (couleur), 'taste', 'use' (place), 'stars' (place). */
export async function johtoJuiceBox(op: string, a: number): Promise<JuiceView | null> {
  if (op === 'data' || op === 'medals' || op === 'courses') { // écrans du Dôme : des pages seulement
    const pages = await johtoBoards(op, a)
    return { png: '', pages, names: [], stock: [], shaker: false, servings: 0, message: '', labels: { close: '', use: '', taste: '', cancel: '' } }
  }
  const rom = await hgRom()
  if (!rom) return null
  const save = await loadSave()
  const j: JuiceSave = (save.johtoJuice ??= {})
  juiceDays(j, todayNumber())
  const shaker = save.story.flags.includes(sinnohFlag(SHAKER_FLAG))
  const flavors = j.flavors ?? [0, 0, 0, 0, 0]
  let message = ''
  let card: string | null = null
  if (op === 'add' && shaker) {
    if ((save.items[apricornKey(a)] ?? 0) > 0 && addApricorn(j, a)) {
      save.items[apricornKey(a)]--
      message = juiceText(rom, 54)
    } else message = juiceText(rom, 53)
  }
  if (op === 'taste' && j.servings) message = tasteLines(flavors).map((n) => juiceText(rom, n)).join('\n')
  const mon = op === 'use' || op === 'stars' ? save.party[a] : undefined
  if (mon && mon.egg === undefined) {
    if (op === 'use' && j.servings && drink(save, a, { flavors, mellow: j.mellow ?? 0 })) {
      takeServing(j)
      message = juiceText(rom, 36)
    }
    const stars = johtoAthlonStarsOf(rom, save, mon)
    const names = await loadGameNames()
    if (stars) card = juiceStarsImage(rom, mon.nickname ?? speciesName(names, mon.species) ?? mon.species, PERF_NAMES().slice(0, ATHLON_STATS.length).map((label, i) => ({ label, stars: stars[i] })))
  }
  await writeSave(save)
  if (!message) message = j.colors?.length ? juiceText(rom, shakeLine(j)) : j.servings ? juiceText(rom, 32) : juiceText(rom, shaker ? 28 : 27)
  const stock = stockOf(save)
  return {
    png: card ?? juiceBoxImage(rom, stock, shaker, j.servings ? juiceType(j.flavors ?? []) : null, j.colors?.length ?? 0),
    names: Array.from({ length: APRICORN_COUNT }, (_, i) => juiceText(rom, 7 + i)),
    stock,
    shaker,
    servings: j.servings ?? 0,
    message,
    labels: { close: juiceText(rom, 1), use: juiceText(rom, 2), taste: juiceText(rom, 3), cancel: juiceText(rom, 4) }
  }
}
