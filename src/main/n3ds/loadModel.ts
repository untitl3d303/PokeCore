// « Charger tel modèle » : modèle, textures et mouvements décodés, gardés en cache sur disque (hors dépôt).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { deserialize, serialize } from 'v8'
import { MODEL_MAGIC, parseModel } from '../../shared/n3ds/gfModel'
import { MOTION_MAGIC, parseMotion } from '../../shared/n3ds/gfMotion'
import { parseTexture, TEXTURE_MAGIC } from '../../shared/n3ds/gfTexture'
import type { Model, Motion, Texture } from '../../shared/n3ds/types'
import { openGarc } from './garc'
import { readPack } from './pack'
import { MODELS, PER_MODEL, type MonEntry } from './monIndex'
import type { Rom3ds } from './rom'

/** à augmenter quand le décodage change */
export const N3DS_CACHE_VERSION = 1

export type MotionSet = 'battle' | 'care' | 'field'
const MOTION_FILE: Record<MotionSet, number> = { battle: 4, care: 5, field: 6 }

export interface LoadedModel {
  model: Model
  shadow: Model | null
  textures: Record<string, Texture>
  /** mouvements par numéro d'emplacement ; null = emplacement vide */
  motions: (Motion | null)[]
}

export interface LoadOptions {
  shiny?: boolean
  motions?: MotionSet
  /** dossier de cache (userData/pokecoop-cache) ; sans lui, rien n'est écrit */
  cacheDir?: string
}

const isMagic = (b: Uint8Array | undefined, magic: number): boolean =>
  !!b && b.length > 4 && (b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24)) >>> 0 === magic

/** textures d'un conteneur, rangées par nom */
export function readTextures(parts: Uint8Array[], into: Record<string, Texture> = {}): Record<string, Texture> {
  for (const p of parts)
    if (isMagic(p, TEXTURE_MAGIC) && String.fromCharCode(...p.subarray(8, 15)) === 'texture') {
      const t = parseTexture(p)
      into[t.name] = t
    }
  return into
}

/** null quand le modèle n'a pas de données (emplacement vide dans la ROM) */
export function loadModel(rom: Rom3ds, index: number, options: LoadOptions = {}): LoadedModel | null {
  const set = options.motions ?? 'battle'
  const dir = options.cacheDir ? join(options.cacheDir, rom.id, `n3ds-v${N3DS_CACHE_VERSION}`) : null
  const file = dir ? join(dir, `model-${index}${options.shiny ? '-shiny' : ''}-${set}.bin`) : null
  if (file && existsSync(file)) {
    try {
      return deserialize(readFileSync(file)) as LoadedModel
    } catch {
      // cache abîmé : on relit la ROM
    }
  }
  const garc = openGarc(rom, MODELS)
  const first = 1 + index * PER_MODEL
  if (index < 0 || first + PER_MODEL > garc.count) throw new Error(`modèle ${index} absent`)
  const parts = (k: number): Buffer[] => (garc.subs(first + k).length ? (readPack(garc.get(first + k))?.parts ?? []) : [])
  const [main, shadow] = parts(0)
  if (!isMagic(main, MODEL_MAGIC)) return null
  const loaded: LoadedModel = {
    model: parseModel(main),
    shadow: isMagic(shadow, MODEL_MAGIC) ? parseModel(shadow) : null,
    textures: readTextures(parts(options.shiny ? 2 : 1)),
    motions: parts(MOTION_FILE[set]).map((p) => (isMagic(p, MOTION_MAGIC) ? parseMotion(p) : null))
  }
  if (file && dir) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(file + '.tmp', serialize(loaded))
    renameSync(file + '.tmp', file)
  }
  return loaded
}

/** le modèle d'une entrée de l'index, avec les mouvements de la base pour les emplacements qu'il n'a pas */
export function loadMon(rom: Rom3ds, entry: MonEntry, options: LoadOptions = {}): LoadedModel {
  const loaded = loadModel(rom, entry.shown, options)
  if (!loaded) throw new Error(`modèle ${entry.shown} vide`)
  if (loaded.motions[0] || entry.base === entry.shown) return loaded
  const base = loadModel(rom, entry.base, options)
  if (!base) return loaded
  const bones = new Set(loaded.model.bones.map((b) => b.name))
  const fits = (m: Motion | null): Motion | null => (m && m.bones.every((b) => bones.has(b.bone)) ? m : null)
  const length = Math.max(loaded.motions.length, base.motions.length)
  return { ...loaded, motions: Array.from({ length }, (_, i) => loaded.motions[i] ?? fits(base.motions[i] ?? null)) }
}
