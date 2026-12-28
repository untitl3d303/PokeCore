// Météo du terrain à l'écran : ombre (Forêt de Jade, Bois de Clémenti...) et brouillard (Tour de Lavanville, Grotte Perdue).
// Données lues dans la ROM (main/gbaWeather.ts, IPC weather:get). Sable : sandFx.ts. Pluie, cendres... : à leur 1re carte de Hoenn.
// - Ombre : palettes « normales » assombries par la table de teinte (≈ ×13/16) ; ici, teinte multipliée sur tout sauf
//   les sprites des joueurs (palette « alt » = aucun effet dans le jeu).
// - Brouillard : 20 sprites 64×64 qui défilent (1 px toutes les 4 images, suivent la caméra), mélangés au décor
//   sprite × eva/16 + décor × evb/16 (multiplication du décor puis ajout du brouillard) ; sprites éclaircis vers la
//   couleur de la ROM (coef/16). Passe sous le décor du dessus et sous les personnages, comme dans le jeu.
import Phaser from 'phaser'
import {
  WEATHER,
  cycleStage,
  doWeather,
  fogDrift,
  gammaFactor,
  resetWeather,
  setWeather,
  shownWeather,
  WEATHER_ABNORMAL,
  stepBlend,
  stepGamma,
  translateWeather,
  weatherOnMap,
  type BlendAnim,
  type GammaAnim,
  type WeatherPayload,
  type WeatherState
} from '@shared/weather'
import { SandFx } from './sandFx'
import { AshFx } from './ashFx'
import { RainFx } from './rainFx'
import { CloudFx } from './cloudFx'
import { BubbleFx } from './bubbleFx'
import { DroughtFx } from './droughtFx'
import { DsSkyFx } from './dsSkyFx'
import { DsAmbienceFx } from './dsAmbienceFx'
import type { DsAmbience } from '@shared/dsAmbience'
import type { SharpMap } from '@shared/sharpDecor'
import { newThunder, stepThunder, type ThunderState } from '@shared/thunder'
import { audio } from '../audio'

const FRAME_MS = 1000 / 60

let payload: WeatherPayload | null = null
let loading: Promise<void> | null = null
let state: WeatherState = weatherOnMap(WEATHER.none)
let onChange: ((animate: boolean) => void) | null = null
let ambience: DsAmbience | undefined // Platine : brouillard et voile de la carte
let abnormalFrames = 0 // météo anormale : images écoulées (averse puis soleil ardent, 600 images chacun)
// le combat prend la météo affichée (pluie, sable, sécheresse) : signalée au processus principal
const report = (): void => void window.api.setFieldWeather(shownWeather(state.current, abnormalFrames)).catch(() => {})

export function loadWeatherData(): Promise<void> {
  loading ??= window.api.getWeather().then((p) => {
    payload = p
  }, () => {
    payload = null
  })
  return loading
}
// Rayons de Flash de la ROM (cache weather.json) ; null = pas encore lus ou absents.
export function flashRadii(): number[] | null {
  return payload?.data.flash ?? null
}
export function resetWeatherData(): void {
  loading = null
  payload = null
}

// Entrée sur une carte : météo de l'en-tête (avant les scripts de chargement, comme le jeu).
export function enterMapWeather(n: number, dsAmbience?: DsAmbience): void {
  ambience = dsAmbience
  state = weatherOnMap(realWeather(n))
}
// Cycles (Routes 119 et 123) : la météo du jour, table de la ROM (TranslateWeatherNum).
function realWeather(n: number): number {
  return translateWeather(n, payload?.data.cycles, cycleStage(Date.now(), new Date().getTimezoneOffset()))
}
// Après les scripts d'arrivée : la météo choisie s'affiche (DoCurrentWeather au fondu d'entrée).
export function showSavedWeather(): void {
  state = doWeather(state)
  report()
}
export function currentWeather(): number {
  return shownWeather(state.current, abnormalFrames)
}
// Commandes de script : setweather / resetweather choisissent, doweather affiche (en fondu si la carte est déjà là).
export function scriptWeather(op: 'set' | 'do' | 'reset', n: number): void {
  if (op === 'set') state = setWeather(state, realWeather(n))
  else if (op === 'reset') state = resetWeather(state)
  else {
    state = doWeather(state)
    report()
    onChange?.(true)
  }
}
// Case météo d'Émeraude (événement de case sans script) : déclencheur -> météo, appliquée tout de suite.
export function coordWeather(trigger: number): boolean {
  const n = payload?.data.coordWeather[trigger]
  if (n === undefined) return false
  state = doWeather(setWeather(state, n))
  report()
  onChange?.(true)
  return true
}

