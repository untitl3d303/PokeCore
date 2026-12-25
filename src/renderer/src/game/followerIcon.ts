// Icône de la créature qui suit (2 images 32x32 de la ROM) : texture prête et vide sous les pieds.
import type Phaser from 'phaser'
import { bottomGap } from '@shared/follower'
import { onRomRegionChange } from './neighbors'
import { addPaddedSheet } from './paddedSheet'

const ICON = 32

// Image décodée gardée ici ; la texture Phaser est (re)créée dans le jeu courant si elle y manque
// (un nouveau jeu Phaser à chaque partie lancée : l'ancien cache donnait une texture absente = carré noir).
interface Icon {
  img: HTMLImageElement
  gap: number
}
const loading = new Map<string, Promise<Icon | null>>()
onRomRegionChange(() => loading.clear())

function decodeIcon(id: number, gba: boolean): Promise<Icon | null> {
  const num = id % 1000
  const form = Math.floor(id / 1000)
  return (gba ? window.api.getMonIcon(num, form, true) : window.api.getMonIcon(num, form)).then(
    (url) =>
      new Promise<Icon | null>((resolve) => {
        if (!url) return resolve(null)
        const img = new Image()
        img.onload = () => {
          if (img.width !== ICON || img.height !== ICON * 2) return resolve(null)
          const c = document.createElement('canvas')
          c.width = img.width
          c.height = img.height
          const ctx = c.getContext('2d')
          if (!ctx) return resolve(null)
          ctx.drawImage(img, 0, 0)
          const px = ctx.getImageData(0, 0, c.width, c.height).data
          resolve({ img, gap: bottomGap((x, y) => px[(y * c.width + x) * 4 + 3], ICON, ICON, 2) })
        }
        img.onerror = () => resolve(null)
        img.src = url
      })
  )
}

// Une clé par source (texture et mémoire) : changer de réglage change bien le dessin.
export const iconKey = (id: number, gba: boolean): string => `monicon${gba ? '-gba' : ''}-${id}`

// Texture prête dans le jeu de cette scène ; renvoie le décalage des pieds, ou null.
export async function loadIcon(scene: Phaser.Scene, id: number, gba: boolean): Promise<number | null> {
  const key = iconKey(id, gba)
  let p = loading.get(key)
  if (!p) {
    p = decodeIcon(id, gba).catch(() => null)
    loading.set(key, p)
  }
  const icon = await p
  if (!icon) {
    loading.delete(key) // nouvel essai plus tard (cache pas encore prêt...)
    return null
  }
  if (!scene.sys?.isActive()) return null
  if (!scene.textures.exists(key)) {
    const tex = addPaddedSheet(scene.textures, key, icon.img, ICON, ICON)
    if (!tex) return null
  }
  return icon.gap
}
