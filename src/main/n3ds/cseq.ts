// Les séquences « CSEQ » de la 3DS ont les commandes de celles de la DS : on les récrit sur place (numéros des sauts
// et des pistes, octets de poids fort en premier) pour les rendre avec le lecteur de la DS.

const JUMPS: Record<number, number> = { 0x88: 0x93, 0x89: 0x94, 0x8a: 0x95 }

/** les données d'une séquence au format du lecteur DS, à partir de la position `start` */
export function toSseq(source: Uint8Array, start: number): Uint8Array {
  const d = Uint8Array.from(source)
  const seen = new Set<number>()
  const todo = [start]
  const swap = (p: number, n: number): void => void d.subarray(p, p + n).reverse()
  while (todo.length) {
    let p = todo.pop()!
    while (p < d.length && !seen.has(p)) {
      seen.add(p)
      // A3 « sur une durée » : le réglage est appliqué d’un coup et la durée devient un réglage sans effet
      if (d[p] === 0xa3 && d[p + 1] >= 0xc0 && d[p + 1] <= 0xdf) {
        const cmd = d[p + 1], value = d[p + 2]
        d.set([cmd > 0xd6 ? 0xd6 : cmd, value, 0xe0, 0, 0], p)
        seen.add(p)
        p += 5
        continue
      }
      let c = d[p++]
      let mode = 0
      while (c === 0xa0 || c === 0xa1 || c === 0xa2) {
        if (c !== 0xa2) mode = c === 0xa0 ? 1 : 2
        c = d[p++]
      }
      // dernier argument remplacé par un tirage (deux s16) ou une variable (un octet)
      const last = (size: number): void => {
        if (mode === 1) swap(p, 2), swap(p + 2, 2), (p += 4)
        else if (mode === 2) p += 1
        else if (size === 2) swap(p, 2), (p += 2)
        else if (size === 1) p += 1
        else while (d[p++] & 0x80);
      }
      if (c < 0x80) (p += 1), last(0)
      else if (c === 0x80 || c === 0x81) last(0)
      else if (c in JUMPS) {
        d[p - 1] = JUMPS[c]
        if (c === 0x88) p += 1
        const target = (d[p] << 16) | (d[p + 1] << 8) | d[p + 2]
        swap(p, 3)
        p += 3
        todo.push(target)
        if (c === 0x89) break
      } else if (c >= 0xb0 && c <= 0xbd) (p += 1), last(2)
      else if (c >= 0xc0 && c <= 0xdf) {
        // réglages que le lecteur DS n'a pas (filtre, envois) : rendus muets
        if (c > 0xd6) d[p - 1] = 0xd6
        last(1)
      } else if (c >= 0xe0 && c <= 0xe3) last(2)
      else if (c === 0xfe) swap(p, 2), (p += 2)
      else if (c === 0xfd || c === 0xff) break
      else if (c !== 0xfc) break
    }
  }
  return d
}
