// Les taches d'Unys, comme le jeu : après le 1er Badge, tous les quelques pas, une case autour du joueur (herbe, eau,
// sol de grotte, pont) peut s'animer. Y marcher (ou y pêcher) donne un combat ou un objet. Une seule à la fois ; elle
// reste jusqu'au combat, au changement de zone ou à une scène. Gardée en mémoire seulement : la sauvegarde du jeu non plus.
import { GEN4_FIRST_SEQ } from '@shared/gen4Songs'
import { badgeFlag } from '@shared/coop/levelCap'
import type { SaveData } from '@shared/mon'
import { sinnohZone } from '@shared/sinnoh'
import { unysSeason } from '@shared/unysSeason'
import { isWaterSpot, SPOT, type UnysSpot, type UnysSpotArt, type UnysSpotAsk, type UnysSpotEntry } from '@shared/unysSpots'
import { readGen5Areas, areaForSeason } from './nds/gen5/gen5Areas'
import type { Gen5Tile } from './nds/gen5/gen5Land'
import { readGen5Layers } from './nds/gen5/gen5Land'
import { readGen5Phenomena, type Gen5Phenomena } from './nds/gen5/gen5Phenomena'
import { SPOT_FRAME_MS, spotModelName, spotStrip } from './nds/gen5/gen5PhenomenaArt'
import { unysFrame, type UnysFrame } from './nds/gen5/unysMap'
import type { NdsRom } from './nds/ndsRom'
import { openSdat } from './nds/sdat'
import { unysRom } from './unysData'
import { unysEncounter, unysTables, type UnysEncounter } from './unysWild'

type Rand = (n: number) => number
const rnd: Rand = (n) => Math.floor(Math.random() * n)

// Objets et chances sur mille, lus dans le code du jeu
const SPOT_BATTLE = { shadow: 200, dust: 400 }
const [FIRE_GEM, GEMS, EVERSTONE] = [548, 17, 229]
const [HEALTH_WING, WINGS, PRETTY_WING] = [565, 6, 571]
const BLOCK = 32 // le voisinage ne sort jamais du bloc du joueur
const [WATER_FLAG, WILD_FLAG, BRIDGE] = [2, 4, 0x20]
// sorte de tache d'une case à rencontres, par sa sorte dans la ROM
const BY_TILE: Record<number, number> = {
  0x04: SPOT.grass, 0x06: SPOT.grass, 0x05: SPOT.darkGrass, 0x07: SPOT.darkGrass, 0x21: SPOT.grassC, 0x22: SPOT.grassC,
  0x08: SPOT.tallGrass, 0x0a: SPOT.dust, 0x3d: SPOT.stillWater, 0x3f: SPOT.water, 0x43: SPOT.water
}
const SOUNDS = ['SEQ_SE_FLD_70', 'SEQ_SE_FLD_70', 'SEQ_SE_FLD_70', 'SEQ_SE_FLD_70', 'SEQ_SE_FLD_73', 'SEQ_SE_FLD_71', 'SEQ_SE_FLD_71', 'SEQ_SE_FLD_72']

export interface Spot extends UnysSpot {
  zone: number
}

let steps = 0
let spot: Spot | null = null
let gift = 0
let effect = false // le combat qui vient vient d'une tache

/** Musique du jeu pour un combat né d'une tache (sauf monstre à musique propre). */
export const SPOT_SONG = 'SEQ_BGM_VS_TSUYOPOKE'
export const unysSpotBattle = (): boolean => effect

export const unysSpotsReset = (): void => void ([steps, spot, gift, effect] = [0, null, 0, false])
export const unysSpotState = (): { steps: number; spot: Spot | null } => ({ steps, spot })
/** Un combat commence, ou un script : la tache disparaît. */
export const unysSpotDrop = (): void => void (spot = null)

/** Sorte de tache que peut porter une case (les couches d'une case : un pont l'emporte) ; undefined : aucune. */
export function spotKindOf(layers: (Gen5Tile | undefined)[]): number | undefined {
  const tiles = layers.filter((t): t is Gen5Tile => !!t)
  if (tiles.some((t) => t.kind === BRIDGE)) return SPOT.shadow
  for (const t of tiles) if (t.flags & WILD_FLAG && (t.flags & WATER_FLAG || !t.blocked) && BY_TILE[t.kind] !== undefined) return BY_TILE[t.kind]
  return undefined
}

