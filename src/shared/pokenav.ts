import { EM_SPECIAL_ONLY } from './specialMap'

// Tutoriel du PokéNav (Émeraude) : textes de la ROM (src/main/gbaPokenav.ts, cache pokenav.json).
export const EM_POKENAV_TUTORIAL = EM_SPECIAL_ONLY + 471 // OpenPokenavForTutorial : PokéNav ouvert, appeler M. Rochard
export const EM_POKENAV_START_MENU = EM_SPECIAL_ONLY + 472 // faux menu Start : seul « POKéNAV » (ligne 3) fait avancer
export const START_MENU_POKENAV = 3
export const START_MENU_PLAYER = 4 // ligne vide dans la ROM : le jeu y écrit le nom du joueur
export const MENU_B_PRESSED = 127

export interface MatchCallText {
  text: string
  avail: number // drapeau qui rend le texte disponible (0xFFFF = toujours)
  set: number // drapeau posé après l'appel (0xFFFF = aucun)
}

export interface PokenavTutorial {
  startMenu: string[] // 8 lignes
  mrStone: { name: string; desc: string; texts: MatchCallText[] }
}

// Texte d'un appel (contact non dresseur) : le dernier de la liste dont le drapeau est posé, sinon le 1er ;
// renvoie aussi le drapeau que l'appel pose (null = aucun).
export function callText(texts: MatchCallText[], flags: ReadonlySet<number>): { text: string; set: number | null } {
  let i = texts.length - 1
  while (i > 0 && !(texts[i].avail !== 0xffff && flags.has(texts[i].avail))) i--
  const t = texts[i]
  return { text: t?.text ?? '', set: t && t.set !== 0xffff ? t.set : null }
}
