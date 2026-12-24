// Maman et l'argent : deux réponses, le même refus. Rien n'est épargné.
import { tr } from '../lang/tr'
import type { SinnohOp } from './types'

export const momAnswers = (): string[] => [tr('Non', 'No'), tr('Vraiment pas', 'Really not')]

export const johtoSavingsOp: SinnohOp = async (op, a, c) => {
  if (op !== 'jomomno') return null
  c.decision()
  await c.host.choose?.(momAnswers(), true)
  c.vars[a[0]] = a[1]
  return true
}
