// Radio de HeartGold : cadran, chaînes, effets. Code pur ; textes, tables et images viennent de la ROM.

/** Ce que le cadran propose selon le lieu (et l'histoire). */
export type RadioArea = 'johto' | 'kanto' | 'expn' | 'silence' | 'alph' | 'rocket' | 'mahogany'

export interface RadioDial { x: number; y: number; r: number }

/** Zones de réglage lues dans la ROM : paires (son net, son avec grésillements) par fréquence. */
export interface RadioHits {
  bands: RadioDial[] // Johto 8, Kanto 6, Kanto étendu 10 : les premières de cette liste
  single: RadioDial[] // Ruines d'Alpha
  wide: RadioDial[] // Team Rocket et Acajou
  area: RadioDial // limite de l'aiguille
  buttons: { x: number; y: number; w: number; h: number }[] // les quatre préréglages dessinés aux coins
}

export interface RadioArt { top: string; bottom: string; cursor: { png: string; x: number; y: number } | null } // PNG en base64

export type RadioMusic = 'march' | 'lullaby' | 'hoenn' | 'sinnoh' | 'flute' | 'unown'
/** Ordre des airs demandés par les scripts du jeu. */
export const RADIO_MUSICS: readonly (RadioMusic | null)[] = [null, 'march', 'lullaby', 'hoenn', 'sinnoh', 'flute', 'unown']

export interface RadioShowData {
  title: string
  host: string
  lines: string[]
  music: number | null // séquence à lancer ; -1 silence, null aucune émission lisible
  effect: RadioMusic | null
  jingle?: { lines: string[]; music: number } // fin d'émission, suivie d'une publicité
  heard?: boolean // le mot de passe du jour a été annoncé
}

export interface RadioOpen { area: RadioArea; hits: RadioHits; art: RadioArt }

export const radioBands = (area: RadioArea, hits: RadioHits): RadioDial[] =>
  area === 'johto' ? hits.bands.slice(0, 8)
    : area === 'kanto' ? hits.bands.slice(0, 6)
      : area === 'expn' ? hits.bands
        : area === 'alph' ? hits.single
          : area === 'silence' ? [] : hits.wide

const inside = (d: RadioDial, x: number, y: number): boolean => (x - d.x) ** 2 + (y - d.y) ** 2 < d.r ** 2

/** Fréquence sous l'aiguille (0 à 7) et qualité (2 net, 1 grésillements) ; null = rien. */
export function radioAt(area: RadioArea, hits: RadioHits, x: number, y: number): { station: number; strength: 1 | 2 } | null {
  const i = radioBands(area, hits).findIndex((d) => inside(d, x, y))
  if (i < 0) return null
  const station = area === 'rocket' ? 6 : area === 'mahogany' ? 7 : area === 'alph' ? 5 : i >> 1
  return { station, strength: i % 2 ? 1 : 2 }
}

export const radioInDial = (hits: RadioHits, x: number, y: number): boolean => inside(hits.area, x, y)

/** Émissions, dans l'ordre du jeu. */
export const SHOW = { music: 0, talk: 1, search: 2, drama: 3, buena: 4, profiles: 5, town: 6, flute: 7, unown: 8, rocket: 9, signal: 10, ads: 11 } as const

/** Émission entendue sur une fréquence à cette heure. */
export function radioShowAt(station: number, hour: number): number {
  switch (station) {
    case 1: return SHOW.talk
    case 2: return SHOW.profiles + (hour % 2)
    case 3: return SHOW.search + (hour % 3)
    case 4: return SHOW.flute
    case 5: return SHOW.unown
    case 6: return SHOW.rocket
    case 7: return SHOW.signal
    default: return SHOW.music
  }
}

/** Air à effet reconnu au nom de la séquence (les versions « 8 bits » comptent aussi). */
export function radioMusicOf(name: string): RadioMusic | null {
  const n = name.replace('SEQ_GS_P_', 'SEQ_GS_')
  return n === 'SEQ_GS_RADIO_MARCH' ? 'march' : n === 'SEQ_GS_RADIO_KOMORIUTA' ? 'lullaby' : n === 'SEQ_GS_RADIO_R_101' ? 'hoenn'
    : n === 'SEQ_GS_RADIO_R_201' ? 'sinnoh' : n === 'SEQ_GS_HUE' ? 'flute' : n === 'SEQ_GS_RADIO_UNKNOWN' ? 'unown' : null
}

/** Marche : plus de rencontres ; berceuse : moins (même mécanisme que les flûtes). */
export const radioRate = (m: RadioMusic | null): number => (m === 'march' ? 1.5 : m === 'lullaby' ? 0.5 : 1)

/** Signal faible : des lettres se perdent. */
export const radioStatic = (line: string, rnd: () => number = Math.random): string =>
  Array.from(line, (c) => (c !== ' ' && rnd() < 0.3 ? '-' : c)).join('')
