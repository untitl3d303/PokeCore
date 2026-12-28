// Salle des générateurs du Repaire Rocket : les trois machines, en marche (animation 0) ou à l'arrêt (animation 1)
// selon le drapeau de leur Électrode. Numéros de modèles, d'animations et de drapeaux lus dans la décompilation
// (supposés, à vérifier en image) ; une machine introuvable garde l'image de la carte.
import type { ModelAnim } from '../../../shared/ds3d/anim'
import type { DsModel } from '../../../shared/ds3d/mdl0'
import type { JohtoGenerator, JohtoProps } from '../../../shared/johtoProps'
import { sinnohFlag } from '../../../shared/sinnohFlags'
import { parseAnim } from '../../../shared/ds3d/anim'
import { encodePngRgba } from '../../png'
import type { NdsRom } from '../ndsRom'
import { areaOf, posedModel } from '../gen4/gen4Area'
import { changed, draw, type Block } from './hgssDecor'
import { HGSS_ROOM_ANIMS, HGSS_ROOM_MODELS } from './hgssRom'

const MACHINES = [149, 152, 153]
const OFF_FLAG = 0x96b // puis les deux suivants, un par machine
const STEPS = 4 // images de la marche

function animOf(rom: NdsRom, area: number, id: number, which: number): ModelAnim | null {
  const list = areaOf(rom, area).build === HGSS_ROOM_MODELS ? HGSS_ROOM_ANIMS : 'arc/bm_anime_list.narc'
  const rec = rom.narc(list)[id]
  if (!rec || rec.length < 20) return null
  const file = rom.narc('arc/bm_anime.narc')[rec.readInt32LE(rec.length - 16 + which * 4)]
  return file ? parseAnim(file) : null
}

// le modèle à l'image `f` : morceaux, défilements et images de texture
function at(rom: NdsRom, area: number, id: number, which: number, anim: ModelAnim, f: number): DsModel | null {
  const base = posedModel(rom, area, id, `machine${which}:${f}`, anim.kind === 'joint' ? anim.at(f) : undefined)
  if (!base) return null
  if (anim.kind === 'uv') {
    const shifts = anim.at(f)
    return { ...base, parts: base.parts.map((p) => {
      const s = shifts.get(p.material)
      return s ? { ...p, uv: p.uv.map((v, i) => (i % 2 ? v * s[1] + s[3] : v * s[0] + s[2])) } : p
    }) }
  }
  const tex = areaOf(rom, area).propTex
  if (anim.kind !== 'pattern' || !tex) return base
  const now = anim.at(f)
  const textures = [...base.textures]
  const parts = base.parts.map((p) => {
    const want = now.get(p.material)
    const t = want ? tex.textures.findIndex((x) => x.name === want.tex) : -1
    const rgba = want && t >= 0 ? tex.decode(t, Math.max(0, tex.palettes.findIndex((x) => x.name === want.pal))) : null
    if (!rgba) return p
    return { ...p, texture: textures.push({ w: tex.textures[t].w, h: tex.textures[t].h, rgba }) - 1 }
  })
  return { ...base, parts, textures }
}

function machine(rom: NdsRom, blocks: Block[], id: number, flag: number): JohtoGenerator | null {
  const block = blocks.find((b) => b.list.some((i) => i.p.prop === id))
  if (!block) return null
  const render = (which: number, anim: ModelAnim, f: number): Uint8Array | null => {
    const model = at(rom, block.area, id, which, anim, f)
    if (!model) return null
    const list = block.list.map((i) => (i.p.prop === id ? { ...i, p: { ...i.p, model }, motion: null } : i))
    return draw(rom, block, list).color
  }
  const run = animOf(rom, block.area, id, 0)
  const stop = animOf(rom, block.area, id, 1)
  const count = run ? Math.min(STEPS, run.frames) : 0
  const on = Array.from({ length: count }, (_, k) => render(0, run!, Math.floor((k * run!.frames) / count))).flatMap((c) => (c ? [c] : []))
  const off = stop ? render(1, stop, stop.frames - 1) : null
  const base = draw(rom, block, block.list).color
  const boxes = [...on, ...(off ? [off] : [])].flatMap((c) => changed(base, c, 512) ?? [])
  if (!boxes.length) return null
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  const w = Math.max(...boxes.map((b) => b.x + b.w)) - x
  const h = Math.max(...boxes.map((b) => b.y + b.h)) - y
  const cut = (c: Uint8Array): string => {
    const out = Buffer.alloc(w * h * 4)
    for (let r = 0; r < h; r++) out.set(c.subarray(((y + r) * 512 + x) * 4, ((y + r) * 512 + x + w) * 4), r * w * 4)
    return encodePngRgba(w, h, out).toString('base64')
  }
  return {
    x: block.x0 - blocks[0].x0 + x, y: block.y0 - blocks[0].y0 + y, flag: sinnohFlag(flag),
    on: on.map(cut), every: run && count ? Math.max(1, Math.round(run.frames / count)) : 1, off: off ? cut(off) : null
  }
}

export function johtoGenerators(rom: NdsRom, blocks: Block[]): JohtoProps {
  return { generators: MACHINES.flatMap((id, i) => machine(rom, blocks, id, OFF_FLAG + i) ?? []) }
}
