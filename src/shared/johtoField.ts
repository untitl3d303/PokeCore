// Attaques de terrain à Johto : attaques, badges exigés et scripts communs de HeartGold (contrôlés sur la ROM par
// johtoField.test et main/johtoFieldRom.test). Badges : 0 à 7 = Johto, 8 à 15 = Kanto.
import { SINNOH_BADGE } from './sinnohFlags'

/** Case tourbillon : de l'eau qu'on ne traverse qu'avec SIPHON (numéro libre à côté de ceux de Sinnoh). */
export const DS_WHIRLPOOL = 0x1e6

export const JOHTO_MOVE = { cut: 15, fly: 19, surf: 57, strength: 70, whirlpool: 250, rocksmash: 249, waterfall: 127, rockclimb: 431, flash: 148, headbutt: 29 } as const
export type JohtoMoveName = keyof typeof JOHTO_MOVE

export const JOHTO_MOVE_BADGE: Record<JohtoMoveName, number> = { rocksmash: 0, cut: 1, strength: 2, surf: 3, fly: 4, whirlpool: 6, waterfall: 7, rockclimb: 15, flash: -1, headbutt: -1 }

/** Scripts joués en appuyant sur A devant l'obstacle. VOL n'en a pas ; celui de FLASH (10006) est vide. */
export const JOHTO_SCRIPT = { cut: 10000, rocksmash: 10001, strength: 10002, rockclimb: 10003, surf: 10004, waterfall: 10005, headbutt: 10014, whirlpool: 10016 } as const
/** Scripts joués depuis l'équipe (emplacement du monstre dans la variable 0x8000). VOL n'en a pas. */
export const JOHTO_MENU_SCRIPT = { cut: 10007, rocksmash: 10008, strength: 10009, rockclimb: 10010, surf: 10011, waterfall: 10012, flash: 10013, whirlpool: 10017, headbutt: 10018 } as const

/** Attaques proposées dans l'équipe (COUP D'BOULE pas encore branché). */
export const JOHTO_TEAM_MOVES = (Object.keys(JOHTO_MOVE) as JohtoMoveName[]).filter((m) => m !== 'headbutt')

export const hasJohtoBadge = (flags: number[], name: JohtoMoveName): boolean => {
  const badge = JOHTO_MOVE_BADGE[name]
  return badge < 0 || flags.includes(SINNOH_BADGE + badge)
}

/** Une fois SIPHON lancé, on glisse à travers les cases du tourbillon. */
export const whirlpoolSlide = (beh: number, facing: 'up' | 'down' | 'left' | 'right', crossing: boolean): { dir: 'up' | 'down' | 'left' | 'right'; kind: 'current' } | null =>
  crossing && beh === DS_WHIRLPOOL ? { dir: facing, kind: 'current' } : null
