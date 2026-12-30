// La scène : {#Mon}, décor, caméra, effets, boucle d'affichage et perte de contexte.
import { Decor } from './decor'
import { orbit, perspective, transform } from './math3d'
import { Mon, type MonHost } from './mon'
import { Remaster } from './remaster'
import { tick } from './remaster/budget'
import { Skins } from './remaster/mons/remaster'
import { Renderer, type FrameInput } from './renderer'
import { Smoother } from './smoother'
import { StageView } from './stageView'
import type { Anchor, Camera, DecorMesh, EffectLayer, Lighting, MonAssets, MonPlacement, Quality, SceneOptions, ScreenPoint, StageSet, Stats, Vec3 } from './types'

export class Scene3DEngine {
  private gl: WebGL2RenderingContext
  private renderer: Renderer
  private smoother: Smoother
  /** pour les couches d'effets qui dessinent des modèles */
  readonly host: MonHost
  private mons = new Map<string, Mon>()
  private decorMeshes: DecorMesh[] = []
  private decor: Decor | null = null
  private layers: EffectLayer[] = []
  private stage: StageView | null = null
  private stageSet: StageSet | null = null
  private time = 0
  private raf = 0
  private lost = false
  private skins: Skins
  /** dernière image dessinée : la chauffe d'un modèle reprend sa caméra et sa lumière */
  private last: FrameInput | null = null
  private cpuMs = 0
  private view: Float32Array = new Float32Array(16)
  private projection: Float32Array = new Float32Array(16)
  camera: Camera = { yaw: 0, pitch: 0.12, distance: 400, target: [0, 80, 0], fov: 0.5 }
  quality: Quality
  background: [Vec3, Vec3]
  lighting: Lighting
  groundY = 0
  /** voile sur le décor, posé par un effet : rouge, vert, bleu, force */
  veil: [number, number, number, number] = [0, 0, 0, 0]
  private pixelRatio: number | undefined
  /** appelée avant chaque image (animer la caméra, par exemple) */
  onFrame: ((seconds: number) => void) | null = null

