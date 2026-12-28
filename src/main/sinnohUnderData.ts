// Souterrain de Platine côté principal : la carte d'un bloc, descendre, remonter, saluer, compteur de Spiritomb.
import type { MapData } from '@shared/maps'
import type { SaveData } from '@shared/mon'
import { sinnohMapId, sinnohZone } from '@shared/sinnoh'
import { encodeSpot, greet, isUnderZone, UNDER_ZONE, underArrival, underZone } from '../shared/sinnohUnder'
import { cacheDirFor } from './mapCache'
import { gen4Daylight } from './nds/gen4/gen4Daylight'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { underBlock, underFree, underMap, underMatrix } from './nds/gen4/gen4UnderMap'
import { readZone } from './nds/gen4/gen4Zone'
import { getSinnohImages, sinnohAnimOf } from './nds/gen4/sinnohImages'
import { sinnohSheets } from './nds/gen4/sinnohSheets'
import type { NdsRom } from './nds/ndsRom'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'
import { underPeople } from './nds/gen4/gen4UnderPeople'
import { disarm } from './sinnohUnderLife'
import { writeSave } from './saveStore'

export async function underMapData(rom: NdsRom, romPath: string, sha1: string, zone: number, girl: boolean): Promise<MapData> {
  const base = underMap(rom, zone)
  const people = underPeople(rom, underBlock(underMatrix(rom)!, zone)!)
  const images = await getSinnohImages(romPath, cacheDirFor(sha1), zone)
  return {
    ...base,
    heroGirl: girl,
    objects: people.objects,
    sprites: { ...sinnohSheets(rom, girl), ...people.sprites },
    pngBase64: images.png.toString('base64'),
    topPngBase64: images.top ? images.top.toString('base64') : null,
    sinnohAnim: sinnohAnimOf(images.anim),
    sinnohAnimPending: images.pending,
    daylight: gen4Daylight(rom, readZoneHeaders(rom)[UNDER_ZONE].area),
    scenery: images.scenery.map((s) => ({ x: s.x, y: s.y, pngBase64: s.png.toString('base64'), topPngBase64: s.top ? s.top.toString('base64') : null }))
  }
}

/** Trousse Explorateur : descend sous la case donnée, ou remonte ; 0 = pas ici. */
async function useKit(save: SaveData, group: number, index: number, x: number, y: number): Promise<number> {
  const rom = await platinumRom()
  if (!rom) return 0
  const zone = sinnohZone(group, index)
  if (isUnderZone(zone)) {
    const back = save.sinnohUnder?.back ?? save.sinnohRespawn
    return back ? encodeSpot(sinnohZone(back.group, back.index), back.x, back.y) : 0
  }
  const header = readZoneHeaders(rom)[zone]
  if (!header || header.matrix !== 0 || save.safari) return 0 // seulement dehors, sur la carte du monde
  const here = readZone(rom, header)
  const at = underArrival(here.originX + x, here.originZ + y)
  const m = underMatrix(rom)
  const to = at && underZone(at.bx, at.bz)
  const block = m && to !== null ? underBlock(m, to) : null
  const free = at && block ? underFree(rom, block.land, at.x, at.z) : null
  const tile = here.tiles[y * here.width + x]?.kind ?? 0
  if (tile >= 0x70 && tile <= 0x7d) return 0 // pas depuis un pont
  if (to === null || !free) return 0
  underMap(rom, to) // lève avant de bouger le joueur si la carte est illisible
  save.sinnohUnder = { ...save.sinnohUnder, walls: {}, traps: {}, back: { ...sinnohMapId(zone), x, y }, met: [] }
  await writeSave(save)
  disarm()
  return encodeSpot(to, free.x, free.y)
}

/** Reprise au Souterrain : si la carte ne se dessine pas, retour à la case de descente, sinon au dernier Centre. */
export async function underResume<T extends { location: SaveData['location'] | null }>(status: T, save: SaveData, map: (group: number, index: number) => Promise<{ status: string }>): Promise<T> {
  const at = status.location
  if (!at || isJohto() || !isUnderZone(sinnohZone(at.group, at.index))) return status
  if ((await map(at.group, at.index)).status === 'ok') return status
  return { ...status, location: save.sinnohUnder?.back ?? save.sinnohRespawn ?? null }
}

export async function underService(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (!['underkit', 'undergreet', 'underspirit', 'underclear'].includes(op)) return null
  if (isJohto()) return 0
  if (op === 'underspirit') return save.sinnohUnder?.talks ?? 0
  if (op === 'underkit') {
    try {
      return await useKit(save, a[0], a[1], a[2], a[3])
    } catch (e) {
      console.error('Souterrain :', e)
      return 0
    }
  }
  const state = (save.sinnohUnder ??= {})
  if (op === 'underclear') state.talks = 0
  else if (!greet(state, a[0])) return 0
  await writeSave(save)
  return 1
}

