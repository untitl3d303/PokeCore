// Questions de genre des scripts d'Unys : qui répond, le pronom (mots qui parlent du joueur) ou l'apparence (le monde) ?
// Liste relevée sur la ROM en lisant les deux branches. Nommée par zone et numéro de script, ou fichier de textes et ligne.
import type { Gen5ScriptFile, Gen5ScriptSet } from './gen5Scripts'

/** Genre mis dans une variable (225) : ces scripts n'en tirent que des mots sur le joueur. Partout ailleurs, l'apparence. */
export const PRONOUN_SCRIPTS: readonly { zone: number; script: number }[] = [
  { zone: 440, script: 4 }, // Amaillide : « il / elle s'appelle »
  { zone: 278, script: 1 }, // Palais de N : « ce garçon / cette fille » (le script 2 partage la question)
  { zone: 145, script: 1 }, // Ligue : « Monsieur / Madame »
  { zone: 413, script: 3 }, // Vaguelone : « mon grand / ma grande »
  { zone: 51, script: 2 }, // appels de Bianca
  { zone: 317, script: 7 },
  { zone: 439, script: 17 }
]

/** Deux messages selon le genre (72) : d'ordinaire ils parlent du joueur. Ici c'est l'autre héros qui parle :
 * fichier de textes -> lignes (celle du joueur garçon). */
export const LOOK_SPEECH: Readonly<Record<number, readonly number[]>> = {
  72: [21], // Méanville : la partenaire du Métro se présente
  10: [104, 77, 78, 79], // Métro de Combat : le partenaire
  673: [110, 112, 114] // Vokit : Brenda ou Julien
}

export const lookSpeech = (textFile: number, line: number): boolean => LOOK_SPEECH[textFile]?.includes(line) ?? false

/** Vrai si le script parti de `start` passe par la commande à `at`. */
function reaches(file: Gen5ScriptFile, start: number, at: number): boolean {
  const seen = new Set<number>()
  const todo = [start]
  while (todo.length) {
    for (let a = todo.pop()!; !seen.has(a); ) {
      const c = file.commands.get(a)
      if (!c) break
      if (a === at) return true
      seen.add(a)
      for (const r of c.shape.refs) if (r.code) todo.push(c.args[r.arg])
      if (!c.shape.next) break
      a = c.next
    }
  }
  return false
}

/** La question à cette place du fichier de scripts est-elle de celles que le pronom répond ? */
export function pronounAsked(set: Gen5ScriptSet, zones: readonly { scripts: number }[], fileIndex: number, at: number): boolean {
  return PRONOUN_SCRIPTS.some(({ zone, script }) => {
    if (zones[zone]?.scripts !== fileIndex) return false
    const file = set.file(fileIndex)
    const start = file?.entries[script - 1]
    return !!file && start !== undefined && reaches(file, start, at)
  })
}
