// Données de la carte de Sinnoh, comme à la console : un nom seulement sur les blocs de la table de la carte
// (lieux cachés une fois découverts), les descriptions selon l'histoire, les villes dessinées, le héros devant la
// porte par où il est entré.
import { sinnohZone } from '@shared/sinnoh'
import { sinnohFlag } from '@shared/sinnohFlags'
import { seenZones } from '@shared/coop/seenZones'
import type { SinnohTownData, SinnohTownFly, SinnohTownSpot } from '@shared/sinnohTownMap'
import type { NdsRom } from './nds/ndsRom'
import { townMapCanvas, townMapGrid, townMapImages } from './nds/gen4/gen4TownMap'
import { outsideBlock, townBlocks, townIconImage, townIcons, townTexts, type TownBlock } from './nds/gen4/gen4TownMapInfo'
import { blit, cut, pngUrl } from './nds/gen4/gen4UiGfx'
import { readGen4Names } from './nds/gen4/gen4Names'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { MAP_ORIGIN } from '@shared/sinnohTownMap'
import { sinnohFly, sinnohPlaces } from './sinnohData'
import { loadSave } from './saveStore'
import type { TownMapWho } from './sinnohTownMapData'

export async function platinumTownMap(rom: NdsRom, who: TownMapWho[]): Promise<SinnohTownData> {
  const save = await loadSave()
  const zones = readZoneHeaders(rom)
  const names = readGen4Names(rom).places
  const seen = seenZones(save, (await sinnohPlaces()).zones)
  const flags = new Set(save.story?.flags ?? [])
  const blocks = townBlocks(rom).filter((c) => !c.hidden || seen.has(zones[c.zone].place))
  const cells: SinnohTownData['cells'] = blocks.map((c) => [c.x, c.z, zones[c.zone].place])

  const texts = townTexts(rom)
  const read = (c: TownBlock, id: number, [type, flag]: [number, number]): string | undefined => {
    if (id === 0xffff) return undefined
    const open = type === 0 || (type === 1 ? seen.has(zones[c.zone].place) : flags.has(sinnohFlag(flag)))
    return open ? texts[id] : undefined
  }
  const info: NonNullable<SinnohTownData['info']> = {}
  for (const c of blocks) info[`${c.x},${c.z}`] = { area: read(c, c.area, c.areaFlag), land: read(c, c.land, c.landFlag) }

  // Les villes, dessinées sur la carte ; le Parc des Amis et la Route Victoire n'apparaissent qu'une fois vus.
  const base = townMapCanvas(rom)
  const lit = new Map<number, SinnohTownFly['lit']>()
  for (const icon of townIcons(rom)) {
    const place = zones[icon.zone].place
    const visited = seen.has(place)
    if (!visited && (icon.special === 1 || icon.special === 2)) continue
    const img = townIconImage(rom, icon, visited ? 'seen' : 'new')
    const at = (i: { x: number; y: number }) => ({ x: icon.x + MAP_ORIGIN.x + i.x, y: icon.y + MAP_ORIGIN.y + i.y })
    blit(base, img, at(img).x, at(img).y)
    if (visited && !lit.has(place)) {
      const on = townIconImage(rom, icon, 'lit')
      lit.set(place, { image: pngUrl(on), ...at(on), w: on.width, h: on.height })
    }
  }

  const grid = townMapGrid(rom)
  const spots: SinnohTownSpot[] = []
  for (const p of who) {
    const zone = sinnohZone(p.group, p.index)
    if (!zones[zone]) continue
    const at = (zones[zone].matrix !== 0 ? outsideBlock(rom, zone) : null) ?? grid.blockOf(zone, p.x, p.y)
    if (at) spots.push({ id: p.id, x: at[0], z: at[1] })
  }
  const fly = (await sinnohFly()).map((t): SinnohTownFly => {
    const place = zones[sinnohZone(t.group, t.index)].place
    return { ...t, cells: cells.filter((c) => c[2] === place).map((c): [number, number] => [c[0], c[1]]), lit: lit.get(place) }
  })
  const images = townMapImages(rom, save.intro?.gender === 1)
  // La flèche du bandeau ne sert qu'au Vol : hors Vol, la console remet le bandeau uni par-dessus.
  const plain = cut(base, 0, 0, base.width, base.height)
  blit(plain, cut(base, 0, 168, 16, 24), 128, 168)
  return {
    ...images,
    image: pngUrl(plain),
    flyImage: pngUrl(base),
    cells,
    names: Object.fromEntries(cells.map((c) => [c[2], names[c[2]]])),
    fly,
    spots,
    info,
    flyPrompt: texts[0]
  }
}
