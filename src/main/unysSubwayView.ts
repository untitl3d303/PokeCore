// Métro de Combat : les personnages que ses scripts montrent par une variable (dresseurs, héros).
import type { SpriteSheet } from '@shared/maps'
import { isUnysVariable, unysResolved } from '@shared/unysLooks'
import type { NdsRom } from './nds/ndsRom'
import { unysActorSheet } from './nds/gen5/unysPeople'
import { UNYS_HEROES } from './nds/gen5/unysSheets'
import type { UnysScripts } from './nds/gen5/unysScripts'
import { readUnysSubway } from './nds/gen5/unysSubwayData'

const BOSS_LOOKS = [207, 107, 10] // donnés en clair par les scripts des rames

export function unysSubwaySheets(rom: NdsRom, scripts: UnysScripts, sprites: Record<number, SpriteSheet>): void {
  if (![...scripts.created].some(isUnysVariable) || !Object.values(scripts.ir.scripts).some((s) => s.some((i) => i[0] === 'u_sub'))) return
  const looks = [...(readUnysSubway(rom)?.looks.values() ?? []), ...BOSS_LOOKS, ...UNYS_HEROES.map((h) => h.walk)]
  for (const code of new Set(looks)) {
    const sheet = unysActorSheet(rom, code)
    if (sheet) sprites[unysResolved(code)] ??= sheet
  }
}
