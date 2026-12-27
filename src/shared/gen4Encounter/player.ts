// Lecture d'un effet image après image : la scène de l'image n, avec particules et flou à jour.
import { drawSystem } from '../gen4Effect/draw'
import { ParticleSystem } from '../dsEffect/particles'
import { parseSpa } from '../dsEffect/spa'
import { drawScene, type Placed, type Surface } from './draw'
import { encounterFrames } from './index'
import type { Img } from '../dsImg'
import type { EncounterSpec } from './types'

const SCALE = 4096 / 172
const BAND = 36

export interface Player {
  length: number
  out: Img
  /** Dessine jusqu'à l'image `n` incluse (les images sautées sont calculées). Vrai si la toile a changé. */
  seek(n: number): boolean
}

export function encounterPlayer(spec: EncounterSpec, map: Img, out: Img, images: Record<string, Placed>, spas: Uint8Array[]): Player {
  const frames = encounterFrames(spec)
  let system: ParticleSystem | null = null
  let beams = false
  // les écrans à portraits restent au centre ; à Johto aussi la Team Rocket, les portes et Red (40 à 46)
  const hg = spec.hg?.effect
  const vs = hg !== undefined ? (hg >= 12 && hg <= 33) || hg >= 40 : spec.id === 'champion' || spec.id === 'conseil' || spec.id === 'maitre'
  const surface: Surface = {
    out, map, images, stretch: !vs, previous: null,
    particles: (view) => {
      if (!system) return
      // 24 pixels par unité. Les traits de lumière (second jeu) vont jusqu'aux bords de la fenêtre : étirés en
      // largeur, et en hauteur seulement au-delà du bandeau qu'ils encadrent
      const wide = beams ? view.width / 256 : 1
      const far = beams ? (view.height / 2 - BAND) / (96 - BAND) : 1
      const tall = (y: number): number => (Math.abs(y) <= BAND ? y : Math.sign(y) * (BAND + (Math.abs(y) - BAND) * far))
      drawSystem(view, system, false, (v) => [view.width / 2 + v[0] * SCALE * wide, view.height / 2 - tall(v[1] * SCALE)])
    }
  }
  let shown = -1
  return {
    length: frames.length,
    out,
    seek(n) {
      const last = Math.min(n, frames.length - 1)
      if (shown >= last) return false
      while (shown < last) {
        const scene = frames[++shown]
        if (scene.emit && spas[scene.emit.system]) {
          beams = scene.emit.system === 1
          system = new ParticleSystem(parseSpa(spas[scene.emit.system]), 0)
          for (let i = 0; i < scene.emit.emitters && i < system.spa.resources.length; i++) system.createEmitter(i, [0, 0, 0])
        }
        if (!scene.particles) system = null
        system?.update()
        if (shown === last || scene.blur) drawScene(surface, scene)
      }
      return true
    }
  }
}
