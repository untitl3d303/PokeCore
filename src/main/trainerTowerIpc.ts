// Point d'entrée unique de la Tour des Dresseurs pour le renderer (canal tower:call).
import { towerBattle, towerEnter, towerPanel, towerRecords, towerSpecial, type Here } from './trainerTower'

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const hereOf = (v: unknown): Here => (v && typeof v === 'object' && Number.isInteger((v as Here)!.group) && Number.isInteger((v as Here)!.index) ? (v as Here) : null)

export async function towerCall(op: string, a: unknown[]): Promise<unknown> {
  switch (op) {
    case 'special': // (func, arg, dresseur, here)
      return towerSpecial({ func: num(a[0]), arg: num(a[1]), trainer: num(a[2]), here: hereOf(a[3]) })
    case 'battle': // (here, dresseur)
      return towerBattle(hereOf(a[0]), num(a[1]))
    case 'enter': // (here) : cases à poser (autre mise en page), défi quitté abandonné
      return towerEnter(hereOf(a[0]))
    case 'panel':
      return towerPanel()
    case 'records':
      return towerRecords()
  }
  return null
}
