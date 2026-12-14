// Direction à suivre quand plusieurs touches de direction sont tenues : la dernière pressée gagne ;
// quand on la relâche, on revient à la plus récente encore enfoncée (sans s'arrêter).
export type DirKey = 'up' | 'down' | 'left' | 'right'

// order : codes de touches dans l'ordre de pression (le plus récent à la fin).
export function pushKey(order: number[], code: number): void {
  const i = order.indexOf(code)
  if (i >= 0) return // déjà là (répétition clavier) : garde sa place
  order.push(code)
}

export function removeKey(order: number[], code: number): void {
  const i = order.indexOf(code)
  if (i >= 0) order.splice(i, 1)
}

// held : touches réellement enfoncées ; dirOf : code -> direction (ou null si pas une direction).
export function latestDirection(order: number[], held: ReadonlySet<number>, dirOf: (code: number) => DirKey | null): DirKey | null {
  for (let i = order.length - 1; i >= 0; i--) {
    const c = order[i]
    if (!held.has(c)) {
      order.splice(i, 1) // touche oubliée (remise à zéro) : on nettoie
      continue
    }
    const d = dirOf(c)
    if (d) return d
  }
  return null
}
