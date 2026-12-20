// Nuages (Émeraude, météo 1, Route 120) lus dans la ROM : fonction main de la météo exécutée à l'émulateur Thumb (comme la
// tempête de sable et les cendres ; appels hors du code météo remplacés), appelée 4 fois : l'étape 0 charge la feuille et
// la palette et pose les 3 sprites, l'étape 1 règle la transparence visée.
// - Feuille : struct SpriteSheet {données, taille} passée au chargeur de feuille ; palette : pointeur ROM de 16 couleurs
//   passé juste après (chargeur de palette personnalisée des sprites météo).
// - Gabarit : CreateSprite(gabarit, ...) répété pour chaque nuage 64×64 ; leur place = appel de conversion « case de carte
//   -> pixels » (les cases lues ont 7 de décalage de bordure, retiré ici).
// - Transparence : appel (eva, evb, délai) de l'étape 1, 2 premiers arguments ≤ 16.
import { Cpu, Memory } from '@shared/thumb'
import type { WeatherClouds } from '@shared/weatherMore'
import { colors, drawSprite, readTemplate } from './gbaSpriteKit'
import type { Reader } from './gbaMaps'

export interface CloudsRaw extends WeatherClouds {
  data: Buffer
}

const BORDER = 7 // décalage de bordure des cases de la ROM (3 nuages posés en cases + 7)

export function readClouds(r: Reader, main: number, range: [number, number]): CloudsRaw | null {
  const [lo, hi] = range
  const cpu = new Cpu(new Memory(r.rom))
  let sheet: { data: number; size: number } | null = null
  let palette: number | null = null
  let tpl: number | null = null
  let blend: { eva: number; evb: number } | null = null
  const spots: { x: number; y: number }[] = []
  let sprites = 0
  let spotFn = 0 // fonction « case -> pixels » : celle du 1er appel qui convient
  cpu.hook = (addr, c) => {
    if (addr === (main & ~1)) return false
    const [a0, a1, a2, a3] = c.r
    const inside = addr >= lo && addr < hi
    const rom = r.isPtr(a0) && (a0 & 1) === 0
    if (rom && !sheet && !inside) {
      const data = r.u32(r.off(a0))
      const size = r.u16(r.off(a0) + 4)
      if (r.isPtr(data) && size >= 0x400 && size <= 0x4000) sheet = { data, size }
    } else if (rom && sheet && palette === null && !readTemplate(r, a0)) palette = a0
    if (rom && !inside && readTemplate(r, a0)) {
      if (tpl === null || tpl === a0) {
        tpl = a0
        sprites++
      }
    } else if (sprites > 0 && !inside && a2 >>> 24 >= 2 && a2 >>> 24 <= 3 && a3 >>> 24 >= 2 && a3 >>> 24 <= 3 && a0 < 1024 && a1 < 1024 && (spotFn === 0 || spotFn === addr)) {
      spotFn = addr
      spots.push({ x: a0 - BORDER, y: a1 - BORDER }) // case -> pixels, pointeurs des champs x et y du sprite
    } else if (sheet && blend === null && a0 > 0 && a0 <= 16 && a1 <= 16 && a2 >= 1 && a2 <= 8 && a0 + a1 > 0) {
      blend = { eva: a0, evb: a1 }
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
  if (!sheet || palette === null || tpl === null || !blend || spots.length < 1 || spots.length !== sprites) return null
  const { data, size } = sheet as { data: number; size: number }
  const t = readTemplate(r, tpl)!
  if (t.w !== 64 || t.h !== 64 || t.tile * 32 + 0x800 > size) return null
  const rgba = Buffer.alloc(64 * 64 * 4)
  drawSprite(rgba, 64, 0, r.rom.subarray(r.off(data), r.off(data) + size), t.tile, 64, 64, colors(r, palette))
  return { png: 'weather-clouds.png', spots, eva: (blend as { eva: number }).eva, evb: (blend as { evb: number }).evb, data: rgba }
}
