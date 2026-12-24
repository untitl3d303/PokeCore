// Agrandissement « pixels entiers » : chaque pixel du jeu devient un carré d'exactement z pixels de l'écran
// (pixels physiques, donc en tenant compte de la mise à l'échelle Windows = devicePixelRatio). Image nette, sans flou.

// Carte : vue qui remplit toute la zone (comme les jeux en ligne), avec un zoom entier proche de celui de la vue choisie.
// avail* en pixels CSS ; base* = taille de vue voulue en pixels du jeu. Renvoie zoom (pixels écran par pixel du jeu)
// et la taille de la scène en pixels du jeu.
export function fillView(availW: number, availH: number, baseW: number, baseH: number, dpr: number): { zoom: number; w: number; h: number } {
  const dw = Math.max(1, Math.floor(availW * dpr))
  const dh = Math.max(1, Math.floor(availH * dpr))
  const zoom = Math.max(1, Math.round(Math.min(dw / baseW, dh / baseH)))
  return { zoom, w: Math.max(1, Math.floor(dw / zoom)), h: Math.max(1, Math.floor(dh / zoom)) }
}

// Vue voulue en pixels du jeu, d'après le réglage (1 = Normal, moins = plus large). Les héros DS sont dessinés plus grands
// (23 pixels de haut contre 19 dans Rouge Feu) : en vue large on recule d'autant, pour les voir à la même distance.
// « Normal » ne change pas.
const DS_BACK = 19 / 23
export function viewBase(viewZoom: number, ds: boolean): { w: number; h: number } {
  const vz = ds && viewZoom < 1 ? viewZoom * DS_BACK : viewZoom
  return { w: Math.round(240 / vz), h: Math.round(160 / vz) }
}

// Écran fixe (combat 240 de large) : plus grande largeur CSS qui fait un nombre entier de pixels écran par pixel du jeu.
// null si même ×1 ne rentre pas (on garde alors l'ancien calcul en pourcentage).
export function integerWidth(availW: number, availH: number, sceneW: number, sceneH: number, dpr: number): number | null {
  const z = Math.floor(Math.min((availW * dpr) / sceneW, (availH * dpr) / sceneH))
  return z >= 1 ? (z * sceneW) / dpr : null
}
