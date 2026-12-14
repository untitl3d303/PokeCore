// Horloge murale (Émeraude) : données lues dans la ROM (src/main/gbaWallClock.ts) et calculs de l'écran,
// reconstitués du code du jeu (angles des aiguilles, place des marques AM / PM).

export interface WallClockMeta {
  coords: [number, number][] // par degré : décalage (pixels) du centre de l'image d'aiguille par rapport au centre du cadran
  texts: { question: string; confirm: string; cancel: string }
  hands: Record<'minute' | 'hour' | 'am' | 'pm', { x: number; w: number; h: number }> // place dans wallclock-hands.png
  backdrop: [string, string] // couleur du fond (garçon, fille), derrière le cadran
  label: { fg: string; shadow: string } // couleurs du libellé du bouton (palette de la ROM)
}

export const CLOCK_CENTER = { x: 120, y: 80 }
// Numéros Émeraude des specials (table gSpecials des ROM FR et USA vérifiée) : StartWallClock, Special_ViewWallClock.
export const WALLCLOCK_EM = { start: 157, view: 158 } as const
const ORBIT = 30 // rayon du trajet des marques AM / PM

// Angles (degrés, sens des aiguilles d'une montre, 0 = midi) : minutes x 6 ; heures x 30 + 5 par dizaine de minutes.
export function handAngles(hours: number, minutes: number): { minute: number; hour: number } {
  return { minute: minutes * 6, hour: (hours % 12) * 30 + Math.floor(minutes / 10) * 5 }
}

const sin2 = (deg: number): number => Math.round(Math.sin((deg * Math.PI) / 180) * 4096)
const cos2 = (deg: number): number => Math.round(Math.cos((deg * Math.PI) / 180) * 4096)

// Marques AM / PM : elles tournent sur un cercle autour du centre ; celle de la période en cours passe en bas.
// Angles de départ du jeu : AM -> (PM 45°, AM 90°), PM -> (PM 90°, AM 135°).
export function periodMarks(hours: number): { am: { x: number; y: number }; pm: { x: number; y: number } } {
  const [pm, am] = hours < 12 ? [45, 90] : [90, 135]
  const at = (a: number): { x: number; y: number } => ({ x: Math.trunc((cos2(a) * ORBIT) / 0x1000), y: Math.trunc((sin2(a) * ORBIT) / 0x1000) })
  return { am: at(am), pm: at(pm) }
}

// Ce que l'écran reçoit : images en data URL (cadran de la couleur du joueur, aiguilles) et données.
export interface WallClockPayload {
  meta: WallClockMeta
  bg: string
  hands: string
}
