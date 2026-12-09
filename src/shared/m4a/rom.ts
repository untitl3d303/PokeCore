// Lecture de la ROM pour le moteur audio m4a (« Sappy »). Les adresses sont des décalages dans le fichier.
export const ROM_BASE = 0x08000000

export class M4aRom {
  readonly view: DataView
  constructor(readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  }
  u8(o: number): number {
    return o >= 0 && o < this.bytes.length ? this.bytes[o] : 0
  }
  s8(o: number): number {
    return (this.u8(o) << 24) >> 24
  }
  u16(o: number): number {
    return o >= 0 && o + 2 <= this.bytes.length ? this.view.getUint16(o, true) : 0
  }
  u32(o: number): number {
    return o >= 0 && o + 4 <= this.bytes.length ? this.view.getUint32(o, true) : 0
  }
  isPtr(v: number): boolean {
    return v >= ROM_BASE && v < ROM_BASE + this.bytes.length
  }
  /** Lit un pointeur (adresse mémoire de la console) et le convertit en décalage, ou -1 s'il est invalide. */
  ptr(o: number): number {
    const v = this.u32(o)
    return this.isPtr(v) ? v - ROM_BASE : -1
  }
}
