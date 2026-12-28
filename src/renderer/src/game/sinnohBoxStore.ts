// Boîtes de l'argent et des jetons des scripts DS : ce qui est affiché en ce moment.
export interface MoneyBox {
  /** « {DS0} ₽ » ou « {DS0} Jet. » lu dans la ROM. */
  line: string
  title: string
  amount: number
  left?: number // ligne posée à ce point de la gauche au lieu d'être calée à droite
  rows?: string[] // fenêtre de plusieurs lignes (tessons)
}

const boxes: (MoneyBox | null)[] = [null, null, null] // 0 argent, 1 jetons, 2 étage ou tessons
let shown: MoneyBox[] = []
const listeners = new Set<() => void>()

function publish(): void {
  shown = boxes.filter((b) => b !== null)
  for (const l of listeners) l()
}

export function setBox(kind: number, box: MoneyBox | null): void {
  boxes[kind] = box
  publish()
}

export const boxAt = (kind: number): MoneyBox | null => boxes[kind]

/** Fin du script, même coupé : plus aucune boîte. */
export function clearBoxes(): void {
  if (!boxes.some(Boolean)) return
  boxes.fill(null)
  publish()
}

export const shownBoxes = (): MoneyBox[] => shown
export const onBoxes = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
