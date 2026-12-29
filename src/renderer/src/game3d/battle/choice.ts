// Construction des choix d'un tour, une place après l'autre (calcul pur).
import type { Request7, SlotChoice7, SlotRequest7 } from '@shared/battle7Types'

/** choix déjà faits, complétés par les places qui n'ont rien à décider ; index de la place à demander, ou -1 */
export function advance(request: Request7, chosen: SlotChoice7[]): { choices: SlotChoice7[]; next: number } {
  const choices = [...chosen]
  while (choices.length < request.slots.length) {
    const slot = request.slots[choices.length]
    if (slot.kind === 'pass' || (slot.kind === 'switch' && !free(slot, choices).length)) choices.push({ type: 'pass' })
    else return { choices, next: choices.length }
  }
  return { choices, next: -1 }
}

/** remplaçants pas encore pris par une autre place */
export function free(slot: SlotRequest7, chosen: SlotChoice7[]): SlotRequest7['switches'] {
  return slot.switches.filter((s) => !chosen.some((c) => c.type === 'switch' && c.uid === s.uid))
}

/** revenir à la dernière place qui avait quelque chose à décider */
export function back(request: Request7, chosen: SlotChoice7[]): SlotChoice7[] {
  const choices = [...chosen]
  while (choices.length) {
    const removed = choices.pop()!
    if (removed.type !== 'pass' || request.slots[choices.length].kind === 'move') break
  }
  return choices
}
