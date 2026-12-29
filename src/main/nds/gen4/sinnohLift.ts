// Plateforme élévatrice d'une salle de Platine : place lue dans le terrain, image dessinée depuis son modèle.
import type { DsLiftData } from '../../../shared/dsLift'
import { isHgss } from '../hgss/hgssRom'
import type { NdsRom } from '../ndsRom'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import { addedModel, landScene } from './gen4Area'
import { drawPiece } from './gen4GymArt'
import { readMatrix, readZoneHeaders } from './gen4Maps'
import { readZone, zoneBlocks } from './gen4Zone'
import { PLATFORMS } from './ops/shakes'

const LEAGUE = [176, 178, 180, 182, 184, 185] // une fois en haut, la plateforme n'en redescend plus

// Île de Fer, B2 : le plancher n'est pas dans le terrain, le jeu l'ajoute au même endroit que sa cage (cordes, fixe)
const CAGE = 'd24_o01'
const FLOOR = 'lift_base01'

interface Spot { x: number; y: number; at: [number, number]; model: DsModel }

/** Où est la plateforme de la zone (cases et pixels de la carte) ; null hors des salles qui en ont une. */
export function liftSpot(rom: NdsRom, zone: number): Spot | null {
  if (isHgss(rom) || !PLATFORMS[zone]) return null
  const header = readZoneHeaders(rom)[zone]
  const matrix = readMatrix(rom, header.matrix)
  const { originX, originZ } = readZone(rom, header)
  for (const b of zoneBlocks(matrix, zone)) {
    const scene = landScene(rom, b.land, header.area)
    const placed = scene.find((p) => p.lift) ?? scene.find((p) => p.model.name === CAGE)
    const model = placed?.lift ? placed.model : placed && addedModel(rom, header.area, FLOOR)
    if (!placed || !model) continue
    const at: [number, number] = [(b.x * 32 + 16 - originX) * 16 + placed.pos[0], (b.z * 32 + 16 - originZ) * 16 + placed.pos[2]]
    return { x: Math.floor(at[0] / 16) - 1, y: Math.floor(at[1] / 16), at, model }
  }
  return null
}

/** `heights` : hauteur du sol de chaque case, en unités du jeu. */
export function liftData(rom: NdsRom, zone: number, heights: (x: number, y: number) => number): DsLiftData | undefined {
  const spot = liftSpot(rom, zone)
  if (!spot) return undefined
  const { x, y, at, model } = spot
  return { zone, x, y, at, low: heights(x + 1, y), high: heights(x + 1, y - 1), oneWay: LEAGUE.includes(zone), piece: drawPiece(model) ?? undefined }
}
