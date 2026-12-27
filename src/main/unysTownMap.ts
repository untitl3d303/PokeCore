// Carte de la région d'Unys et Vol, sous la même forme que ceux de Sinnoh (sinnohTownMapData, sinnohFly).
import { blit, cut, type Img } from '@shared/dsImg'
import { sinnohZone } from '@shared/sinnoh'
import type { SinnohTownData, SinnohTownSpot } from '@shared/sinnohTownMap'
import { JOHTO_MAP_STEP as STEP } from '@shared/johtoTownMap'
import { unysFlag } from '@shared/unysFlags'
import { pngUrl } from './nds/gen4/gen4UiGfx'
import type { NdsRom } from './nds/ndsRom'
import { arrivalZone, CURSOR_SEQ, markSequence, PLAYER_SEQ, PSEUDO_FLAG, readTownPlaces, shownAlways, townMapBackground, townMapSprite, type Gen5TownPlace } from './nds/gen5/gen5TownMap'
import { realZone, whiteZone } from './nds/gen5/gen5Version'
import { readGen5Places, readGen5Zones } from './nds/gen5/gen5Zones'
import { unysCorner, unysLanding, unysRailLanding } from './nds/gen5/unysLanding'
import { unysMap } from './nds/gen5/unysMap'
import type { Landing } from './nds/gen5/unysOpKit'
import { loadSave } from './saveStore'
import { unysPlaces, unysRom } from './unysData'
import { seenZones } from '@shared/coop/seenZones'
import { unysSeason } from '@shared/unysSeason'
import type { UnysHabitat } from '@shared/unysHabitat'
import { readHabitats } from './nds/gen5/gen5Habitats'
import type { FlyTarget } from './sinnohData'
import type { TownMapWho } from './sinnohTownMapData'

interface Progress {
  flags: Set<number> // drapeaux de la partie (numéros du moteur)
  seen: Set<number> // numéros des lieux déjà traversés
}

async function progress(): Promise<Progress> {
  const save = await loadSave()
  return { flags: new Set(save.story.flags), seen: new Set(seenZones(save, (await unysPlaces()).zones)) }
}

/** Sur la carte ? Les conditions calculées par le code du jeu (au-delà de 0xF000) ne sont pas suivies : lieu caché. */
export const onMap = (p: Gen5TownPlace, flags: Set<number>): boolean => shownAlways(p) || (p.shownBy < PSEUDO_FLAG && flags.has(unysFlag(p.shownBy)))

// Visité : le drapeau, ou (parties d'avant sa pose) la zone du dehors qui le pose a déjà été traversée.
function visited(rom: NdsRom, p: Gen5TownPlace, got: Progress): boolean {
  if (p.arrivalFlag === 0xffff) return false
  if (got.flags.has(unysFlag(p.arrivalFlag))) return true
  const town = arrivalZone(rom, p.arrivalFlag)
  return town !== null && got.seen.has(readGen5Zones(rom)[town].place)
}

// Arrivée en Vol : la position de la zone, en cases. Dans une ville à rails, elle peut être donnée en rail (morceau,
// avancée, côté) : on la reconnaît à ce que la case lue n'est pas libre.
function arrival(rom: NdsRom, zone: number): Landing | null {
  const { x, y, z } = readGen5Zones(rom)[zone].fly
  const at = unysLanding(rom, zone, x, z)
  if (!unysCorner(rom, zone)?.rails) return at
  const map = unysMap(rom, zone, unysSeason())
  if (at && map.collision[at.y * map.width + at.x] === 0) return at
  return unysRailLanding(rom, zone, x, y, z)
}

/** Destinations du Vol : lieux où la ROM permet de voler, montrés et déjà visités ; arrivée dehors, au point de la ROM. */
export function flyTargets(rom: NdsRom, got: Progress): FlyTarget[] {
  const zones = readGen5Zones(rom)
  const names = readGen5Places(rom)
  return readTownPlaces(rom).flatMap((p) => {
    if (!p.fly || !onMap(p, got.flags) || !visited(rom, p, got)) return []
    const zone = zones[p.zone]
    const at = arrival(rom, p.zone)
    return at ? [{ name: names[zone.place], group: at.group, index: at.index, x: at.x, y: at.y }] : []
  })
}

// Cases de 8 pixels touchées par chaque lieu ; partagée, une case va au lieu dont le trait est le plus proche.
export function townCells(places: Gen5TownPlace[], placeOf: (zone: number) => number): [number, number, number][] {
  const cells: [number, number, number][] = []
  for (let z = 0; z < HEIGHT / STEP; z++)
    for (let x = 0; x < 256 / STEP; x++) {
      let best: { d: number; place: number } | null = null
      for (const p of places) {
        const [x0, y0, x1, y1, radius] = p.hit
        const [px, py, dx, dy] = [(x + 0.5) * STEP, (z + 0.5) * STEP, x1 - x0, y1 - y0]
        const t = dx || dy ? Math.min(1, Math.max(0, ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy))) : 0
        const d = Math.hypot(px - x0 - t * dx, py - y0 - t * dy)
        if (d <= radius && (!best || d < best.d)) best = { d, place: placeOf(p.zone) }
      }
      if (best) cells.push([x, z, best.place])
    }
  return cells
}

