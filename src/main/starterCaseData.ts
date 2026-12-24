// Les images de la mallette de départ de Sinnoh, avec les créatures qui seront vraiment données (mode Random compris).
// null = pas d'écran (autre région, ROM illisible) : la liste de noms prend le relais.
import type { StarterCaseData } from '../shared/starterCase'
import { loadGameNames, speciesName } from './frNames'
import { gameDex } from './gameData'
import { buildStarterCase } from './nds/gen4/gen4StarterCase'
import { sinnohStarters } from './nds/gen4/gen4Wild'
import { pngUrl } from './nds/gen4/gen4UiGfx'
import { randomStatic, speciesIdOf } from './randomizer'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { isJohto, isSinnoh } from './sinnohPlay'

export async function starterCaseData(): Promise<StarterCaseData<string> | null> {
  await loadSave() // fixe la région
  if (!isSinnoh() || isJohto()) return null
  const rom = await platinumRom()
  if (!rom) return null
  const originals = sinnohStarters(rom)
  const given = originals.map((n) => randomStatic(n))
  const ids = given.map((n) => speciesIdOf(n))
  if (ids.some((id) => !id)) return null
  const names = await loadGameNames()
  const species = ids.map((id) => gameDex.species.get(id!))
  const built = buildStarterCase(rom, species.map((s) => s.num), species.map((s, i) => speciesName(names, ids[i]!) ?? s.name), given.map((n, i) => n !== originals[i]))
  if (!built) return null
  const a = built.art
  return {
    ...built,
    art: {
      open: a.open.map(pngUrl),
      zoom: a.zoom.map(pngUrl),
      base: pngUrl(a.base),
      balls: a.balls.map((b) => ({ x: b.x, y: b.y, frames: b.frames.map(pngUrl) })),
      cursor: pngUrl(a.cursor),
      ring: pngUrl(a.ring),
      creatures: a.creatures.map(pngUrl)
    }
  }
}
