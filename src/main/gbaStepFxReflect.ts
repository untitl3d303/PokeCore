// Reflets comme sur console, lus dans la ROM :
//   - couleurs : chaque case de palette d'un personnage a sa jumelle « reflet ». La table des étiquettes de palettes par
//     case (héros, reflet, 4 palettes de habitants, leurs 4 reflets) est retrouvée par sa forme ; les personnages à part
//     ont des couples { étiquette, 4 étiquettes de reflet } ;
//   - ondulation de l'eau : séquence affine de l'objet d'effet n°21 (largeur en 256e, image par image).
import type { Reader } from './gbaMaps'
import { paletteByTag, spritePaletteTag } from './gbaSprites'
import type { StepFxReflect } from '@shared/stepFxRules'

const NPC_TAGS = [0x1103, 0x1104, 0x1105, 0x1106]
const NO_TAG = 0x11ff
const DISTORTION = 21

export function reflectionTags(r: Reader): Map<number, number> {
  const out = new Map<number, number>()
  const known = (tag: number): boolean => tag >= 0x1100 && tag < NO_TAG && paletteByTag(r, tag) !== null
  // table des cases de palette (première trouvée : les variantes suivantes sont les mêmes)
  for (let p = 0; p + 20 <= r.rom.length; p += 2) {
    if (r.u16(p + 4) !== NPC_TAGS[0] || !NPC_TAGS.every((t, k) => r.u16(p + 4 + k * 2) === t)) continue
    const tags = Array.from({ length: 10 }, (_, k) => r.u16(p + k * 2))
    if (!tags.every(known)) continue
    out.set(tags[0], tags[1])
    for (let k = 2; k < 6; k++) out.set(tags[k], tags[k + 4])
    break
  }
  // couples des personnages à part : { u16 étiquette, u16 0, pointeur vers 4 étiquettes }, jusqu'à { 0x11FF, 0 }
  const entry = (o: number): boolean => {
    if (!known(r.u16(o)) || r.u16(o + 2) !== 0 || !r.isPtr(r.u32(o + 4))) return false
    const list = r.off(r.u32(o + 4))
    return [0, 1, 2, 3].every((k) => known(r.u16(list + k * 2)))
  }
  for (let p = 8; p + 8 <= r.rom.length; p += 4) {
    if (r.u32(p) !== NO_TAG || r.u32(p + 4) !== 0) continue
    for (let o = p - 8; o >= 0 && entry(o); o -= 8) out.set(r.u16(o), r.u16(r.off(r.u32(o + 4))))
  }
  return out
}

// Largeur du reflet à chaque image de la boucle (256 = normale).
export function reflectionWave(r: Reader, table: number): number[] {
  const t = r.off(r.u32(table + DISTORTION * 4))
  const anims = r.u32(t + 16)
  if (!r.isPtr(anims) || !r.isPtr(r.u32(r.off(anims)))) return []
  const o = r.off(r.u32(r.off(anims)))
  const s16 = (at: number): number => (r.u16(at) << 16) >> 16
  let x = s16(o) // 1re commande : valeur de départ
  const wave: number[] = []
  for (let k = 1; k < 16; k++) {
    const d = s16(o + k * 8)
    const frames = r.u8(o + k * 8 + 5)
    if (d === 0x7ffe || d === 0x7fff) return wave // saut (retour au début de la boucle) ou fin
    for (let i = 0; i < frames; i++) wave.push(Math.abs((x += d)))
  }
  return []
}

export function extractReflect(r: Reader, table: number): StepFxReflect {
  const tags = reflectionTags(r)
  const luts: StepFxReflect['luts'] = []
  const index = new Map<number, number>()
  const of: Record<number, number> = {}
  for (let id = 0; id < 256; id++) {
    const tag = spritePaletteTag(r, id)
    const twin = tag === null ? undefined : tags.get(tag)
    if (tag === null || twin === undefined || twin === tag) continue
    let i = index.get(tag)
    if (i === undefined) {
      const from = paletteByTag(r, tag)
      const to = paletteByTag(r, twin)
      if (!from || !to) continue
      index.set(tag, (i = luts.push({ from, to }) - 1))
    }
    of[id] = i
  }
  return { luts, of, wave: reflectionWave(r, table) }
}

// Son d'une flaque : la fonction de l'effet n°15 finit par « mov r0,#son ; bl PlaySE ».
export function splashSe(r: Reader, fn: number): number | null {
  let se: number | null = null
  for (let pc = fn; pc < fn + 0x100; pc += 2) {
    const ins = r.u16(pc)
    if ((ins & 0xff87) === 0x4700) break // bx : fin de la fonction
    if ((ins & 0xff00) === 0x2000 && (r.u16(pc + 2) & 0xf800) === 0xf000 && (r.u16(pc + 4) & 0xf800) === 0xf800) se = ins & 0xff
  }
  return se
}