  constructor(
    readonly canvas: HTMLCanvasElement,
    options: SceneOptions = {}
  ) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('WebGL 2 indisponible')
    this.gl = gl
    this.quality = options.quality ?? 'enhanced'
    this.background = options.background ?? [[0.23, 0.25, 0.31], [0.08, 0.085, 0.11]]
    this.lighting = { direction: [-0.35, 0.55, 0.76], tint: [1, 1, 1], ...options.lighting }
    this.pixelRatio = options.pixelRatio
    this.renderer = new Renderer(gl)
    const create = options.createWorker === undefined ? () => new Worker(new URL('./subdivWorker.ts', import.meta.url), { type: 'module' }) : options.createWorker
    this.smoother = new Smoother(create)
    this.host = { gl, program: (k, v, f, a) => this.renderer.program(k, v, f, a), smoother: this.smoother, changed: () => {} }
    this.skins = new Skins(this.host, (mon) => {
      if (this.last && !this.lost) this.renderer.rehearse(this.last, mon)
    })
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
  }

  private onLost = (e: Event): void => {
    e.preventDefault()
    this.lost = true
    // libérés tout de suite : supprimer après le retour d'un objet de l'ancien contexte est une erreur
    this.skins.clear()
    this.renderer.release()
    for (const mon of this.mons.values()) mon.release()
    this.stage?.release()
    this.decor?.dispose()
    this.decor = null
  }

  private onRestored = (): void => {
    this.lost = false
    this.renderer.restore()
    for (const mon of this.mons.values()) mon.restore()
    this.decor = this.decorMeshes.length ? new Decor(this.gl, this.decorMeshes) : null
    this.stage?.restore()
    this.remaster()
    for (const layer of this.layers) layer.dispose?.(this.gl)
  }

  addMon(id: string, assets: MonAssets, place?: MonPlacement): Mon {
    this.removeMon(id)
    const mon = new Mon(this.host, id, assets, place)
    this.mons.set(id, mon)
    return mon
  }

  mon(id: string): Mon | undefined {
    return this.mons.get(id)
  }

  monIds(): string[] {
    return [...this.mons.keys()]
  }

  /** prépare la matière refaite d'un modèle avant son entrée (`now` : il entre bientôt, avant les autres) */
  prepare(assets: MonAssets, now = false): void {
    if (this.quality === 'enhanced' && !this.lost) this.skins.warm(assets, now)
  }

  /** comme prepare, pour un modèle qu'on verra peut-être ; se termine quand il est prêt */
  async ahead(assets: MonAssets): Promise<void> {
    if (this.quality === 'enhanced' && !this.lost) await this.skins.ahead(assets)
  }

  /** vrai tant que rien de la scène n'est à l'écran : la préparation ne s'interrompt plus pour lui */
  set covered(v: boolean) {
    this.skins.covered = v
  }

  /** la préparation demande avant chaque étape si elle peut avancer sans se voir */
  set calm(quiet: () => boolean) {
    this.skins.calm = quiet
  }

  /** entre deux combats : garde au plus `keep` modèles refaits, les derniers sortis */
  rest(keep: number): void {
    this.skins.trim(keep)
  }

  get isLost(): boolean {
    return this.lost || this.gl.isContextLost()
  }

  /** attend que la matière refaite d'un modèle soit prête, sans dépasser `ms` */
  async dressed(assets: MonAssets, ms: number): Promise<void> {
    if (this.quality !== 'enhanced' || this.lost) return
    this.skins.warm(assets, true)
    await Promise.race([this.skins.settled(assets), new Promise((resolve) => setTimeout(resolve, ms))])
  }

  removeMon(id: string): void {
    const old = this.mons.get(id)
    if (old) this.skins.drop(old)
    old?.dispose()
    this.mons.delete(id)
  }

  setDecor(meshes: DecorMesh[]): void {
    this.decor?.dispose()
    this.decorMeshes = meshes
    this.decor = meshes.length ? new Decor(this.gl, meshes) : null
  }

  /** décor de combat complet (null : aucun) ; le sol des {#Mon} est à y = 0 */
  setStage(set: StageSet | null, hour?: number): void {
    this.stage?.dispose()
    this.stageSet = set
    this.stage = set ? new StageView(this.host, set, hour) : null
    this.remaster()
  }

  /** le terrain refait de la scène (dessiné en « Amélioré » seulement) */
  private remaster(): void {
    const place = this.stageSet?.stages.find((s) => s.variant === 'G')?.place
    if (this.stage && place) this.stage.art = new Remaster(this.renderer, this.stage.layers, place)
  }

  /** place la caméra par son œil et sa cible (`degrees` : ouverture verticale), comme stageScene.CAMERA */
  lookFrom(eye: Vec3, target: Vec3, degrees?: number): void {
    const d: Vec3 = [eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]
    const distance = Math.hypot(...d) || 1
    this.camera = { yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(d[1] / distance), distance, target: [...target], fov: degrees ? (degrees * Math.PI) / 180 : this.camera.fov }
  }

  addEffects(layer: EffectLayer): () => void {
    this.layers.push(layer)
    return () => {
      this.layers = this.layers.filter((l) => l !== layer)
      layer.dispose?.(this.gl)
    }
  }

  /** place la caméra pour voir en entier les {#Mon} donnés (tous par défaut) */
  frameMons(ids?: string[], margin = 1.08): void {
    const mons = [...this.mons.values()].filter((m) => !ids || ids.includes(m.id))
    if (!mons.length) return
    const lo: Vec3 = [Infinity, Infinity, Infinity]
    const hi: Vec3 = [-Infinity, -Infinity, -Infinity]
    for (const mon of mons) {
      const c = transform(mon.matrix, mon.bounds.center)
      const r = mon.bounds.radius * mon.place.scale
      const h = (mon.bounds.height * mon.place.scale) / 2
      for (let k = 0; k < 3; k++) {
        const half = k === 1 ? h : r * 0.85
        lo[k] = Math.min(lo[k], c[k] - half)
        hi[k] = Math.max(hi[k], c[k] + half)
      }
    }
    this.camera.target = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
    const aspect = (this.canvas.clientWidth || this.canvas.width || 1) / (this.canvas.clientHeight || this.canvas.height || 1)
    const tan = Math.tan(this.camera.fov / 2)
    this.camera.distance = margin * Math.max((hi[1] - lo[1]) / 2 / tan, (hi[0] - lo[0]) / 2 / (tan * aspect)) + (hi[2] - lo[2]) / 2
  }

  /** largeur sur hauteur de l'image */
  get aspect(): number {
    return (this.canvas.width || 1) / (this.canvas.height || 1)
  }

  private matrices(): { eye: Vec3; near: number; far: number } {
    const c = this.camera
    const aspect = (this.canvas.width || 1) / (this.canvas.height || 1)
    const near = Math.max(1, c.distance * 0.08)
    // le lointain d'un terrain est à plus de 7000 unités, le ciel au-delà
    const far = c.distance * 12 + (this.stageSet ? 60000 : 4000)
    this.view = orbit(c.yaw, c.pitch, c.distance, c.target)
    this.projection = perspective(c.fov, aspect, near, far)
    const cp = Math.cos(c.pitch)
    const eye: Vec3 = [c.target[0] + Math.sin(c.yaw) * cp * c.distance, c.target[1] + Math.sin(c.pitch) * c.distance, c.target[2] + Math.cos(c.yaw) * cp * c.distance]
    return { eye, near, far }
  }

  project(world: Vec3): ScreenPoint {
    const v = transform(this.view, world)
    const p = transform(this.projection, [v[0], v[1], v[2]])
    const w = p[3] || 1e-6
    return {
      x: ((p[0] / w) * 0.5 + 0.5) * (this.canvas.clientWidth || this.canvas.width),
      y: (0.5 - (p[1] / w) * 0.5) * (this.canvas.clientHeight || this.canvas.height),
      visible: w > 0,
      world
    }
  }

  /** où est la bouche, une main, le centre… d'un {#Mon} à l'écran */
  anchor(id: string, anchor: Anchor): ScreenPoint | null {
    const mon = this.mons.get(id)
    if (!mon) return null
    this.matrices()
    return this.project(mon.anchorWorld(anchor))
  }

  /** avance le temps et dessine une image ; utile aussi sans la boucle (essais, vignettes) */
  render(seconds = 0): void {
    if (this.lost) return
    const start = performance.now()
    this.time += seconds
    this.onFrame?.(seconds)
    const ratio = this.pixelRatio ?? Math.min(2, globalThis.devicePixelRatio || 1)
    const width = Math.max(1, Math.round((this.canvas.clientWidth || this.canvas.width) * ratio))
    const height = Math.max(1, Math.round((this.canvas.clientHeight || this.canvas.height) * ratio))
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width
      this.canvas.height = height
    }
    const mons = [...this.mons.values()].filter((m) => m.shown)
    for (const mon of mons) mon.animator.update(seconds * mon.timeScale)
    for (const layer of this.layers) layer.update?.(seconds)
    this.stage?.update(seconds)
    const { eye, near, far } = this.matrices()
    // les matières refaites : en « Amélioré », quand elles sont prêtes
    const drawn = this.quality === 'enhanced' ? mons.map((m) => this.skins.draw(m)) : mons
    // un terrain refait compte déjà les images ; sinon c’est ici
    if (!this.stage?.art && drawn.some((m, i) => m !== mons[i])) tick()
    this.renderer.frame(
      (this.last = {
        mons: drawn,
        decor: this.decor,
        stage: this.stage,
        view: this.view,
        projection: this.projection,
        eye,
        near,
        far,
        distance: this.camera.distance,
        time: this.time,
        quality: this.quality,
        background: this.background,
        lighting: this.lighting,
        groundY: this.groundY,
        veil: this.veil,
        burn: this.layers.some((l) => !l.silent),
        effects: () => {
          for (const layer of this.layers)
            layer.draw({ gl: this.gl, view: this.view, projection: this.projection, width, height, time: this.time, anchor: (id, a) => this.anchor(id, a) })
        }
      }),
      width,
      height
    )
    this.cpuMs = performance.now() - start
  }

  start(): void {
    if (this.raf) return
    let last = 0
    const loop = (ms: number): void => {
      this.raf = requestAnimationFrame(loop)
      const seconds = last ? Math.min(0.1, (ms - last) / 1000) : 0
      last = ms
      this.render(seconds)
    }
    this.raf = requestAnimationFrame(loop)
  }

  stop(): void {
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  stats(): Stats {
    return { triangles: this.renderer.triangles, cpuMs: this.cpuMs, programs: this.renderer.programCount, smooth: [...this.mons.values()].filter((m) => m.ready).length }
  }

  dispose(): void {
    this.stop()
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    this.skins.dispose()
    for (const mon of this.mons.values()) mon.dispose()
    this.mons.clear()
    this.decor?.dispose()
    this.stage?.dispose()
    for (const layer of this.layers) layer.dispose?.(this.gl)
    this.layers = []
    this.renderer.dispose()
    this.smoother.dispose()
  }
}
