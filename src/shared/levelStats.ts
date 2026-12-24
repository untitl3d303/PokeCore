/** Stats avant et après une montée de niveau : PV, Attaque, Défense, Atq. Spé., Déf. Spé., Vitesse. */
export interface LevelStats {
  before: number[]
  after: number[]
  /** Équipier qui n'est pas au combat : de quoi l'annoncer au-dessus du tableau. */
  bench?: { name: string; gender?: 'M' | 'F'; level: number; dexNum?: number; form?: number }
}
