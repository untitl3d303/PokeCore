// Concours de Platine côté jeu. Pour l'instant : la Boîte Mode demandée par les scripts.
import type { SaveData } from '@shared/mon'
import { addAccessory, addBackdrop, canFitAccessory, hasBackdrop, massageGift, removeAccessory } from '@shared/sinnohFashion'
import { writeSave } from './saveStore'
import { isSinnoh } from './sinnohPlay'

/** Commandes « story » des scripts ; null = pas un sujet d'ici. */
export async function fashionService(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (!op.startsWith('acc') && !op.startsWith('back')) return null
  if (!isSinnoh()) return 0 // HeartGold garde aussi son Coffret Mode
  const box = save.sinnohFashion
  if (op === 'accfit') return canFitAccessory(box, a[0], a[1]) ? 1 : 0
  if (op === 'backhas') return hasBackdrop(box, a[0]) ? 1 : 0
  if (op === 'accmassage') {
    const id = massageGift(box, Math.random)
    return id < 0 ? 0xffff : id
  }
  const next = (save.sinnohFashion ??= {})
  if (op === 'accadd') addAccessory(next, a[0], a[1])
  else if (op === 'accremove') removeAccessory(next, a[0], a[1])
  else if (op === 'backadd') addBackdrop(next, a[0])
  else return null
  await writeSave(save)
  return 1
}
