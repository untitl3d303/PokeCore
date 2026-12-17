// Calcul en virgule fixe de la DS (4096 = 1), à l'identique des bibliothèques du jeu (logique pure).
export type V3 = [number, number, number]

export const ONE = 4096
/** Produit en virgule fixe (arrondi vers le bas, comme le décalage du processeur). */
export const mul = (a: number, b: number): number => Math.floor((a * b) / ONE)
/** Débordement 32 bits signé, comme le code du jeu. */
export const s32 = (v: number): number => v | 0
export const s16 = (v: number): number => (v << 16) >> 16

// Table sinus de la DS : 4096 pas par tour, valeurs en virgule fixe.
const SIN = new Int16Array(4096)
for (let i = 0; i < 4096; i++) SIN[i] = Math.round(Math.sin((i * 2 * Math.PI) / 4096) * ONE)
export const sinIdx = (a: number): number => SIN[((a & 0xffff) >> 4) & 4095]
export const cosIdx = (a: number): number => SIN[(((a & 0xffff) >> 4) + 1024) & 4095]

/** Vecteur unitaire (virgule fixe) ; nul reste nul. */
export function normalize(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2])
  if (!l) return [0, 0, 0]
  return [Math.trunc((v[0] * ONE) / l), Math.trunc((v[1] * ONE) / l), Math.trunc((v[2] * ONE) / l)]
}

export const cross = (a: V3, b: V3): V3 => [mul(a[1], b[2]) - mul(a[2], b[1]), mul(a[2], b[0]) - mul(a[0], b[2]), mul(a[0], b[1]) - mul(a[1], b[0])]
export const dot = (a: V3, b: V3): number => mul(a[0], b[0]) + mul(a[1], b[1]) + mul(a[2], b[2])

/** Générateur du moteur de particules (congruentiel, 32 bits). */
export class SplRandom {
  constructor(public state = 0) {}
  next(): number {
    this.state = (Math.imul(this.state, 0x5eedf715) + 0x1b0cb173) >>> 0
    return this.state
  }
  /** Bits de poids fort, signés. */
  fx(bits: number): number {
    return (this.next() | 0) >> (32 - bits)
  }
  /** Valeur dans [-range, range). */
  range(range: number): number {
    const r = this.next() >>> 23
    return (Math.imul(range, r) - (range << 8)) >> 8
  }
  /** value diminuée d'une part au hasard (variance sur 255). */
  vary(value: number, variance: number): number {
    const r = this.next() >>> 24
    return Math.imul(value, 255 + variance - ((variance * r) >> 7)) >> 8
  }
  vec(): V3 {
    return normalize([this.fx(24), this.fx(24), this.fx(24)])
  }
  vecXY(): V3 {
    return normalize([this.fx(24), this.fx(24), 0])
  }
}
