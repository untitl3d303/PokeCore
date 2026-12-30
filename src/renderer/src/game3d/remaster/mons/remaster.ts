// Les {#Mon} refaits d'un canevas : préparés à côté, montrés quand tout est prêt, libérés avec leur modèle.
import { currentLevel, hold } from '../budget'
import type { Mon, MonHost } from '../../mon'
import type { MonAssets } from '../../types'
import { preparer } from './flames'
import { chauffe } from './chauffe'
import { computed, readKept, store, whereOf, type Where } from './disk'
import { dropKit, kitStep } from './kit'
import { nette } from './sharpen'
import { SkinMon } from './skin'
import { surfaceOf } from './species'
import type { Images, Prepared } from './types'

/** temps laissé à l'affichage entre deux étapes de la préparation sur la carte */
const PAUSE_MS = 8
/** modèles montés entièrement avant leur entrée (un double : quatre) */
const EARLY = 4
/** modèles refaits gardés sur la carte, en scène ou prêts à revenir */
const KEPT = 5
/** textures agrandies gardées en mémoire vive, au total : un {#Mon} déjà préparé revient sans les recalculer */
const SHARP_BYTES = 192 << 20
/** textures agrandies : celles du corps, des yeux et de la bouche */
const SHARP = /(Body|Eye|Iris|Mouth).*[12]\.tga$/i

/** par palier du budget : part des couches et ombre portée */
const DETAIL: { shells: number; shadow: boolean }[] = [{ shells: 1, shadow: true }, { shells: 0.6, shadow: true }, { shells: 0.4, shadow: false }]

/** ce qui a été préparé hors de la carte, gardé tant que le modèle est en mémoire */
const prepared = new WeakMap<MonAssets, Promise<Prepared | null>>()

let worker: Worker | null = null
let next = 0
const waiting = new Map<number, (r: Prepared | null, kept?: Uint8Array) => void>()

function ask(assets: MonAssets, species: number, form: number): Promise<Prepared | null> {
  let found = prepared.get(assets)
  if (found) return found
  const type = surfaceOf(species, form)
  if (type === null) return Promise.resolve(null)
  const where = whereOf(assets, species, form, type)
  found = where ? fromDisk(assets, where).then((hit) => hit ?? compute(assets, species, type, where)) : compute(assets, species, type, null)
  prepared.set(assets, found)
  return found
}

/** déjà calculé une séance d'avant : la préparation, et les textures agrandies remises en mémoire */
async function fromDisk(assets: MonAssets, where: Where): Promise<Prepared | null> {
  const kept = await readKept(where)
  if (!kept) return null
  const images: Images = { ...assets.textures }
  for (const [k, t] of Object.entries(kept.images)) if (images[k]) images[k] = { ...images[k], ...t }
  keep(assets, images)
  return kept.data
}

