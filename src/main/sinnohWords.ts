// Mots à la mode (Frimapic) : ceux que le joueur a appris, gardés dans la partie.
import { loadSave, writeSave } from './saveStore'

const WORDS = 32 // mots de la liste (vérifié par la taille de la banque avant tout appel)

/** [0] = tous appris ? ; [1] = en apprendre un au hasard (0xffff s'il n'en reste pas) ; [2] = ceux appris, un bit par mot */
export async function toughWordOp(a: number[]): Promise<number> {
  const save = await loadSave()
  const known = new Set(save.sinnohToughWords ?? [])
  if (a[0] === 0) return known.size >= WORDS ? 1 : 0
  if (a[0] === 2) return [...known].reduce((mask, i) => (mask | (1 << i)) >>> 0, 0)
  const left = Array.from({ length: WORDS }, (_, i) => i).filter((i) => !known.has(i))
  if (!left.length) return 0xffff
  const word = left[Math.floor(Math.random() * left.length)]
  save.sinnohToughWords = [...known, word]
  await writeSave(save)
  return word
}
