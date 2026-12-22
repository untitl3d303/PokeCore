// Éclosion : poses de l'oeuf (découpage de la ROM DS) et éclats de coquille (textures de ses particules), remis au format
// de l'écran d'éclosion (4 images d'oeuf 32x32, 4 éclats 8x8).
import { parseSpa } from '../../../shared/dsEffect/spa'
import { unpacked, type NdsRom } from '../ndsRom'
import { archive, blit, canvas, cellImage, palette, type Img } from './gen4UiGfx'

const CELLS = 3
const CHARS = 4
const PALETTE = 9
const POSES = [0, 2, 3, 5] // intact, fêlé, entamé, prêt à s'ouvrir

export function readGen4Egg(rom: NdsRom): { egg: Img; shards: Img } {
  const arc = archive(rom, ['egg_data.narc'], 11, { [CELLS]: 'RECN', [CHARS]: 'RGCN', [PALETTE]: 'RLCN' })
  const pal = palette(arc[PALETTE])
  const egg = canvas(POSES.length * 32, 32)
  POSES.forEach((pose, i) => {
    const c = cellImage(unpacked(arc[CELLS]), unpacked(arc[CHARS]), pal, pose)
    blit(egg, c, i * 32 + 16 + c.x, 16 + c.y)
  })
  // particules de l'éclosion ordinaire : les deux premières textures sont les éclats (16x16, réduits de moitié)
  const particles = rom.narc('demo/egg/data/particle/egg_demo_particle.narc')
  const textures = parseSpa(unpacked(particles[0])).textures
  const shards = canvas(32, 8)
  for (let i = 0; i < 4; i++) {
    const t = textures[i & 1]
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const sx = Math.floor(((i < 2 ? x : 7 - x) * t.w) / 8)
        const s = (Math.floor((y * t.h) / 8) * t.w + sx) * 4
        if (t.rgba[s + 3] >= 128) shards.rgba.set([t.rgba[s], t.rgba[s + 1], t.rgba[s + 2], 255], (y * 32 + i * 8 + x) * 4)
      }
  }
  return { egg, shards }
}
