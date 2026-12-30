// Chauffe d'un modèle refait avant son entrée : chaque matière est dessinée une fois hors de l'écran, une par étape,
// pour que la puce n'ait plus rien à compiler ni à recevoir au premier vrai dessin.
import type { SkinMon } from './skin'

export function* chauffe(skin: SkinMon, draw: () => void): Generator<void> {
  const seen = new Set<string>()
  // d'abord sans aucun morceau : flammes, halo et lueurs seuls
  const steps = [null, ...skin.visiblePieces().filter((p) => {
    const key = p.material.name + (p.feather ? '+' : '')
    return !seen.has(key) && !!seen.add(key)
  })]
  try {
    for (const piece of steps) {
      skin.only = piece
      draw()
      skin.only = undefined
      yield
    }
  } finally {
    skin.only = undefined
    skin.shell = 0
    // ce qui a été retenu d'après la pose d'attente est recalculé au premier vrai dessin
    for (const key of Object.keys(skin.memo)) if (!/^(masque|aile)\//.test(key)) delete skin.memo[key]
  }
}
