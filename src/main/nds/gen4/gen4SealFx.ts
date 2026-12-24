// Effet des sceaux à la sortie de la Ball : particules de la ROM, délais du jeu, capsules des dresseurs.
import type { PlacedSeal } from '../../../shared/sinnohSeals'
import type { SealPuff } from '../../../shared/sinnohSealPuffs'
import type { NdsRom } from '../ndsRom'
import { readGen4Seals } from './gen4Seals'

const PARTICLES = 'wazaeffect/effectdata/ball_particle.narc'
/** Le jeu pose les particules 30 pixels au-dessus de la place du sceau. */
const LIFT = 30
const LETTER_DELAY = 8

/** Délai d'un sceau : plus il est loin du centre de la capsule, plus il part tard. */
export function sealDelay(p: { x: number; y: number }, letter: boolean): number {
  if (letter) return LETTER_DELAY
  const d = Math.floor(Math.hypot(p.x, p.y))
  return [0, 8, 14, 20][d >= 56 ? 3 : Math.floor((d + 1) / 20)]
}

export function sealPuffs(rom: NdsRom, seals: readonly PlacedSeal[]): SealPuff[] {
  const { kinds } = readGen4Seals(rom)
  const files = rom.narc(PARTICLES)
  const out: SealPuff[] = []
  for (const s of seals.slice(0, 8)) {
    const kind = kinds[s.seal]
    const spa = kind && s.seal > 0 ? files[kind.particle] : undefined
    if (spa?.length) out.push({ spa: new Uint8Array(spa), dx: s.x, dy: s.y - LIFT, delay: sealDelay(s, kind.letter) })
  }
  return out
}

/** Capsules toutes prêtes des dresseurs : une suite de 8 x (sceau, x, y), centre de la capsule en (190, 70). */
export function trainerCapsule(rom: NdsRom, id: number): PlacedSeal[] {
  if (id < 1) return []
  const data = rom.narc('application/custom_ball/edit/pl_cb_data.narc')[0]
  const out: PlacedSeal[] = []
  for (let o = (id - 1) * 24; o + 3 <= Math.min(data.length, id * 24); o += 3)
    if (data[o]) out.push({ seal: data[o], x: data[o + 1] - 190, y: data[o + 2] - 70 })
  return out
}
