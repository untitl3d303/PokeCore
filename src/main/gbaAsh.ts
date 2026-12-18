// Nuage de cendres (Émeraude, météo 7, Route 113) lu dans la ROM : fonction main de la météo exécutée à l'émulateur Thumb
// (appelée 4 fois : l'étape 0 charge la feuille, l'étape 1 pose les sprites), appels hors du code météo remplacés.
// - Feuille : struct SpriteSheet {données, taille} passée en r0 au chargeur de feuille (comme la tempête de sable).
// - Gabarit : CreateSpriteAtEnd(gabarit, ...) répété pour chaque sprite 64×64 ; les images de son animation (numéro de
//   tuile + durée) donnent le défilement entre les deux cendres de la feuille.
// - Palette : celle des sprites météo (la même que le brouillard), passée par l'appelant.
import { Cpu, Memory } from '@shared/thumb'
import type { WeatherAsh } from '@shared/weather'
import { drawSprite, readTemplate } from './gbaSpriteKit'
import type { Reader } from './gbaMaps'

export interface AshRaw extends WeatherAsh {
  data: Buffer
}

export function readAsh(r: Reader, main: number, range: [number, number], palette: number[] | null): AshRaw | null {
  if (!palette) return null
  const [lo, hi] = range
  const cpu = new Cpu(new Memory(r.rom))
  let sheet: { data: number; size: number } | null = null
  let tpl: number | null = null
  let sprites = 0
  cpu.hook = (addr, c) => {
    if (addr === (main & ~1)) return false
    const a0 = c.r[0]
    const inside = addr >= lo && addr < hi
    const rom = r.isPtr(a0) && (a0 & 1) === 0
    if (rom && !sheet && !inside) {
      const data = r.u32(r.off(a0))
      const size = r.u16(r.off(a0) + 4)
      if (r.isPtr(data) && size >= 0x400 && size <= 0x4000) sheet = { data, size }
    }
    if (rom && !inside && readTemplate(r, a0)) {
      if (tpl === null || tpl === a0) {
        tpl = a0
        sprites++
      }
    }
    if (inside) return false
    c.r[0] = 0
    return true
  }
  try {
    for (let i = 0; i < 4; i++) cpu.call(main, [], 400000)
  } catch {
    return null
  }
  if (!sheet || tpl === null || sprites < 2) return null
  const { data, size } = sheet as { data: number; size: number }
  const t = readTemplate(r, tpl)!
  if (t.w !== 64 || t.h !== 64) return null
  // animation : suite d'images {tuile s16, durée u8} jusqu'à la commande de saut
  const cmds = r.off(r.u32(r.off(r.u32(r.off(tpl) + 8))))
  const frames: { tile: number; wait: number }[] = []
  for (let i = 0; i < 8; i++) {
    const tile = (r.u16(cmds + i * 4) << 16) >> 16
    if (tile < 0) break
    frames.push({ tile, wait: r.u8(cmds + i * 4 + 2) })
  }
  if (frames.length < 1 || frames.some((f) => (f.tile + 64) * 32 > size || f.wait === 0)) return null
  const bytes = r.rom.subarray(r.off(data), r.off(data) + size)
  const rgba = Buffer.alloc(64 * 64 * frames.length * 4)
  frames.forEach((f, i) => drawSprite(rgba.subarray(i * 64 * 64 * 4), 64, 0, bytes, f.tile, 64, 64, palette))
  return { png: 'weather-ash.png', sprites, frames: frames.map((f) => f.wait), data: rgba }
}
