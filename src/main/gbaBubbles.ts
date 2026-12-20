// Bulles des fonds marins (Émeraude, météo 14) lues dans la ROM : initVars puis main exécutées à l'émulateur Thumb (comme les
// cendres ; appels hors du code météo remplacés).
// - Feuille : struct SpriteSheet {données, taille} passée au chargeur de feuille par initVars (petite : 2 tuiles 8×8).
// - Gabarit : CreateSpriteAtEnd(gabarit, x, y, _) à chaque bulle ; ses 2 images d'animation (tuile, durée) donnent l'éclat.
// - Départs : on appelle main assez de fois pour voir toutes les positions de départ (x, y) dans l'ordre ; les délais entre
//   deux bulles sont les écarts d'appels entre deux départs (le compteur repart de 0 : écart = délai + 1), la table de
//   délais tourne sur 8 entrées. Palette : celle des sprites météo, passée par l'appelant.
import { Cpu, Memory } from '@shared/thumb'
import type { WeatherBubbles } from '@shared/weatherMore'
import { drawSprite, readTemplate } from './gbaSpriteKit'
import type { Reader } from './gbaMaps'

export interface BubblesRaw extends WeatherBubbles {
  data: Buffer
}

const CALLS = 3000
const DELAYS = 8

export function readBubbles(r: Reader, funcs: number[], range: [number, number], palette: number[] | null): BubblesRaw | null {
  if (!palette) return null
  const [lo, hi] = range
  const [init, main] = [funcs[0], funcs[1]]
  const cpu = new Cpu(new Memory(r.rom))
  let sheet: { data: number; size: number } | null = null
  let tpl: number | null = null
  let call = 0
  const spawns: { call: number; x: number; y: number }[] = []
  cpu.hook = (addr, c) => {
    if (addr === (main & ~1) || addr === (init & ~1)) return false
    const [a0, a1, a2] = c.r
    const inside = addr >= lo && addr < hi
    const rom = r.isPtr(a0) && (a0 & 1) === 0
    if (rom && !sheet && !inside) {
      const data = r.u32(r.off(a0))
      const size = r.u16(r.off(a0) + 4)
      if (r.isPtr(data) && size >= 0x20 && size <= 0x400) sheet = { data, size }
    }
    if (rom && !inside) {
      const t = readTemplate(r, a0)
      if (t && t.w === 8 && t.h === 8 && (tpl === null || tpl === a0)) {
        tpl = a0
        spawns.push({ call, x: (a1 << 16) >> 16, y: (a2 << 16) >> 16 })
      }
    }
    if (inside) return false
    c.r[0] = 0
    return true
  }
  try {
    cpu.call(init, [], 100000)
    for (call = 1; call <= CALLS; call++) cpu.call(main, [], 100000)
  } catch {
    return null
  }
  if (!sheet || tpl === null || spawns.length < DELAYS + 2) return null
  // la liste des positions boucle : on la garde jusqu'au retour de la 1re
  const first = spawns[0]
  let n = spawns.findIndex((s, i) => i > 0 && s.x === first.x && s.y === first.y)
  if (n < 0) n = spawns.length
  if (n < 2) return null
  const coords = spawns.slice(0, n).map((s) => [s.x, s.y])
  const delays = Array<number>(DELAYS).fill(0)
  for (let i = 0; i < DELAYS; i++) delays[(i + 1) % DELAYS] = spawns[i + 1].call - spawns[i].call - 1
  const { data, size } = sheet as { data: number; size: number }
  const cmds = r.off(r.u32(r.off(r.u32(r.off(tpl) + 8))))
  const frames: { tile: number; wait: number }[] = []
  for (let i = 0; i < 4; i++) {
    const tile = (r.u16(cmds + i * 4) << 16) >> 16
    if (tile < 0) break
    frames.push({ tile, wait: r.u8(cmds + i * 4 + 2) })
  }
  if (frames.length < 1 || frames.some((f) => (f.tile + 1) * 32 > size || f.wait === 0)) return null
  const bytes = r.rom.subarray(r.off(data), r.off(data) + size)
  const rgba = Buffer.alloc(8 * 8 * frames.length * 4)
  frames.forEach((f, i) => drawSprite(rgba.subarray(i * 8 * 8 * 4), 8, 0, bytes, f.tile, 8, 8, palette))
  return { png: 'weather-bubbles.png', frames: frames.map((f) => f.wait), coords, delays, data: rgba }
}
