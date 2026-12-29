// Ce que chaque jeu sait du lieu d'un combat, réuni pour choisir le terrain 3D (shared/battlePlaces).
import { readFile } from 'fs/promises'
import { join } from 'path'
import { chooseTerrain, chooseVariant, type BattleBgMeta } from '@shared/battleBg'
import { battlePlace, DUEL_STAGE, type PlaceChoice, type PlaceFacts } from '@shared/battlePlaces'
import type { PlaceQuery7 } from '@shared/battle7View'
import { BATTLE_BG, BATTLE_GROUND } from '@shared/gen4BattleScene'
import { sinnohZone } from '@shared/sinnoh'
import { UNYS_BG } from '@shared/unysBattle'
import { unysSeason } from '@shared/unysSeason'
import { cacheDirFor } from './mapCache'
import { readZoneHeaders, type ZoneHeader } from './nds/gen4/gen4Maps'
import { whiteZone } from './nds/gen5/gen5Version'
import { unysZones } from './nds/gen5/unysMap'
import { isHgss } from './nds/hgss/hgssRom'
import type { NdsRom } from './nds/ndsRom'
import { activeRom, getActiveRegion } from './romStore'
import { platinumRom } from './sinnohData'
import { isSinnoh, isUnys } from './sinnohPlay'
import { sinnohBattleChoice } from './sinnohScene'
import { unysRom } from './unysData'
import { unysBackground } from './unysWild'

const INDOOR_BG = ['interieur1', 'interieur2', 'interieur3']

/** Zone de Platine ou HeartGold : lieu, salle d'arène (nom interne « ...GYM... »), intérieur. */
export function gen4Facts(rom: NdsRom, header: ZoneHeader | undefined, bg: number, ground: number): PlaceFacts {
  const name = BATTLE_BG[bg]
  return {
    game: isHgss(rom) ? 'hg' : 'pt',
    place: header?.place ?? 0,
    bg: name,
    ground: BATTLE_GROUND[ground],
    gym: /GYM/.test(header?.name ?? ''),
    indoor: INDOOR_BG.includes(name)
  }
}

export function gen5Facts(rom: NdsRom, zone: number, packed: number, winter: boolean): PlaceFacts {
  const z = whiteZone(zone)
  const { bg, terrain } = UNYS_BG.unpack(packed)
  return { game: 'b2', zone: z, place: unysZones(rom)[z]?.place ?? 0, bg, terrain, indoor: bg === 9 || bg >= 11, winter }
}

async function facts(q: PlaceQuery7): Promise<PlaceFacts | null> {
  const { group, index } = q
  if (isUnys()) {
    const rom = await unysRom()
    const packed = await unysBackground(group, index, q.onWater === true)
    return rom && packed !== undefined ? gen5Facts(rom, sinnohZone(group, index), packed, unysSeason() === 3) : null
  }
  if (isSinnoh()) {
    const rom = await platinumRom()
    if (!rom) return null
    const zone = sinnohZone(group, index)
    const header = readZoneHeaders(rom).find((z) => z.id === zone)
    const choice = sinnohBattleChoice(rom, { group, index, grass: q.onTallGrass, water: q.onWater, tile: q.tileBeh, species: q.species })
    return gen4Facts(rom, header, choice.bg, choice.ground)
  }
  const rom = await activeRom()
  if (!rom) return null
  const dir = cacheDirFor(rom.sha1)
  const meta = JSON.parse(await readFile(join(dir, 'battle-bg.json'), 'utf-8')) as BattleBgMeta
  const map = JSON.parse(await readFile(join(dir, `${group}-${index}.json`), 'utf-8')) as { mapsec?: number; mapType?: number }
  const info = meta.maps[`${group}-${index}`]
  return {
    game: getActiveRegion() === 'hoenn' ? 'em' : 'frlg',
    mapsec: map.mapsec ?? -1,
    mapType: info?.type ?? map.mapType ?? 0,
    terrain: chooseTerrain(info, q.onTallGrass, q.onWater === true, q.tileBeh),
    water: q.onWater === true,
    sandy: info?.sandy,
    scene: info?.scene,
    variant: chooseVariant(meta, info, q.trainerId, q.species)
  }
}

export async function battleStage(q: PlaceQuery7): Promise<PlaceChoice> {
  if (q.duel) return { stage: DUEL_STAGE, by: 'duel' }
  const f = await facts(q).catch(() => null)
  return f ? battlePlace(f) : { stage: 'siba', by: 'default' }
}
