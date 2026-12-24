// Écran de cinéma de Johto : une image DS (4:3) par-dessus le jeu, sur fond noir. Il disparaît avec la carte, ainsi
// rien ne reste à l'écran si le joueur quitte la partie pendant une scène.
import type MapScene from './MapScene'

export interface Screen {
  show: (pngBase64: string) => void
  close: () => Promise<void>
  gone: () => boolean
}

const FADE_MS = 250

export function openScreen(scene: MapScene): Screen | null {
  const host = scene.game.canvas?.parentElement
  if (!host) return null
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
  const box = document.createElement('div')
  box.style.cssText = `position:absolute;inset:0;z-index:40;background:#000;display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity ${FADE_MS}ms`
  const img = document.createElement('img')
  img.style.cssText = 'width:100%;height:100%;object-fit:contain;image-rendering:pixelated'
  img.alt = ''
  box.appendChild(img)
  host.appendChild(box)
  requestAnimationFrame(() => (box.style.opacity = '1'))
  let gone = false
  const remove = (): void => {
    gone = true
    box.remove()
  }
  scene.events.once('shutdown', remove)
  scene.events.once('destroy', remove)
  return {
    show: (png) => void (img.src = `data:image/png;base64,${png}`),
    gone: () => gone,
    close: () => {
      box.style.opacity = '0'
      return new Promise((done) => setTimeout(() => {
        scene.events.off('shutdown', remove)
        scene.events.off('destroy', remove)
        remove()
        done()
      }, FADE_MS))
    }
  }
}
