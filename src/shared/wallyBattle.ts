// Capture guidée de Timmy (Émeraude, special EM160) : données lues dans la ROM (src/main/gbaWallyBattle.ts).
// Déroulé du contrôleur de combat de Timmy : 2 tours d'attaque 1, rappel du monstre, « Tu lances une balle... »,
// puis Poké Ball : 3 secousses, capture sûre, pas de surnom ni de Dex (le monstre est à Timmy).
export interface WallyBattle {
  // Rouge Feu (leçon du vieil homme, special 157) : aucun monstre du côté du joueur à l'écran, Ball lancée tout de suite ;
  // `ally` ne sert qu'au simulateur et n'est jamais montré (kantoOldMan).
  oldMan?: boolean
  foe: { species: number; level: number } // monstre sauvage (n° national)
  ally: { species: number; level: number; moves: number[] } // monstre prêté à Timmy, attaques (n° de la 3e génération)
}

export const WALLY_ATTACK_TURNS = 2