type Tintable = Phaser.GameObjects.GameObject & { setTint: (c: number) => unknown; clearTint: () => unknown; depth: number }
const tintable = (o: Phaser.GameObjects.GameObject): o is Tintable => typeof (o as Partial<Tintable>).setTint === 'function'

export class WeatherFx {
  private gamma: GammaAnim = { index: 0, target: 0, delay: 20, counter: 0 }
  private blend: BlendAnim | null = null
  // brouillard : grille d'images 64×64 comme les sprites de la ROM (masque MULTIPLY + motif ADD) ;
  // pas de TileSprite : son motif répété clignotait (images à moitié bien plaquées, step 556)
  private fogTex: { w: number; h: number } | null = null
  private fogMul: Phaser.GameObjects.Image[] = []
  private fogAdd: Phaser.GameObjects.Image[] = []
  // personnages éclaircis sous le brouillard (palettes des sprites rapprochées de la couleur de la ROM, joueurs compris)
  private fogLit = new Map<Phaser.GameObjects.Sprite | Phaser.GameObjects.Image, Phaser.FX.ColorMatrix>()
  private frames = 0
  private acc = 0
  private tinted = new Set<Tintable>()
  private sand: SandFx | null = null
  private ash: AshFx | null = null
  private rain: RainFx | null = null
  private clouds: CloudFx | null = null
  private bubbles: BubbleFx | null = null
  private drought: DroughtFx | null = null
  private sky: DsSkyFx | null = null
  private amb: DsAmbienceFx | null = null
  private thunder: ThunderState | null = null
  private thunderReady = false
  private shown = 0 // météo dessinée (la phase en cours si la météo est anormale)
  private flashFx: Phaser.FX.ColorMatrix | null = null
  private listener = (animate: boolean): void => this.apply(animate)

  // isPlayer : sprites des joueurs (le joueur et les autres joueurs en coop) : jamais assombris.
  constructor(
    private scene: Phaser.Scene,
    private isPlayer: (o: Phaser.GameObjects.GameObject) => boolean,
    private hero: () => Phaser.GameObjects.Sprite | undefined = () => undefined,
    private decor?: SharpMap // carte DS : pièces à demander pour le relief du brouillard
  ) {
    onChange = this.listener
    scene.events.once('shutdown', () => this.destroy())
    this.apply(false)
  }

  destroy(): void {
    audio.ambient.stop()
    if (onChange === this.listener) onChange = null
    this.dropFog()
    this.blend = null
    this.tinted.clear()
    this.sand?.destroy()
    this.sand = null
    this.ash?.destroy()
    this.ash = null
    this.rain?.destroy()
    this.rain = null
    this.clouds?.destroy()
    this.clouds = null
    this.bubbles?.destroy()
    this.bubbles = null
    this.drought?.destroy()
    this.drought = null
    this.sky?.destroy()
    this.sky = null
    this.amb?.destroy()
    this.amb = null
    this.setFlash(1)
  }

  // Éclair : l'écran entier passe par la table de teinte « éclair » de la ROM (clair = blanc) ; approchée par un gain sur la caméra.
  private setFlash(gain: number): void {
    const cam = this.scene.cameras.main
    if (gain <= 1) {
      if (this.flashFx) cam.postFX?.remove(this.flashFx as unknown as Phaser.FX.Controller)
      this.flashFx = null
      return
    }
    this.flashFx ??= cam.postFX?.addColorMatrix() ?? null
    this.flashFx?.set([gain, 0, 0, 0, 0, 0, gain, 0, 0, 0, 0, 0, gain, 0, 0, 0, 0, 0, 1, 0])
  }

