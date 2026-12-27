// Moment du jour d'Unys selon la saison et l'heure (0 matin, 1 jour, 2 soir, 3 nuit, 4 nuit profonde). La table du
// jeu (4 saisons x 24 heures) est retrouvée dans le programme par sa forme : la même suite, saison après saison.
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'

const SEASONS = 4
const HOURS = 24
const NIGHT = 3

// une journée : au moins trois heures de nuit profonde, puis matin, jour, soir et nuit, dans cet ordre
function isDay(b: Buffer, o: number): boolean {
  let h = 0
  for (const [part, least] of [[4, 3], [0, 2], [1, 5], [2, 2], [3, 2]]) {
    let n = 0
    while (h < HOURS && b[o + h] === part) [h, n] = [h + 1, n + 1]
    if (n < least) return false
  }
  return h === HOURS
}

const cache = new WeakMap<NdsRom, number[][] | null>()
export function gen5DayParts(rom: NdsRom): number[][] | null {
  let got = cache.get(rom)
  if (got !== undefined) return got
  const code = readGen5Modules(rom).main.data
  const found: number[] = []
  for (let o = 0; o + SEASONS * HOURS <= code.length; o++)
    if (code[o] === 4 && [0, 1, 2, 3].every((s) => isDay(code, o + s * HOURS))) found.push(o)
  got = found.length === 1 ? [0, 1, 2, 3].map((s) => [...code.subarray(found[0] + s * HOURS, found[0] + (s + 1) * HOURS)]) : null
  cache.set(rom, got)
  return got
}

/** Moment du jour ; `null` si la table n'est pas retrouvée. */
export const gen5DayPart = (rom: NdsRom, season: number, hour: number): number | null => gen5DayParts(rom)?.[season]?.[hour] ?? null

export const gen5IsNight = (rom: NdsRom, season: number, hour: number): boolean => (gen5DayPart(rom, season, hour) ?? (hour >= 20 || hour < 4 ? NIGHT : 0)) >= NIGHT
