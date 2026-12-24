// Épreuve visuelle d'un concours de Platine côté jeu : accessoires possédés, vérification de l'habillage et
// notes. Rien n'est écrit dans la partie et les accessoires ne sont pas consommés.
import { conditionScore, dressScore, dressStars, lookStars, visualScore } from '@shared/sinnohContest'
import type { ShowMon } from '@shared/sinnohContestShow'
import { DRESS_LIMITS, DRESS_SECONDS, dressAllowed, MON_X, MON_Y, romOutfit, type Piece, type VisualEnd, type VisualOpen } from '@shared/sinnohContestVisualShow'
import { ACCESSORY_COUNT, accessoryCount } from '@shared/sinnohFashion'
import type { SaveData } from '@shared/mon'
import { creatureYOffset } from './nds/gen4/gen4Creatures'
import { readGen4Contest, type Gen4Contest } from './nds/gen4/gen4ContestData'
import { contestTexts, fillPages } from './nds/gen4/gen4ContestTexts'
import { accessoryImage, visualArt } from './nds/gen4/gen4ContestVisualGfx'
import { TEXT_ARCHIVE } from './nds/gen4/gen4Names'
import { readGen4Text } from './nds/gen4/gen4Text'
import type { NdsRom } from './nds/ndsRom'
import type { Show } from './sinnohContestShow'

interface VisualTexts { dress: string[]; stage: string[] }

/** Banques reconnues à leur forme : l'habillage (49 phrases) et le passage devant les juges (18). */
export function visualTexts(rom: NdsRom): VisualTexts {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const dress = banks.find((t) => t.length === 49 && /: $/.test(t[6] ?? ''))
  const stage = banks.find((t) => t.length === 18 && [1, 2, 3, 4].every((i) => t[i].includes('{103:0') && t[i].includes('{100:1')))
  return { dress: dress ?? [], stage: stage ?? [] }
}

const yOffsets = (rom: NdsRom, show: Show): number[] => show.entrants.map((e) => creatureYOffset(rom, e.dex) ?? 0)

const outfitOf = (d: Gen4Contest, show: Show, who: number): number => show.entrants[who].outfits[show.theme] ?? -1

export async function visualOpen(rom: NdsRom, save: SaveData, show: Show, mons: ShowMon[]): Promise<VisualOpen> {
  const d = readGen4Contest(rom)
  const texts = visualTexts(rom)
  const box = save.sinnohFashion
  const owned = Array.from({ length: ACCESSORY_COUNT }, (_, id) => ({ id, count: accessoryCount(box, id), name: d.names.accessories[id] ?? '' })).filter((a) => a.count > 0)
  const worn = show.entrants.flatMap((_, i) => d.outfits[outfitOf(d, show, i)]?.items.map((p) => p.id) ?? [])
  const limit = DRESS_LIMITS[show.rank]
  // phrases : 29 à 40 le thème, 41 le temps et le nombre permis
  const rules = (texts.dress[41] ?? '').replace(/\{133:[^}]*\}/g, String(limit))
  return {
    setup: { type: show.type, rank: show.rank },
    art: visualArt(rom, [...new Set([...owned.map((a) => a.id), ...worn])]),
    mons,
    yOffsets: yOffsets(rom, show),
    owned,
    limit,
    seconds: DRESS_SECONDS,
    theme: show.theme,
    labels: {
      theme: texts.dress[6] ?? '',
      themeName: d.names.themes[show.theme] ?? '',
      done: texts.dress[1] ?? '',
      quit: contestTexts(rom).acting[53] ?? '',
      contest: contestTexts(rom).acting[41 + show.type] ?? ''
    },
    intro: [...fillPages(texts.dress[29 + show.theme]), ...fillPages(rules)]
  }
}

/** Notes des quatre participants (joueur en premier) ; null si l'habillage n'est pas permis. */
export function visualEnd(rom: NdsRom, save: SaveData, show: Show, items: unknown): VisualEnd | null {
  if (!dressAllowed(items, save.sinnohFashion, show.rank)) return null
  const d = readGen4Contest(rom)
  const texts = visualTexts(rom)
  const offsets = yOffsets(rom, show)
  const values = d.themeValues[show.theme]
  const worn: Piece[][] = show.entrants.map((_, i) => {
    if (!i) return items.map((p) => ({ id: p.id, x: Math.round(p.x - MON_X), y: Math.round(p.y - MON_Y - offsets[0]) }))
    return romOutfit(d.outfits[outfitOf(d, show, i)]?.items ?? [], offsets[i], (id) => accessoryImage(rom, id))
  })
  const entries = show.entrants.map((e, i) => {
    const looks = conditionScore(e.cond, show.type, e.held)
    const dress = dressScore(worn[i], values)
    const line = (texts.stage[1 + i] ?? '').replace(/\{100:[^}]*\}/g, e.name)
    const trainer = e.trainer || save.trainerName
    return {
      items: worn[i],
      looks: lookStars(looks, show.rank),
      dress: dressStars(dress, show.rank),
      note: visualScore(looks, dress, show.rank),
      pages: fillPages(line, { judge: [trainer] })
    }
  })
  return { entries, notes: entries.map((e) => e.note), before: fillPages(texts.stage[0]), after: fillPages(texts.stage[5]) }
}
