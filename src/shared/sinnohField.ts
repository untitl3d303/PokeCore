// Attaques de terrain de Sinnoh : numéros (cases, scripts communs, attaques, badges) partagés entre la carte et la fenêtre.

// Comportements de case propres à Sinnoh (hors des numéros GBA)
export const DS_CLIMB_NS = 0x1e0 // mur rocheux gravi du nord au sud
export const DS_CLIMB_EW = 0x1e1 // mur rocheux gravi d'est en ouest
export const DS_RAMP_EAST = 0x1e3 // tremplins à vélo
export const DS_RAMP_WEST = 0x1e4
export const DS_BIKE_BRIDGE = 0x1e2 // pont étroit : à vélo seulement
export const DS_SURF_UNDER = 1 << 16 // pont au-dessus de l'eau : en Surf, on passe dessous (hors des 9 bits du comportement)
export const DS_SNOW = 0x1e5 // neige : on y laisse des traces
export const DS_SWAMP_GRASS = 0x1e7 // herbe des marais : rencontres comme l'herbe, sa propre touffe

export const isClimb = (beh: number): boolean => beh === DS_CLIMB_NS || beh === DS_CLIMB_EW
/** Le mur se gravit-il dans ce sens ? */
export const climbsToward = (beh: number, dir: 'up' | 'down' | 'left' | 'right'): boolean =>
  beh === (dir === 'up' || dir === 'down' ? DS_CLIMB_NS : DS_CLIMB_EW)

export const MOVE = { cut: 15, fly: 19, surf: 57, strength: 70, flash: 148, rocksmash: 249, waterfall: 127, defog: 432, rockclimb: 431 } as const
export type FieldMoveName = keyof typeof MOVE

// Badge (0 à 7, ordre de la ROM) ; vérifié sur les phrases des champions de la ROM FR (test gen4Field)
export const MOVE_BADGE: Record<FieldMoveName, number> = { rocksmash: 0, cut: 1, fly: 2, surf: 3, defog: 4, strength: 5, rockclimb: 6, waterfall: 7, flash: -1 }

// Scripts communs des attaques de terrain : numéro de script de la ROM
export const FIELD_SCRIPTS = 10000
export const SCRIPT = { rockclimb: 10003, surf: 10004, waterfall: 10006, strength: 10010, defog: 10014, flash: 10015 } as const

/** Météo de la zone DS (octet de l'en-tête). */
export const DS_FOG = [14, 15]
// numéro DS -> météo du moteur (pluie, averse, orage, neige, grosse neige, blizzard, cendres, sable)
export const DS_SKY: Record<number, number> = { 2: 3, 3: 13, 4: 5, 5: 4, 6: 4, 7: 16, 9: 7, 10: 8, 11: 18 }
export const DS_DARK = 16
