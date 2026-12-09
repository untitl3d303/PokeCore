import Phaser from 'phaser'
import { integerZoom } from '@shared/settings'
export { centeredBounds } from './cameraBounds'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'

export const SCENE_W = 240
export const SCENE_H = 160
const MAX_RENDER_SCALE = 6 // au-delà : plus de travail pour la carte graphique sans gain visible

// Suréchantillonnage : la scène est dessinée k fois plus grande (caméra zoomée ×k). Le défilement avance alors
// au pixel de l'écran et non par « gros pixels » de 240×160 agrandis de façon inégale (image qui sautille).
let renderScale = 1
export const getRenderScale = (): number => renderScale

export function renderScaleFor(displayFactor: number, dpr: number): number {
  return Math.max(1, Math.min(MAX_RENDER_SCALE, Math.ceil(displayFactor * dpr - 0.01)))
}

// Caméra de la carte : zoom ×k et défilement arrondi au pixel du canvas (pas au pixel du jeu).
export function setupMapCamera(cam: Phaser.Cameras.Scene2D.Camera): void {
  cam.roundPixels = false
  cam.setZoom(renderScale)
  cam.on(Phaser.Cameras.Scene2D.Events.FOLLOW_UPDATE, () => {
    const k = cam.zoom
    cam.scrollX = Math.round(cam.scrollX * k) / k
    cam.scrollY = Math.round(cam.scrollY * k) / k
  })
}

// Applique le mode de mise à l'échelle choisi (ajustée, entière, ×2 à ×4) et le garde à jour quand la fenêtre
// ou les réglages changent. Renvoie la fonction qui arrête cette surveillance.
export function bindGameScale(game: Phaser.Game, parent: HTMLElement): () => void {
  const apply = (): void => {
    // Voir plus large = agrandir la zone dessinée (plus de pixels), pas reculer la caméra : l'image reste nette.
    const vz = getDisplay().viewZoom
    const sw = Math.round(SCENE_W / vz)
    const sh = Math.round(SCENE_H / vz)
    const zoom = integerZoom(getDisplay().scaleMode, sw, sh, parent.clientWidth, parent.clientHeight)
    const factor = zoom ?? Math.min(parent.clientWidth / sw, parent.clientHeight / sh)
    const k = renderScaleFor(factor, window.devicePixelRatio || 1)
    renderScale = k
    if (game.scale.gameSize.width !== sw * k || game.scale.gameSize.height !== sh * k) game.scale.resize(sw * k, sh * k)
    if (zoom === null) {
      game.scale.scaleMode = Phaser.Scale.FIT
      game.scale.setZoom(1)
    } else {
      game.scale.scaleMode = Phaser.Scale.NONE
      game.scale.setZoom(zoom / k) // taille à l'écran : sw × zoom, comme avant
    }
    game.scale.refresh()
    for (const s of game.scene.getScenes(true)) s.cameras?.main?.setZoom(k)
  }
  apply()
  window.addEventListener('resize', apply)
  const unsub = subscribeDisplay(apply)
  return () => {
    window.removeEventListener('resize', apply)
    unsub()
  }
}
