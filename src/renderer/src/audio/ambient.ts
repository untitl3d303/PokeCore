// Bruit de fond en boucle (pluie de Johto) : part un peu après la météo, s'arrête avec elle et se tait pendant
// les combats et les écrans plein cadre. Ne touche pas au son lui-même : `start` rend de quoi l'arrêter.
export type AmbientStart = (id: number) => Promise<(() => void) | null>

export class Ambient {
  private id = 0
  private wait = 0
  private playing = false
  private stopFn: (() => void) | null = null
  private token = 0
  private muted = false

  constructor(private readonly start: AmbientStart, private readonly delay = 30) {}

  /** À chaque image du terrain : numéro du bruit voulu (0 : aucun). */
  frame(id: number): void {
    if (id !== this.id) {
      this.halt()
      this.id = id
    }
    if (!this.id || this.muted || this.playing) return
    if (this.wait > 0) {
      this.wait--
      return
    }
    this.playing = true
    const token = ++this.token
    void this.start(id)
      .catch(() => null)
      .then((stop) => {
        if (token !== this.token) stop?.()
        else if (stop) this.stopFn = stop
        else (this.playing = false), (this.wait = this.delay) // son pas encore prêt : nouvel essai
      })
  }

  mute(on: boolean): void {
    this.muted = on
    if (on) this.halt()
  }

  stop(): void {
    this.halt()
    this.id = 0
  }

  private halt(): void {
    this.token++
    this.stopFn?.()
    this.stopFn = null
    this.playing = false
    this.wait = this.delay
  }
}
