import type { Reader } from './gbaMaps'
import type { ShinyAnim } from '@shared/moveAnimTypes'
import { readTemplateRom } from '@shared/templateRead'
import { romLiterals } from '@shared/romScan'

// Étoiles des monstres Shiny (Task_ShinyStars, FR : 0x80F1B64), trouvées par structure :
// le son est joué par « mov r1,#63 ... mov r1,#192 ... mov r0,#son ; bl PlaySE12WithPanning »
// (à droite pour l'adversaire, à gauche pour le joueur), et la fonction charge deux modèles
// de sprites qui partagent la même image (grande étoile 16x16, petite 8x8).
export function findShinyAnim(r: Reader): ShinyAnim | null {
  const rom = r.rom
  for (let o = 0; o + 24 < rom.length; o += 2) {
    if (r.u16(o) !== 0x213f) continue
    let seAt = -1
    for (let k = 2; k <= 10; k += 2) {
      if (r.u16(o + k) === 0x21c0) {
        for (let j = k + 2; j <= k + 8; j += 2) {
          if ((r.u16(o + j) & 0xff00) === 0x2000 && (r.u16(o + j + 2) & 0xf800) === 0xf000) seAt = o + j
        }
        break
      }
    }
    if (seAt < 0) continue
    // début de la fonction : push {r4-r7,lr} juste avant
    let start = -1
    for (let p = o; p > o - 0x200 && p > 0; p -= 2) {
      if (r.u16(p) === 0xb5f0) {
        start = p
        break
      }
    }
    if (start < 0) continue
    const tpls = romLiterals(rom, 0x08000000 + start, (seAt - start) / 2)
      .filter((v) => r.isPtr(v))
      .map((v) => readTemplateRom(rom, r.off(v)))
      .filter((t) => t !== null && t.tile >= 10000 && t.tile < 12000)
    const big = tpls.find((t) => t!.w === 16 && t!.h === 16)
    const small = tpls.find((t) => t!.w === 8 && t!.h === 8 && t!.tile === big?.tile)
    if (big && small) return { big, small, se: r.u16(seAt) & 0xff }
  }
  return null
}
