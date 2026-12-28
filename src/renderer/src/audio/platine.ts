// Côté écran du son de Sinnoh : demande au programme principal la musique, les bruitages et les cris de la ROM
// Platine et en fait des sons WebAudio. Éteint hors de Sinnoh : le lecteur garde alors son chemin habituel.
import { pcmFloats } from './pcm'
import {
  GEN4_ALIAS, GEN4_CRY_BY_MODE, GEN4_CRY_MODES, type BattleSongs, type Gen4CryMode, type PlatinePcm, type PlatineRequest
} from '@shared/gen4Songs'

/** Son prêt à jouer, boucle en secondes (-1 sans boucle) : la même forme que les chansons GBA. */
export interface DsSong {
  buf: AudioBuffer
  loopStart: number
  loopEnd: number
}

export type PlatineAsk = (req: PlatineRequest) => Promise<unknown>

/** Mémoire gardée pour les sons prêts à jouer (un morceau de 2 minutes ≈ 32 Mo une fois décodé). */
export const PLATINE_BUDGET = 128 * 1024 * 1024
const MAX_SPECIES = 493
const FPS = 60

const ipc: PlatineAsk = async (req) => (await window.api?.platineSound?.(req)) ?? null

export class Platine {
  on = false
  /** Musiques de combat, de rencontre et de victoire : la carte reprend après elles. */
  battleSongs: number[] = []
  /** Musique imposée par un script (0 : aucune). */
  special = 0
  private sounds = new Map<number, { song: Promise<DsSong | null | undefined>; bytes: number }>()
  private cries = new Map<number, AudioBuffer>()
  /** Début de la musique du combat qui commence, reçu avec son numéro. */
  private lead: { id: number; pcm: PlatinePcm } | null = null
  /** Jeu DS dont viennent les sons : Platine et HeartGold n'ont pas les mêmes, on repart à zéro en changeant. */
  private game = ''

  constructor(private readonly ctx: () => AudioContext, private readonly ask: PlatineAsk = ipc) {}

  /** Relit si la partie est à Sinnoh ; vrai si cela vient de changer. */
  async refresh(): Promise<boolean> {
    const info = (await this.ask({ op: 'info' }).catch(() => null)) as { battle: number[]; game?: string } | null
    const on = info !== null
    const game = info?.game ?? ''
    const changed = this.on !== on || this.game !== game
    this.game = game
    this.on = on
    this.battleSongs = info?.battle ?? []
    if (changed) {
      this.sounds.clear()
      this.cries.clear()
      this.special = 0
    }
    return changed
  }

  bytes(): number {
    return [...this.sounds.values()].reduce((n, e) => n + e.bytes, 0)
  }

  private buffer(left: Int16Array, right: Int16Array | null, rate: number): AudioBuffer {
    const b = this.ctx().createBuffer(right ? 2 : 1, left.length, rate)
    b.copyToChannel(pcmFloats(left), 0)
    if (right) b.copyToChannel(pcmFloats(right), 1)
    return b
  }

  /** Son d'un numéro ; null : rien à jouer ; undefined : ce numéro n'est pas de Platine (chemin habituel). */
  song(id: number, loop = false): Promise<DsSong | null | undefined> {
    const key = loop ? -id : id // bruit continu : autre rendu que le bruitage joué une fois
    const hit = this.sounds.get(key)
    if (hit) {
      this.sounds.delete(key)
      this.sounds.set(key, hit)
      return hit.song
    }
    const entry = { song: Promise.resolve(undefined) as Promise<DsSong | null | undefined>, bytes: 0 }
    this.sounds.set(key, entry)
    entry.song = this.ask({ op: 'sound', id, ...(loop && { loop }) }).then((r) => {
      const res = r as PlatinePcm | 'none' | 'unmapped' | null
      if (res === null || res === 'unmapped') return undefined
      if (res === 'none' || !res.left.length) return null
      const buf = this.buffer(res.left, res.right, res.rate)
      entry.bytes = res.left.length * 8
      this.trim(key)
      const sec = (n: number): number => (n < 0 ? -1 : n / res.rate)
      return { buf, loopStart: sec(res.loopStart), loopEnd: sec(res.loopEnd) }
    })
    return entry.song
  }

