// Images des pièces animées des arènes : les animations (morceaux qui bougent, changement d'image) sont lues
// dans la ROM et rejouées sur le modèle, une image sur `step`.
import { parseAnim, type ModelAnim } from '../../../shared/ds3d/anim'
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { parseBmd } from '../../../shared/ds3d/mdl0'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import { BAG_STEP } from '../../../shared/sinnohGymMotion'
import { unpacked, type NdsRom } from '../ndsRom'
import { toppleFrames } from './gen4GymTopple'
import { BUILD, EFFECTS, modelNamed, type Frame, type PieceSpec } from './gen4GymArt'

/** Animation d'une archive qui porte ce nom. */
export function animNamed(rom: NdsRom, narc: string, name: string, kind: ModelAnim['kind']): ModelAnim | null {
  const needle = Buffer.from(name + '\0', 'latin1')
  for (const f of rom.narc(narc)) {
    if (f.length < 16) continue
    const b = unpacked(f)
    const tag = b.toString('latin1', 0, 4)
    if ((tag !== 'BCA0' && tag !== 'BTP0') || !b.includes(needle)) continue
    const a = parseAnim(b)
    if (a?.kind === kind) return a
  }
  return null
}

/** Une vue du modèle par pose de l'animation. */
export function posedFrames(rom: NdsRom, narc: string, file: number, anim: ModelAnim | null, step: number): Frame[] | undefined {
  const data = rom.narc(narc)[file]
  if (!data || anim?.kind !== 'joint') return undefined
  const b = unpacked(data)
  const frames: Frame[] = []
  for (let f = 0; f < anim.frames; f += step) {
    const model = parseBmd(b, { pose: anim.at(f) })
    if (model) frames.push({ model })
  }
  return frames.length ? frames : undefined
}

/** Une vue du modèle (à une seule texture) par image de l'animation de texture n° `anim` de la liste du décor. */
export function patternFrames(rom: NdsRom, model: Buffer, anim: ModelAnim | null): Frame[] | undefined {
  if (anim?.kind !== 'pattern') return undefined
  const b = unpacked(model)
  const at = g3dBlocks(b).get('TEX0')
  if (at === undefined) return undefined
  const tex = parseTex0(b, at)
  const first = tex.textures[0]?.name
  const pal = tex.palettes[0]?.name
  const frames: Frame[] = []
  for (let f = 0; f < anim.frames; f++) {
    const key = [...anim.at(f).values()][0]
    const t = tex.textures.findIndex((x) => x.name === key?.tex)
    const p = tex.palettes.findIndex((x) => x.name === key?.pal)
    const posed = t >= 0 && p >= 0 ? parseBmd(b, { textures: { textures: [{ ...tex.textures[t], name: first }], palettes: [{ ...tex.palettes[p], name: pal }], decode: () => tex.decode(t, p) } }) : parseBmd(b)
    if (posed) frames.push({ model: posed })
  }
  return frames.length ? frames : undefined
}

/** Animations de décor liées à un modèle par la liste du jeu (boutons d'arène). */
export function listedAnim(rom: NdsRom, model: number): ModelAnim | null {
  const rec = rom.files.has('arc/bm_anime_list.narc') ? rom.narc('arc/bm_anime_list.narc')[model] : undefined
  if (!rec) return null
  for (let o = 4; o + 4 <= rec.length; o += 4) {
    const file = rom.narc('arc/bm_anime.narc')[rec.readInt32LE(o)]
    const a = file ? parseAnim(unpacked(file)) : null
    if (a) return a
  }
  return null
}

/** Les trois boutons (niveau d'eau 2, 1, 0), enfoncés image par image. */
export function buttonSpecs(rom: NdsRom): Record<string, PieceSpec> {
  const specs: Record<string, PieceSpec> = {}
  for (const [level, name] of [[2, 'r04_b1'], [1, 'r04_b2'], [0, 'r04_b3']] as const) {
    const file = modelNamed(rom, BUILD, name)
    if (file >= 0) specs[`button${level}`] = [BUILD, file, patternFrames(rom, rom.narc(BUILD)[file], listedAnim(rom, file))]
  }
  return specs
}

/** Balancements du sac selon le côté frappé (sur place et lancé) et chute de la pile de pneus. */
export function swingSpecs(rom: NdsRom): Record<string, PieceSpec> {
  const specs: Record<string, PieceSpec> = {}
  const bag = modelNamed(rom, EFFECTS, 'gym07_sandbag')
  for (const side of ['u', 'd', 'l', 'r'])
    for (const [key, anim] of [['near', 'sandbag01_'], ['far', 'sandbag02_']] as const) {
      const frames = posedFrames(rom, EFFECTS, bag, animNamed(rom, EFFECTS, anim + side, 'joint'), BAG_STEP)
      if (frames) specs[`${key}${side}`] = [EFFECTS, bag, frames]
    }
  const pile = modelNamed(rom, EFFECTS, 'gym07_woodbox')
  const fall = pile >= 0 ? toppleFrames(rom, pile, 'gym07_woodbox') : undefined
  if (fall) specs.topple = [EFFECTS, pile, fall]
  return specs
}
