// La partie en cours se joue-t-elle dans une région DS (Sinnoh ou Johto, même moteur) ? Posé par romStore, lu par
// tout ce qui cherche quelque chose par (groupe, numéro) de carte (ces numéros désigneraient une autre carte dans la ROM GBA).
import { isDsRegion, type DsRegion, type Region } from '@shared/game'

let region: DsRegion | null = null

export function setSinnohPlay(r: Region): void {
  region = isDsRegion(r) ? r : null
}

/** Vrai à Sinnoh ET à Johto : tout ce qui vient de la ROM DS de la partie. */
export const isSinnoh = (): boolean => region !== null
/** Pour ce qui n'existe que dans un des deux jeux. */
export const isJohto = (): boolean => region === 'johto'
/** Région dont la ROM DS est lue ; hors partie DS, Platine (images et noms de la 4e génération). */
export const dsRegion = (): DsRegion => region ?? 'sinnoh'

// Héros choisi dans la partie en cours (planches de personnage de la ROM DS).
let girl = false
export function setSinnohGirl(on: boolean): void {
  girl = on
}
export const sinnohGirl = (): boolean => girl
