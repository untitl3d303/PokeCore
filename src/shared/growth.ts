// Données de capture et d'expérience lues dans la ROM, par numéro d'espèce du jeu.
export interface GrowthData {
  catchRate: number[]
  expYield: number[]
  growthRate: number[] // 0 moyenne rapide, 1 erratique, 2 fluctuante, 3 moyenne lente, 4 rapide, 5 lente
  eggGroups?: number[][] // deux groupes d oeufs par espèce (13 Métamorph, 15 inconnu)
  eggCycles?: number[] // cycles de 256 pas avant éclosion
  fleeRate?: number[] // taux de fuite au Parc Safari (octet 24 des stats de base)
}
