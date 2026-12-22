// La partie en cours se joue-t-elle à Sinnoh ? Module sans dépendance : posé par romStore, lu par tout ce qui
// cherche quelque chose par (groupe, numéro) de carte (ces numéros désigneraient une autre carte dans la ROM GBA).
let sinnoh = false

export function setSinnohPlay(on: boolean): void {
  sinnoh = on
}

export const isSinnoh = (): boolean => sinnoh

// Héros choisi dans la partie en cours (planches de personnage de la ROM DS).
let girl = false
export function setSinnohGirl(on: boolean): void {
  girl = on
}
export const sinnohGirl = (): boolean => girl
