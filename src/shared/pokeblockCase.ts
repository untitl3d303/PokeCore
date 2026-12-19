import type { Conditions } from './pokeblock'
// Coffret à blocs (Émeraude) : objet clé donné par le script de la réception des concours de Nénucrique, exigé à l'entrée du Parc Safari
// et par le mixeur. Numéro vérifié dans les deux ROM par src/main/romPokeblock.test.ts (setorcopyvar 0x8000 du script, checkitem de l'entrée).
export const POKEBLOCK_CASE_ITEM = 273
export const POKEBLOCK_CASE_KEY = `item:${POKEBLOCK_CASE_ITEM}`
export const WAILMER_PAIL_ITEM = 268 // Arrosoir : donné à la boutique de la Route 104 (src/main/romBerries.test.ts)
export const WAILMER_PAIL_KEY = `item:${WAILMER_PAIL_ITEM}`

// --- Écran du Coffret (vue envoyée à la fenêtre) ---

export interface BlockLine {
  color: number // 1 à 14
  name: string // nom de la couleur (texte de la ROM)
  level: number // plus forte saveur
  feel: number // douceur affichée (99 au plus)
  flavors: { name: string; value: number }[] // les saveurs présentes seulement
}

export interface BlockMonLine {
  uid: string
  name: string
  level: number
  dex: number
  shiny: boolean
  egg: boolean
  cond: Conditions
}

export interface BlockCaseView {
  title: string // nom de l'objet (texte de la ROM)
  blocks: BlockLine[]
  max: number
  conditions: string[] // sang-froid, beauté, grâce, intelligence, robustesse (textes de la ROM) ; le lustre est écrit par l'appli
  party: BlockMonLine[]
}

export interface BlockGiveResult {
  ok: boolean
  message: string
  changes?: Record<string, number> // variation de chaque condition
  view?: BlockCaseView | null
}
