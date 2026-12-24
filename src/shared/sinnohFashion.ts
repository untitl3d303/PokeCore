// Boîte Mode de Sinnoh : accessoires et fonds possédés.
export const ACCESSORY_COUNT = 100
export const BACKDROP_COUNT = 18
const FIRST_UNIQUE = 61 // en dessous : 9 de chaque au plus ; à partir de là : un seul
const MASSAGE = [34, 49] as const // accessoires offerts par la masseuse

export interface FashionSave { acc?: Record<number, number>; backdrops?: number[] }

export const accessoryCount = (f: FashionSave | undefined, id: number): number => f?.acc?.[id] ?? 0

export const canFitAccessory = (f: FashionSave | undefined, id: number, count: number): boolean =>
  id >= 0 && id < ACCESSORY_COUNT && accessoryCount(f, id) + count <= (id < FIRST_UNIQUE ? 9 : 1)

export function addAccessory(f: FashionSave, id: number, count: number): boolean {
  if (!canFitAccessory(f, id, count) || count <= 0) return false
  ;(f.acc ??= {})[id] = accessoryCount(f, id) + count
  return true
}

export function removeAccessory(f: FashionSave, id: number, count: number): void {
  const left = accessoryCount(f, id) - count
  if (left > 0) f.acc![id] = left
  else delete f.acc?.[id]
}

export const hasBackdrop = (f: FashionSave | undefined, id: number): boolean => !!f?.backdrops?.includes(id)

export function addBackdrop(f: FashionSave, id: number): void {
  if (id >= 0 && id < BACKDROP_COUNT && !hasBackdrop(f, id)) (f.backdrops ??= []).push(id)
}

/** Un accessoire de la masseuse qu'on n'a pas encore ; -1 = plus aucun. */
export function massageGift(f: FashionSave | undefined, rng: () => number): number {
  const free: number[] = []
  for (let id = MASSAGE[0]; id <= MASSAGE[1]; id++) if (canFitAccessory(f, id, 1)) free.push(id)
  return free.length ? free[Math.floor(rng() * free.length)] : -1
}
