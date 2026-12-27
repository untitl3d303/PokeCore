// Temps de la pêche, en images à 60 Hz : attentes, et touche A guettée pendant une attente (Émeraude).
export class FishClock {
  frames = 0
  private waits: { at: number; done: () => void }[] = []
  private press?: () => void

  /** Vrai pendant une attente où A compte (points, « Ça mord! »). */
  get listening(): boolean {
    return !!this.press
  }

  wait(n: number): Promise<void> {
    return new Promise((done) => void this.waits.push({ at: this.frames + n, done }))
  }

  /** Attend n images ; vrai si A est pressée avant. */
  waitOrA(n: number): Promise<boolean> {
    return new Promise((done) => {
      const end = (hit: boolean): void => {
        this.waits = this.waits.filter((w) => w !== entry)
        if (this.press === pressed) this.press = undefined
        done(hit)
      }
      const entry = { at: this.frames + n, done: () => end(false) }
      const pressed = (): void => end(true)
      this.waits.push(entry)
      this.press = pressed
    })
  }

  /** Une image du jeu. L'appui passe avant les attentes échues : sinon celui qui tombe au même tour serait perdu. */
  tick(frames: number, a: boolean): void {
    this.frames += frames
    if (a) this.press?.()
    const due = this.waits.filter((w) => w.at <= this.frames)
    this.waits = this.waits.filter((w) => w.at > this.frames)
    due.forEach((w) => w.done())
  }
}
