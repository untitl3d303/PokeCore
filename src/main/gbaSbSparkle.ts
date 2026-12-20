// Paillettes du tapis brillant des bases secrètes (Émeraude), retrouvées par la structure de la ROM :
// gabarit de sprite sans étiquette de tuile ni de palette (0xFFFF, 0xFFFF), 16 x 16, 6 images {données, 0x80} et une animation
// qui commence par les images 0, 1, 2... de 8 images d'écran chacune (le jeu y fait pointer le tapis brillant et les baies qui
// poussent). Palette : le jeu la prend dans le jeu de palettes des objets (emplacement 5) ; on prend dans la table des palettes
// d'objets (étiquettes consécutives 0x1100, 0x1101...) celle de l'étiquette 0x1106 (emplacement 5 du jeu).
import { encodePngRgba } from './pngRgba'
import { drawSprite } from './gbaSpriteKit'
import type { LavaSheet } from '@shared/lavaFx'
import type { Reader } from './gbaMaps'

const FRAMES = 6

function findTemplate(r: Reader): number {
  for (let p = 0; p + 24 <= r.rom.length; p += 4) {
    if (r.u16(p) !== 0xffff || r.u16(p + 2) !== 0xffff) continue
    const oam = r.u32(p + 4)
    const anims = r.u32(p + 8)
    const imgs = r.u32(p + 12)
    if (!r.isPtr(oam) || !r.isPtr(anims) || !r.isPtr(imgs) || (r.u32(p + 20) & 1) !== 1) continue
    if (r.u16(r.off(oam)) >> 14 !== 0 || r.u16(r.off(oam) + 2) >> 14 !== 1) continue // 16 x 16
    let n = 0
    while (r.isPtr(r.u32(r.off(imgs) + n * 8)) && r.u16(r.off(imgs) + n * 8 + 4) === 0x80) n++
    if (n !== FRAMES || !r.isPtr(r.u32(r.off(anims)))) continue
    const a = r.off(r.u32(r.off(anims)))
    if (r.u16(a) === 0 && r.u16(a + 2) === 8 && r.u16(a + 4) === 1 && r.u16(a + 6) === 8) return p
  }
  return -1
}

// Table des palettes d'objets : {pointeur, étiquette, 0}, étiquettes 0x1103, 0x1104, 0x1105, 0x1106 d'affilée.
export function objectPalettes(r: Reader): Map<number, number[]> {
  const out = new Map<number, number[]>()
  for (let p = 0; p + 24 <= r.rom.length; p += 4) {
    if (p + 32 > r.rom.length) break
    if (r.u16(p + 4) !== 0x1103 || r.u16(p + 12) !== 0x1104 || r.u16(p + 20) !== 0x1105 || r.u16(p + 28) !== 0x1106 || !r.isPtr(r.u32(p)) || !r.isPtr(r.u32(p + 8))) continue
    for (let k = 0; k < 40 && r.isPtr(r.u32(p + k * 8)) && r.u16(p + k * 8 + 4) >= 0x1100; k++) out.set(r.u16(p + k * 8 + 4), Array.from({ length: 16 }, (_, i) => r.u16(r.off(r.u32(p + k * 8)) + i * 2) & 0x7fff))
    return out
  }
  return out
}

// Emplacement 5 des palettes d'objets du jeu (PALSLOT_NPC_4) : étiquette 0x1106.
export const SPARKLE_PAL_TAG = 0x1106

export function readSparkle(r: Reader): { sheet: LavaSheet; png: Buffer } | null {
  const t = findTemplate(r)
  if (t < 0) return null
  const pal = objectPalettes(r).get(SPARKLE_PAL_TAG)
  if (!pal) return null
  const imgs = r.off(r.u32(t + 12))
  const w = 16 * FRAMES
  const rgba = Buffer.alloc(w * 16 * 4)
  const tmp = Buffer.alloc(16 * 16 * 4)
  for (let f = 0; f < FRAMES; f++) {
    tmp.fill(0)
    const base = r.off(r.u32(imgs + f * 8))
    drawSprite(tmp, 16, 0, r.rom.subarray(base, base + 0x80), 0, 16, 16, pal)
    for (let y = 0; y < 16; y++) tmp.copy(rgba, (y * w + f * 16) * 4, y * 64, y * 64 + 64)
  }
  // animation : (image, durée) jusqu'à la première commande spéciale (boucle, fin)
  const a = r.off(r.u32(r.off(r.u32(t + 8))))
  const anim: { img: number; wait: number }[] = []
  for (let i = 0; i < 12; i++) {
    const img = (r.u16(a + i * 4) << 16) >> 16
    const wait = (r.u16(a + i * 4 + 2) << 16) >> 16
    if (img < 0 || img >= FRAMES || wait <= 0) break
    anim.push({ img, wait })
  }
  if (anim.length < 4) return null
  return { sheet: { png: 'sbsparkle.png', frames: FRAMES, anim }, png: encodePngRgba(w, 16, rgba) }
}
