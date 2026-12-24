// Départ du Paquebot (special 401) : le bateau (1er objet de la carte) glisse vers la gauche jusqu'à sortir de l'écran de
// la console, suivi de son sillage et de bouffées de fumée. Positions comptées depuis le joueur, au centre de l'écran.
import { ANNE, anneTravel, smokeFrame, WAKE_FRAME, type AnneData } from '@shared/kantoScenes'
import type MapScene from './MapScene'

const TILE = 16

function sheet(sc: MapScene, key: string, png: string, w: number, h: number): Promise<void> {
  if (sc.textures.exists(key)) return Promise.resolve()
  return new Promise((done) => {
    const img = new Image()
    img.onload = () => {
      if (!sc.textures.exists(key)) sc.textures.addSpriteSheet(key, img, { frameWidth: w, frameHeight: h })
      done()
    }
    img.onerror = () => done()
    img.src = `data:image/png;base64,${png}`
  })
}

export async function playAnne(sc: MapScene, d: AnneData, horn: (n: number) => void): Promise<void> {
  const boat = sc.spriteOf(1)
  const at = sc.getTile()
  if (!boat || !at) return
  const px = at.x * TILE + TILE / 2
  const py = at.y * TILE + TILE / 2
  horn(d.horn)
  await Promise.all([sheet(sc, 'anne-wake', d.wake, 16, 32), sheet(sc, 'anne-smoke', d.smoke, 16, 16)])
  const home = boat.x
  const travel = anneTravel(home - px + 120)
  const total = ANNE.delay + travel + ANNE.endWait
  const wake = sc.add.sprite(0, py + ANNE.wakeY - 80, 'anne-wake', 0).setDepth(boat.depth - 0.001).setVisible(false)
  const smoke: { s: Phaser.GameObjects.Sprite; x: number; born: number }[] = []
  let done = false
  const start = performance.now()
  await new Promise<void>((resolve) => {
    const tick = window.setInterval(() => {
      if (!boat.scene) return finish() // carte changée pendant la scène
      const f = Math.floor(((performance.now() - start) * 60) / 1000)
      const t = Math.min(travel, Math.max(0, f - ANNE.delay))
      boat.x = home - Math.floor(t / ANNE.perPixel)
      if (f >= ANNE.delay) {
        // le sillage s'écarte d'un pixel toutes les 6 images, jusqu'à 22
        wake.setVisible(true).setFrame(Math.floor(t / WAKE_FRAME) % 2).setX(boat.x + ANNE.wakeBack + Math.min(22, Math.floor(t / 6)))
      }
      const puffs = t < travel ? Math.floor(t / ANNE.smokeEvery) : 0
      while (smoke.length < puffs) smoke.push({ s: sc.add.sprite(0, py + ANNE.smokeY - 80, 'anne-smoke', 0).setDepth(boat.depth + 0.001), x: boat.x + ANNE.smokeBack, born: f })
      for (const p of smoke) {
        const age = f - p.born
        const n = smokeFrame(age)
        if (n === null) p.s.setVisible(false)
        else p.s.setFrame(n).setX(p.x + Math.floor(age / 4))
      }
      if (!done && t >= travel) {
        done = true
        horn(d.horn)
      }
      if (f >= total) finish()
    }, 1000 / 60)
    function finish(): void {
      window.clearInterval(tick)
      resolve()
    }
  })
  wake.destroy()
  for (const p of smoke) p.s.destroy()
}
