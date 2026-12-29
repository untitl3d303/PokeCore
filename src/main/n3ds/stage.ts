// Terrains de combat : l'archive est reconnue à son contenu, chaque terrain décodé puis gardé en cache disque.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { deserialize, serialize } from 'v8'
import { parseTexture } from '../../shared/n3ds/gfTexture'
import { MOTION_MAGIC } from '../../shared/n3ds/gfMotion'
import { parseModelPack, type ModelPack } from '../../shared/n3ds/stagePack'
import { parseStageModel } from '../../shared/n3ds/stageModel'
import { parseStageMotion } from '../../shared/n3ds/stageMotion'
import { stageLayers, type StageLayers } from '../../shared/n3ds/stageScene'
import type { Stage, StageInfo, StageMotion, StageVariant } from '../../shared/n3ds/stageTypes'
import type { Texture } from '../../shared/n3ds/types'
import { openGarc, type Garc } from './garc'
import { readPack } from './pack'
import type { Rom3ds } from './rom'

/** à augmenter quand le décodage change */
export const STAGE_CACHE_VERSION = 2

const NAME = /^btl_([A-Z])_(.+)$/

/** paquet de modèles et mouvements d'une entrée ; null si ce n'est pas un terrain */
export function stageEntry(garc: Garc, id: number): { pack: ModelPack; parts: Buffer[] } | null {
  if (!garc.subs(id).length) return null
  const parts = readPack(garc.get(id))?.parts
  if (!parts?.[0]) return null
  const pack = parseModelPack(parts[0])
  return pack && pack.models.length && NAME.test(pack.models[0].name) ? { pack, parts } : null
}

const found = new WeakMap<Rom3ds, { garc: Garc; list: StageInfo[] }>()

function archive(rom: Rom3ds): { garc: Garc; list: StageInfo[] } {
  const known = found.get(rom)
  if (known) return known
  // l'archive dont les premières entrées sont des modèles « btl_X_lieu »
  for (const f of rom.files) {
    if (!f.path.startsWith('a/')) continue
    if (rom.read(f.offset, 4).toString('latin1') !== 'CRAG') continue
    const garc = openGarc(rom, f.path)
    const first = garc.count ? garc.subs(0)[0] : undefined
    if (!first || first.size > 0x400000) continue
    if (!stageEntry(garc, 0)) continue
    const list: StageInfo[] = []
    for (let id = 0; id < garc.count; id++) {
      const e = stageEntry(garc, id)
      if (!e) continue
      const name = e.pack.models[0].name
      const [, variant, place] = NAME.exec(name)!
      list.push({ id, name, variant: variant as StageVariant, place })
    }
    const out = { garc, list }
    found.set(rom, out)
    return out
  }
  throw new Error('archive des terrains de combat introuvable')
}

export function listStages(rom: Rom3ds): StageInfo[] {
  return archive(rom).list
}

export function stageArchivePath(rom: Rom3ds): string {
  return archive(rom).garc.path
}

export function decodeStage(info: StageInfo, pack: ModelPack, parts: Buffer[]): Stage {
  const { model, order } = parseStageModel(pack.models[0].data, pack.fragmentShaders)
  const textures: Record<string, Texture> = {}
  for (const t of pack.textures) {
    const texture = parseTexture(t.data)
    textures[texture.name] = texture
  }
  const motions: Record<number, StageMotion> = {}
  parts.forEach((p, slot) => {
    if (slot && p.length > 4 && p.readUInt32LE(0) === MOTION_MAGIC) motions[slot] = parseStageMotion(p, order)
  })
  return { ...info, model, textures, motions }
}

/** `cacheDir` : userData/pokecoop-cache ; sans lui, rien n'est écrit */
export function loadStage(rom: Rom3ds, id: number, options: { cacheDir?: string } = {}): Stage {
  const dir = options.cacheDir ? join(options.cacheDir, rom.id, `n3ds-stage-v${STAGE_CACHE_VERSION}`) : null
  const file = dir ? join(dir, `stage-${id}.bin`) : null
  if (file && existsSync(file)) {
    try {
      return deserialize(readFileSync(file)) as Stage
    } catch {
      // cache abîmé : on relit la ROM
    }
  }
  const { garc, list } = archive(rom)
  const info = list.find((s) => s.id === id)
  const entry = info && stageEntry(garc, id)
  if (!info || !entry) throw new Error(`terrain ${id} absent`)
  const stage = decodeStage(info, entry.pack, entry.parts)
  if (file && dir) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(file + '.tmp', serialize(stage))
    renameSync(file + '.tmp', file)
  }
  return stage
}

export interface Scene extends StageLayers {
  /** couches à dessiner, dans l'ordre de `layers` */
  stages: Stage[]
}

/** tout ce qu'il faut pour un combat sur le terrain `id` (le ciel se charge à part, stageSky.loadSky) */
export function loadScene(rom: Rom3ds, id: number, options: { cacheDir?: string } = {}): Scene {
  const scene = stageLayers(listStages(rom), id)
  return { ...scene, stages: scene.layers.map((s) => loadStage(rom, s, options)) }
}
