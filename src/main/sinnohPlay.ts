// La partie en cours se joue-t-elle dans une région DS (Sinnoh ou Johto, même moteur) ? Posé par romStore, lu par
// tout ce qui cherche quelque chose par (groupe, numéro) de carte (ces numéros désigneraient une autre carte dans la ROM GBA).
import type { Region } from '@shared/game'

let region: 'sinnoh' | 'johto' | null = null
let unys = false

export function setSinnohPlay(r: Region): void {
  region = r === 'sinnoh' || r === 'johto' ? r : null
  unys = r === 'unys'
}

/** Vrai à Sinnoh ET à Johto : tout ce qui vient de la ROM DS de la partie. */
export const isSinnoh = (): boolean => region !== null
/** Unys (Blanc 2, 5e génération) : à part, isSinnoh() y est faux (il veut dire « ROM de 4e génération »). */
export const isUnys = (): boolean => unys
/** N'importe quelle région DS : écran de combat DS (Unys compris). */
export const isDsPlay = (): boolean => isSinnoh() || isUnys()
/** Pour ce qui n'existe que dans un des deux jeux. */
export const isJohto = (): boolean => region === 'johto'
/** Région dont la ROM DS est lue ; hors partie DS, Platine (images et noms de la 4e génération). */
export const dsRegion = (): 'sinnoh' | 'johto' => region ?? 'sinnoh'

// Héros choisi dans la partie en cours (planches de personnage de la ROM DS).
let girl = false
export function setSinnohGirl(on: boolean): void {
  girl = on
}
export const sinnohGirl = (): boolean => girl
