// Message du mur des Ruines d'Alpha, en lettres du jeu : une fenêtre 4:3 par-dessus la carte.
// Fermeture avec A, Retour ou un clic.
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { isBackKey, isPaused, setControlsPaused } from './controls'
import { isConfirmKey } from './menuNav'
import type MapScene from './MapScene'

export async function showUnownHint(scene: MapScene, n: number): Promise<number> {
  const host = scene.game.canvas?.parentElement
  const art = host ? await window.api.johtoScene({ kind: 'unown', n }) : null
  if (!host || !art || !scene.sys.isActive()) return 0
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
  const box = document.createElement('div')
  box.style.cssText = 'position:absolute;inset:0;z-index:40;background:rgba(0,0,0,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:8px;container-type:size;user-select:none;cursor:pointer'
  const img = document.createElement('img')
  img.src = art.image
  img.style.cssText = 'width:min(100cqw - 16px, (100cqh - 50px) * 4 / 3);aspect-ratio:4/3;image-rendering:pixelated'
  const keys = document.createElement('div')
  keys.style.cssText = 'color:#aaa;font:clamp(11px, .8cqw, 15px) monospace;text-align:center'
  keys.textContent = tr('A, Retour ou clic : fermer.', 'A, Back or click: close.')
  box.append(img, keys)
  host.appendChild(box)
  const wasPaused = isPaused()
  setControlsPaused(true)
  if (art.sound >= 0) audio.playSe(art.sound)

  return new Promise<number>((resolve) => {
    let done = false
    const close = (): void => {
      if (done) return
      done = true
      window.removeEventListener('keydown', onKey, true)
      scene.events.off('shutdown', close)
      scene.events.off('destroy', close)
      box.remove()
      setControlsPaused(wasPaused)
      resolve(1)
    }
    function onKey(e: KeyboardEvent): void {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat && (isConfirmKey(e.keyCode) || isBackKey(e))) close()
    }
    window.addEventListener('keydown', onKey, true)
    box.addEventListener('click', close)
    scene.events.once('shutdown', close)
    scene.events.once('destroy', close)
  })
}
