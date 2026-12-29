// Image de face d'une créature que Platine et HeartGold n'ont pas (mallettes de départ en mode Random).
import { gen7Sprites, isGen7Num } from './n3ds/stills'
import { SPECIES_COUNT } from './nds/gen4/gen4Creatures'
import { monImageRom } from './nds/dsFallback'
import { dsBattleSprites } from './nds/dsSprites'

/** au-delà des espèces de la 4e génération */
export const isLater = (num: number): boolean => num > SPECIES_COUNT

/** Blanc 2 (494 à 649) ou Ultra-Soleil (au-delà) ; null sans image */
export async function laterSprite(num: number): Promise<string | null> {
  if (isGen7Num(num)) return (await gen7Sprites(null, num, false, false)).front
  const ds = await monImageRom(num)
  return ds ? dsBattleSprites(ds, num, false, true, 0).front : null
}

/** une image par numéro « récent », null pour les autres ; null tout court s'il en manque une */
export async function laterSprites(nums: number[]): Promise<(string | null)[] | null> {
  const later = await Promise.all(nums.map((n) => (isLater(n) ? laterSprite(n) : null)))
  return later.some((url, i) => isLater(nums[i]) && !url) ? null : later
}
