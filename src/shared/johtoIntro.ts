// Discours d'ouverture de Johto (HeartGold) : numéros des répliques et mise en place. Aucun texte ni image ici.

/** Numéros des répliques dans la banque du discours (63 répliques). Les explications tactiles sont laissées. */
export const JOHTO = {
  morning: 1, day: 2, evening: 3, night: 4, lateNight: 5,
  welcome: 6, adventure: [28, 29, 30, 31, 32, 33], inhabited: 34, alongside: 35, aboutYou: 36,
  gender: 37, confirmBoy: 38, confirmGirl: 39, giveName: 40, nameBoy: 41, nameGirl: 42, end: 43,
  infoChoices: [45, 46], yes: 47, no: 48
} as const
export const JOHTO_LINES = 63

/** Fonds dans `art.top` : menu, professeur, aventure, noir (message de l'heure). */
export const JOHTO_BG = { menu: 0, oak: 1, adventure: 2, dark: 3 } as const
/** Poses dans `art.creatures`. */
export const JOHTO_POSE = { idle: 0, hop: 1, ball: 2 } as const

export interface JohtoScene {
  rival: string
  /** Coin haut gauche de chaque pose, sur l'écran de 256 pixels. */
  at: { x: number; y: number }[]
  /** Images (1/60 s) : Ball posée, créature encore blanche, saut. */
  ball: number
  appear: number
  hop: number
}

/** La salutation du professeur selon l'heure. */
export function johtoGreeting(hour: number): number {
  if (hour >= 4 && hour < 11) return JOHTO.morning
  if (hour >= 11 && hour < 16) return JOHTO.day
  if (hour >= 16 && hour < 19) return JOHTO.evening
  return hour >= 19 ? JOHTO.night : JOHTO.lateNight
}
