// HeartGold : le petit film de l'arrivée de Ho-Oh (deux plans) et de Lugia. Déroulement seul, image par image ;
// modèles, animations, caméras et lumières viennent de la ROM (main/nds/hgss/johtoLegendFilmRom).
// Lu dans la décompilation (supposé) : moments des sons, fondus, flou et cadence de 30 images par seconde.

export const FILM_FPS = 30
export const HOOH = 0
export const LUGIA = 1
export const LUGIA_CRY = 249

// SEQ_SE_GS_SUZUNOONPA_APRI, HAKKOUTAI_SYUTUGEN, HAKKOUTAI_HIROGARI, HAKKOUTAI_HIROGARI2, HOUOUHABATAKI_APRI
export const HOOH_SE = { bell: 2352, appear: 2350, spread: 2351, spread2: 2354, wings: 2349 }
export const LUGIA_SE = { falls: 2152, rise: 2353 } // SEQ_SE_GS_TAKI_RUGIADEMO, RUGIA_TAKISHUTUGEN
export const HOOH_SONG = 1165 // SEQ_GS_E_HOUOU
/** Volume visé par la cascade de Lugia, sur 127. */
export const FALLS_VOLUME = 30
export const FILM_SOUNDS = [...Object.values(HOOH_SE), ...Object.values(LUGIA_SE), HOOH_SONG]

export interface FilmModel { model: number; anims: number[]; global: boolean } // global : matières du fichier de lumière
export interface FilmCamera {
  distance: number
  pitch: number // degrés
  yaw: number
  half: number // demi-angle de vue
  target: [number, number, number]
  near: number
  far: number
}
export interface FilmPhase { models: FilmModel[]; camera: FilmCamera }
export interface FilmLight {
  lights: { color: number[]; dir: number[] }[]
  diffuse: number[]
  ambient: number[]
  emission: number[]
}
export interface LegendFilmData {
  scene: number
  phases: FilmPhase[]
  files: Record<number, Uint8Array> // décompressés, par numéro dans l'archive
  light: FilmLight | null
}

export type FilmEvent =
  | { kind: 'se'; id: number; volume: number } // volume sur 127
  | { kind: 'cry'; id: number }
  | { kind: 'music'; id: number }
  | { kind: 'stopSe' }

type Steps = Generator<void, void, void>

export class LegendFilm {
  phase = 0
  frame = 0 // image des animations depuis le début du plan
  level = 0 // voile : -16 noir, +16 blanc
  blur = false // l'image se mêle à la précédente (5/16 de la nouvelle)
  private events: FilmEvent[] = []
  private aim: { to: number; step: number } | null = null
  private main: Steps
  private fresh = true

  /** `lengths` : durée de la plus longue animation de chaque plan. */
  constructor(scene: number, private lengths: number[]) {
    this.main = scene === LUGIA ? this.lugia() : this.hooh()
  }

  /** Une image ; faux quand le film est fini. */
  tick(): boolean {
    if (!this.fresh) this.frame++
    this.fresh = false
    if (this.aim) {
      const d = this.aim.to - this.level
      this.level = Math.abs(d) <= this.aim.step + 1e-6 ? this.aim.to : this.level + Math.sign(d) * this.aim.step
      if (this.level === this.aim.to) this.aim = null
    }
    return !this.main.next().done
  }

  take(): FilmEvent[] {
    return this.events.splice(0)
  }

  private fade(from: number, to: number, frames: number): void {
    this.level = from
    this.aim = { to, step: Math.abs(to - from) / frames }
  }
  /** Toutes les animations arrivées au bout et aucun fondu en cours. */
  private get done(): boolean {
    return !this.aim && this.frame >= (this.lengths[this.phase] ?? 1) - 1
  }
  private se(id: number, volume = 127): void {
    this.events.push({ kind: 'se', id, volume })
  }
  private *opening(from: number): Steps {
    this.fade(from, 0, 6)
    while (this.aim) yield
  }

  private *hooh(): Steps {
    yield* this.opening(16) // depuis le blanc
    for (let t = 0; !this.done; t++) {
      if (t === 0) this.se(HOOH_SE.bell)
      if (t === 40) this.se(HOOH_SE.appear)
      if (t === 78) {
        this.events.push({ kind: 'music', id: HOOH_SONG })
        this.se(HOOH_SE.spread2)
      }
      if (t === 98) this.se(HOOH_SE.spread)
      if (t === 129) this.fade(0, -16, 6)
      yield
    }
    this.phase = 1
    this.frame = 0
    yield* this.opening(-16)
    for (let t = 0; !this.done; t++) {
      if (t % 64 === 0) this.se(HOOH_SE.wings)
      if (t === 190) this.fade(0, 16, 10) // fin au blanc
      yield
    }
  }

  private *lugia(): Steps {
    yield* this.opening(-16) // depuis le noir
    for (let t = 0; !this.done; t++) {
      if (t === 0) this.se(LUGIA_SE.falls, FALLS_VOLUME) // la console monte le son en 10 images
      if (t === 115) this.se(LUGIA_SE.rise)
      if (t === 145) {
        this.events.push({ kind: 'cry', id: LUGIA_CRY })
        this.blur = true
      }
      if (t === 232) this.fade(0, -16, 6)
      yield
    }
    this.blur = false
    this.events.push({ kind: 'stopSe' })
  }
}