function compute(assets: MonAssets, species: number, type: string, where: Where | null): Promise<Prepared | null> {
  if (!worker) {
    worker = new Worker(new URL('./prepare.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<{ id: number; result?: Prepared; kept?: Uint8Array; error?: string }>): void => {
      if (e.data.error) console.warn('matière refaite abandonnée :', e.data.error)
      waiting.get(e.data.id)?.(e.data.result ?? null, e.data.kept)
      waiting.delete(e.data.id)
    }
    // un fil qui tombe ne laisse personne attendre ; le prochain modèle en ouvre un autre
    worker.onerror = (e): void => {
      console.warn('matière refaite : fil de préparation', e.message)
      for (const done of waiting.values()) done(null)
      waiting.clear()
      worker?.terminate()
      worker = null
    }
  }
  const id = ++next
  const made = new Promise<Prepared | null>((resolve) =>
    waiting.set(id, (result, kept) => {
      if (where && kept) computed(assets, where, kept)
      resolve(result)
    })
  )
  worker.postMessage({ id, model: assets.model, motions: assets.motions, textures: assets.textures, num: species, type, keep: !!where })
  return made
}

interface Job {
  assets: MonAssets
  skin: SkinMon | null
  ready: boolean
  dead: boolean
  /** terminé, réussi ou non */
  done: Promise<void>
}

/** état le plus récent, pour les essais et le diagnostic */
export const lastSkin = { ready: 0, failed: '', ms: 0 }

const sharpened = new Map<MonAssets, Images>()
const weigh = (images: Images): number => Object.values(images).reduce((n, t) => n + (t.rgba?.byteLength ?? 0), 0)

function keep(assets: MonAssets, images: Images): void {
  sharpened.delete(assets)
  sharpened.set(assets, images)
  let total = [...sharpened.values()].reduce((n, i) => n + weigh(i), 0)
  for (const [old, i] of sharpened) {
    if (total <= SHARP_BYTES) break
    sharpened.delete(old)
    total -= weigh(i)
  }
}

export class Skins {
  private jobs = new Map<Mon, Job>()
  /** montés d’avance, pas encore pris par un modèle en scène */
  private early = new Map<MonAssets, Job>()
  /** textures en cours d'agrandissement */
  private sharp = new WeakMap<MonAssets, Promise<Images>>()
  /** rien n'est à l'écran (transition, chargement) : la préparation va sans attendre */
  covered = false
  /** faux quand une étape se verrait (le joueur marche) : la préparation attend */
  calm: () => boolean = () => true
  /** un modèle à la fois sur la carte */
  private queue: Promise<unknown> = Promise.resolve()
  private gone = false

  dispose(): void {
    this.gone = true
    this.clear()
  }

  /** rehearse : dessine un modèle hors de l'écran (chauffe) */
  constructor(private host: MonHost, private rehearse: (mon: SkinMon) => void) {}

  private async pause(job: Job): Promise<void> {
    await this.breathe(job)
    if (job.dead || this.host.gl.isContextLost()) throw new Gone()
  }

  private async breathe(job?: Job): Promise<void> {
    hold()
    do await new Promise((resolve) => setTimeout(resolve, this.covered ? 0 : PAUSE_MS))
    while (!this.covered && !this.calm() && !this.gone && !job?.dead)
  }

  private textures(assets: MonAssets): Promise<Images> {
    const known = sharpened.get(assets)
    if (known) {
      keep(assets, known)
      return Promise.resolve(known)
    }
    let found = this.sharp.get(assets)
    if (!found) {
      found = this.queue.then(async () => {
        const out: Images = { ...assets.textures }
        for (const k of Object.keys(out)) {
          if (!SHARP.test(k)) continue
          const steps = nette(this.host.gl, out[k], out[k].width <= 256 ? 8 : 4)
          for (;;) {
            await this.breathe()
            if (this.gone || this.host.gl.isContextLost()) throw new Gone()
            const step = steps.next()
            if (step.done) {
              out[k] = step.value
              break
            }
          }
        }
        keep(assets, out)
        return out
      })
      this.queue = found.catch(() => {})
      this.sharp.set(assets, found)
    }
    return found
  }

  /** avant que le modèle n'entre : ce qui se prépare sans lui */
  warm(assets: MonAssets, now = false): void {
    const look = (assets as MonAssets & { cry?: [number, number] }).cry
    if (!look) return
    const early = this.early.get(assets)
    if (early) {
      // le plus récent passe à la fin : libéré en dernier
      this.early.delete(assets)
      this.early.set(assets, early)
      return
    }
    if ([...this.jobs.values()].some((j) => j.assets === assets)) return
    // ceux qui entrent sont montés jusqu'au bout ; les autres au moins jusqu'à leurs textures
    if (now || this.early.size + this.jobs.size < EARLY) {
      this.trim(KEPT - 1 - this.jobs.size)
      this.early.set(assets, this.open(assets, look))
    } else void ask(assets, look[0], look[1]).then((data) => (data && !this.gone ? this.textures(assets).then((s) => store(assets, s)) : null)).catch(() => {})
  }

  private open(assets: MonAssets, look: [number, number]): Job {
    const job: Job = { assets, skin: null, ready: false, dead: false, done: Promise.resolve() }
    job.done = this.build(job, look[0], look[1])
    return job
  }

  /** un adversaire probable, préparé en entier (programmes compris) ; le plus ancien en coulisse lui laisse sa place */
  async ahead(assets: MonAssets): Promise<void> {
    const look = (assets as MonAssets & { cry?: [number, number] }).cry
    if (!look) return
    const known = this.early.get(assets)
    if (known) {
      // redemandé : libéré en dernier
      this.early.delete(assets)
      this.early.set(assets, known)
    } else if (![...this.jobs.values()].some((j) => j.assets === assets)) {
      this.trim(Math.max(0, KEPT - 1 - this.jobs.size))
      this.early.set(assets, this.open(assets, look))
    }
    await this.settled(assets)
  }

  /** se termine quand la matière refaite de ce modèle peut être montrée (ou ne le sera pas) */
  async settled(assets: MonAssets): Promise<void> {
    const job = this.early.get(assets) ?? [...this.jobs.values()].find((j) => j.assets === assets)
    await job?.done
  }

  private async build(job: Job, species: number, form: number): Promise<void> {
    const start = performance.now()
    try {
      const data = await ask(job.assets, species, form)
      if (!data || job.dead) return
      const gl = this.host.gl
      const sharp = await this.textures(job.assets)
      await this.pause(job)
      // tables communes (une fois par contexte), en tranches
      while (!kitStep(gl)) await this.pause(job)
      await this.pause(job)
      const assets = { ...job.assets, model: data.model, textures: { ...sharp }, __num: data.num, __type: data.type, __peau: data.skin, __nu: data.bare }
      const skin = new SkinMon(this.host, '', assets, data, job.assets.textures)
      job.skin = skin
      let since = performance.now()
      for (const sent of skin.montage()) {
        if (!sent && performance.now() - since < 6) continue
        await this.pause(job)
        since = performance.now()
      }
      while (!skin.compiled) await this.pause(job)
      skin.addFeathers()
      // flamme ou gaz : compilés à côté avant l'entrée
      if (skin.pieces.some((p) => p.material.pass === 'mask' && !p.material.lit)) {
        const flame = preparer(gl, data.type === 'spectre')
        const aside = gl.getExtension('KHR_parallel_shader_compile')
        while (aside && !gl.getProgramParameter(flame, aside.COMPLETION_STATUS_KHR)) await this.pause(job)
      }
      while (!skin.bakeNext()) await this.pause(job)
      await this.pause(job)
      // chauffe : si elle échoue, le modèle entre quand même
      try {
        for (const _ of chauffe(skin, () => this.rehearse(skin))) await this.pause(job)
      } catch (e) {
        if (e instanceof Gone) throw e
        console.warn('chauffe abandonnée :', e)
      }
      job.ready = true
      store(job.assets, sharp)
      this.lighten(job)
      lastSkin.ready++
      lastSkin.ms = performance.now() - start
    } catch (e) {
      if (e instanceof Gone || job.dead) return
      console.warn('matière refaite abandonnée :', e)
      lastSkin.failed = String(e)
      job.skin?.dispose()
      job.skin = null
    }
  }

  /** monté : ses grandes images sont sur la carte graphique, la mémoire les rend */
  private lighten(job: Job): void {
    if ([...this.jobs.values(), ...this.early.values()].some((j) => j !== job && j.assets === job.assets && !j.ready)) return
    this.sharp.delete(job.assets)
    const images = job.skin!.assets.textures
    for (const k of Object.keys(images)) if (images[k] !== job.assets.textures[k]) images[k] = { ...images[k], rgba: new Uint8Array(0) }
  }

  /** le modèle à dessiner pour celui-ci : son jumeau refait s'il est prêt, lui-même sinon */
  draw(mon: Mon): Mon {
    const detail = DETAIL[currentLevel()]
    let job = this.jobs.get(mon)
    if (job && job.assets !== mon.assets) {
      this.drop(mon)
      job = undefined
    }
    const made = job ? undefined : this.early.get(mon.assets)
    if (made) {
      this.early.delete(mon.assets)
      this.jobs.set(mon, (job = made))
    }
    if (!job) {
      const look = (mon.assets as MonAssets & { cry?: [number, number] }).cry
      if (!look) return mon
      this.jobs.set(mon, (job = this.open(mon.assets, look)))
    }
    if (!job.ready || !job.skin) return mon
    job.skin.detail = detail
    job.skin.follow(mon)
    return job.skin
  }

  drop(mon: Mon): void {
    const job = this.jobs.get(mon)
    if (!job) return
    this.jobs.delete(mon)
    // gardé pour son retour (un {#Mon} rappelé puis renvoyé), le plus ancien laisse sa place
    if (job.ready && !this.gone && !this.early.has(job.assets)) {
      this.early.set(job.assets, job)
      this.trim(Math.max(1, KEPT - this.jobs.size))
    } else this.free(job)
  }

  /** libère les plus anciens de ceux qui attendent en coulisse, sauf `keep` */
  trim(keep: number): void {
    for (const [assets, old] of [...this.early].slice(0, Math.max(0, this.early.size - keep))) {
      this.early.delete(assets)
      this.free(old)
    }
  }

  private free(job: Job): void {
    job.dead = true
    job.skin?.dispose()
    job.skin = null
  }

  /** tout ce qui est sur la carte est à refaire ou à libérer */
  clear(): void {
    this.sharp = new WeakMap()
    for (const job of [...this.jobs.values(), ...this.early.values()]) this.free(job)
    this.jobs.clear()
    this.early.clear()
    dropKit(this.host.gl)
  }
}

class Gone extends Error {}