  // Met en place la météo en cours ; animate : changement sur place (fondu), sinon tout de suite (entrée sur la carte).
  apply(animate: boolean): void {
    const d = payload?.data
    const w = shownWeather(state.current, abnormalFrames)
    this.shown = w
    const eff = d?.effects[w]
    const target = eff?.gammaTarget ?? 0
    this.gamma = animate ? { ...this.gamma, target, delay: eff?.stepDelay || 20, counter: 0 } : { index: target, target, delay: eff?.stepDelay || 20, counter: 0 }
    const fog = ambience?.fog || ambience?.veil ? undefined : eff?.fog // Platine : son propre brouillard
    if (fog && payload?.fog) {
      this.makeFog(fog.w, fog.h)
      const from = animate && this.blend ? this.blend : { eva: 0, evb: 16 }
      this.blend = { eva: animate ? from.eva : fog.eva, evb: animate ? from.evb : fog.evb, targetEva: fog.eva, targetEvb: fog.evb, delay: fog.step, frame: 0, updates: 0 }
    } else if (this.blend) {
      // fin du brouillard : retour à 0/16 puis plus de sprites
      this.blend = animate ? { ...this.blend, targetEva: 0, targetEvb: 16, frame: 0, updates: 0 } : null
      if (!animate) this.dropFog()
    }
    // tempête de sable (Route 111) : sprites de la ROM poussés par le vent, fondu à l'arrivée et au départ
    const sand = eff?.sand
    if (sand && payload?.sand) {
      if (this.sand && !this.sand.dead) this.sand.resume()
      else this.sand = new SandFx(this.scene, payload.sand, sand, !animate)
    } else this.sand?.stop(animate)
    // cendres volcaniques (Route 113) : sprites de la ROM qui descendent, fondu à l'arrivée et au départ
    const ash = eff?.ash
    if (ash && payload?.ash) {
      if (this.ash && !this.ash.dead) this.ash.resume()
      else this.ash = new AshFx(this.scene, payload.ash, ash, !animate)
    } else this.ash?.stop(animate)
    // pluie, orage, averse : gouttes de la ROM ; l'orage et l'averse ajoutent les éclairs
    const rainEff = eff?.rain
    if (rainEff && payload?.rain && d?.rain) {
      if (this.rain && !this.rain.dead) this.rain.resume(rainEff)
      else this.rain = new RainFx(this.scene, payload.rain, d.rain, rainEff, !animate)
    } else this.rain?.stop(animate)
    // nuages (Route 120), bulles (fonds marins), sécheresse (soleil ardent) : sprites et teintes de la ROM
    const cl = eff?.clouds
    if (cl && payload?.clouds) {
      if (this.clouds && !this.clouds.dead) this.clouds.resume()
      else this.clouds = new CloudFx(this.scene, payload.clouds, cl, !animate)
    } else this.clouds?.stop(animate)
    const bu = eff?.bubbles
    if (bu && payload?.bubbles) {
      if (this.bubbles && !this.bubbles.dead) this.bubbles.resume()
      else this.bubbles = new BubbleFx(this.scene, payload.bubbles, bu)
    } else this.bubbles?.stop(animate)
    const dr = eff?.drought
    if (dr) {
      if (this.drought && !this.drought.dead) this.drought.resume()
      else this.drought = new DroughtFx(this.scene, dr, !animate)
    } else this.drought?.stop(animate)
    // Sinnoh : sprites et voiles de la ROM DS
    if (this.sky && this.sky.sky !== eff?.sky) {
      this.sky.destroy()
      this.sky = null
    }
    if (eff?.sky) this.sky ??= new DsSkyFx(this.scene, eff.sky, `weather-ds-${w}`)
    this.thunder = rainEff?.thunder && d?.thunder ? (this.thunder ?? newThunder()) : null
    this.thunderReady = false
    this.refreshTint()
  }

