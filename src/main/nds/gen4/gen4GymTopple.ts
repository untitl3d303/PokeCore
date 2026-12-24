// Chute d'une pile de pneus (arène de Voilaroc) : les morceaux bougent, le nuage de poussière change de dessin
// et tout s'efface en fondu. Les trois animations sont lues dans la ROM et rejouées sur le modèle.
import { g3dBlocks, g3dDict, u16, u32, u8 } from '../../../shared/ds3d/g3d'
import { parseBmd } from '../../../shared/ds3d/mdl0'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import { BAG_STEP } from '../../../shared/sinnohGymMotion'
import { unpacked, type NdsRom } from '../ndsRom'
import { animNamed } from './gen4GymAnim'
import { EFFECTS, type Frame } from './gen4GymArt'

const CONSTANT = 0x20000000
const ALPHA = 16 // place de la transparence parmi les cinq réglages de couleur d'un matériau

/** Transparence (0-31) de chaque matériau à l'image f ; null si le fichier n'est pas une animation de couleurs. */
export function alphaAnim(b: Buffer, name: string): ((f: number) => Map<string, number>) | null {
  const block = g3dBlocks(b).get('MAT0')
  if (block === undefined) return null
  const first = g3dDict(b, block + 8)[0]
  if (first?.name !== name) return null
  const anim = block + u32(b, first.at)
  const frames = u16(b, anim + 4)
  const mats = g3dDict(b, anim + 8).map((m) => ({ name: m.name, info: u32(b, m.at + ALPHA) }))
  return (f) =>
    new Map(
      mats.map(({ name, info }) => {
        const value = info & 0xffff
        const at = Math.floor(Math.min(f, frames - 1) / (1 << (info >>> 30)))
        return [name, (info & CONSTANT ? value : u8(b, anim + value + at)) & 31]
      })
    )
}

/** Une vue de la pile qui s'écroule toutes les `BAG_STEP` images ; undefined si le modèle ne s'anime pas. */
export function toppleFrames(rom: NdsRom, file: number, name: string): Frame[] | undefined {
  const arc = rom.narc(EFFECTS)
  if (!arc[file]) return undefined
  const b = unpacked(arc[file])
  const joint = animNamed(rom, EFFECTS, name, 'joint')
  if (joint?.kind !== 'joint') return undefined
  const dust = animNamed(rom, EFFECTS, name, 'pattern')
  const needle = Buffer.from(name + '\0', 'latin1')
  let alpha: ReturnType<typeof alphaAnim> = null
  for (const f of arc) {
    if (alpha) break
    const u = f.length > 16 ? unpacked(f) : f
    if (u.toString('latin1', 0, 4) === 'BMA0' && u.includes(needle)) alpha = alphaAnim(u, name)
  }
  const at = g3dBlocks(b).get('TEX0')
  const tex = at === undefined ? null : parseTex0(b, at)
  const still = parseBmd(b)

  const frames: Frame[] = []
  for (let f = 0; f < joint.frames; f += BAG_STEP) {
    // le dessin du nuage à cette image, rangé sous le nom que le modèle demande
    const swaps = [...(dust?.kind === 'pattern' ? dust.at(f) : [])].flatMap(([material, key]) => {
      const own = still?.parts.find((p) => p.material === material)?.textureName
      const t = tex?.textures.findIndex((x) => x.name === key.tex) ?? -1
      const p = tex?.palettes.findIndex((x) => x.name === key.pal) ?? -1
      return own && t >= 0 && p >= 0 ? [{ own, t, p }] : []
    })
    const textures = tex && swaps.length
      ? {
          textures: swaps.map((s) => ({ ...tex.textures[s.t], name: s.own })),
          palettes: swaps.map((s) => ({ ...tex.palettes[s.p], name: `${s.own}_pl` })),
          decode: (t: number) => tex.decode(swaps[t].t, swaps[t].p)
        }
      : undefined
    const model = parseBmd(b, { pose: joint.at(f), textures })
    if (!model) continue
    const seen = alpha?.(f)
    frames.push({ model: seen ? { ...model, parts: model.parts.map((p) => ({ ...p, alpha: seen.get(p.material) ?? p.alpha })) } : model })
  }
  return frames.length ? frames : undefined
}
