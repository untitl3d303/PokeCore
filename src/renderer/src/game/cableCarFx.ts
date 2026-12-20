// Scène du téléphérique (Route 112 <-> Mont Chimnée) : décors à défilement, cabine, câble, porte et joueur de la ROM, dessinés sur
// un petit canvas 240 × 160 (les 4 décors de 256 × 256 refaits quand leur table change : shared/cableCarRun) puis agrandis au
// centre de la vue, barres noires sur les côtés (16/9). Musique du trajet, fondu d'entrée et de sortie. Rend toujours : tout
// échec (image absente, erreur) termine la scène tout de suite, le trajet continue.
import Phaser from 'phaser'
import { CableCarRun, RIDE_FRAMES, TOTAL_FRAMES } from '@shared/cableCarRun'
import type { CableCarMeta } from '@shared/cableCarScene'
import { audio } from '../audio'

export interface CableCarData {
  meta: CableCarMeta
  tiles: string // data URL
  sprites: string
}

const FRAME_MS = 1000 / 60
const W = 240
const H = 160
const KEY = 'cablecar-frame'

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((res, rej) => {
    const i = new Image()
    i.onload = () => res(i)
    i.onerror = () => rej(new Error('image'))
    i.src = url
  })

export async function playCableCar(scene: Phaser.Scene, data: CableCarData, down: boolean): Promise<void> {
  const [tiles, sprites] = await Promise.all([loadImage(data.tiles), loadImage(data.sprites)])
  return new Promise<void>((resolve) => {
    const cam = scene.cameras.main
    cam.resetFX()
    const run = new CableCarRun(data.meta, down)
    const rows = data.meta.tilesRows
    const layers = [0, 1, 2, 3].map(() => {
      const c = document.createElement('canvas')
      c.width = c.height = 256
      return c
    })
    const redraw = (l: number): void => {
      const ctx = layers[l].getContext('2d')!
      ctx.clearRect(0, 0, 256, 256)
      const map = run.maps[l]
      for (let i = 0; i < 1024; i++) {
        const e = map[i]
        const tile = e & 0x3ff
        if (e === 0) continue
        const sx = (tile % 16) * 8
        const sy = ((e >> 12) & 3) * rows * 8 + Math.floor(tile / 16) * 8
        const dx = (i % 32) * 8
        const dy = Math.floor(i / 32) * 8
        ctx.save()
        ctx.translate(dx + (e & 0x400 ? 8 : 0), dy + (e & 0x800 ? 8 : 0))
        ctx.scale(e & 0x400 ? -1 : 1, e & 0x800 ? -1 : 1)
        ctx.drawImage(tiles, sx, sy, 8, 8, 0, 0, 8, 8)
        ctx.restore()
      }
    }
    if (scene.textures.exists(KEY)) scene.textures.remove(KEY)
    const tex = scene.textures.createCanvas(KEY, W, H)
    if (!tex) {
      resolve()
      return
    }
    tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
    const ctx = tex.context
    ctx.imageSmoothingEnabled = false
    const back = scene.add.rectangle(0, 0, cam.width, cam.height, 0x000000).setOrigin(0).setScrollFactor(0).setDepth(9500)
    const k = Math.min(cam.width / W, cam.height / H)
    const img = scene.add.image(cam.width / 2, cam.height / 2, KEY).setScrollFactor(0).setDepth(9501).setScale(k)
    const veil = scene.add.rectangle(0, 0, cam.width, cam.height, 0x000000, 1).setOrigin(0).setScrollFactor(0).setDepth(9502)
    const pframe = scene.textures.exists('spr-0') ? scene.textures.getFrame('spr-0', 0) : null

    const drawLayer = (l: number): void => {
      for (const ox of [0, 256]) for (const oy of [0, 256]) ctx.drawImage(layers[l], -run.h[l] + ox, -run.v[l] + oy)
    }
    const paint = (): void => {
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, W, H)
      drawLayer(2)
      drawLayer(1)
      const s = run.sprites()
      for (const c of s.cables) ctx.drawImage(sprites, 0, 72, 16, 16, c.x, c.y, 16, 16)
      ctx.drawImage(sprites, 0, 0, 64, 64, s.car.x, s.car.y, 64, 64)
      if (pframe) ctx.drawImage(pframe.source.image as CanvasImageSource, pframe.cutX, pframe.cutY, pframe.cutWidth, pframe.cutHeight, s.player.x, s.player.y, pframe.cutWidth, pframe.cutHeight)
      ctx.drawImage(sprites, 0, 64, 16, 8, s.door.x, s.door.y, 16, 8)
      drawLayer(0)
      drawLayer(3)
      tex.refresh()
    }

    let acc = 0
    let fading = false
    let ended = false
    let bail: ReturnType<typeof setTimeout> | undefined
    const finish = (): void => {
      if (ended) return
      ended = true
      if (bail) clearTimeout(bail)
      scene.events.off(Phaser.Scenes.Events.UPDATE, tick)
      window.removeEventListener('keydown', onKey)
      // écran noir tenu par la caméra pendant que le décor est retiré (le changement de carte suit)
      cam.fadeOut(1, 0, 0, 0)
      for (const o of [back, img, veil]) o.destroy()
      scene.textures.remove(KEY)
      resolve()
    }
    const startFadeOut = (): void => {
      if (fading) return
      fading = true
      audio.fadeMusic(true, 1000)
    }
    // sortie anticipée : Échap, Entrée ou Espace avancent directement au fondu de sortie
    const onKey = (e: KeyboardEvent): void => {
      if (['Escape', 'Enter', ' '].includes(e.key) && run.timer < RIDE_FRAMES) run.timer = RIDE_FRAMES - 1
    }
    const tick = (_t: number, delta: number): void => {
      try {
        acc += Math.min(delta, 250)
        for (let n = 0; acc >= FRAME_MS && n < 10; n++) {
          acc -= FRAME_MS
          run.step()
          if (run.timer >= RIDE_FRAMES) startFadeOut()
          if (run.done) return finish()
        }
        for (const l of run.dirty) redraw(l)
        run.dirty.clear()
        paint()
        veil.setAlpha(run.veil())
      } catch {
        finish()
      }
    }
    try {
      for (let l = 0; l < 4; l++) redraw(l)
      run.dirty.clear()
      paint()
      void audio.playSong(data.meta.song, { loop: true })
    } catch {
      finish()
      return
    }
    window.addEventListener('keydown', onKey)
    scene.events.on(Phaser.Scenes.Events.UPDATE, tick)
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, finish)
    bail = setTimeout(finish, (TOTAL_FRAMES / 60) * 1000 + 6000) // garde-fou : jamais bloqué
  })
}
