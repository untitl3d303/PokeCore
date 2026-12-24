// Dehors, HeartGold laisse quelques trous entre deux terrains de hauteurs différentes (falaise au bord d'une mer basse) :
// sa caméra ne les montre jamais, un écran large si. On y prolonge la texture qui se trouve juste au-dessus.
const PATTERN = 32 // les textures de falaise, d'herbe et d'eau se répètent tous les 32 pixels
const MAX = 128 // au-delà, ce n'est plus un trou mais le bord de la carte

/** Comble les trous d'une image RGBA, colonne par colonne ; ce qui touche le haut de l'image est laissé vide. */
export function fillGaps(rgba: Uint8Array, w: number, h: number): void {
  const px = new Uint32Array(rgba.buffer, rgba.byteOffset, w * h)
  for (let x = 0; x < w; x++)
    for (let y = 1; y < h; y++) {
      if (px[y * w + x]) continue
      let end = y
      while (end < h && !px[end * w + x]) end++
      if (end - y <= MAX && px[(y - 1) * w + x])
        for (let k = y; k < end; k++) px[k * w + x] = (k >= PATTERN && px[(k - PATTERN) * w + x]) || px[(k - 1) * w + x]
      y = end
    }
}
