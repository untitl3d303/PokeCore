import { canJoin, seenZones } from '@shared/coop/seenZones'
import { getMapZones } from './mapLabels'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { cellCenter, cellsOf, spotOf, type RegionMapInfo, type Spot, type TownMapData } from '@shared/townMap'
import { profileOf } from '@shared/gameProfile'
import { cacheDirFor } from './mapCache'
import { activeRom, getActiveRegion } from './romStore'
import { loadSave, writeSave } from './saveStore'
import { isSinnoh, isUnys } from './sinnohPlay'
import { unysVisit } from './unysData'

interface IndexMap {
  group: number
  index: number
  width: number
  height: number
  mapsec: number
  type?: number
}
type Fixed = Omit<TownMapData, 'visited' | 'here'> & { maps: IndexMap[] }

// Groupe des villes et routes de la ROM active (Kanto 3, Hoenn 0) et nom de la région.
function regionOf(): { group: number; name: string } {
  const hoenn = getActiveRegion() === 'hoenn'
  return { group: profileOf(hoenn ? 'emerald' : 'firered').townGroup, name: hoenn ? 'Hoenn' : 'Kanto' }
}
let memo: { sha1: string; data: Fixed } | null = null

async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, 'utf-8')) as T
  } catch {
    return null
  }
}

// Carte de la région : l'image et la grille des lieux de la ROM (cache), les destinations du Vol
// (cases de soin des villes de l'extérieur) et les icônes des grottes.
async function buildFixed(sha1: string): Promise<Fixed | null> {
  const dir = cacheDirFor(sha1)
  const info = await readJson<RegionMapInfo>(join(dir, 'regionmap.json'))
  if (!info?.pages) return null // ancien cache (une seule carte) : l'extraction suivante le refait
  const images: string[] = []
  try {
    for (let k = 0; k < info.pages.length; k++) images.push((await readFile(join(dir, `regionmap-${k}.png`))).toString('base64'))
  } catch {
    return null
  }
  const { group, name: region } = regionOf()
  let icon: string | null = null
  try {
    icon = (await readFile(join(dir, 'regionmap-icon.png'))).toString('base64')
  } catch {
    // pas d'icône : carrés dessinés à la main
  }
  const maps = (await readJson<{ maps: IndexMap[] }>(join(dir, 'index.json')))?.maps ?? []
  const names = (await readJson<Record<string, string>>(join(dir, 'mapnames.json'))) ?? {}
  const heal = await readJson<{ heal: { group: number; map: number; x: number; y: number }[] }>(join(dir, 'heal.json'))
  const fly: Fixed['fly'] = []
  for (const h of heal?.heal ?? []) {
    if (h.group !== group || fly.some((f) => f.index === h.map)) continue
    const m = maps.find((q) => q.group === group && q.index === h.map)
    if (!m) continue
    const at = spotOf(info, m.mapsec, h.x / m.width, h.y / m.height)
    // comme dans le jeu, on ne vole que vers les villes (type bourg ou ville de l'en-tête), pas vers les Centres des routes
    // (ancien cache sans type : une seule case sur la carte)
    if (!at || (m.type !== undefined ? m.type !== 1 && m.type !== 2 : cellsOf(info.pages[at.page].grid, m.mapsec, info.width).length !== 1)) continue
    fly.push({ group, index: h.map, x: h.x, y: h.y, name: names[String(m.mapsec)] ?? '', at })
  }
  const cityCells = new Set(
    fly.flatMap((f) => {
      const sec = maps.find((q) => q.group === group && q.index === f.index)?.mapsec
      return sec === undefined ? [] : cellsOf(info.pages[f.at.page].grid, sec, info.width).map((c) => `${f.at.page},${c.cx},${c.cy}`)
    })
  )
  const dungeons: Fixed['dungeons'] = []
  info.pages.forEach((pg, page) =>
    pg.dungeons.forEach((sec, i) => {
      if (sec === info.none) return
      const cx = i % info.width
      const cy = Math.floor(i / info.width)
      const c = cellCenter(info, cx, cy)
      // à côté d'une ville : l'icône se met dans le coin, comme sur la carte du jeu
      dungeons.push({ mapsec: sec, at: cityCells.has(`${page},${cx},${cy}`) ? { page, x: c.x + 3, y: c.y + 3 } : { page, ...c } })
    })
  )
  return { region, images, icon, info, names, fly, dungeons, maps }
}

