import Phaser from 'phaser'
export { centeredBounds } from './cameraBounds'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import { isDsRegion } from '@shared/game'
import { getPlayRegion, onRomRegionChange } from './neighbors'
import { fillView, viewBase } from './pixelFit'

// Zoom de la caméra = nombre de pixels de l'écran par pixel du jeu (entier) : le canvas est à la taille réelle de l'écran.
let renderScale = 1
export const getRenderScale = (): number => renderScale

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

// Autre région : la distance change (DS ou non).
let applyNow: (() => void) | null = null
onRomRegionChange(() => applyNow?.())

// Taille de l'image d'après les pixels réels de la zone (écran en plein écran, fenêtre sinon) ; suivie quand elles changent.
// Canvas à la résolution de l'écran, chaque pixel du jeu = carré entier de pixels, même vue en fenêtre et en plein écran.
// Renvoie la fonction qui arrête cette surveillance.
export function bindGameScale(game: Phaser.Game, parent: HTMLElement): () => void {
  const apply = (): void => {
    const base = viewBase(getDisplay().viewZoom, isDsRegion(getPlayRegion()))
    const dpr = window.devicePixelRatio || 1
    const v = fillView(parent.clientWidth, parent.clientHeight, base.w, base.h, dpr)
    renderScale = v.zoom
    if (game.scale.gameSize.width !== v.w * v.zoom || game.scale.gameSize.height !== v.h * v.zoom) game.scale.resize(v.w * v.zoom, v.h * v.zoom)
    game.scale.scaleMode = Phaser.Scale.NONE
    game.scale.setZoom(1 / dpr) // 1 pixel du canvas = 1 pixel de l'écran
    game.scale.refresh()
    for (const s of game.scene.getScenes(true)) s.cameras?.main?.setZoom(v.zoom)
    game.canvas.style.imageRendering = 'pixelated'
  }
  apply()
  applyNow = apply
  window.addEventListener('resize', apply)
  // la zone peut changer après l'événement de la fenêtre (retour d'Alt+Tab, plein écran) : suivie elle-même
  const ro = new ResizeObserver(apply)
  ro.observe(parent)
  const unsub = subscribeDisplay(apply)
  return () => {
    if (applyNow === apply) applyNow = null
    window.removeEventListener('resize', apply)
    ro.disconnect()
    unsub()
  }
}
