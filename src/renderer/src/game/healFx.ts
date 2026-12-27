import Phaser from 'phaser'
import { audio, SE } from '../audio'
import { BALL_OFFSETS, HEAL_CELL, HEAL_SCREEN, TICK_MS, VARIANTS, ballsPlaced, flashStart, glowVariant, monitorImage, screenToMap, totalTicks, type HealFxMeta } from '@shared/healAnim'

const KEY = 'heal-fx'

// Machine de soin du Centre : les balles se posent une à une, l'écran s'anime, les lumières clignotent
// (images et palette de la ROM ; chronologie de shared/healAnim.ts). Sans son. Rend la main à la fin.
export function playHealFx(scene: Phaser.Scene, image: HTMLImageElement, n: number, tx: number, ty: number, meta?: HealFxMeta, fanfare: number = SE.healFanfare): Promise<void> {
  if (scene.textures.exists(KEY)) scene.textures.remove(KEY)
  const tex = scene.textures.addImage(KEY, image)
  if (!tex) return Promise.resolve()
  for (let v = 0; v < VARIANTS; v++) {
    tex.add(`ball${v}`, 0, v * HEAL_CELL, 0, 8, 8)
    for (let k = 0; k < 4; k++) tex.add(`mon${v}-${k}`, 0, v * HEAL_CELL + 8 + k * 32, 0, 32, 16)
  }
  const count = Math.min(Math.max(n, 1), BALL_OFFSETS.length)
  const balls = BALL_OFFSETS.slice(0, count).map(([dx, dy]) => {
    const p = screenToMap(HEAL_SCREEN.ballX + dx, HEAL_SCREEN.ballY + dy, tx, ty)
    return scene.add.image(p.x, p.y, KEY, 'ball0').setDepth(20).setVisible(false)
  })
  const mp = screenToMap(meta?.monitorX ?? HEAL_SCREEN.monitorX, HEAL_SCREEN.monitorY, tx, ty)
  const monitor = scene.add.image(mp.x, mp.y, KEY, 'mon0-0').setDepth(20).setVisible(false)
  const total = totalTicks(count)
  const flash = flashStart(count)
  let lastPlaced = 0
  return new Promise((resolve) => {
    let t = 0
    const ev = scene.time.addEvent({
      delay: TICK_MS,
      loop: true,
      callback: () => {
        const v = glowVariant(count, t)
        const placed = ballsPlaced(count, t)
        // sons du code de la ROM : « plop » à chaque balle posée (effet 23), fanfare de soin (chanson 256) au début du clignotement
        if (placed > lastPlaced) {
          lastPlaced = placed
          audio.se('ball')
        }
        if (t === flash) audio.fanfare(fanfare)
        balls.forEach((b, i) => b.setVisible(i < placed).setFrame(`ball${v}`))
        const img = monitorImage(count, t, meta?.seq) // caché (-1) avant le clignotement et après son animation, comme dans la ROM
        monitor.setVisible(img >= 0)
        if (img >= 0) monitor.setFrame(`mon${v}-${img}`)
        if (++t > total) {
          ev.remove()
          balls.forEach((b) => b.destroy())
          monitor.destroy()
          resolve()
        }
      }
    })
  })
}
