// Images des plants de baies de Platine, toutes désignées par des tables du programme (retrouvées par leur forme) :
// baie et stade -> apparence -> planche ; cadence de l'animation ; petit modèle 3D de la terre selon l'humidité.
// Le paillis n'a pas d'image dans le jeu, la terre vide non plus (elle est dessinée dans la carte).
// Placement comme un personnage : bas de l'image au bas de la case, centrée en largeur.
import type { SpriteSheet } from '../../../shared/maps'
import { BERRY_COUNT, BERRY_STAGE, SOIL } from '../../../shared/sinnohBerries'
import { unpacked, type NdsRom } from '../ndsRom'
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'
import { MMODEL, overworldImages, spriteTable, type Image } from './gen4Overworld'
import { EFFECTS, gymModel } from './gen4GymArt'
import { drawModel } from './gen4PropSheet'
import { toSheet } from './sinnohSheets'

const FIRST_LOOK = 0x1000 // les apparences des plants sont au-dessus des personnages
const SOIL_NAME = 'seed_ground'
const FPS = 30 // cadence du monde dans le jeu

interface BerryLooks {
  sprout: number // jeune pousse, commune à toutes les baies
  table: [number, number, number][] // par baie : grandit, fleur, fruits
  stepMs: number // durée de chacune des 2 poses
  soil: number[] // fichier du modèle par humidité (SOIL)
}

// 64 lignes de 3 apparences, toutes différentes et connues de la table des planches.
function findBerryTable(code: Buffer, looks: Map<number, number>): BerryLooks['table'] | null {
  const n = BERRY_COUNT * 3
  let run: number[] = []
  for (let o = 0; o + 4 <= code.length; o += 4) {
    const v = code.readUInt32LE(o)
    if (v >= FIRST_LOOK && looks.has(v) && !run.includes(v)) run.push(v)
    else run = []
    if (run.length === n) return Array.from({ length: BERRY_COUNT }, (_, i) => [run[i * 3], run[i * 3 + 1], run[i * 3 + 2]])
  }
  return null
}

// Cadence : fiche {apparence, modèle, suite d'images, pointeur vers {début, fin, type}} de la jeune pousse.
function findPeriod(code: Buffer, base: number, look: number): number {
  for (let o = 0; o + 16 <= code.length; o += 4) {
    if (code.readUInt32LE(o) !== look || code.readUInt32LE(o + 4) > 64 || code.readUInt32LE(o + 8) > 64) continue
    const anim = code.readUInt32LE(o + 12) - base
    if (anim < 0 || anim + 12 > code.length || code.readUInt32LE(anim) !== 0) continue
    const end = code.readUInt32LE(anim + 4)
    if (end > 0 && end < 600) return end
  }
  throw new Error('cadence des plants introuvable')
}

// Trois numéros de modèles qui se suivent à rebours : très sèche, sèche, humide.
function findSoil(code: Buffer, isSoil: (file: number) => boolean): number[] | null {
  for (let o = 0; o + 12 <= code.length; o += 4) {
    const a = code.readUInt32LE(o)
    const b = code.readUInt32LE(o + 4)
    const c = code.readUInt32LE(o + 8)
    if (b === a - 1 && c === a - 2 && [a, b, c].every(isSoil)) return [a, b, c]
  }
  return null
}

const cache = new WeakMap<NdsRom, BerryLooks>()

export function berryLooks(rom: NdsRom): BerryLooks {
  const known = cache.get(rom)
  if (known) return known
  const looks = spriteTable(rom)
  const files = rom.narc(EFFECTS)
  const isSoil = (n: number): boolean => n < files.length && files[n].length > 4 && unpacked(files[n]).includes(SOIL_NAME)
  for (let k = 0; k < overlayCount(rom); k++) {
    const code = readOverlay(rom, k)
    const table = findBerryTable(code, looks)
    if (!table) continue
    const soil = findSoil(code, isSoil)
    const used = new Set(table.flat())
    const sprout = Math.min(...[...looks.keys()].filter((l) => l >= FIRST_LOOK && !used.has(l)))
    if (!soil || !looks.has(sprout)) break
    const out: BerryLooks = { sprout, table, soil, stepMs: (findPeriod(code, overlayAddress(rom, k), sprout) * 1000) / FPS / 2 }
    cache.set(rom, out)
    return out
  }
  throw new Error('images des plants introuvables')
}

/** Apparence du plant ; 0 = rien au-dessus de la terre (vide ou graine). */
export function berryLook(rom: NdsRom, berry: number, stage: number): number {
  const { sprout, table } = berryLooks(rom)
  const row = table[berry - 1]
  if (!row || stage < BERRY_STAGE.sprouted || stage > BERRY_STAGE.fruit) return 0
  return stage === BERRY_STAGE.sprouted ? sprout : row[stage - BERRY_STAGE.growing]
}

/** Les 2 poses du plant, images brutes (16 x 16 pour la pousse, 16 x 32 ensuite). */
export function berryImages(rom: NdsRom, berry: number, stage: number): Image[] {
  const look = berryLook(rom, berry, stage)
  const file = look ? spriteTable(rom).get(look) : undefined
  if (file === undefined || !rom.narc(MMODEL)[file]) return []
  return overworldImages(rom, file)
}

export interface BerryPlantArt {
  look: number
  sheet: SpriteSheet // 2 images côte à côte, à alterner
  stepMs: number
}

export function berryPlantArt(rom: NdsRom, berry: number, stage: number): BerryPlantArt | null {
  const images = berryImages(rom, berry, stage)
  if (!images.length) return null
  return { look: berryLook(rom, berry, stage), sheet: toSheet(images), stepMs: berryLooks(rom).stepMs }
}

/** Terre d'un plant garni (stade 1 et plus), dessinée sous le plant. `soil` : soilOf(plant). */
export function berrySoilSheet(rom: NdsRom, soil: number): SpriteSheet | null {
  const file = berryLooks(rom).soil[soil] ?? berryLooks(rom).soil[SOIL.moist]
  const model = gymModel(rom, EFFECTS, file)
  return model ? drawModel(model) : null
}
