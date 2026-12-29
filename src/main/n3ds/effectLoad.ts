// « Charger tel effet » : séquence de a/0/8/8 et toutes ses ressources de a/0/8/7, avec cache sur disque (hors dépôt).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { deserialize, serialize } from 'v8'
import { BALL_RESOURCE, readBallCode } from '../../shared/n3ds/ballEffect'
import { CMD, zSequence } from '../../shared/n3ds/effectCommands'
import { parseParticles, SPBD_MAGIC } from '../../shared/n3ds/effectParticles'
import { params, parseSequence } from '../../shared/n3ds/effectSequence'
import type { Effect, EffectModel } from '../../shared/n3ds/effectTypes'
import { MOTION_MAGIC } from '../../shared/n3ds/gfMotion'
import { parseTexture } from '../../shared/n3ds/gfTexture'
import { parseStageModel } from '../../shared/n3ds/stageModel'
import { parseStageMotion } from '../../shared/n3ds/stageMotion'
import { parseModelPack } from '../../shared/n3ds/stagePack'
import { loadBallEffect } from './ballEffect'
import { openGarc, type Garc } from './garc'
import type { Rom3ds } from './rom'

export const SEQUENCES = 'a/0/8/8'
export const RESOURCES = 'a/0/8/7'
/** à augmenter quand le décodage change */
export const EFFECT_CACHE_VERSION = 5

const magic = (b: Uint8Array): number => (b.length < 4 ? 0 : (b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24)) >>> 0)

export function readEffectModel(bytes: Uint8Array): EffectModel | null {
  const pack = parseModelPack(bytes)
  if (!pack || !pack.models.length) return null
  const out: EffectModel = { name: pack.models[0].name, models: [], textures: {}, order: {} }
  for (const t of pack.textures) {
    const texture = parseTexture(t.data)
    out.textures[texture.name] = texture
  }
  for (const m of pack.models) {
    const parsed = parseStageModel(m.data, pack.fragmentShaders)
    out.models.push(parsed.model)
    Object.assign(out.order, parsed.order)
  }
  return out
}

export interface EffectArchives {
  sequences: Garc
  resources: Garc
}

export const openEffects = (rom: Rom3ds): EffectArchives => ({ sequences: openGarc(rom, SEQUENCES), resources: openGarc(rom, RESOURCES) })

export function readEffect(archives: EffectArchives, id: number): Effect {
  const { sequences } = archives
  if (id < 0 || id >= sequences.count) throw new Error(`effet ${id} absent`)
  const sequence = parseSequence(sequences.get(id))
  if (sequence.error) throw new Error(`effet ${id} : ${sequence.error}`)
  return readResources(archives, { id, sequence, particles: {}, models: {}, motions: {}, missing: [] })
}

/** lit les ressources que la séquence cite */
export function readResources({ resources }: EffectArchives, effect: Effect): Effect {
  const { sequence } = effect
  const wanted = (code: number): number[] => [...new Set(sequence.commands.filter((c) => c.code === code).map((c) => params(c).int(0)))]
  const load = (numbers: number[], read: (n: number, bytes: Uint8Array) => boolean): void => {
    for (const n of numbers) {
      let ok = false
      try {
        ok = n >= 0 && n < resources.count && resources.subs(n).length > 0 && read(n, resources.get(n))
      } catch {
        ok = false
      }
      if (!ok) effect.missing.push(n)
    }
  }
  load(wanted(CMD.particle), (n, b) => {
    if (magic(b) !== SPBD_MAGIC) return false
    effect.particles[n] = parseParticles(b)
    return true
  })
  load([...new Set([...wanted(CMD.model), ...wanted(CMD.cloud)])].filter((n) => n !== BALL_RESOURCE), (n, b) => {
    const model = readEffectModel(b)
    if (model) effect.models[n] = model
    return !!model
  })
  const order = Object.assign({}, ...Object.values(effect.models).map((m) => m.order)) as Record<string, number[]>
  load(wanted(CMD.modelMotion), (n, b) => {
    if (magic(b) !== MOTION_MAGIC) return false
    effect.motions[n] = parseStageMotion(b, order)
    return true
  })
  return effect
}

export interface EffectLoadOptions {
  /** dossier de cache (userData/pokecoop-cache) ; sans lui, rien n'est écrit */
  cacheDir?: string
}

/** `number` : numéro d'attaque (1 à 728), ou d'un effet commun (voir effectCommands) */
export function loadEffect(rom: Rom3ds, number: number, options: EffectLoadOptions = {}): Effect {
  const id = zSequence(number)
  const dir = options.cacheDir ? join(options.cacheDir, rom.id, `n3ds-fx-v${EFFECT_CACHE_VERSION}`) : null
  const file = dir && !readBallCode(number) ? join(dir, `effect-${id}.bin`) : null
  if (file && existsSync(file)) {
    try {
      return deserialize(readFileSync(file)) as Effect
    } catch {
      // cache abîmé : on relit la ROM
    }
  }
  const ball = readBallCode(number)
  const effect = ball ? loadBallEffect(rom, id, ball) : readEffect(openEffects(rom), id)
  // le grain d'opacité n'est appliqué qu'aux lancers de Ball : les attaques, validées sans, ne changent pas
  if (!ball) for (const set of Object.values(effect.particles)) for (const e of set.emitters) delete e.mask
  if (file && dir) {
    mkdirSync(dir, { recursive: true })
    writeFileSync(file + '.tmp', serialize(effect))
    renameSync(file + '.tmp', file)
  }
  return effect
}
