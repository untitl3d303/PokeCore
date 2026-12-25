// Aperçu des réglages de décor : une maison du premier village, l'image habituelle et les pièces nettes du jeu
// par-dessus (même dessin, même cache disque). Rien ne dépend de la partie en cours.
import { PREVIEW_H, PREVIEW_W, SHARP_PIECE, SHARP_TILES, type DecorPreview, type SharpOptions } from '../../../shared/sharpDecor'
import type { NdsRom } from '../ndsRom'
import { encodePngRgba } from '../../png'
import { isHgss } from '../hgss/hgssRom'
import { blockKey, planOf } from './gen4Compose'
import { readZoneHeaders } from './gen4Maps'
import { BLOCK_PX } from './gen4Render'
import { composeSharp, x1Block } from './gen4SharpCache'

// village (nom de zone dans la ROM) et coin de l'aperçu, en pixels du jeu depuis le premier bloc de la zone
const SPOTS = { hgss: { zone: /^T20$/, x: 205, y: 270 }, platinum: { zone: /^T01$/, x: 256, y: 80 } }

export function composePreview(rom: NdsRom, cacheDir: string, options: SharpOptions | null): DecorPreview<Buffer> | null {
  const spot = isHgss(rom) ? SPOTS.hgss : SPOTS.platinum
  const zone = readZoneHeaders(rom).findIndex((z) => spot.zone.test(z.name))
  if (zone < 0) return null
  const p = planOf(rom, cacheDir, zone)
  const under = new Uint8Array(PREVIEW_W * PREVIEW_H * 4)
  for (let y = 0; y < PREVIEW_H; y++)
    for (let x = 0; x < PREVIEW_W; x++) {
      const gx = p.x0 * BLOCK_PX + spot.x + x
      const gy = p.z0 * BLOCK_PX + spot.y + y
      const [bx, bz] = [Math.floor(gx / BLOCK_PX), Math.floor(gy / BLOCK_PX)]
      const img = x1Block(p.c, bx, bz, blockKey(p.c, bx, bz))
      const from = ((gy % BLOCK_PX) * BLOCK_PX + (gx % BLOCK_PX)) * 4
      const layer = img.top[from + 3] ? img.top : img.base
      under.set(layer.subarray(from, from + 4), (y * PREVIEW_W + x) * 4)
    }
  const pieces: DecorPreview<Buffer>['pieces'] = []
  if (options)
    for (let py = Math.floor(spot.y / SHARP_PIECE); py * SHARP_PIECE < spot.y + PREVIEW_H; py++)
      for (let px = Math.floor(spot.x / SHARP_PIECE); px * SHARP_PIECE < spot.x + PREVIEW_W; px++) {
        const piece = composeSharp(rom, cacheDir, zone, { tx: px * SHARP_TILES, ty: py * SHARP_TILES }, options)
        if (!piece) continue
        const { heavy: _, ...images } = piece
        pieces.push({ ...images, x: px * SHARP_PIECE - spot.x, y: py * SHARP_PIECE - spot.y })
      }
  return { under: encodePngRgba(PREVIEW_W, PREVIEW_H, Buffer.from(under.buffer)), scale: options?.scale ?? 1, pieces }
}
