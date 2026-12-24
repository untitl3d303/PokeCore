// Jour et nuit sur le décor des cartes DS : un voile multiplié par-dessus le monde (décor et personnages, jamais
// l'interface). Un seul rectangle posé une fois ; sa couleur est relue quelques fois par minute.
import Phaser from 'phaser'
import { daylightTint, daySeconds, type Daylight } from '@shared/daylight'

const REACH = 8192 // bien plus large que toute vue, quel que soit le zoom
const DEPTH = 900 // au-dessus du décor et des personnages, sous le noir des grottes (1000)
const EVERY = 5000

export function startDayLight(scene: Phaser.Scene, day: Daylight): void {
  const veil = scene.add.rectangle(0, 0, REACH, REACH, 0xffffff).setScrollFactor(0).setDepth(DEPTH).setBlendMode(Phaser.BlendModes.MULTIPLY)
  const read = (): void => {
    const tint = daylightTint(day, daySeconds(new Date()))
    veil.setFillStyle(tint).setVisible(tint !== 0xffffff)
  }
  read()
  scene.time.addEvent({ delay: EVERY, loop: true, callback: read })
}
