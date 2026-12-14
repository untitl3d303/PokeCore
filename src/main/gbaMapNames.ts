import { engineOf, type Reader } from './gbaMaps'
import { readName, titleCase } from './gbaNames'

// Noms des lieux (sections de carte) : table de pointeurs de 4 octets vers des textes, une entrée par numéro de section
// à partir de la première section de Kanto (celle de Bourg Palette). Retrouvée par sa structure : la première suite
// d'au moins `need` pointeurs consécutifs vers des textes lisibles.
// Émeraude : entrées de 8 octets (x, y, largeur, hauteur sur la carte de la région, puis pointeur du nom), dès la section 0.
export function extractMapNames(r: Reader, firstSection: number, need: number): Record<number, string> | null {
  const layouts = engineOf(r) === 'emerald' ? [8, 4] : [4]
  for (const stride of layouts) {
    const found = scanNames(r, firstSection, need, stride)
    if (found) return found
  }
  return null
}

function scanNames(r: Reader, firstSection: number, need: number, stride: number): Record<number, string> | null {
  const at = stride - 4 // place du pointeur dans l'entrée
  const box = (o: number): boolean => stride === 4 || (r.u8(o) < 64 && r.u8(o + 1) < 64 && r.u8(o + 2) >= 1 && r.u8(o + 2) < 64 && r.u8(o + 3) >= 1 && r.u8(o + 3) < 64)
  const textAt = (v: number): string | null => {
    if (!r.isPtr(v)) return null
    const o = r.off(v)
    if (o < 0 || o + 32 >= r.rom.length) return null
    let len = 0
    while (len < 32 && r.u8(o + len) !== 0xff) len++
    if (len < 2 || len >= 32) return null
    const s = readName(r, o, len)
    return s.includes('?') || s.replace(/ /g, '').length < 2 ? null : s
  }
  // Émeraude : quelques sections ont un nom vide ou à code spécial (base secrète, section dynamique) : on les tolère,
  // mais 9 entrées sur 10 au moins doivent avoir un nom lisible
  const ok = (o: number): boolean => o + stride <= r.rom.length && box(o) && (stride === 8 ? r.isPtr(r.u32(o + at)) : textAt(r.u32(o + at)) !== null)
  for (let o = 0; o + need * stride < r.rom.length; o += 4) {
    if (!ok(o)) continue
    let n = 0
    while (ok(o + n * stride)) n++
    if (n >= need && (o < stride || !ok(o - stride))) {
      const out: Record<number, string> = {}
      for (let k = 0; k < n; k++) {
        const t = textAt(r.u32(o + k * stride + at))
        if (t !== null) out[firstSection + k] = titleCase(t)
      }
      if (Object.keys(out).length * 10 >= n * 9) return out
    }
    o += Math.max(0, n - 1) * stride
  }
  return null
}
