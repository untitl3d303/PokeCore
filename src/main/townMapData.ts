import { readFile } from 'fs/promises'
import { join } from 'path'
import { cellCenter, cellsOf, spotOf, type RegionMapInfo, type TownMapData } from '@shared/townMap'
import { cacheDirFor } from './mapCache'
import { listRoms } from './romStore'
import { loadSave, writeSave } from './saveStore'

interface IndexMap {
  group: number
  index: number
  width: number
  height: number
  mapsec: number
}
type Fixed = Omit<TownMapData, 'visited' | 'here'> & { maps: IndexMap[] }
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
  let image: string
  try {
    image = (await readFile(join(dir, 'regionmap.png'))).toString('base64')
  } catch {
    return null
  }
  if (!info) return null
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
    if (h.group !== 3 || fly.some((f) => f.index === h.map)) continue
    const m = maps.find((q) => q.group === 3 && q.index === h.map)
    // comme dans le jeu, on ne vole que vers les villes (une seule case sur la carte), pas vers les Centres des routes
    if (!m || cellsOf(info.grid, m.mapsec).length !== 1) continue
    const at = m ? spotOf(info, m.mapsec, h.x / m.width, h.y / m.height) : null
    if (m && at) fly.push({ group: 3, index: h.map, x: h.x, y: h.y, name: names[String(m.mapsec)] ?? '', at })
  }
  const cityCells = new Set(
    fly.flatMap((f) => {
      const sec = maps.find((q) => q.group === 3 && q.index === f.index)?.mapsec
      return sec === undefined ? [] : cellsOf(info.grid, sec).map((c) => `${c.cx},${c.cy}`)
    })
  )
  const dungeons: Fixed['dungeons'] = []
  info.dungeons.forEach((sec, i) => {
    if (sec === info.none) return
    const cx = i % 22
    const cy = Math.floor(i / 22)
    const c = cellCenter(cx, cy)
    // à côté d'une ville : l'icône se met dans le coin, comme sur la carte du jeu
    dungeons.push({ mapsec: sec, at: cityCells.has(`${cx},${cy}`) ? { x: c.x + 3, y: c.y + 3 } : c })
  })
  return { image, icon, info, names, fly, dungeons, maps }
}

export async function getTownMap(here?: { group: number; index: number; x: number; y: number } | null): Promise<TownMapData | null> {
  const rom = (await listRoms()).kanto
  if (!rom) return null
  if (memo?.sha1 !== rom.sha1) {
    const data = await buildFixed(rom.sha1)
    if (!data) return null
    memo = { sha1: rom.sha1, data }
  }
  const { maps, ...data } = memo.data
  const m = here ? maps.find((q) => q.group === here.group && q.index === here.index) : undefined
  // dans un bâtiment : le lieu (mapsec) est celui de la ville, on montre donc la ville
  const spot = m && here ? spotOf(data.info, m.mapsec, here.x / Math.max(1, m.width), here.y / Math.max(1, m.height)) : null
  return { ...data, visited: (await loadSave()).visited ?? [], here: spot }
}

// Note qu'on est passé par une carte de l'extérieur (pour pouvoir y voler plus tard).
export async function markVisited(group: number, index: number): Promise<void> {
  if (group !== 3 || !Number.isInteger(index) || index < 0 || index > 255) return
  const save = await loadSave()
  const key = `3-${index}`
  if (save.visited?.includes(key)) return
  save.visited = [...(save.visited ?? []), key]
  await writeSave(save)
}