  /** Les premières secondes d'une musique pas encore prête ici ; null : la demander entière, elle est là ou sans début. */
  async head(id: number): Promise<AudioBuffer | null> {
    const lead = this.lead?.id === id ? this.lead.pcm : null
    if (this.sounds.get(id)?.bytes) return null
    this.lead = null
    const r = lead ?? ((await this.ask({ op: 'sound', id, head: true }).catch(() => null)) as PlatinePcm | string | null)
    if (!r || typeof r === 'string' || !r.left.length || this.sounds.get(id)?.bytes) return null
    return this.buffer(r.left, r.right, r.rate)
  }

  private trim(keep: number): void {
    let total = this.bytes()
    for (const [id, e] of this.sounds) {
      if (total <= PLATINE_BUDGET) break
      if (id === keep || !e.bytes) continue
      this.sounds.delete(id)
      total -= e.bytes
    }
  }

  /** Bruitages courts préparés à l'avance, un par un. */
  async warm(): Promise<void> {
    for (const [id, name] of Object.entries(GEN4_ALIAS)) if (name.startsWith('SEQ_SE_')) await this.song(Number(id)).catch(() => null)
  }

  async map(group: number, index: number, surf: boolean, bike: boolean): Promise<number | null> {
    const id = await this.ask({ op: 'map', group, index, surf, bike, special: this.special })
    return typeof id === 'number' && id >= 0 ? id : null
  }

  /** Musiques d'un combat ; `start` : il commence, le début de sa musique est gardé pour `head`. */
  async battle(trainer?: number, species?: number, start = false): Promise<BattleSongs | null> {
    const r = (await this.ask({ op: 'battle', trainer, species, ...(start && { start }) }).catch(() => null)) as BattleSongs | null
    if (r?.head) this.lead = { id: r.battle, pcm: r.head }
    return r
  }

  async encounter(trainer: number): Promise<number | null> {
    return (await this.ask({ op: 'encounter', trainer })) as number | null
  }

  /** Joue un cri avec son mode (0 normal, 5 K.O...) ; faux s'il n'est pas de cette ROM. */
  async cry(species: number, mode: number, out: (node: AudioNode) => void): Promise<boolean> {
    if (species < 1 || species > MAX_SPECIES) return false
    let buf = this.cries.get(species)
    if (!buf) {
      const raw = (await this.ask({ op: 'cry', num: species })) as { rate: number; pcm: Int16Array } | null
      if (!raw) return false
      // même niveau que les cris GBA : crête ramenée à 0,3, fondu aux deux bouts
      let peak = 1
      for (const v of raw.pcm) peak = Math.max(peak, Math.abs(v))
      const fade = Math.max(1, Math.min(200, raw.pcm.length >> 2))
      const n = raw.pcm.length
      const pcm = Int16Array.from(raw.pcm, (v, i) => Math.round((v * 0.3 * 32767 * Math.min(1, i / fade, (n - 1 - i) / fade)) / peak))
      buf = this.buffer(pcm, null, raw.rate)
      this.cries.set(species, buf)
      if (this.cries.size > 64) this.cries.delete(this.cries.keys().next().value!)
    }
    const m: Gen4CryMode = GEN4_CRY_MODES[GEN4_CRY_BY_MODE[mode] ?? 'normal']
    this.voice(buf, m.semitones, 1, m, out)
    if (m.echo) this.voice(buf, m.echo.semitones, (127 + m.echo.volume) / 127, { ...m, reverse: m.echo.reverse, speed: m.echo.speed }, out)
    return true
  }

  private voice(buf: AudioBuffer, semitones: number, volume: number, m: Gen4CryMode, out: (node: AudioNode) => void): void {
    const ctx = this.ctx()
    let data = buf
    if (m.reverse) {
      data = ctx.createBuffer(1, buf.length, buf.sampleRate)
      data.copyToChannel(Float32Array.from(buf.getChannelData(0)).reverse(), 0)
    }
    const src = ctx.createBufferSource()
    src.buffer = data
    src.playbackRate.value = Math.pow(2, semitones / 12) * (m.speed ?? 1)
    const g = ctx.createGain()
    const t = ctx.currentTime
    g.gain.setValueAtTime(volume, t)
    if (m.frames !== undefined) {
      // durée tenue du jeu : les 10 dernières images s'éteignent
      const end = m.frames / FPS
      g.gain.setValueAtTime(volume, t + Math.max(0, end - 10 / FPS))
      g.gain.linearRampToValueAtTime(0, t + end)
    }
    src.connect(g)
    out(g)
    src.start()
    if (m.frames !== undefined) src.stop(t + m.frames / FPS + 0.02)
  }
}
