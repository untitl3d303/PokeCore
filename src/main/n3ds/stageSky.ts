// Ciel des combats : une archive à part (paquet « SB ») tient les modèles du dôme (soleil, ciel clair, couvert,
// nuit, nuages) et leurs mouvements. Reconnue à son contenu, comme les terrains.
import { MOTION_MAGIC } from '../../shared/n3ds/gfMotion'
import { parseTexture } from '../../shared/n3ds/gfTexture'
import { parseStageModel } from '../../shared/n3ds/stageModel'
import { parseStageMotion } from '../../shared/n3ds/stageMotion'
import { parseModelPack } from '../../shared/n3ds/stagePack'
import type { SkyPart, SkyPartName, StageMotion } from '../../shared/n3ds/stageTypes'
import type { Texture } from '../../shared/n3ds/types'
import { openGarc } from './garc'
import { readPack, type Pack } from './pack'
import type { Rom3ds } from './rom'

const found = new WeakMap<Rom3ds, Pack>()

function skyPack(rom: Rom3ds): Pack {
  const known = found.get(rom)
  if (known) return known
  for (const f of rom.files) {
    // petite archive d'une seule entrée
    if (!f.path.startsWith('a/') || f.size > 0x100000 || rom.read(f.offset, 4).toString('latin1') !== 'CRAG') continue
    const garc = openGarc(rom, f.path)
    if (garc.count !== 1) continue
    const pack = readPack(garc.get(0))
    if (pack?.magic !== 'SB' || !pack.parts[0]) continue
    if (!parseModelPack(pack.parts[0])?.textures.some((t) => t.name.startsWith('sky_'))) continue
    found.set(rom, pack)
    return pack
  }
  throw new Error('ciel des combats introuvable')
}

export function loadSky(rom: Rom3ds): Record<SkyPartName, SkyPart> {
  const { parts } = skyPack(rom)
  const motions = parts.filter((p) => p.length > 4 && p.readUInt32LE(0) === MOTION_MAGIC)
  const out: Partial<Record<SkyPartName, SkyPart>> = {}
  for (const bytes of parts) {
    const pack = parseModelPack(bytes)
    if (!pack?.models.length) continue
    const name = pack.models[0].name.replace(/^sky_/, '') as SkyPartName
    const { model, order } = parseStageModel(pack.models[0].data, pack.fragmentShaders)
    const textures: Record<string, Texture> = {}
    for (const t of pack.textures) {
      const texture = parseTexture(t.data)
      textures[texture.name] = texture
    }
    // un mouvement appartient au morceau dont il nomme les matières ou les os
    const own: StageMotion[] = motions
      .map((m) => parseStageMotion(m, order))
      .filter(
        (m) =>
          m.materials.some((t) => model.materialNames.includes(t.material)) ||
          m.colors.some((t) => model.materialNames.includes(t.material)) ||
          m.bones.some((t) => model.bones.some((b) => b.name === t.bone))
      )
    out[name] = { name, model, textures, motions: own }
  }
  return out as Record<SkyPartName, SkyPart>
}
