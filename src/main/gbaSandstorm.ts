// Tempête de sable (Émeraude, météo 8 ; Rouge Feu a le même code) lue dans la ROM : fonction main de la météo exécutée
// à l'émulateur Thumb, appels hors du code météo remplacés.
// - Feuille : struct SpriteSheet {données, taille} passée en r0 au chargeur de feuille (1er appel dont r0 pointe la ROM
//   sur {pointeur, taille 0x400..0x4000}).
// - Palette : LoadPalette(palette ROM, _, 32) appelé par le chargeur de palette météo.
// - Gabarit : CreateSpriteAtEnd(gabarit, ...) ; 1er groupe d'appels = grands sprites 64×64 (image 0), 2e groupe (après
//   un autre appel du code météo) = tourbillons 32×32 (image de l'animation 1 du gabarit).
import { Cpu, Memory } from '@shared/thumb'
import type { WeatherSand } from '@shared/weather'
import { colors, drawSprite, readTemplate } from './gbaSpriteKit'
import type { Reader } from './gbaMaps'

export interface SandRaw extends WeatherSand {
  data: Buffer
}

export function readSandstorm(r: Reader, main: number, range: [number, number]): SandRaw | null {
  const [lo, hi] = range
  const cpu = new Cpu(new Memory(r.rom))
  let sheet: { data: number; size: number } | null = null
  let palette: number | null = null
  let tpl: number | null = null
  const groups: number[] = []
  let open = false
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
    if (rom && palette === null && c.r[2] === 32) palette = a0
    if (rom && !inside && readTemplate(r, a0)) {
      if (tpl === null || tpl === a0) {
        tpl = a0
        if (!open) groups.push(0)
        groups[groups.length - 1]++
        open = true
      }
    } else if (inside) open = false
    if (inside) return false
    c.r[0] = 0
    return true
  }
  try {
    cpu.call(main, [], 400000)
  } catch {
    return null
  }
  if (!sheet || palette === null || tpl === null || groups.length < 2) return null
  const { data, size } = sheet as { data: number; size: number }
  const t = readTemplate(r, tpl)!
  if (t.w !== 64 || t.h !== 64) return null
  const anims = r.off(r.u32(r.off(tpl) + 8))
  const second = r.u32(anims + 4)
  if (!r.isPtr(second)) return null
  const swirlTile = r.u32(r.off(second)) & 0xffff
  const pal = colors(r, palette)
  const bytes = r.rom.subarray(r.off(data), r.off(data) + size)
  // image : grand sprite 64×64 en haut, tourbillon 32×32 dessous
  const w = 64
  const h = 64 + 32
  const rgba = Buffer.alloc(w * h * 4)
  drawSprite(rgba, w, 0, bytes, t.tile, 64, 64, pal)
  drawSprite(rgba.subarray(w * 64 * 4), w, 0, bytes, swirlTile, 32, 32, pal)
  return { png: 'weather-sand.png', sprites: groups[0], swirls: groups[1], data: rgba }
}
