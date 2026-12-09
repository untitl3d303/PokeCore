// PC qui s'allume : le jeu échange le bloc de l'ordinateur (écran éteint -> écran allumé) par setmetatile.
// Lu dans le code de la ROM FR (fonctions des specials 214 « allumer » et 215 « éteindre », vers 0x80CAAE4-0x80CAC0F) :
//   bloc éteint -> bloc allumé : 0x62 -> 0x63 (Centres de soins et maisons), 0x28F -> 0x28A (chambre du joueur) ;
//   clignotement : 5 changements espacés de 6 images (60 par seconde) : allumé, éteint, allumé, éteint, allumé (reste allumé).
// Vérifié visuellement : 0x62 = écran sombre, 0x63 = écran bleu clair. Adresses de la ROM FR seulement (ROM USA à recontrôler).
export const PC_ON: Record<number, number> = { 0x62: 0x63, 0x28f: 0x28a }
export const PC_FLASH_TICKS = 6
export const PC_FLASH_STATES: boolean[] = [true, false, true, false, true]

// Numéros de blocs à dessiner à part pour un PC dont la case porte le bloc `id` (éteint + allumé), ou [] si inconnu.
export function pcBlocks(id: number): number[] {
  const on = PC_ON[id]
  return on === undefined ? [] : [id, on]
}

// Bloc à afficher au `step`-ième clignotement (0 à 4) pour un PC éteint de bloc `id`.
export function pcFlashBlock(id: number, step: number): number {
  const on = PC_ON[id]
  if (on === undefined) return id
  return PC_FLASH_STATES[Math.min(step, PC_FLASH_STATES.length - 1)] ? on : id
}
