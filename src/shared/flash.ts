// Obscurité des grottes et Flash : rayon du cercle visible par niveau (0 = tout éclairé), lu dans la ROM
// (main/gbaFlash.ts : table de u16 suivie du niveau maximal, Rouge Feu {200,72,56,40,24}, Émeraude 9 niveaux).
// Niveau à l'entrée d'une carte (SetDefaultFlashLevel du jeu) :
// - pas une grotte : 0 ;
// - Rouge Feu : Flash utilisé -> 0, sinon le maximum ;
// - Émeraude : Flash utilisé -> 1 (cercle large), sinon maximum - 1 (le dernier niveau, rayon 0, sert aux scripts).
// Flash utilisé : animé jusqu'à 0 (Rouge Feu) ou 1 (Émeraude, EventScript_UseFlash : animateflash 1 ; setflashlevel 1).
// Vitesse de l'animation : 2 pixels par image (Rouge Feu), 1 (Émeraude) ; StartUpdateFlashLevelEffect du jeu.

export const FALLBACK_RADII = [200, 72, 56, 40, 24] // table absente du cache (ancien cache) : celle de Rouge Feu

const isEmerald = (radii: number[]): boolean => radii.length > 5

export function maxFlashLevel(radii: number[]): number {
  return radii.length - 1
}

export function defaultFlashLevel(radii: number[], cave: boolean, flashUsed: boolean): number {
  if (!cave) return 0
  if (isEmerald(radii)) return flashUsed ? 1 : maxFlashLevel(radii) - 1
  return flashUsed ? 0 : maxFlashLevel(radii)
}

// Niveau visé quand on utilise Flash.
export function flashUsedLevel(radii: number[]): number {
  return isEmerald(radii) ? 1 : 0
}

// Pixels par image GBA pendant l'animation du cercle.
export function flashSpeed(radii: number[]): number {
  return isEmerald(radii) ? 1 : 2
}

export function clampLevel(radii: number[], n: number): number {
  return n < 0 || n > maxFlashLevel(radii) ? 0 : n // SetFlashLevel : hors bornes -> 0
}

// Rayon du niveau ; au niveau 0, une fois ce rayon atteint, le calque disparaît (fullBrightness du jeu).
export function radiusOf(radii: number[], level: number): number {
  return radii[clampLevel(radii, level)] ?? 0
}

// Rayon animé vers la cible (pixels GBA, delta en ms).
export function stepRadius(cur: number, target: number, speed: number, deltaMs: number): number {
  const d = (deltaMs * speed * 60) / 1000
  if (cur < target) return Math.min(target, cur + d)
  if (cur > target) return Math.max(target, cur - d)
  return cur
}
