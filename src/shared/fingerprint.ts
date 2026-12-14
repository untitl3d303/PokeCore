// Empreinte d'une fonction du jeu (Thumb) : octets de son début, appels (BL) masqués.
// Elle sert à reconnaître la même fonction dans une autre ROM (adresses différentes, code identique).
export function fingerprintRom(rom: Uint8Array, addr: number): string {
  const u16 = (o: number): number => (o >= 0 && o + 1 < rom.length ? rom[o] | (rom[o + 1] << 8) : 0)
  let o = (addr - 1) & 0x1ffffff
  let h = 0x811c9dc5
  for (let n = 0; n < 40; n++) {
    const hw = u16(o)
    const next = u16(o + 2)
    let word = hw
    let step = 2
    if ((hw & 0xf800) === 0xf000 && (next & 0xf800) === 0xf800) {
      word = 0xf000f800 >>> 0 // appel de fonction : l'adresse change selon la ROM
      step = 4
    }
    h = Math.imul(h ^ (word & 0xffff), 16777619) >>> 0
    if (step === 4) h = Math.imul(h ^ 0xbeef, 16777619) >>> 0
    o += step
    if (hw === 0x4770 || hw === 0x4700 || (hw & 0xff00) === 0xbd00) break // bx lr, bx r0, pop {..., pc}
  }
  return h.toString(16).padStart(8, '0')
}

// Variante « serrée » : s'arrête aussi à `bx rN` (N quelconque) pour ne pas lire la table de constantes qui suit
// (elle change d'une ROM à l'autre). Sert aux correspondances Émeraude -> Rouge Feu ci-dessous.
export function fingerprintTight(rom: Uint8Array, addr: number, max = 40): string {
  const u16 = (o: number): number => (o >= 0 && o + 1 < rom.length ? rom[o] | (rom[o + 1] << 8) : 0)
  let o = (addr - 1) & 0x1ffffff
  let h = 0x811c9dc5
  for (let n = 0; n < max; n++) {
    const hw = u16(o)
    const next = u16(o + 2)
    let word = hw
    let step = 2
    if ((hw & 0xf800) === 0xf000 && (next & 0xf800) === 0xf800) {
      word = 0xf000f800 >>> 0
      step = 4
    }
    h = Math.imul(h ^ (word & 0xffff), 16777619) >>> 0
    if (step === 4) h = Math.imul(h ^ 0xbeef, 16777619) >>> 0
    o += step
    if ((hw & 0xff87) === 0x4700 || (hw & 0xff00) === 0xbd00) break
  }
  return h.toString(16).padStart(8, '0')
}
