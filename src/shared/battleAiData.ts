// Données de l'IA de combat lues dans la ROM (cache de l'utilisateur, jamais commitées).
export interface AiMoveData {
  effect: number // numéro d'effet du jeu (utilisé par les scripts : if_effect...)
  power: number
  type: number // numéro de type du jeu (0 Normal, 1 Combat, 2 Vol, 3 Poison, 4 Sol, 5 Roche, 6 Insecte, 7 Spectre, 8 Acier, 9 ???, 10 Feu...)
  accuracy: number
  pp: number
  secondary: number
  target: number
  priority: number
  flags: number
}

export interface AiData {
  sinnoh?: true // Sinnoh : pas de scripts, l'IA du projet suit les drapeaux de la fiche (main/sinnohAi.ts)
  cmdSizes: number[] // taille en octets de chaque commande d'IA (octet de commande compris)
  scriptTable: number[] // 32 adresses (décalages dans la ROM), une par bit des drapeaux d'IA
  scriptBase: number // décalage ROM du premier octet de scriptBytes
  scriptBytes: string // octets des scripts et de leurs listes, en base64
  moves: AiMoveData[] // indexé par numéro d'attaque du jeu
  types: number[][] // [attaquant, défenseur, multiplicateur] (5 = x0,5 ; 10 = x1 ; 20 = x2 ; 0 = immunisé)
  sizeMismatch: number[] // commandes dont la taille mesurée par émulation diffère de la liste de la série (diagnostic)
  typesIgnoreGhost: number[][] // entrées qui ne comptent plus avec « Clairvoyance » / Foresight
}
