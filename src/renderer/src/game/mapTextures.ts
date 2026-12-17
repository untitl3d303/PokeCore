import type Phaser from 'phaser'
import { addPaddedSheet } from './paddedSheet'

// Images de décor gardées dans la carte graphique d'une carte à l'autre. Avant, chaque passage de bord renvoyait toutes
// les images (la nôtre, les voisines) alors qu'elles étaient déjà à l'écran : le jeu se figeait 50 à 100 ms.
const MAX = 40 // au-delà, les plus anciennes que la carte affichée n'utilise pas sont retirées

interface Store {
  byImage: Map<HTMLImageElement, string> // ordre = de la plus ancienne à la plus récente
  inUse: Set<HTMLImageElement> // images de la carte affichée : jamais retirées
  seq: number
}
const stores = new WeakMap<Phaser.Textures.TextureManager, Store>()

function storeOf(textures: Phaser.Textures.TextureManager): Store {
  let s = stores.get(textures)
  if (!s) stores.set(textures, (s = { byImage: new Map(), inUse: new Set(), seq: 0 }))
  return s
}

function trim(textures: Phaser.Textures.TextureManager, s: Store): void {
  for (const [img, key] of s.byImage) {
    if (s.byImage.size <= MAX) return
    if (s.inUse.has(img)) continue
    s.byImage.delete(img)
    textures.remove(key)
  }
}

// Nouvelle carte (l'ancienne scène est déjà enlevée) : ses images ne sont plus protégées.
export function beginMapTextures(textures: Phaser.Textures.TextureManager): void {
  storeOf(textures).inUse.clear()
}

// Clé de la texture de cette image, créée au besoin. `cell` : planche d'images de cette taille (décor animé).
export function mapTexture(textures: Phaser.Textures.TextureManager, image: HTMLImageElement, cell = 0, use = true): string {
  const s = storeOf(textures)
  let key = s.byImage.get(image)
  if (key !== undefined) s.byImage.delete(image) // remise en dernier
  else {
    key = `decor-${s.seq++}`
    if (cell > 0) addPaddedSheet(textures, key, image, cell, cell)
    else textures.addImage(key, image)
  }
  s.byImage.set(image, key)
  if (use) s.inUse.add(image)
  trim(textures, s)
  return key
}