/** Les couches de la case (x, y) de la carte jouée. */
function layersAt(rom: NdsRom, f: UnysFrame, x: number, y: number): (Gen5Tile | undefined)[] {
  const b = f.blocks.find((k) => x >= (k.bx - f.x0) * f.side && x < (k.bx - f.x0 + 1) * f.side && y >= (k.bz - f.z0) * f.side && y < (k.bz - f.z0 + 1) * f.side)
  if (!b) return []
  const layers = readGen5Layers(rom, b.land)
  const n = Math.sqrt(layers[0]?.length ?? 0)
  const i = (y - (b.bz - f.z0) * f.side) * n + x - (b.bx - f.x0) * f.side
  return layers.map((l) => l[i])
}

export interface SpotTerrain {
  frame: UnysFrame
  land: boolean // la zone a des rencontres d'herbe qui bouge
  water: boolean // ... d'eau qui bouge
  setting: number
}

/** Ce que la zone permet ; null : aucune tache ici (lieu à rails, aucune table). */
export function spotTerrain(rom: NdsRom, group: number, index: number, season = unysSeason()): SpotTerrain | null {
  const tables = unysTables(rom, group, index, season)
  if (!tables) return null
  const [land, water] = [!!tables.shaking, !!(tables.ripple || tables.fishRipple)]
  if (!land && !water) return null
  const frame = unysFrame(rom, sinnohZone(group, index), season)
  return frame.rails ? null : { frame, land, water, setting: tables.flags > 2 ? 0 : tables.flags }
}

/** Les cases du voisinage qui peuvent s'animer. */
export function spotCandidates(rom: NdsRom, t: SpotTerrain, px: number, py: number, around: Gen5Phenomena['search'][number]): UnysSpot[] {
  const f = t.frame
  const [ox, oz] = [f.x0 * f.side, f.z0 * f.side]
  const clip = (at: number, from: number, to: number): [number, number] => {
    const start = at - (at % BLOCK)
    return [Math.max(start, at + from), Math.min(start + BLOCK - 1, at + to)]
  }
  const [x0, x1] = clip(px + ox, around[0], around[1])
  const [z0, z1] = clip(py + oz, around[2], around[3])
  const out: UnysSpot[] = []
  for (let z = z0; z <= z1; z++)
    for (let x = x0; x <= x1; x++) {
      const kind = spotKindOf(layersAt(rom, f, x - ox, z - oz))
      if (kind === undefined || !(isWaterSpot(kind) ? t.water : t.land)) continue
      out.push({ x: x - ox, y: z - oz, kind })
    }
  return out
}

const hasBadge = (save: SaveData): boolean => save.story.flags.includes(badgeFlag(0, save.region))

/** Un pas : la tache présente, ou celle qui vient de naître. */
export function unysSpotStep(save: SaveData, rom: NdsRom, group: number, index: number, x: number, y: number, rand: Rand = rnd, busy: readonly { x: number; y: number }[] = []): Spot | null {
  effect = false
  const zone = sinnohZone(group, index)
  if (spot && spot.zone !== zone) spot = null
  if (!hasBadge(save)) return null
  const t = spotTerrain(rom, group, index)
  if (!t) return null
  if (spot) return spot
  const rules = readGen5Phenomena(rom)
  const [every, chance] = rules.steps[t.setting]
  if (++steps < every) return null
  if (rand(1000) >= chance * 10) {
    steps = 0
    return null
  }
  // réglage 2 : tout autour ; sinon la moitié gauche, droite, haute ou basse
  const around = rules.search[t.setting === 2 ? 0 : rand(4) + 1]
  const found = spotCandidates(rom, t, x, y, around)
  if (!found.length) return null
  const at = found[rand(found.length)]
  // sous les pieds, ou sous un habitant ou un ami : rien cette fois, et comme le jeu on retire au pas suivant
  if ((at.x === x && at.y === y) || busy.some((b) => b.x === at.x && b.y === at.y)) return null
  steps = 0
  return (spot = { ...at, zone })
}

