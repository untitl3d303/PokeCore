// Langue d'une ROM DS de la 4e génération (dernière lettre du code de jeu). Les lecteurs reconnaissent leurs banques de
// texte au contenu : chaque repère se donne en français et en anglais (l'ordre des banques et des lignes est le même).
export const dsFr = (rom: { code: string }): boolean => rom.code[3] === 'F'

/** Repère écrit dans la langue de la ROM. */
export function dsWord(rom: { code: string }): <T>(fr: T, en: T) => T {
  const fr = dsFr(rom)
  return <T>(a: T, b: T): T => (fr ? a : b)
}
