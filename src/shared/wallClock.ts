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

// Réglage de l'heure (StartWallClock) : une image du jeu (60 par seconde). Gauche / droite tenus font tourner l'aiguille
// des minutes de plus en plus vite (1, 2, 3 puis 6 degrés par image selon la durée), chaque image tenue avançant l'heure
// d'une minute ; l'aiguille rattrape ensuite le multiple de 6 degrés le plus proche avant de reprendre la main.
export interface ClockSet {
  hours: number
  minutes: number
  minuteAngle: number
  hourAngle: number
  speed: number // images tenues (plafond 255)
  dir: -1 | 0 | 1
}

export function startClockSet(hours: number, minutes: number): ClockSet {
  return { hours, minutes, minuteAngle: minutes * 6, hourAngle: handAngles(hours, minutes).hour, speed: 0, dir: 0 }
}

export function minuteDelta(speed: number): number {
  return speed > 60 ? 6 : speed > 30 ? 3 : speed > 10 ? 2 : 1
}

function newMinuteAngle(angle: number, dir: -1 | 0 | 1, speed: number): number {
  const d = minuteDelta(speed)
  if (dir < 0) return angle ? angle - d : 360 - d
  if (dir > 0) return angle < 360 - d ? angle + d : 0
  return angle
}

// held : -1 gauche tenue, 1 droite tenue (droite l'emporte, comme le jeu), 0 rien.
export function stepClockSet(s: ClockSet, held: -1 | 0 | 1): ClockSet {
  if (s.minuteAngle % 6) return { ...s, minuteAngle: newMinuteAngle(s.minuteAngle, s.dir, s.speed) }
  const n = { ...s, minuteAngle: s.minutes * 6, hourAngle: handAngles(s.hours, s.minutes).hour, dir: held }
  if (!held) return { ...n, speed: 0 }
  n.speed = Math.min(255, s.speed + 1)
  n.minuteAngle = newMinuteAngle(n.minuteAngle, held, n.speed)
  if (held < 0) {
    if (n.minutes > 0) n.minutes--
    else {
      n.minutes = 59
      n.hours = n.hours > 0 ? n.hours - 1 : 23
    }
  } else if (n.minutes < 59) n.minutes++
  else {
    n.minutes = 0
    n.hours = n.hours < 23 ? n.hours + 1 : 0
  }
  return n
}