// Partie fixe de la carte (images, grilles, cartes du jeu), gardée en mémoire.
export async function regionData(): Promise<{ sha1: string; data: Fixed } | null> {
  if (isSinnoh()) return null // pas de carte de la région ni de Vol pour l'instant
  const rom = await activeRom()
  if (!rom) return null
  if (memo?.sha1 !== rom.sha1 || memo.data.region !== regionOf().name) {
    const data = await buildFixed(rom.sha1)
    if (!data) return null
    memo = { sha1: rom.sha1, data }
  }
  return memo
}

// Place d'un joueur sur les cartes. Dans un bâtiment, le lieu (mapsec) est celui de la ville : on montre la ville.
export function spotOnRegion(data: Fixed, here: { group: number; index: number; x: number; y: number }): Spot | null {
  const m = data.maps.find((q) => q.group === here.group && q.index === here.index)
  return m ? spotOf(data.info, m.mapsec, here.x / Math.max(1, m.width), here.y / Math.max(1, m.height)) : null
}

// Lieu absent des cartes (grand magasin, souterrain...) : comme la console, on montre l'endroit par où l'on est
// entré, retrouvé en remontant les portes (la plus proche).
export async function outsideSpot(sha1: string, data: Fixed, here: { group: number; index: number }): Promise<Spot | null> {
  const dir = cacheDirFor(sha1)
  const key = (g: number, i: number): string => `${g}-${i}`
  const seen = new Set([key(here.group, here.index)])
  let layer = [here]
  for (let depth = 0; depth < 8 && layer.length; depth++) {
    const next: { group: number; index: number }[] = []
    for (const at of layer) {
      const map = await readJson<{ warps: { group: number; index: number; warpId: number }[] }>(join(dir, `${key(at.group, at.index)}.json`))
      for (const w of map?.warps ?? []) {
        if (seen.has(key(w.group, w.index))) continue
        seen.add(key(w.group, w.index))
        const to = await readJson<{ warps: { x: number; y: number }[] }>(join(dir, `${key(w.group, w.index)}.json`))
        if (!to) continue
        const door = to.warps[w.warpId]
        const spot = spotOnRegion(data, { group: w.group, index: w.index, x: door?.x ?? 0, y: door?.y ?? 0 })
        if (spot) return spot
        next.push(w)
      }
    }
    layer = next
  }
  return null
}

export async function getTownMap(here?: { group: number; index: number; x: number; y: number } | null): Promise<TownMapData | null> {
  const found = await regionData()
  if (!found) return null
  const { maps: _maps, ...data } = found.data
  const spot = here ? (spotOnRegion(found.data, here) ?? (await outsideSpot(found.sha1, found.data, here))) : null
  return { ...data, visited: (await loadSave()).visited ?? [], here: spot }
}

// Note qu'on est passé par une carte : l'extérieur (pour pouvoir y voler plus tard) et la zone (pour y rejoindre un ami).
export async function markVisited(group: number, index: number): Promise<void> {
  if (!Number.isInteger(index) || index < 0 || index > 255) return
  const zones = await getMapZones()
  const save = await loadSave()
  const key = `${group}-${index}`
  if (isUnys() && (await unysVisit(save, group, index))) await writeSave(save) // Centre : retour après une défaite
  const fly = !isSinnoh() && !isUnys() && group === regionOf().group && !save.visited?.includes(key)
  const zone = zones[key]
  const newZone = zone !== undefined && !save.visitedZones?.includes(zone)
  if (!fly && !newZone) return
  if (newZone) save.visitedZones = [...new Set([...seenZones(save, zones), zone])]
  if (fly) save.visited = [...(save.visited ?? []), key]
  await writeSave(save)
}

// Peut-on rejoindre un ami sur cette carte ? Seulement si on est déjà allé dans sa zone.
export async function canJoinMap(group: number, map: number): Promise<boolean> {
  return canJoin(await loadSave(), await getMapZones(), group, map)
}
