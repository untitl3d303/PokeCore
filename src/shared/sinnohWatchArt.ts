// Montre de Sinnoh : formes partagées entre la lecture de la ROM, la partie et le dessin.
import type { Img } from './dsImg'
import type { WatchApp } from './sinnohWatchApps'

export interface WatchSprite { img: Img; x: number; y: number } // coin haut-gauche par rapport au centre

export interface WatchArt {
  screens: Record<WatchApp, Img> // 256 x 192, sans rien de ce qui change
  digits: Img[] // 0 à 9, horloge
  small: WatchSprite[] // 0 à 9, podomètre et onglet
  reset: WatchSprite
  calc: { digits: Img[]; blank: Img; ops: Img[]; noOp: Img } // chiffres 0 à 9, virgule, moins, « ? » ; + - x :
  friend: WatchSprite[] // coeurs 1 à 3, puis l'ombre (se méfie)
  daycare: WatchSprite[] // chiffres 0 à 9, mâle, femelle
  moves: { left: WatchSprite; right: WatchSprite; on: WatchSprite; off: WatchSprite; chart: number[][]; types: Img[]; texts: Img[] }
  affinity: { meter: WatchSprite[]; button: WatchSprite; left: WatchSprite; right: WatchSprite }
  historyTitle: Img
  more: {
    hands: WatchSprite[] // minutes, heures
    counter: WatchSprite[]; coin: WatchSprite[]; memo: WatchSprite[]; link: WatchSprite[]; roulette: WatchSprite[]; kitchen: WatchSprite[]; slider: WatchSprite
    calendar: { box: WatchSprite; marked: Img; unmarked: Img; months: Img[]; digits: Img[][] }
  }
  berryTitle: Img // légende de la carte des baies
  dowsing: { ring: WatchSprite[]; items: WatchSprite[] } // onde (5 temps), objet selon sa portée (3)
  map: { cursor: WatchSprite; marks: WatchSprite[]; held: WatchSprite[]; berry: WatchSprite; roamer: WatchSprite }
  dark: number[]
  mid: number[]
  ink: number[]
  back: number[]
}

export interface WatchPoint { x: number; y: number }
export interface WatchData {
  party: { dex: number; egg: boolean; hp: number; max: number; friendship: number }[]
  compat: number[][] // entre deux membres de l'équipe : 0 très bonne entente, 1, 2, 3 aucune
  daycare: { mons: { dex: number; gender: 'M' | 'F' | 'N'; level: number }[]; egg: boolean }
  history: number[] // dernières créatures obtenues, la plus ancienne d'abord (12 au plus)
  hidden: { dx: number; dz: number; range: number }[] // objets cachés encore là, en cases depuis le joueur
  // cartes : places en blocs de 32 cases de la région ; repères en pixels de l'écran
  player: WatchPoint | null
  berries: WatchPoint[]
  roamers: WatchPoint[]
  marks: WatchPoint[]
  prefs?: import('./sinnohWatchAppState').WatchPrefs // couleur, jours cochés, dessin
}
/** Repères neufs : rangés en bas de la carte, comme au premier jour. */
export const DEFAULT_MARKS: readonly WatchPoint[] = Array.from({ length: 6 }, (_, i) => ({ x: 120 + 16 * i, y: 168 }))
export const EMPTY_WATCH_DATA: WatchData = { party: [], compat: [], daycare: { mons: [], egg: false }, history: [], hidden: [], player: null, berries: [], roamers: [], marks: [] }

// Dans WatchData, `dex` désigne l'icône à dessiner : le numéro national, plus la forme (lettre de Zarbi).
const FORM_STEP = 1000
export const watchKey = (dex: number, form = 0): number => dex + form * FORM_STEP
export const watchKeyParts = (key: number): [dex: number, form: number] => [key % FORM_STEP, Math.floor(key / FORM_STEP)]

export interface WatchState { hours: number; minutes: number; steps: number; data: WatchData; icon: (dex: number) => Img | null; more?: import('./sinnohWatchAppState').WatchMore }
export interface WatchBox { x: number; y: number; w: number; h: number }
