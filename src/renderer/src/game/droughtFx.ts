// Sécheresse (météo 12, soleil ardent de la météo anormale) : le jeu éclaircit les couleurs avec 6 tables de la ROM
// (table 0 -> 5 en 36 images, puis vague entre 1 et 5 : shared/weatherMore droughtTable). Ici chaque table, réduite à une courbe
// de 16 valeurs, est ramenée à gain × couleur + décalage (moindres carrés) et appliquée à la caméra : toujours lisible (les
// courbes de la ROM gardent le noir sombre et le blanc blanc), jamais un écran presque blanc. Fondu d'entrée et de sortie.
import type Phaser from 'phaser'
import { curveFit, droughtTable, type WeatherDrought } from '@shared/weatherMore'

const FADE = 30 // images du fondu d'entrée et de sortie

export class DroughtFx {
  private fx: Phaser.FX.ColorMatrix | null = null
  private frames = 0
  private strength = 0
  private target = 1
  private fits: { gain: number; offset: number }[]
  dead = false

  constructor(private scene: Phaser.Scene, private meta: WeatherDrought, instant: boolean) {
    this.fits = meta.curves.map(curveFit)
    if (instant) this.strength = 1
    this.apply()
  }

  stop(animate: boolean): void {
    this.target = 0
    if (!animate) this.destroy()
  }

  resume(): void {
    this.target = 1
  }

  destroy(): void {
    this.dead = true
    if (this.fx) this.scene.cameras.main.postFX?.remove(this.fx as unknown as Phaser.FX.Controller)
    this.fx = null
  }

  frame(): void {
    if (this.dead) return
    this.frames++
    if (this.strength !== this.target) this.strength = Math.max(0, Math.min(1, this.strength + (this.target > this.strength ? 1 : -1) / FADE))
    if (this.target === 0 && this.strength === 0) this.destroy()
    else this.apply()
  }

  private apply(): void {
    const f = this.fits[Math.min(this.fits.length - 1, droughtTable(this.frames))]
    if (!f) return
    const gain = 1 + (f.gain - 1) * this.strength
    const off = f.offset * this.strength
    this.fx ??= this.scene.cameras.main.postFX?.addColorMatrix() ?? null
    this.fx?.set([gain, 0, 0, 0, off, 0, gain, 0, 0, off, 0, 0, gain, 0, off, 0, 0, 0, 1, 0])
  }
}
