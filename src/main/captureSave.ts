import type { SaveData, StoredMon } from '@shared/mon'
import { noteUnown } from '@shared/johtoUnown'
import { addToPc, PARTY_MAX } from '@shared/pcStorage'
import { stampNew } from '@shared/trust'
import { letterOf, UNOWN_NUM } from '@shared/unown'
import { gameDex } from './gameData'

function add(list: number[], n: number): void {
  if (n > 0 && !list.includes(n)) list.push(n)
}

// Marque une espèce comme vue dans le dex (numéros dex).
export function markSeen(save: SaveData, species: string, mon?: StoredMon): void {
  const num = gameDex.species.get(species).num
  add(save.dex.seen, num)
  if (!mon || num !== UNOWN_NUM) return
  save.dex.unownSeen ??= letterOf(mon) // le Dex montre la première lettre vue
  noteUnown(save, mon)
}

// Range un monstre capturé : dans l'équipe s'il y a de la place, sinon dans le PC (boîte courante d'abord).
export function addCaptured(save: SaveData, mon: StoredMon, kind: 'caught' | 'gift' = 'caught'): void {
  stampNew(mon, save, kind, `niveau ${mon.level}`)
  if (save.party.length < PARTY_MAX) save.party.push(mon)
  else if (!addToPc(save.pc, mon)) return // PC plein : le monstre n'est pas gardé
  else save.lastToPc = mon.uid // pour les scripts : boîte (special 394) et surnom (358)
  if (mon.egg !== undefined) return // oeuf : le {#Dex} ne l'apprend qu'à l'éclosion
  const num = gameDex.species.get(mon.species).num
  markSeen(save, mon.species, mon)
  add(save.dex.caught, num)
}

// Retire une balle du sac ; faux s'il n'y en a plus.
export function takeBall(save: SaveData, ball: string): boolean {
  const n = save.items[ball] ?? 0
  if (n <= 0) return false
  save.items[ball] = n - 1
  return true
}
