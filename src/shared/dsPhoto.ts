// Studio photo et album des jeux DS : ce qui est gardé avec la partie (une description, jamais une image)
// et les demandes de la fenêtre au jeu.
import type { Piece, VisualOpen } from './sinnohContestVisualShow'

/** Accessoires posés au plus dans le studio (supposé : le studio n'a pas de rang comme un concours). */
export const STUDIO_LIMIT = 10
/** Photos gardées par l'album du photographe (supposé : décompilation). */
export const ALBUM_MAX = 36

export interface DsPortrait {
  dex: number
  shiny: boolean
  name: string
  trainer: string
  items: Piece[] // écarts au centre du {#Mon}, du fond vers l'avant
  backdrop?: number
  title?: string // mot choisi par le joueur
  date: string // AAAA-MM-JJ
}

export interface DsShot {
  id: number // numéro de la photo dans le script
  date: string
  zone?: number
  place: string
  girl?: boolean // tenue du joueur
  team: { dex: number; shiny: boolean; name: string }[]
  follower?: number // place dans l'équipe de celui qui suit
}

export interface DsPhotoSave { portrait?: DsPortrait; album?: DsShot[] }

// dress : écran d'habillage avec ce fond posé dans le cadre ('' : image illisible)
export type StudioOpen = VisualOpen & { backdrops: { id: number; name: string; dress?: string }[] }

export interface PortraitView extends DsPortrait {
  front: string
  yOffset: number
  backdropName: string
  background: string // fond de l'écran ; '' : absent
  framed?: boolean // le fond choisi est dessiné dans l'image : pas de cadre blanc par-dessus
  accessories: Record<number, string>
}

export type ShotView = Omit<DsShot, 'team'> & { team: (DsShot['team'][number] & { front: string })[] }

export type PhotoAsk =
  | { kind: 'studio'; slot: number }
  | { kind: 'dress'; slot: number; items: Piece[]; backdrop?: number }
  | { kind: 'title'; title: string }
  | { kind: 'portrait' }
  | { kind: 'shot'; id: number; map: { group: number; index: number } | null }
  | { kind: 'album' }

export interface PhotoAnswers {
  studio: StudioOpen
  dress: true
  title: true
  portrait: PortraitView
  shot: ShotView
  album: ShotView[]
}

/** Date du jour, à l'heure du joueur. */
export const photoDay = (now: Date): string => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

export const shownDay = (date: string): string => date.split('-').reverse().join('/')