  private makeFog(w: number, h: number): void {
    if (this.fogTex || !payload?.fog) return
    const sc = this.scene
    const key = 'weather-fog'
    const build = (): void => {
      // masque : noir là où le brouillard a un pixel, transparent ailleurs ; en MULTIPLY avec une opacité 1 - evb/16, le décor y vaut décor × evb/16
      if (!sc.textures.exists(key + '-mask')) {
        const src = sc.textures.get(key).getSourceImage() as HTMLImageElement
        const cv = sc.textures.createCanvas(key + '-mask', w, h)
        if (!cv) return
        cv.context.drawImage(src, 0, 0)
        const img = cv.context.getImageData(0, 0, w, h)
        for (let i = 0; i < img.data.length; i += 4) {
          const on = img.data[i + 3] > 0
          img.data[i] = img.data[i + 1] = img.data[i + 2] = 0
          img.data[i + 3] = on ? 255 : 0
        }
        cv.context.putImageData(img, 0, 0)
        cv.refresh()
      }
      this.fogTex = { w, h }
      this.updateFog()
    }
    if (sc.textures.exists(key)) build()
    else {
      sc.textures.once(Phaser.Textures.Events.ADD_KEY + key, build)
      sc.textures.addBase64(key, payload.fog)
    }
  }

  // Brouillard : la ROM rapproche les palettes des sprites (joueur, PNJ, rochers...) de sa couleur (coef/16, BlendPalette) ;
  // ici une matrice de couleur par sprite : couleur × (1 - k) + cible × k. Le décor (profondeur 0 et 100) n'est pas touché.
  private refreshFogLight(): void {
    const fog = this.fogTex ? payload?.data.effects[this.shown]?.fog : undefined
    if (!fog) {
      this.clearFogLight()
      return
    }
    const k = fog.tintCoef / 16
    const ch = (s: number): number => ((((fog.tint >> s) & 31) * 255) / 31) * k
    const m = [1 - k, 0, 0, 0, ch(0), 0, 1 - k, 0, 0, ch(5), 0, 0, 1 - k, 0, ch(10), 0, 0, 0, 1, 0]
    for (const o of [...this.fogLit.keys()]) if (!o.scene) this.fogLit.delete(o)
    for (const o of this.scene.children.list) {
      if (!(o instanceof Phaser.GameObjects.Sprite || o instanceof Phaser.GameObjects.Image)) continue
      if (this.fogLit.has(o) || o.getData('weather') || o.depth <= 0.0002 || o.depth >= 100) continue
      const fx = o.preFX?.addColorMatrix()
      if (!fx) continue
      fx.set(m)
      this.fogLit.set(o, fx)
    }
  }

  private clearFogLight(): void {
    for (const [o, fx] of this.fogLit) if (o.scene) o.preFX?.remove(fx as unknown as Phaser.FX.Controller)
    this.fogLit.clear()
  }

  private dropFog(): void {
    this.clearFogLight()
    for (const o of [...this.fogMul, ...this.fogAdd]) o.destroy()
    this.fogMul = []
    this.fogAdd = []
    this.fogTex = null
  }

  private updateFog(): void {
    if (!this.fogTex || !this.blend) return
    const v = this.scene.cameras.main.worldView
    const { w: fw, h: fh } = this.fogTex
    // grille posée sur la vue ; motif fixé au décor, qui glisse vers la gauche (texel = (x + dérive) mod fw, y mod fh)
    const drift = fogDrift(this.frames)
    const x0 = Math.floor((Math.floor(v.x) + drift) / fw) * fw - drift
    const y0 = Math.floor(Math.floor(v.y) / fh) * fh
    const cols = Math.ceil(v.width / fw) + 2
    const rows = Math.ceil(v.height / fh) + 2
    const n = cols * rows
    const sc = this.scene
    while (this.fogAdd.length < n) {
      this.fogMul.push(sc.add.image(0, 0, 'weather-fog-mask').setOrigin(0, 0).setDepth(0.0001).setBlendMode(Phaser.BlendModes.MULTIPLY).setData('weather', true))
      this.fogAdd.push(sc.add.image(0, 0, 'weather-fog').setOrigin(0, 0).setDepth(0.0002).setBlendMode(Phaser.BlendModes.ADD).setData('weather', true))
    }
    // décor × evb/16 sous le brouillard (MULTIPLY de Phaser : dst × (1 - alpha) sur un masque noir)
    const aMul = 1 - this.blend.evb / 16
    const aAdd = this.blend.eva / 16
    for (let i = 0; i < this.fogAdd.length; i++) {
      const on = i < n
      const x = x0 + (i % cols) * fw
      const y = y0 + Math.floor(i / cols) * fh
      this.fogMul[i].setVisible(on).setPosition(x, y).setAlpha(aMul)
      this.fogAdd[i].setVisible(on).setPosition(x, y).setAlpha(aAdd)
    }
  }