export const rollWing = (rand: Rand = rnd): number => (rand(1000) < 900 ? HEALTH_WING + Math.floor(rand(WINGS * 100) / 100) : PRETTY_WING)

export function rollDust(rules: Gen5Phenomena, zone: number, rand: Rand = rnd): number {
  const roll = rand(1000)
  if (rules.shardZones.includes(zone)) return rules.shards[Math.floor(roll / 250)]
  if (roll < 100) return rules.stones[Math.floor(rand(1000) / 100)]
  return roll < 950 ? FIRE_GEM + Math.floor(rand(GEMS * 100) / 100) : EVERSTONE
}

/** Ce que donne la tache quand on y arrive : un objet, ou un combat (sur l'eau : la table de l'eau qui bouge). */
export function rollSpot(rules: Gen5Phenomena, at: Spot, rand: Rand = rnd): { item: number } | { table: 'shaking' | 'ripple' } {
  if (at.kind === SPOT.shadow && rand(1000) >= SPOT_BATTLE.shadow) return { item: rollWing(rand) }
  if (at.kind === SPOT.dust && rand(1000) >= SPOT_BATTLE.dust) return { item: rollDust(rules, at.zone, rand) }
  return { table: isWaterSpot(at.kind) ? 'ripple' : 'shaking' }
}

const on = (group: number, index: number, x: number, y: number): Spot | null => (spot && spot.zone === sinnohZone(group, index) && spot.x === x && spot.y === y ? spot : null)

/** Le joueur arrive sur la tache : `enc` est la rencontre prête, que le combat prendra. */
export async function unysSpotEnter(group: number, index: number, x: number, y: number, rand: Rand = rnd): Promise<(UnysSpotEntry & { enc?: UnysEncounter }) | null> {
  const at = on(group, index, x, y)
  const rom = at ? await unysRom() : null
  if (!at || !rom) return null
  spot = null
  const got = rollSpot(readGen5Phenomena(rom), at, rand)
  if ('item' in got) {
    gift = got.item
    return got
  }
  const enc = await unysEncounter(group, index, got.table)
  effect = !!enc
  return enc ? { battle: true, water: got.table === 'ripple', enc } : null
}

/** Canne lancée sur l'eau qui bouge : ça mord toujours, dans la table de pêche des taches. */
export async function unysSpotFish(group: number, index: number, x: number, y: number, roll: boolean): Promise<UnysEncounter | boolean> {
  const at = on(group, index, x, y)
  const rom = at && isWaterSpot(at.kind) ? await unysRom() : null
  if (!rom || !unysTables(rom, group, index)?.fishRipple) return false
  if (!roll) return true
  const enc = await unysEncounter(group, index, 'fishRipple')
  if (enc) [spot, effect] = [null, true]
  return enc ?? false
}

/** L'objet promis par la tache (le script du jeu le demande). */
export const unysSpotGift = (): number => gift

const sounds = new WeakMap<NdsRom, number[]>()
const art = new Map<string, UnysSpotArt | null>()

export function spotArt(rom: NdsRom, group: number, index: number, kind: number, season = unysSeason()): UnysSpotArt | null {
  const zone = unysFrame(rom, sinnohZone(group, index), season).zone
  const outdoor = !!readGen5Areas(rom)[areaForSeason(zone.area, season)]?.outdoor
  const name = spotModelName(kind, season, outdoor)
  let got = art.get(name)
  if (got === undefined) {
    let se = sounds.get(rom)
    if (!se) {
      const names = openSdat(rom).names.seq
      sounds.set(rom, (se = SOUNDS.map((n) => names.indexOf(n))))
    }
    const strip = spotStrip(rom, name)
    got = strip && { ...strip, png: strip.png.toString('base64'), ms: SPOT_FRAME_MS, se: se[kind] < 0 ? -1 : GEN4_FIRST_SEQ + se[kind] }
    art.set(name, got)
  }
  return got
}

/** Demandes de la carte. */
export async function unysSpotAsk(ask: UnysSpotAsk): Promise<unknown> {
  if (ask.op === 'drop') return void unysSpotDrop()
  if (ask.op === 'reset') return void unysSpotsReset() // Vol
  const rom = await unysRom()
  if (!rom) return null
  return ask.op === 'art' ? spotArt(rom, ask.group, ask.index, ask.kind) : null
}