const HEIGHT = 168 // en dessous, le jeu pose sa barre de boutons : rien à montrer

/** Fond de la ROM avec la marque de chaque lieu montré. */
export function townImage(rom: NdsRom, places: Gen5TownPlace[]): Img {
  const out = townMapBackground(rom)
  for (const p of places) {
    const seq = markSequence(p.type)
    if (seq === undefined) continue
    const mark = townMapSprite(rom, seq)
    blit(out, mark, p.x + mark.x, p.y + mark.y)
  }
  return cut(out, 0, 0, 256, HEIGHT)
}

export function townData(rom: NdsRom, got: Progress, who: TownMapWho[]): SinnohTownData {
  const zones = readGen5Zones(rom)
  const names = readGen5Places(rom)
  const places = readTownPlaces(rom).filter((p) => onMap(p, got.flags))
  const cells = townCells(places, (z) => zones[z].place)
  const spots: SinnohTownSpot[] = []
  for (const w of who) {
    // Comme le jeu : la zone mère d'un intérieur, sinon n'importe quel lieu du même nom.
    const zone = zones[whiteZone(realZone(sinnohZone(w.group, w.index)))]
    if (!zone) continue
    const p = places.find((p) => p.zone === zone.id) ?? places.find((p) => p.zone === whiteZone(zone.parent)) ?? places.find((p) => zones[p.zone].place === zone.place)
    if (!p) continue
    const near = cells.filter((c) => c[2] === zones[p.zone].place).sort((a, b) => Math.hypot((a[0] + 0.5) * STEP - p.x, (a[1] + 0.5) * STEP - p.y) - Math.hypot((b[0] + 0.5) * STEP - p.x, (b[1] + 0.5) * STEP - p.y))[0]
    if (near) spots.push({ id: w.id, x: near[0], z: near[1] })
  }
  const fly = flyTargets(rom, got).map((t) => {
    const place = zones[sinnohZone(t.group, t.index)].place
    return { ...t, cells: cells.filter((c) => c[2] === place).map((c): [number, number] => [c[0], c[1]]) }
  })
  const sprite = (seq: number): string => pngUrl(townMapSprite(rom, seq))
  return {
    image: pngUrl(townImage(rom, places)),
    cursor: sprite(CURSOR_SEQ),
    player: sprite(PLAYER_SEQ),
    geo: { w: 256, h: HEIGHT },
    cells,
    names: Object.fromEntries(cells.map((c) => [c[2], names[c[2]]])),
    fly,
    spots
  }
}

/** Liste des destinations (menu de secours du Vol). */
export async function unysFly(): Promise<FlyTarget[]> {
  const rom = await unysRom()
  if (!rom) return []
  try {
    return flyTargets(rom, await progress())
  } catch (e) {
    console.error('Unys, Vol illisible :', e)
    return []
  }
}

/** null sans ROM ou si la carte est illisible : la fenêtre garde alors la liste des villes. */
export async function unysTownMap(who: TownMapWho[]): Promise<SinnohTownData | null> {
  const rom = await unysRom()
  if (!rom) return null
  const good = who.filter((w) => typeof w?.id === 'string' && [w.group, w.index, w.x, w.y].every(Number.isInteger)).slice(0, 8)
  try {
    return townData(rom, await progress(), good)
  } catch (e) {
    console.error('Unys, carte de la région illisible :', e)
    return null
  }
}

/** Liste des habitats : les lieux que l'histoire a montrés (drapeau), avec leurs {#Mon} de la saison. */
export async function unysHabitats(): Promise<UnysHabitat[]> {
  const rom = await unysRom()
  if (!rom) return []
  try {
    const got = await progress()
    const zones = readGen5Zones(rom)
    const names = readGen5Places(rom)
    const season = unysSeason()
    const places = readTownPlaces(rom)
    const map = townImage(rom, places.filter((p) => onMap(p, got.flags)))
    const list = readHabitats(rom).flatMap(({ area, file }) => {
      if (!got.flags.has(unysFlag(area.flag))) return []
      const kinds = [0, 1, 2].map((kind) => ({ kind, species: file.species.filter((m) => m.present[file.bySeason[kind] ? season : 0][kind]).map((m) => m.dex) })).filter((k) => k.species.length)
      const spot = places.find((p) => p.zone === whiteZone(area.zone)) ?? places.find((p) => zones[p.zone].place === zones[area.zone].place)
      return kinds.length ? [{ place: names[zones[area.zone].place], x: spot?.x ?? -16, y: spot?.y ?? -16, kinds }] : []
    })
    return list.map((h, i): UnysHabitat => (i ? h : { ...h, map: pngUrl(map) }))
  } catch (e) {
    console.error('Unys, habitats illisibles :', e)
    return []
  }
}