  // Ombre : teinte multipliée (facteur de la table de la ROM) sur tout ce qui n'est pas un joueur.
  private refreshTint(): void {
    const d = payload?.data
    const lut = d && this.gamma.index > 0 ? d.gamma[this.gamma.index - 1] : null
    const f = lut ? gammaFactor(lut) : 1
    // éclair : table qui blanchit les couleurs claires (valeurs saturées dès un certain niveau) ; le reste des sprites n'est pas teinté
    const sat = lut && f > 1 ? lut.findIndex((v) => v >= 31) : -1
    this.setFlash(sat > 0 ? 31 / sat : 1)
    const g = Math.max(0, Math.min(255, Math.round(f * 255)))
    const color = (g << 16) | (g << 8) | g
    for (const o of this.scene.children.list) {
      if (!tintable(o) || o.getData?.('weather') || this.isPlayer(o)) continue
      if (f >= 1) {
        if (this.tinted.delete(o)) o.clearTint()
        continue
      }
      o.setTint(color)
      this.tinted.add(o)
    }
  }

  update(delta: number): void {
    this.acc += delta
    let changed = false
    while (this.acc >= FRAME_MS) {
      this.acc -= FRAME_MS
      this.frames++
      audio.ambient.frame(payload?.data.effects[this.shown]?.loopSe ?? 0)
      if (state.current === WEATHER_ABNORMAL) {
        abnormalFrames++
        if (shownWeather(WEATHER_ABNORMAL, abnormalFrames) !== this.shown) {
          this.apply(true)
          report()
        }
      }
      this.sand?.frame()
      this.ash?.frame()
      this.clouds?.frame()
      this.bubbles?.frame(this.scene.cameras.main.worldView)
      this.drought?.frame()
      this.sky?.frame()
      this.rain?.frame(Math.floor(this.scene.cameras.main.worldView.x), Math.floor(this.scene.cameras.main.worldView.y))
      const g = stepGamma(this.gamma)
      if (g.index !== this.gamma.index) changed = true
      this.gamma = g
      // éclairs : la machine démarre quand la teinte de la pluie est installée
      const th = payload?.data.thunder
      if (this.thunder && th) {
        const idle = this.gamma.index === this.gamma.target
        if (idle) this.thunderReady = true
        if (this.thunderReady) {
          const o = stepThunder(this.thunder, th, (n) => Math.floor(Math.random() * n), idle)
          if (o.gamma) {
            this.gamma = { ...o.gamma, counter: 0 }
            changed = true
          }
          if (o.sound !== undefined) void audio.playSe(o.sound)
        }
      }
      if (this.blend) {
        this.blend = stepBlend(this.blend)
        if (this.blend.eva === 0 && this.blend.evb === 16 && this.blend.targetEva === 0) {
          this.blend = null
          this.dropFog()
        }
      }
    }
    // nouveaux objets (PNJ qui apparaissent, blocs posés) : même teinte que les autres
    if (changed || this.gamma.index > 0) this.refreshTint()
    this.updateFog()
    this.refreshFogLight()
    this.sand?.place()
    this.sky?.place()
    if (ambience !== this.amb?.data) {
      this.amb?.destroy()
      this.amb = ambience ? new DsAmbienceFx(this.scene, ambience, this.decor, this.hero) : null
    }
    this.amb?.place(ambience?.when === undefined || ambience.when === this.shown)
    this.ash?.place()
    this.clouds?.place()
    this.bubbles?.place(this.scene.cameras.main.worldView)
    this.rain?.place(Math.floor(this.scene.cameras.main.worldView.x), Math.floor(this.scene.cameras.main.worldView.y))
  }
}
