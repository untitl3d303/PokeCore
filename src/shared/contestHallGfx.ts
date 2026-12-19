// Concours (Émeraude) : images et textes des écrans du Hall (résultats, tableaux, rubans) lus dans la ROM par structure
// (src/main/gbaContestResults.ts, gbaContestPainting.ts, gbaRibbons.ts), écrits dans le cache (contest.json, champ hall).

// Écran des résultats : fonds 4 bits (tuiles communes), grilles 32 x 32 (16 bits), palette 256 couleurs, titres, fenêtre de texte, confettis
export interface ResultsGfx {
  tiles: string // 4 bits, base64
  maps: { bg: string; ui: string; banner: string } // grilles 32 x 32 (16 bits) : fond qui défile, interface (barres, noms), bandeau du gagnant
  pal: number[] // 256 couleurs (15 bits)
  windowPal: number[] // 16 couleurs (palette 15 : fenêtre de texte)
  windowTiles: string // 8 tuiles 4 bits : bords de la fenêtre qui glisse
  confettiTiles: string // 17 tuiles 4 bits
  confettiPal: number[] // 16 couleurs
  title: { ranks: Rect[]; cats: Rect[]; word: Rect } // titres posés sur la grille d'interface (haut de l'écran)
  texts: { announce: string; preliminary: string; round2: string; winner: string } // « {STR1} ... » : phrases de la fenêtre qui glisse
  sounds: { music: number; place: number; boo: number; pin: number } // numéros de chansons : musique des résultats, place affichée, points perdus, points gagnés
}
export interface Rect {
  x: number
  y: number
  w: number
  h: number
  cells: number[] // w x h entrées de grille (16 bits)
}

// Tableaux : cadres (5 catégories + Hall), grille de chaque cadre, palette des 8 cadres, légendes
export interface PaintingGfx {
  pal: number[] // 128 couleurs (8 palettes de 16)
  tiles: string[] // 6 : Sang-froid, Beauté, Grâce, Intelligence, Robustesse, Hall (4 bits, base64)
  maps: string[] // 6 grilles 32 x 32 (16 bits, base64), même ordre
  hallCaption: string // « {STR1} ... {STR3} ... {STR2} »
  museumCaptions: string[] // 15 : catégorie x 3 + variante, « {STR1} »
}

// Gagnants que le Hall affiche avant tout concours joué
export interface DefaultWinner {
  species: number // national
  category: number
  rank: number
  nickname: string
  trainer: string
}

// Rubans (fiche du monstre) : icônes 32 x 32 (12 images) en 5 palettes, descriptions sur 2 lignes
export interface RibbonGfx {
  icons: string // 12 images de 32 x 32 (4 bits), base64
  pals: number[][] // 5 palettes de 16 couleurs
  desc: string[][] // 25 x 2 lignes (indice : 0 champion, 1-20 concours (catégorie x 4 + rang), 21 gain, 22 victoire, 23 artiste, 24 effort)
}

export interface ContestHallGfx {
  results: ResultsGfx
  painting: PaintingGfx
  defaults: DefaultWinner[]
  ribbons: RibbonGfx | null
}

// Ce que reçoit l'écran : images, textes et noms (catégories, rangs)
export interface ContestHallPayload {
  hall: ContestHallGfx
  categories: string[]
  ranks: string[]
}

// Un tableau à afficher : gagnant, légende (Musée : catégorie x 3 + variante) et image peinte (64 x 64, RGBA ; null = monstre illisible)
export interface PaintingInfo {
  kind: 'artist' | 'hall' | 'museum'
  species: number
  nickname: string
  trainer: string
  category: number // 0-4 : cadre et effet
  caption: number // Hall : rang 0-3 ; Musée / artiste : catégorie x 3 + variante
  rank: number
  rgba: Uint8ClampedArray | null
}
