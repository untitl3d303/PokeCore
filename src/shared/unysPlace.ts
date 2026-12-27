// Annonce d'un lieu à Unys : ce que la carte en dit, les dessins de la ROM et le déroulé image par image (30 par seconde).
import type { DsText } from './dsUi'

export interface UnysPlace {
  icon: number // signe devant le nom
  display: number // 0 jamais, 1 toujours, 2 à la reprise d'une partie, 3 sauf à la reprise
  season: number
}

export interface UnysPlaceArt<I = string> {
  top: I // 256x40, en haut de l'écran
  bottom: I // 256x32, en bas
  seasons: I[]
  icons: Record<number, I>
  ink: DsText
}

export const unysPlaceShown = (place: UnysPlace | undefined, resumed: boolean): boolean =>
  !place || place.display === 1 || (place.display === 2 && resumed) || (place.display === 3 && !resumed)

const [IN, SWING, HOLD, OUT] = [6, 4, 32, 12]
export const UNYS_PLACE_FRAMES = IN + SWING + HOLD + OUT

/** Décalage vertical, en points, de la bande du haut (nom) et de celle du bas (saison) ; null : plus rien. */
export function unysPlaceAt(frame: number): { top: number; bottom: number } | null {
  if (frame >= UNYS_PLACE_FRAMES) return null
  if (frame < IN) return { top: -32 + (32 * frame) / IN, bottom: 32 - (32 * frame) / IN }
  if (frame < IN + SWING) {
    const s = Math.round(3 * Math.sin((Math.PI * (frame - IN)) / SWING))
    return { top: -s, bottom: s }
  }
  const out = (frame - IN - SWING - HOLD) / OUT
  return out <= 0 ? { top: 0, bottom: 0 } : { top: -64 * out, bottom: 32 * out }
}
