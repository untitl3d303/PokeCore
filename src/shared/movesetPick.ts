// Hardcore : 4 attaques pour un monstre de dresseur, choisies parmi celles qu'il peut connaître légalement.
// 1. sa meilleure attaque de chacun de ses types ; 2. de quoi frapper fort les types qui le battent (pires faiblesses d'abord) ;
// 3. une attaque de statut utile ; 4. les meilleures attaques restantes. Module pur (pas de Showdown ici).

export interface PickMove {
  id: string
  type: string
  power: number // puissance utile (coups multiples comptés, 0 = attaque de statut ou à puissance inconnue)
  accuracy: number // 0 à 100
  status: boolean // attaque de statut
  penalty?: number // multiplicateur (< 1) : recharge, chargement, auto-K.O....
}

// Attaques de statut retenues, de la plus utile à la moins utile (identifiants Showdown).
export const STATUS_RANK: readonly string[] = [
  'spore', 'dragondance', 'calmmind', 'bulkup', 'swordsdance', 'nastyplot', 'quiverdance', 'shellsmash', 'sleeppowder', 'hypnosis', 'lovelykiss', 'sing',
  'thunderwave', 'glare', 'stunspore', 'willowisp', 'toxic', 'recover', 'softboiled', 'milkdrink', 'slackoff', 'roost', 'moonlight', 'morningsun', 'synthesis',
  'agility', 'growth', 'curse', 'leechseed', 'reflect', 'lightscreen', 'confuseray', 'supersonic', 'poisonpowder'
]

export function moveValue(m: PickMove, ownTypes: readonly string[]): number {
  if (m.status || m.power <= 0) return 0
  return m.power * (m.accuracy / 100) * (ownTypes.includes(m.type) ? 1.5 : 1) * (m.penalty ?? 1)
}

// `effect(typeAttaque, typesDéfense)` = multiplicateur (0, 0.25 ... 4) ; `allTypes` = types existants.
export function pickMoveset(moves: readonly PickMove[], ownTypes: readonly string[], allTypes: readonly string[], effect: (atk: string, def: readonly string[]) => number): string[] {
  const attacks = moves.filter((m) => moveValue(m, ownTypes) > 0).sort((a, b) => moveValue(b, ownTypes) - moveValue(a, ownTypes))
  if (attacks.length === 0) return []
  const chosen: PickMove[] = []
  const add = (m: PickMove | undefined): void => {
    if (m && chosen.length < 4 && !chosen.includes(m)) chosen.push(m)
  }
  // 1. attaque(s) de son type
  for (const t of ownTypes) add(attacks.find((m) => m.type === t))
  if (chosen.length === 0) add(attacks[0])
  // 2. couverture : les types qui le frappent en super efficace, les pires d'abord
  const threats = allTypes.map((t) => ({ t, mult: effect(t, ownTypes) })).filter((x) => x.mult >= 2).sort((a, b) => b.mult - a.mult)
  for (const { t } of threats) {
    if (chosen.length >= 3) break // garder une place pour le statut ou une autre attaque
    if (chosen.some((m) => effect(m.type, [t]) >= 2)) continue
    add(attacks.find((m) => effect(m.type, [t]) >= 2))
  }
  // 3. une attaque de statut utile
  const status = STATUS_RANK.map((id) => moves.find((m) => m.id === id && m.status)).find((m) => m !== undefined)
  add(status)
  // 4. les meilleures attaques restantes, de types encore absents d'abord
  for (const m of attacks) if (!chosen.some((c) => c.type === m.type)) add(m)
  for (const m of attacks) add(m)
  return chosen.map((m) => m.id)
}
