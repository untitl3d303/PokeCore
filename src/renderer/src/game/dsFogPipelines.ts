// Brouillard matériel de la DS refait par la carte graphique : chaque pixel du décor le reçoit selon sa vraie
// profondeur (relief des pièces, shared/dsAmbience), chaque personnage selon sa place.
import Phaser from 'phaser'
import { DS_LIFT, RELIEF_UNIT, RELIEF_ZERO, type DsFog } from '@shared/dsAmbience'
import { SHARP_PIECE } from '@shared/sharpDecor'

const GROUND = 'DsFogGround'
const SPRITE = 'DsFogSprite'

export interface FogPiece {
  y: number // haut de la pièce, en pixels de la carte
  top: boolean // seulement ce qui passe devant les personnages
  night?: boolean // rend au brouillard ce que le voile de nuit lui a pris
  flat: boolean // relief pas encore reçu : sol plat à la hauteur du joueur
}

const HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform vec3 uColor;
varying vec2 outTexCoord;
varying float outTintEffect;
varying vec4 outTint;
`
const f = (n: number): string => n.toFixed(4)

// mêmes calculs que viewDepth, zBuffer et fogAlpha
const GROUND_FRAG = `${HEAD}
uniform vec3 uPiece;
uniform vec2 uHero;
uniform vec4 uCam;
uniform vec4 uRange;
void main () {
  vec4 t = texture2D(uMainSampler, outTexCoord);
  float v = floor(t.r * 255.0 + 0.5) * 256.0 + floor(t.g * 255.0 + 0.5);
  float h = v / ${f(RELIEF_UNIT)} - ${f(RELIEF_ZERO)};
  float cover = uPiece.y > 0.5 ? t.b : 1.0;
  if (uPiece.z > 0.5) { h = uHero.y; cover = 1.0 - uPiece.y; }
  else if (v < 0.5) cover = 0.0;
  float z = uPiece.x + outTexCoord.y * ${f(SHARP_PIECE)} + ${f(DS_LIFT)} * h;
  float d = uCam.x + (uHero.x - z) * uCam.y - (h - uHero.y) * uCam.z;
  float n = uRange.x;
  float g = uRange.y;
  float ndc = uCam.w > 0.5 ? (2.0 * d - g - n) / (g - n) : (g + n) / (g - n) - 2.0 * g * n / ((g - n) * d);
  float depth = clamp(ndc * 16384.0 + 16383.0, 0.0, 32767.0);
  float a = clamp((depth - uRange.z) / uRange.w - 1.0, 0.0, 31.0) / 32.0 * cover * outTint.a;
  gl_FragColor = vec4(uColor * a, a);
}`

const SPRITE_FRAG = `${HEAD}
uniform float uAmount;
void main () {
  vec4 t = texture2D(uMainSampler, outTexCoord);
  vec4 texel = vec4(outTint.bgr * outTint.a, outTint.a);
  vec4 color = t * texel;
  if (outTintEffect == 1.0) color.rgb = mix(t.rgb, outTint.bgr * outTint.a, t.a);
  else if (outTintEffect == 2.0) color = texel;
  color.rgb = mix(color.rgb, uColor * color.a, uAmount);
  gl_FragColor = color;
}`

class GroundPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  fog: DsFog | null = null
  hero = { z: 0, h: 0 }
  dark: DsFog['color'] = [0, 0, 0] // part de la couleur mangée par le voile de nuit

  constructor(game: Phaser.Game) {
    super({ game, name: GROUND, fragShader: GROUND_FRAG })
  }

  onBind(o?: Phaser.GameObjects.GameObject): void {
    const p = o?.getData('fogPiece') as FogPiece | undefined
    if (!p || !this.fog) return
    this.flush() // les réglages changent : ce qui attend est dessiné avec les anciens
    const { cam, offset, slope, color } = this.fog
    this.set3f('uPiece', p.y, p.top ? 1 : 0, p.flat ? 1 : 0)
    this.set2f('uHero', this.hero.z, this.hero.h)
    this.set4f('uCam', cam.distance, Math.cos(cam.pitch), Math.sin(cam.pitch), cam.ortho ? 1 : 0)
    this.set4f('uRange', cam.near, cam.far, offset, 0x400 >> slope)
    const [r, g, b] = p.night ? color.map((v, i) => v * this.dark[i]) : color
    this.set3f('uColor', r, g, b)
  }
}

class SpritePipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  color: DsFog['color'] = [1, 1, 1]
  amounts = new WeakMap<Phaser.GameObjects.GameObject, number>()

  constructor(game: Phaser.Game) {
    super({ game, name: SPRITE, fragShader: SPRITE_FRAG })
  }

  onBind(o?: Phaser.GameObjects.GameObject): void {
    if (!o) return
    this.flush()
    this.set1f('uAmount', this.amounts.get(o) ?? 0)
    this.set3f('uColor', ...this.color)
  }
}

/** Les deux dessins, communs au jeu ; null sans carte graphique (WebGL). */
export function fogPipelines(game: Phaser.Game): { ground: GroundPipeline; sprite: SpritePipeline } | null {
  if (!(game.renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return null
  const all = game.renderer.pipelines
  if (!all.has(GROUND)) all.add(GROUND, new GroundPipeline(game))
  if (!all.has(SPRITE)) all.add(SPRITE, new SpritePipeline(game))
  return { ground: all.get(GROUND) as GroundPipeline, sprite: all.get(SPRITE) as SpritePipeline }
}
