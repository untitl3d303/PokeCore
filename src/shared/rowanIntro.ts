// Discours d'ouverture de Sinnoh : données lues dans la ROM Platine et découpage des textes en pages.
// Aucun texte ni image ici : seulement les numéros des répliques et la forme des données.
import type { Img } from './dsImg'
import type { RowanTvArt } from './rowanTv'
import type { JohtoScene } from './johtoIntro'

/** Numéros des répliques dans la banque du discours (45 répliques). */
export const ROWAN = {
  welcome: 0, myName: 1, control0: 2, control1: 3, control2: 4, control3: 5, controlIcon: 6, understood: 7,
  anythingElse: 9, adventure: [10, 11, 12, 13, 14, 15], inhabited: 16, haveBall: 17, alongside: 19, aboutYou: 20,
  gender: 21, confirmBoy: 22, confirmGirl: 23, giveName: 24, nameBoy: 25, nameGirl: 26, soYouAre: 27,
  rivalAsk: 28, rivalConfirm: 29, end: 30, infoChoices: [31, 32, 33], yes: 34, no: 35, rivalChoices: [36, 37, 38, 39, 40]
} as const
export const ROWAN_LINES = 45

/** Images du discours : couches de 256x192, sauf la créature (80x80). */
export interface RowanArt<I> {
  /** Fonds : [0] discours, [1..3] commandes, [4] aventure. */
  top: I[]
  /** La Ball en grand, sans son bouton (écran du bas de la console). */
  ballBack: I
  professor: I
  rival: I
  boy: I[] // 4 images de course
  girl: I[]
  boyShrink: I[] // 4 images de rétrécissement
  girlShrink: I[]
  ball: I[] // fermée puis deux images d'appui, sur une couche 256x192
  creature: I
  /** HeartGold : les poses de la créature (repos, saut) et la Ball. */
  creatures?: I[]
}

export interface RowanPayload<I = string> {
  kind: 'rowan' | 'johto'
  art: RowanArt<I>
  texts: string[]
  /** Numéros des séquences de l'archive son de la ROM (-1 : absente). */
  sounds: { bgm: number; select: number; open: number; oak?: number; shrink?: number }
  /** Numéro national de la créature de la Ball (pour son cri). */
  creature: number
  /** Nom proposé pour le joueur : le pseudo du lanceur. */
  pseudo: string
  /** HeartGold : nom du rival (pas choisi ici) et mise en place de la créature (coin de chaque pose, durées). */
  johto?: JohtoScene
  /** Émission de télé jouée ensuite ; null : droit à la chambre. */
  tv: (RowanTvArt<I> & { bgm: number }) | null
}

export type RowanData = RowanPayload<Img>

/** Vue de la boîte de dialogue : deux lignes au plus ; `wait` = il faut appuyer pour continuer. */
export interface RowanPage {
  lines: string[]
  wait: boolean
  kept: number // lettres déjà à l'écran (ligne remontée par le défilement) : elles ne se réécrivent pas
}

const PLAYER_OR_RIVAL = /\{103:(\d+)[^}]*\}/g

/** Met les noms à leur place et retire les autres commandes (icônes, pauses). */
export function rowanFill(text: string, player: string, rival: string): string {
  return text.replace(PLAYER_OR_RIVAL, (_, n: string) => (n === '1' ? rival : player)).replace(/\{[^}]*\}/g, '')
}

/** \r = attendre puis défiler d'une ligne ; \f = attendre puis effacer. Une coupure finale fait attendre la dernière vue. */
export function rowanPages(text: string): RowanPage[] {
  const out: RowanPage[] = []
  let lines = ['']
  let fresh = false // du texte depuis la dernière coupure : une ligne seulement reportée ne se relit pas
  let carried = '' // ligne remontée par le dernier défilement
  const view = (): string[] => lines.filter((l) => l !== '').slice(-2)
  const push = (wait: boolean): void => {
    const seen = carried !== '' && lines.filter((l) => l !== '').length <= 2 // sinon elle est déjà sortie de la boîte
    out.push({ lines: view(), wait, kept: seen ? [...carried].length : 0 })
  }
  text.split(/([\n\r\f])/).forEach((p, i) => {
    if (i % 2 === 0) {
      lines[lines.length - 1] += p
      fresh ||= p !== ''
    } else if (p === '\n') lines.push('')
    else {
      if (fresh) push(true)
      carried = p === '\r' ? (view().at(-1) ?? '') : ''
      lines = carried ? [carried, ''] : ['']
      fresh = false
    }
  })
  if (fresh) push(false)
  return out
}
