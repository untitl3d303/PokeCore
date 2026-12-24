// Portrait du héros ou de l'héroïne de Johto pour la carte de dresseur : ils n'ont pas de fiche de dresseur à eux,
// l'écran les désigne par deux numéros que la ROM n'utilise pas.
import type { NdsRom } from '../ndsRom'
import { trainerImage } from '../gen4/gen4Trainers'
import type { NdsImage } from '../gen4/gen4Gfx'
import { JOHTO_HERO } from '../../../shared/johtoHero'

/** Image du héros demandé par `id` ; undefined : `id` est une vraie fiche de dresseur. */
export function hgssHeroPic(rom: NdsRom, id: number): NdsImage | null | undefined {
  const girl = JOHTO_HERO.indexOf(id)
  return girl < 0 ? undefined : trainerImage(rom, girl) // classes 0 et 1
}
