// Petites listes de noms que les scripts d'Unys glissent dans leurs phrases, trouvées par leur contenu dans la ROM.
import { readText } from '../ndsText'
import type { NdsRom } from '../ndsRom'

export const SYSTEM_TEXTS = 'a/0/0/2'

// Noms des cinq poches du jeu : le fichier de six chaînes en capitales dont la troisième nomme les CT et CS.
export function pocketNames(rom: NdsRom): string[] {
  for (const b of rom.narc(SYSTEM_TEXTS)) {
    if (b.length < 0x14 || b.readUInt16LE(2) !== 6) continue
    const s = readText(b)
    if (s.length === 6 && /^(CT|TMs?)\b/.test(s[2])) return s
  }
  return []
}

// Noms des types : le fichier de 17 chaînes courtes qui commence par le premier type.
export function typeNames(rom: NdsRom): string[] {
  for (const b of rom.narc(SYSTEM_TEXTS)) {
    if (b.length < 0x14 || b.readUInt16LE(2) !== 17) continue
    const s = readText(b)
    if (s[0] === 'Normal' && s.every((n) => n.length > 0 && n.length <= 10)) return s
  }
  return []
}

// Mots de passe de la Frégate : le fichier de cinq mots courts, dont au moins trois faits de chiffres.
export function passwords(rom: NdsRom): string[] {
  const found: string[][] = []
  for (const b of rom.narc(SYSTEM_TEXTS)) {
    if (b.length < 0x14 || b.readUInt16LE(2) !== 5) continue
    const s = readText(b)
    if (s.length === 5 && s.every((w) => /^[\p{L}\d]{4,10}$/u.test(w)) && s.filter((w) => /^\d+$/.test(w)).length >= 3) found.push(s)
  }
  if (found.length !== 1) throw new Error(`mots de passe de la frégate : ${found.length} listes au lieu d'une`)
  return found[0]
}
