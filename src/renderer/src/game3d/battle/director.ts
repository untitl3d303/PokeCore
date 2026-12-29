// La file d'événements : le journal du simulateur joué dans l'ordre, chaque événement avec son mouvement, son
// texte et sa barre de PV. Vitesse x1 / x2 et passage rapide. Rien d'affichage ici : tout passe par Presenter.
import type { Event7, Mon7 } from '@shared/battle7Types'
import { applyEvent, emptyView, spotKey, type FieldView } from './view'

type Of<T extends Event7['type']> = Extract<Event7, { type: T }>

export interface Playing {
  /** l'attaque touche : les PV peuvent baisser */
  impact: Promise<void>
  done: Promise<void>
}

export interface Presenter {
  message(text: string): void
  show(view: FieldView): void
  /** met la scène dans l'état de la vue, sans mouvement */
  sync(view: FieldView): void
  enter(key: string, mon: Mon7): Promise<void>
  leave(key: string): Promise<void>
  move(event: Of<'move'>): Playing
  hurt(key: string): Promise<void>
  faint(key: string): Promise<void>
  transform(key: string, mon: Mon7, kind: Of<'mega'>['kind'] | 'forme'): Promise<void>
  zpower(key: string): Promise<void>
  /** arrête tout mouvement en cours (les promesses rendues se terminent) */
  cancel(): void
}

/** durées à la vitesse 1, en millisecondes */
export const PACE = { base: 650, perChar: 18, hp: 650, short: 250 }

const readTime = (text: string): number => (text ? PACE.base + text.length * PACE.perChar : 0)

export class Director {
  view: FieldView = emptyView()
  speed = 1
  private queue: Event7[] = []
  private running: Promise<void> | null = null
  private skipping = false
  private wakers = new Set<() => void>()
  private dead = false

  constructor(private readonly presenter: Presenter) {}

  get busy(): boolean {
    return this.running !== null
  }

  /** ajoute des événements ; la promesse se termine quand la file est vide */
  play(events: Event7[]): Promise<void> {
    this.queue.push(...events)
    this.running ??= this.drain().finally(() => {
      this.running = null
    })
    return this.running
  }

  /** des événements arrivés pendant la fin d’un passage ne sont pas perdus */
  private async drain(): Promise<void> {
    do await this.run()
    while (this.queue.length && !this.dead)
  }

  /** passe tout ce qui reste à jouer */
  skip(): void {
    if (!this.running) return
    this.skipping = true
    this.presenter.cancel()
    this.wake()
  }

  dispose(): void {
    this.dead = true
    this.skip()
    this.queue = []
  }

  private wake(): void {
    for (const w of [...this.wakers]) w()
  }

  /** attend la durée donnée (à la vitesse choisie), ou la promesse ; le passage rapide coupe les deux */
  private wait(what: number | Promise<void>): Promise<void> {
    if (this.skipping) return Promise.resolve()
    return new Promise((resolve) => {
      let timer: ReturnType<typeof setTimeout> | null = null
      const end = (): void => {
        if (timer) clearTimeout(timer)
        this.wakers.delete(end)
        resolve()
      }
      this.wakers.add(end)
      if (typeof what === 'number') timer = setTimeout(end, what / this.speed)
      else void what.then(end, end)
    })
  }

  private commit(e: Event7): void {
    this.view = applyEvent(this.view, e)
    this.presenter.show(this.view)
  }

  private say(text: string): void {
    if (text) this.presenter.message(text)
  }

  /** retire de la file les coups d'attaque qui suivent sur d'autres places (un coup répété reste à part) */
  private together(first: Of<'hp'>): Of<'hp'>[] {
    const out: Of<'hp'>[] = []
    const seen = new Set([spotKey(first.who.side, first.who.pos)])
    while (first.cause.kind === 'move') {
      const next = this.queue[0]
      if (next?.type !== 'hp' || next.cause.kind !== 'move' || seen.has(spotKey(next.who.side, next.who.pos))) break
      seen.add(spotKey(next.who.side, next.who.pos))
      out.push(this.queue.shift() as Of<'hp'>)
    }
    return out
  }

  private async run(): Promise<void> {
    // l'attaque en cours d'animation : ses conséquences sont jouées depuis l'impact, sans attendre sa fin
    let attack: Promise<void> | null = null
    const settle = async (): Promise<void> => {
      if (attack) await this.wait(attack)
      attack = null
    }
    for (let e = this.queue.shift(); e && !this.dead; e = this.queue.shift()) {
      if (this.skipping) {
        this.say(e.text)
        this.view = applyEvent(this.view, e)
        continue
      }
      switch (e.type) {
        case 'move': {
          await settle()
          if (this.skipping) {
            this.queue.unshift(e)
            break
          }
          this.say(e.text)
          await this.wait(PACE.short)
          const playing = this.presenter.move(e)
          attack = playing.done
          await this.wait(playing.impact)
          break
        }
        case 'hp': {
          // une attaque de zone touche les deux places à la fois : leurs jauges descendent ensemble
          const hits = [e, ...this.together(e)]
          const text = [...new Set(hits.map((h) => h.text).filter(Boolean))].join(' ')
          for (const h of hits) {
            this.commit(h)
            if (h.to < h.from) void this.presenter.hurt(spotKey(h.who.side, h.who.pos))
          }
          this.say(text)
          await this.wait(Math.max(PACE.hp, readTime(text) * 0.8))
          break
        }
        case 'enter': {
          await settle()
          const key = spotKey(e.who.side, e.who.pos)
          this.say(e.text)
          this.commit(e)
          await this.wait(this.presenter.enter(key, e.mon))
          await this.wait(readTime(e.text) * 0.5)
          break
        }
        case 'leave': {
          await settle()
          this.say(e.text)
          await this.wait(this.presenter.leave(spotKey(e.who.side, e.who.pos)))
          this.commit(e)
          break
        }
        case 'faint': {
          await settle()
          this.say(e.text)
          this.commit(e)
          await this.wait(this.presenter.faint(spotKey(e.who.side, e.who.pos)))
          await this.wait(readTime(e.text) * 0.6)
          break
        }
        case 'mega':
        case 'forme': {
          await settle()
          this.say(e.text)
          await this.wait(this.presenter.transform(spotKey(e.who.side, e.who.pos), e.mon, e.type === 'mega' ? e.kind : 'forme'))
          this.commit(e)
          await this.wait(readTime(e.text))
          break
        }
        case 'zpower': {
          await settle()
          this.say(e.text)
          await this.wait(this.presenter.zpower(spotKey(e.who.side, e.who.pos)))
          break
        }
        case 'turn':
          await settle()
          this.commit(e)
          break
        case 'end':
          await settle()
          this.say(e.text)
          await this.wait(readTime(e.text))
          this.commit(e)
          break
        default:
          this.commit(e)
          this.say(e.text)
          await this.wait(readTime(e.text))
      }
    }
    if (this.dead) return
    await settle()
    if (this.skipping) {
      this.skipping = false
      this.presenter.show(this.view)
      this.presenter.sync(this.view)
    }
  }
}
