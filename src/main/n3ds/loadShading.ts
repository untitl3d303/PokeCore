// Shaders et liens des matières d'un modèle : le complément de loadModel pour l'affichage.
import { parseMaterialLinks, parseShaderPack, type Shading } from '../../shared/n3ds/gfShader'
import { openGarc } from './garc'
import { readPack } from './pack'
import { MODELS, PER_MODEL } from './monIndex'
import type { Rom3ds } from './rom'

export function loadShading(rom: Rom3ds, index: number): Shading {
  const garc = openGarc(rom, MODELS)
  const first = 1 + index * PER_MODEL
  const parts = garc.subs(first).length ? (readPack(garc.get(first))?.parts ?? []) : []
  const shading: Shading = { shaders: [], materials: parts[0] ? parseMaterialLinks(parts[0]) : {} }
  for (const p of parts) shading.shaders.push(...parseShaderPack(p))
  return shading
}
