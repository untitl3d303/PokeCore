// Rayons du cercle visible dans les grottes sombres (sFlashLevelToRadius du jeu), trouvés par structure :
// table de u16 qui commence par 200, 72, strictement décroissante, suivie (alignée sur 4 octets) du s32 gMaxFlashLevel
// = nombre d'entrées - 1. Rouge Feu / Vert Feuille : 5 niveaux ; Émeraude : 9 (dernier = 0, noir complet).
import type { Reader } from './gbaMaps'

export function findFlashRadii(r: Reader): number[] | null {
  const b = r.rom
  const size = b.length
  for (let at = 0; at + 40 < size; at += 2) {
    if (b[at] !== 200 || b[at + 1] !== 0 || b[at + 2] !== 72 || b[at + 3] !== 0) continue
    for (let n = 3; n <= 12; n++) {
      const end = at + n * 2
      const max = end + ((4 - (end % 4)) % 4)
      if (r.u32(max) !== n - 1) continue
      const radii = Array.from({ length: n }, (_, i) => r.u16(at + i * 2))
      if (radii.every((v, i) => i === 0 || v < radii[i - 1])) return radii
    }
  }
  return null
}
