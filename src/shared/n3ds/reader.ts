// Lecture séquentielle petit-boutiste.
export class Reader {
  private view: DataView
  readonly bytes: Uint8Array
  at: number
  constructor(bytes: Uint8Array, at = 0) {
    this.bytes = bytes
    this.at = at
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }
  u8(): number {
    return this.view.getUint8(this.at++)
  }
  u16(): number {
    this.at += 2
    return this.view.getUint16(this.at - 2, true)
  }
  u32(): number {
    this.at += 4
    return this.view.getUint32(this.at - 4, true)
  }
  i32(): number {
    this.at += 4
    return this.view.getInt32(this.at - 4, true)
  }
  f32(): number {
    this.at += 4
    return this.view.getFloat32(this.at - 4, true)
  }
  floats(n: number): number[] {
    return Array.from({ length: n }, () => this.f32())
  }
  skip(n: number): void {
    this.at += n
  }
  align(n: number): void {
    this.at = Math.ceil(this.at / n) * n
  }
  take(n: number): Uint8Array {
    if (this.at + n > this.bytes.length) throw new Error(`lecture hors limites : ${this.at} + ${n} > ${this.bytes.length}`)
    this.at += n
    return this.bytes.subarray(this.at - n, this.at)
  }
  /** texte de longueur donnée, coupé au premier zéro */
  text(n: number): string {
    let s = ''
    for (const c of this.take(n)) {
      if (!c) break
      s += String.fromCharCode(c)
    }
    return s
  }
  /** texte précédé de sa longueur sur un octet */
  str(): string {
    return this.text(this.u8())
  }
  /** nom haché : empreinte puis texte à longueur */
  hashed(): string {
    this.u32()
    return this.str()
  }
}

/** En-tête de section : nom sur 8 octets, taille, remplissage. */
export function section(r: Reader, name: string): number {
  const found = r.text(8)
  if (found !== name) throw new Error(`section « ${name} » attendue, « ${found} » lue en ${r.at - 8}`)
  const size = r.u32()
  r.skip(4)
  return size
}
