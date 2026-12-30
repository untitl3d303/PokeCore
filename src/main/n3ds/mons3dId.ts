// Ce qui choisit les données d'un modèle lu, pour le nom de son fichier gardé (voir mons3dCache).
import type { DiskId } from '../../shared/mons3d'
import { N3DS_CACHE_VERSION } from './loadModel'
import type { Rom3ds } from './rom'

export function diskId(rom: Rom3ds, entry: { shown: number; base: number }, shiny: boolean): DiskId {
  return { rom: rom.id, id: `r${N3DS_CACHE_VERSION}-${entry.shown}-${entry.base}-${shiny ? 1 : 0}` }
}
