// Ce qu'on sait d'une valeur en suivant le code d'une commande (voir gen5CommandArgs) : le curseur du script, un
// paramètre lu, une distance ajoutée au curseur, une constante... tout le reste est inconnu.
export type Value =
  | { t: 'n'; v: number }
  | { t: 'vm'; off: number }
  | { t: 'cursor'; off: number }
  | { t: 'arg'; at: number; size: number }
  | { t: 'ref'; at: number; base: number }
  | { t: 'sp'; off: number }
  | { t: 'back' }

export type V = Value | null // null : inconnu
export const num = (v: number): Value => ({ t: 'n', v: v >>> 0 })
export const key = (v: V): string => (v ? Object.values(v).join(',') : '-')

/** Résultat d'un saut conditionnel entre deux constantes ; null : drapeau non suivi. */
export function holdsTrue(cond: number, a: number, b: number): boolean | null {
  const [x, y] = [a | 0, b | 0]
  switch (cond) {
    case 0: return a === b
    case 1: return a !== b
    case 2: return a >= b
    case 3: return a < b
    case 8: return a > b
    case 9: return a <= b
    case 10: return x >= y
    case 11: return x < y
    case 12: return x > y
    case 13: return x <= y
    default: return null
  }
}

export function add(a: V, b: V): V {
  if (!a || !b) return null
  if (b.t !== 'n' && a.t === 'n') return add(b, a)
  if (b.t === 'n') {
    if (a.t === 'n') return num(a.v + b.v)
    if (a.t === 'vm' || a.t === 'cursor' || a.t === 'sp') return { ...a, off: a.off + (b.v | 0) }
    return a.t === 'arg' && b.v === 0 ? a : null
  }
  if (a.t === 'arg' && b.t === 'cursor') return add(b, a)
  if (a.t === 'cursor' && b.t === 'arg') return { t: 'ref', at: b.at, base: a.off }
  if (a.t === 'arg' && b.t === 'arg') {
    if (a.at + a.size === b.at) return { t: 'arg', at: a.at, size: a.size + b.size }
    if (b.at + b.size === a.at) return { t: 'arg', at: b.at, size: a.size + b.size }
  }
  return null
}
