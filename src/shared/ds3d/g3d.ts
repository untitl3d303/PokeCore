// Fichiers 3D de la DS (modèles BMD0, animations BCA0/BTA0...) : en-tête, blocs et dictionnaires de noms.
// Logique pure : octets -> structures, rien n'est copié de la ROM au-delà de la lecture.

export const u8 = (b: Uint8Array, o: number): number => b[o] ?? 0
export const u16 = (b: Uint8Array, o: number): number => u8(b, o) | (u8(b, o + 1) << 8)
export const s16 = (b: Uint8Array, o: number): number => (u16(b, o) << 16) >> 16
export const u32 = (b: Uint8Array, o: number): number => (u16(b, o) | (u16(b, o + 2) << 16)) >>> 0
export const s32 = (b: Uint8Array, o: number): number => u32(b, o) | 0
export const tag = (b: Uint8Array, o: number): string => String.fromCharCode(u8(b, o), u8(b, o + 1), u8(b, o + 2), u8(b, o + 3))

/** Blocs d'un fichier 3D DS : nom (MDL0, TEX0...) -> position du bloc dans le fichier. */
export function g3dBlocks(b: Uint8Array): Map<string, number> {
  const out = new Map<string, number>()
  const n = u16(b, 14)
  for (let i = 0; i < n; i++) {
    const o = u32(b, 16 + i * 4)
    if (o + 8 <= b.length) out.set(tag(b, o), o)
  }
  return out
}

export interface DictEntry {
  name: string
  at: number // position des données de l'entrée dans le fichier
}

/**
 * Dictionnaire de noms : nombre d'entrées, arbre de recherche (ignoré), puis taille d'une entrée, place des noms
 * (16 octets chacun) et données des entrées.
 */
export function g3dDict(b: Uint8Array, o: number): DictEntry[] {
  const n = u8(b, o + 1)
  const e = o + u16(b, o + 6)
  const unit = u16(b, e)
  const names = e + u16(b, e + 2)
  const out: DictEntry[] = []
  for (let i = 0; i < n; i++) {
    let name = ''
    for (let k = 0; k < 16; k++) {
      const c = u8(b, names + i * 16 + k)
      if (!c) break
      name += String.fromCharCode(c)
    }
    out.push({ name, at: e + 4 + i * unit })
  }
  return out
}
