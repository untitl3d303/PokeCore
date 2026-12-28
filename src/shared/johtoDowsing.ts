// Cherch'Objet de HeartGold : numéro de l'objet et ce qu'il annonce (direction de l'objet caché le plus proche).
import { tr } from './lang/tr'
import { itemFromDs } from './sinnohItems'

export const DOWSING_DS = 471 // numéro DS (supposé)
export const DOWSING_KEY = `item:${itemFromDs(DOWSING_DS)}`

/** Réponse en un nombre : 0 = rien à portée, sinon 1 + (dx + 7) + (dz + 7) * 16. */
export const packDowsing = (dx: number, dz: number): number => 1 + (dx + 7) + (dz + 7) * 16
export const unpackDowsing = (n: number): { dx: number; dz: number } | null => (n > 0 ? { dx: ((n - 1) % 16) - 7, dz: Math.floor((n - 1) / 16) - 7 } : null)

export function dowsingText(n: number): string {
  const at = unpackDowsing(n)
  if (!at) return tr('La machine ne réagit pas.', 'The machine does not respond.')
  if (!at.dx && !at.dz) return tr('La machine s’affole : il y a quelque chose ici même !', 'The machine is going wild: something is right here!')
  const steps = (v: number): string => `${Math.abs(v)} ${tr('pas', Math.abs(v) > 1 ? 'steps' : 'step')}`
  const parts = [
    at.dz ? `${steps(at.dz)} ${at.dz < 0 ? tr('vers le haut', 'up') : tr('vers le bas', 'down')}` : '',
    at.dx ? `${steps(at.dx)} ${at.dx < 0 ? tr('à gauche', 'left') : tr('à droite', 'right')}` : ''
  ].filter(Boolean)
  return `${tr('La machine réagit !', 'The machine responds!')}\n${parts.join(tr(' et ', ' and '))}.`
}
