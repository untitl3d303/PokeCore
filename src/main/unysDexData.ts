// {#Dex} de Blanc 2 : types, formes, empreinte et zones d'une espèce, et les ordres de la recherche.
import { unysSeason } from '@shared/unysSeason'
import { canvas, fill, type Img } from '@shared/dsImg'
import type { UnysDexEntry, UnysDexOrderKey } from '@shared/unysDexData'
import { gameDex } from './gameData'
import { dexForms, footprint, readDexOrders, speciesArea } from './nds/gen5/gen5Dex'
import { readTownPlaces } from './nds/gen5/gen5TownMap'
import { readGen5Places, readGen5Zones } from './nds/gen5/gen5Zones'
import { whiteZone } from './nds/gen5/gen5Version'
import { encodePngRgba } from './png'
import { unysRom } from './unysData'
import { townImage } from './unysTownMap'

const url = (i: Img): string => `data:image/png;base64,${encodePngRgba(i.width, i.height, Buffer.from(i.rgba)).toString('base64')}`

export async function unysDexEntry(dex: number, form = 0): Promise<UnysDexEntry | null> {
  const rom = await unysRom()
  if (!rom || !Number.isInteger(dex) || dex < 1) return null
  try {
    const base = gameDex.species.all().find((s) => s.num === dex && !s.forme)
    const other = form > 0 && base?.otherFormes?.[form - 1]
    const types = [...((other ? gameDex.species.get(other).types : base?.types) ?? [])]
    const places = readTownPlaces(rom)
    const zones = readGen5Zones(rom)
    const names = readGen5Places(rom)
    const where = speciesArea(rom, dex, unysSeason()).map((a) => whiteZone(a.zone))
    const map = townImage(rom, places)
    for (const p of places.filter((q) => where.includes(q.zone))) {
      // le lieu marqué : un carré rouge cerné de blanc
      fill(map, p.x - 4, p.y - 4, 9, 9, [255, 255, 255])
      fill(map, p.x - 3, p.y - 3, 7, 7, [232, 48, 48])
    }
    return {
      types,
      forms: dexForms(rom, dex),
      footprint: url(footprint(rom, dex) as Img),
      area: url(map ?? canvas(256, 192)),
      places: [...new Set(where.map((z) => names[zones[z].place]))]
    }
  } catch (e) {
    console.error('Unys, fiche du Dex illisible :', e)
    return null
  }
}

export async function unysDexOrders(): Promise<Record<UnysDexOrderKey, number[]> | null> {
  const rom = await unysRom()
  if (!rom) return null
  try {
    return readDexOrders(rom)
  } catch (e) {
    console.error('Unys, ordres du Dex illisibles :', e)
    return null
  }
}
