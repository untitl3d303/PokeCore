// Petites interpolations avancées par l'horloge de la scène 3D.
interface Tween {
  time: number
  length: number
  step: (t: number) => void
  done: () => void
}

export class Tweens {
  speed = 1
  private list: Tween[] = []

  /** `step` reçoit 0 à 1 ; la promesse se termine à 1 (ou à l'annulation, après le dernier pas) */
  run(seconds: number, step: (t: number) => void): Promise<void> {
    return new Promise((done) => this.list.push({ time: 0, length: Math.max(0.001, seconds), step, done }))
  }

  update(seconds: number): void {
    for (const tween of [...this.list]) {
      tween.time += seconds * this.speed
      const t = Math.min(1, tween.time / tween.length)
      tween.step(t)
      if (t >= 1) this.end(tween)
    }
  }

  private end(tween: Tween): void {
    const at = this.list.indexOf(tween)
    if (at < 0) return
    this.list.splice(at, 1)
    tween.done()
  }

  /** tout à sa position finale */
  finish(): void {
    for (const tween of [...this.list]) {
      tween.step(1)
      this.end(tween)
    }
  }
}

export const easeOut = (t: number): number => 1 - (1 - t) * (1 - t)
export const easeInOut = (t: number): number => t * t * (3 - 2 * t)
