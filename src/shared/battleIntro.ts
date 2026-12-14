// Glissade du début de combat (BattleIntroSlide1 de la ROM FR, 0x80BC628, trouvée par la table
// des glissades par terrain 0x3DFFE0 : herbe, herbe haute, étang, montagne, grotte -> glissade 1).
// Calque « entrée » du décor (BG1, 256 px de large, répété) : à chaque image gBattle_BG1_X += 6.
//   état 0 -> 1 -> 2 : 1 image + ouverture de la fenêtre (WIN0V de 0x50 à 0x30 : 32 images)
//   état 3 : attente de 32 images, puis gBattle_BG1_Y descend de 1 par image jusqu'à -56 (l'herbe passe sous la boîte de texte)
//   en parallèle, le décalage des terrains part de 240 et baisse de 2 par image : à 0, la carte BG1 est effacée.
export const ENTRY_W = 256
export const INTRO_SLIDE_END = 2 + 32 + 120 // image où le calque est effacé

// Terrains (index de la table des décors) qui utilisent la glissade 1 ; les autres (eau, sable, intérieurs) ont leur propre glissade, pas encore faite.
const SLIDE1 = new Set([0, 1, 5, 6, 7])
export function hasGrassSlide(terrain: number): boolean {
  return SLIDE1.has(terrain)
}

// Position du calque à l'image f (0 = début de la glissade) : x = défilement horizontal (le calque va vers la gauche), y = décalage vers le bas.
export function grassSlideAt(f: number): { x: number; y: number } | null {
  if (f < 0 || f > INTRO_SLIDE_END) return null
  const x = ((f + 1) * 6) % ENTRY_W
  const start = 2 + 32 + 32 // fin de l'ouverture de fenêtre + 32 images d'attente
  const y = Math.min(56, Math.max(0, f - start + 1))
  return { x, y }
}

// ---- Combats de dresseurs : entrée des dresseurs et résumé d'équipe (barre + 6 balles) ----
// Les dresseurs glissent depuis les bords : décalage de ±240 px, 2 px par image (SpriteCB_TrainerSlideIn) = 120 images.
export const TRAINER_SLIDE_FRAMES = 120
// Sons du résumé (lus dans le code de la ROM FR) : entrée de la barre 107, balle posée 108, case vide 109.
export const TRAY_SE = { enter: 107, ball: 108, empty: 109 } as const
// Émeraude : mêmes sons décalés de 7 (appels de PlaySE avec 114 et 116 dans le code de la ROM FR et USA).
export const TRAY_SE_EMERALD = { enter: 114, ball: 115, empty: 116 } as const
// Barre : arrive de 100 px de côté, 5 px par image. Balle i (ordre de l'équipe) : attente de i*7+10 images
// (adversaire : (i+1)*7+10, sa première balle est au bout de la barre), puis glisse de 120 px (reconstitution : 15 px par image).
const BAR_FROM = 100
const BAR_SPEED = 5
const BALL_FROM = 120
const BALL_SPEED = 15
export function trayBallDelay(i: number, foe: boolean): number {
  return foe ? (i + 1) * 7 + 10 : i * 7 + 10
}
export const TRAY_ENTER_FRAMES = trayBallDelay(5, true) + BALL_FROM / BALL_SPEED

export interface TrayPose {
  bar: number // décalage horizontal de la barre (vers l'extérieur de l'écran)
  balls: number[] // décalage de chaque balle (0 = posée)
}

/** Position du résumé à l'image f depuis son apparition (décalages vers l'extérieur : droite pour le joueur, gauche pour l'adversaire). */
export function trayAt(f: number, foe: boolean): TrayPose {
  const bar = Math.max(0, BAR_FROM - Math.floor(f) * BAR_SPEED)
  const balls: number[] = []
  for (let i = 0; i < 6; i++) {
    const u = Math.floor(f) - trayBallDelay(i, foe)
    const off = u < 0 ? BALL_FROM : Math.max(0, BALL_FROM - (u + 1) * BALL_SPEED)
    balls.push(off)
  }
  return { bar, balls }
}
