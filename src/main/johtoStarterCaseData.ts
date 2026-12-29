// La machine aux trois Balls de Johto, avec les créatures qui seront vraiment données (mode Random compris).
// null = pas d'écran (autre région, ROM illisible) : la liste de noms prend le relais.
import type { JohtoCaseData } from '../shared/johtoStarterCase'
import { loadGameNames, speciesName } from './frNames'
import { isLater, laterSprites } from './laterSprite'
import { gameDex } from './gameData'
import { sinnohStarters } from './nds/gen4/gen4Wild'
import { pngUrl } from './nds/gen4/gen4UiGfx'
import { isHgss } from './nds/hgss/hgssRom'
import { buildJohtoStarterCase } from './nds/hgss/hgssStarterCase'
import { randomStatic, speciesIdOf } from './randomizer'
import { loadSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'

export async function johtoStarterCaseData(): Promise<JohtoCaseData<string> | null> {
  await loadSave() // fixe la région
  if (!isJohto()) return null
  const rom = await platinumRom() // en région Johto : la ROM HeartGold
  if (!rom || !isHgss(rom)) return null
  const originals = sinnohStarters(rom)
  const given = originals.map((n) => randomStatic(n))
  const ids = given.map((n) => speciesIdOf(n))
  if (ids.some((id) => !id)) return null
  const names = await loadGameNames()
  const species = ids.map((id) => gameDex.species.get(id!))
  const nums = species.map((s) => s.num)
  // HeartGold n'a pas d'image au-delà de ses espèces : dessinée avec une autre, remplacée ensuite
  const drawn = nums.map((n) => (isLater(n) ? originals[0] : n))
  const built = buildJohtoStarterCase(rom, drawn, species.map((s, i) => speciesName(names, ids[i]!) ?? s.name), given.map((n, i) => n !== originals[i]))
  if (!built) return null
  const later = await laterSprites(nums)
  if (!later) return null // la liste de noms prend le relais
  const a = built.art
  return {
    ...built,
    dex: nums,
    art: {
      base: pngUrl(a.base),
      front: { x: a.front.x, y: a.front.y, frames: a.front.frames.map(pngUrl) },
      turn: a.turn.map(pngUrl),
      zoom: a.zoom.map(pngUrl),
      confirm: a.confirm.map(pngUrl),
      open: a.open.map(pngUrl),
      ring: pngUrl(a.ring),
      creatures: a.creatures.map((c, i) => later[i] ?? pngUrl(c))
    }
  }
}
