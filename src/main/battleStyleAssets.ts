// Ce qu'un combat lit quand il est montré avec le style d'un autre jeu : la ROM de ce jeu-là, le jeu joué ne change pas.
import type { BattleSprites } from '@shared/battle'
import { chooseTerrain, TERRAIN, type BattleBackground, type BattleBgMeta } from '@shared/battleBg'
import { isGbaStyle, isGen4Style, type BattleStyle } from '@shared/battleStyle'
import { terrainOfUnys } from '@shared/battleTerrain'
import type { BattleUi } from '@shared/battleUi'
import { NATIONAL_COUNT } from '@shared/dexOrder'
import type { MonLook } from '@shared/monLook'
import { EGG_DEX } from '@shared/team'
import { UNYS_BG } from '@shared/unysBattle'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { gameRegion } from './battleStyle'
import { borrowedG4Sprites } from './battleStyleG4Mon'
import { gbaBattleSprites } from './gbaMonImage'
import { buildMapCache, cacheDirFor } from './mapCache'
import { dsRom } from './nds/dsStore'
import { dsBattleSprites } from './nds/dsSprites'
import { hgssArt } from './nds/hgss/hgssArt'
import { isHgss, openGen4 } from './nds/hgss/hgssRom'
import type { NdsRom } from './nds/ndsRom'
import { activeRom, listRoms, romPathOf } from './romStore'
import { platinumRom } from './sinnohData'
import { dsRegion, isDsPlay } from './sinnohPlay'
import { unysBattleUi } from './sinnohBattleUi'
import { gen4MonSprites } from './sinnohMonImage'
import { sinnohBattleTerrain } from './wildStore'
import { unysBackground } from './unysWild'

const DS_LAST = 649

const png = async (path: string): Promise<string | null> => {
  try {
    return `data:image/png;base64,${(await readFile(path)).toString('base64')}`
  } catch {
    return null
  }
}

export interface GbaStyleRom {
  path: string
  sha1: string
  dir: string
}

/** ROM GBA d'un style, son cache prêt ; null si elle manque. */
export async function gbaStyleRom(style: 'kanto' | 'hoenn'): Promise<GbaStyleRom | null> {
  const info = (await listRoms())[style]
  const path = info ? await romPathOf(style) : null
  if (!info || !path) return null
  const cache = await buildMapCache(path, info.sha1)
  return cache.status === 'ok' ? { path, sha1: info.sha1, dir: cacheDirFor(info.sha1) } : null
}

const gen4 = new Map<string, NdsRom>() // ROM de 4e génération ouvertes pour un style

/** ROM Platine ou HeartGold d'un style ; celle de la partie quand c'est la même. */
export async function gen4StyleRom(style: 'sinnoh' | 'johto'): Promise<NdsRom | null> {
  if (isDsPlay() && gameRegion() === style && dsRegion() === style) return platinumRom()
  const path = (await listRoms())[style] ? await romPathOf(style) : null
  if (!path) return null
  let rom = gen4.get(path)
  if (!rom) {
    try {
      const open = openGen4(path)
      gen4.set(path, (rom = isHgss(open) ? hgssArt(open) : open))
    } catch (e) {
      console.error(`ROM du style ${style} :`, e)
      return null
    }
  }
  return rom
}

export async function gen4StylePath(style: 'sinnoh' | 'johto'): Promise<string | null> {
  return (await listRoms())[style] ? romPathOf(style) : null
}

/** Images d'un monstre dans ce style ; null = il ne l'a pas : l'affichage habituel prend le relais. */
export async function styleSprites(style: BattleStyle, num: number, shiny: boolean, look: MonLook = {}): Promise<BattleSprites | null> {
  try {
    if (isGbaStyle(style)) {
      if (num !== EGG_DEX && num > NATIONAL_COUNT) return null
      const rom = await gbaStyleRom(style)
      return rom ? await gbaBattleSprites(rom.dir, rom.path, num, shiny, look) : null
    }
    if (isGen4Style(style)) {
      const rom = await gen4StyleRom(style)
      if (!rom) return null
      const own = gen4MonSprites(rom, num, shiny, look)
      if (own || !look.scene || num > DS_LAST) return own
      const ds = await dsRom() // espèce plus récente que ce jeu : image de Blanc 2 posée dans sa scène
      return ds ? borrowedG4Sprites(rom, ds, num, shiny, Number(look.form) || 0) : null
    }
    const ds = style === 'unys' && num >= 1 && num <= DS_LAST ? await dsRom() : null
    return ds ? dsBattleSprites(ds, num, shiny, true, Number(look.form) || 0) : null
  } catch (e) {
    console.error(`style ${style}, image ${num} :`, e)
    return null
  }
}

/** Le lieu du combat dans le jeu joué, en numéro TERRAIN commun. */
export async function regionTerrain(group: number, index: number, grass: boolean, water: boolean, beh?: number): Promise<number> {
  const region = gameRegion()
  try {
    if (region === 'unys') {
      const n = await unysBackground(group, index, water)
      if (n === undefined || !UNYS_BG.is(n)) return TERRAIN.plain
      const { bg, terrain } = UNYS_BG.unpack(n)
      return terrainOfUnys(bg, terrain, UNYS_BG.open.includes(bg))
    }
    if (region === 'sinnoh' || region === 'johto') return (await sinnohBattleTerrain(group, index, grass, water, beh)) ?? TERRAIN.plain
    const rom = await activeRom()
    const meta = rom ? (JSON.parse(await readFile(join(cacheDirFor(rom.sha1), 'battle-bg.json'), 'utf-8')) as BattleBgMeta) : null
    return chooseTerrain(meta?.maps[`${group}-${index}`], grass, water, beh)
  } catch (e) {
    console.error('lieu du combat :', e)
    return TERRAIN.plain
  }
}

/** Décor d'un style : image de la ROM GBA, ou seulement le numéro TERRAIN (les styles DS dessinent le leur). */
export async function styleBackground(style: BattleStyle, group: number, index: number, grass: boolean, water: boolean, beh?: number): Promise<BattleBackground> {
  const terrain = await regionTerrain(group, index, grass, water, beh)
  const rom = isGbaStyle(style) ? await gbaStyleRom(style) : null
  if (!rom) return { terrain, image: null }
  const file = (name: string): Promise<string | null> => png(join(rom.dir, name))
  return { terrain, image: await file(`bg-${terrain}.png`), entry: await file(`bg-entry-${terrain}.png`), wide: await file(`bg-wide-${terrain}.png`) }
}

/** Les images des Balls du style sur les cadres habituels (le reste de l'écran ne change pas). */
export async function styleUi(style: BattleStyle, base: BattleUi | null): Promise<BattleUi | null> {
  if (!base || style === gameRegion()) return base
  if (isGbaStyle(style)) {
    const rom = await gbaStyleRom(style)
    const balls = rom && (await png(join(rom.dir, 'ui-balls.png')))
    return rom && balls ? { ...base, balls, particles: await png(join(rom.dir, 'ui-particles.png')) } : base
  }
  if (style === 'unys') {
    const balls = (await unysBattleUi())?.balls
    return balls ? { ...base, balls, particles: null } : base
  }
  return base
}
