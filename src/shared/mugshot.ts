// Transition « portrait » des combats contre le Conseil 4 et le Champion (lue dans le code de la ROM FR,
// table des étapes 0x3F29F0, choix du dresseur 0x807FFA4). Déroulé à 60 images par seconde :
//   1. deux bandes (haut : couleurs de l'adversaire, bas : couleur du joueur) entrent en ondulant,
//      celle du haut par la gauche, celle du bas par la droite (+8 px par image, 30 images) ;
//      leur motif défile en continu (haut vers la droite, bas vers la gauche, 8 px par image) ;
//   2. le portrait de l'adversaire (moitié haute de son image, agrandie 2x) arrive de la gauche à 12 px par image,
//      puis freine (vitesse -1 par image) ; son 97 au départ ;
//   3. même chose pour le joueur (image retournée) depuis la droite ;
//   4. blanc qui s'étend depuis la ligne du milieu, puis fondu du blanc au noir (16 images).

export const MUGSHOT_CLASS_E4 = 87
export const MUGSHOT_CLASS_CHAMPION = 90
export const MUG_W = 240
export const MUG_H = 160
export const MUG_BG_W = 256 // largeur du motif des bandes (32 cases)

export interface MugshotMeta {
  pics: number[] // image de chaque portrait (le dernier = Champion et cas par défaut)
  coords: [number, number][] // décalage de départ de l'adversaire
  scales: [number, number][] // échelle (0x200 = 2x)
  playerPics: [number, number] // image de face du joueur : garçon, fille
  se: number | null // son joué quand l'adversaire arrive
  byPic?: boolean // Émeraude : membre reconnu par son image seule (les numéros de classe diffèrent)
}

/** Portrait utilisé pour un dresseur (classe et image de sa fiche) ; null = transition normale.
 *  ROM : classe 87 (Conseil 4) -> un portrait par membre, autre -> dernier ; classe 90 (Champion) -> dernier.
 *  Les membres sont reconnus par leur image (mêmes images dans la fiche et dans la table des portraits). */
export function mugshotIndex(cls: number, pic: number, pics: number[], byPic = false): number | null {
  if (pics.length === 0) return null
  if (byPic) {
    const j = pics.indexOf(pic)
    return j >= 0 ? j : null
  }
  const last = pics.length - 1
  if (cls === MUGSHOT_CLASS_CHAMPION) return last
  if (cls !== MUGSHOT_CLASS_E4) return null
  const i = pics.indexOf(pic)
  return i >= 0 ? i : last
}

// ---- glissade des portraits (fonctions des sprites, table 0x3F2A48) ----
const SPEED = 12
const FOE_STOP = 103 // l'adversaire (vers la droite) freine dès que x > 103
const PLAYER_STOP = 132 // le joueur (vers la gauche) freine dès que x <= 132
export const FOE_Y_OFFSET = 42
export const PLAYER_START: [number, number] = [272, 106]

/** Position x (centre) après chaque image ; la dernière valeur = arrêt. */
export function slidePath(x0: number, toLeft: boolean): number[] {
  let x = x0
  let vel = toLeft ? -SPEED : SPEED
  const acc = toLeft ? 1 : -1
  const out: number[] = []
  for (;;) {
    x += vel
    out.push(x)
    if (toLeft ? x <= PLAYER_STOP : x > FOE_STOP) break
  }
  while (vel !== 0) {
    vel += acc
    x += vel
    out.push(x)
  }
  return out
}

export const BANNER_FRAMES = 30 // 240 / 8
const FADE_STEPS = 16

export interface MugshotTimeline {
  foe: number[]
  player: number[]
  foeStart: number
  playerStart: number
  whiteStart: number
  blackStart: number
  end: number
}

export function mugshotTimeline(foeStartX: number): MugshotTimeline {
  const foe = slidePath(foeStartX, false)
  const player = slidePath(PLAYER_START[0], true)
  const foeStart = BANNER_FRAMES
  const playerStart = foeStart + foe.length
  const whiteStart = playerStart + player.length
  const blackStart = whiteStart + 4 + FADE_STEPS // le blanc atteint les lignes du bord 4 images après le milieu
  return { foe, player, foeStart, playerStart, whiteStart, blackStart, end: blackStart + 1 + FADE_STEPS }
}

/** x du portrait à l'image f (null = pas encore là). */
export function pathAt(path: number[], start: number, f: number, from: number): number | null {
  if (f < start) return from
  return path[Math.min(path.length - 1, f - start)]
}

// Sin(i, 16) du jeu : table de sinus sur 256 pas, amplitude 256, résultat * 16 >> 8.
function sin16(i: number): number {
  return (Math.round(Math.sin(((i & 255) * Math.PI) / 128) * 256) * 16) >> 8
}

/** Bords des bandes à l'image f : bande du haut [0, top[y]) pour y < 80, bande du bas [bottom[y-80], 240) ; null = plein écran. */
export function bannerEdges(f: number): { top: number[]; bottom: number[] } | null {
  if (f >= BANNER_FRAMES) return null
  const n = f + 1
  const topX = Math.min(MUG_W, 8 * n)
  const bottomX = Math.max(0, MUG_W - 8 * n)
  const base = 16 * n
  const top: number[] = []
  const bottom: number[] = []
  for (let y = 0; y < MUG_H / 2; y++) {
    const s = sin16(base + y * 16)
    top.push(Math.max(1, Math.min(MUG_W, s + topX)))
    bottom.push(Math.max(0, Math.min(MUG_W - 1, bottomX - s)))
  }
  return { top, bottom }
}

/** Défilement du motif (en px, à ajouter à x écran) : haut, bas. */
export function bannerScroll(f: number): [number, number] {
  const d = 8 * (f + 1)
  return [-d, d]
}

/** Blanc d'une ligne (0 à 16) : il part des lignes du milieu, 16 lignes de plus par image de chaque côté. */
export function whiteAt(y: number, f: number, whiteStart: number): number {
  const d = y < MUG_H / 2 ? MUG_H / 2 - 1 - y : y - MUG_H / 2
  return Math.max(0, Math.min(FADE_STEPS, f - whiteStart - Math.floor(d / 16) + 1))
}

/** Noir final (0 à 16), par-dessus un écran entièrement blanc. */
export function darkAt(f: number, blackStart: number): number {
  return Math.max(0, Math.min(FADE_STEPS, f - blackStart))
}
