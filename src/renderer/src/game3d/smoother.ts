// File d'attente vers le fil de lissage (ou calcul différé sur place quand il n'y a pas de fil).
import { smooth, type SmoothPart, type SmoothResult } from './subdivide'

export class Smoother {
  private worker: Worker | null = null
  private next = 0
  private waiting = new Map<number, (r: SmoothResult | null) => void>()

  constructor(create: (() => Worker) | null) {
    if (!create) return
    this.worker = create()
    this.worker.onmessage = (e: MessageEvent<{ id: number; result?: SmoothResult; error?: string }>) => {
      const done = this.waiting.get(e.data.id)
      this.waiting.delete(e.data.id)
      if (e.data.error) console.warn('lissage impossible : ' + e.data.error)
      done?.(e.data.result ?? null)
    }
    this.worker.onerror = (e) => {
      console.warn('fil de lissage arrêté : ' + e.message)
      for (const done of this.waiting.values()) done(null)
      this.waiting.clear()
    }
  }

  run(parts: SmoothPart[]): Promise<SmoothResult | null> {
    if (!this.worker) return new Promise((done) => setTimeout(() => done(smooth(parts)), 0))
    return new Promise((done) => {
      const id = ++this.next
      this.waiting.set(id, done)
      this.worker!.postMessage({ id, parts })
    })
  }

  dispose(): void {
    this.worker?.terminate()
    this.worker = null
    this.waiting.clear()
  }
}
