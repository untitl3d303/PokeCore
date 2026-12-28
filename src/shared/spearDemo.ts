// Colonnes Lances (Platine) : la cinématique entre l'appel d'Hélio et l'arrivée dans la salle déformée. Déroulement seul,
// image par image (30 par seconde) ; les modèles et leurs animations sont ceux de l'archive de la ROM (main/nds/gen4/gen4SpearDemo).
// Supposé (lu dans la décompilation) : numéros de fichiers, places, durées et vitesses.

import { actor, DIALGA, GIRATINA, HIGH, LOW, NORTH, PALKIA, PAN, SE, SONG, SOUTH, STEP, type SpearActor, type SpearEvent, type Steps } from './spearDemoTypes'

export * from './spearDemoTypes'

export class SpearDemo {
  actors: SpearActor[] = []
  camera = { ...HIGH, target: [0, 0, 34] as [number, number, number] }
  level = -16 // éclairage : -16 noir, +16 blanc
  blur = false // chaque image garde trois quarts de la précédente
  talking = false // remis à faux par l'écran quand la phrase est lue
  private events: SpearEvent[] = []
  private main: Steps
  private side: Steps[] = []
  private shake = 0 // amplitude ; 0 : la secousse s'arrête
  private shakeTime = 2

  /** `lengths` : durée de chaque fichier d'animation. */
  constructor(private lengths: Record<number, number>, private girl: boolean) {
    this.main = this.play()
  }

  /** Une image ; faux quand la scène est finie. */
  tick(): boolean {
    const over = !!this.main.next().done
    this.side = this.side.filter((s) => !s.next().done)
    for (const a of this.actors) this.advance(a)
    return !over
  }

  take(): SpearEvent[] {
    return this.events.splice(0)
  }

  private advance(a: SpearActor): void {
    const step = (i: number, loop: boolean): boolean => {
      const n = this.lengths[a.anims[i]] ?? 1
      const next = a.frames[i] + a.speed
      a.frames[i] = next < n ? next : loop ? next - n : n
      return next >= n
    }
    if (a.playing) {
      let end = false
      if (a.all) a.anims.forEach((_, i) => { end = step(i, false) || end })
      else if (a.anims.length) end = step(0, a.loop)
      if (end && !a.loop) a.playing = false
    }
    if (a.second && !a.all && a.anims.length > 1) step(1, a.second === 'loop')
  }

  private se(id: number, pan = 0): void {
    this.events.push({ kind: 'se', id, pan })
  }
  private cry(id: number, pan = 0): void {
    this.events.push({ kind: 'cry', id, pan })
  }
  private say(line: number): void {
    this.talking = true
    this.events.push({ kind: 'say', line })
  }
  private *read(line: number): Steps {
    this.say(line)
    while (this.talking) yield
  }
  private *wait(n: number): Steps {
    for (let i = 0; i < n; i++) yield
  }
  private *light(to: number, step: number, every = 1): Steps {
    while (this.level !== to) {
      yield* this.wait(every)
      const d = to - this.level
      this.level += Math.sign(d) * Math.min(Math.abs(d), step)
    }
  }
  private *fade(to: number, frames: number): Steps {
    const from = this.level
    for (let i = 1; i <= frames; i++) {
      this.level = from + ((to - from) * i) / frames
      yield
    }
  }
  /** La caméra glisse : la dernière image ne pose que l'angle, comme la console. */
  private *pan(frames: number, dz: number, turn = 0): Steps {
    const angle = this.camera.angle + turn
    for (let i = 1; i < frames; i++) {
      this.camera.target[2] += dz / frames
      this.camera.angle += turn / frames
      yield
    }
    this.camera.angle = angle
    yield
  }
  private *shaking(): Steps {
    for (let way = -1; this.shake; way = -way) {
      const [n, total] = [this.shakeTime, this.shake]
      this.camera.target[0] += (way * total * (n - 1)) / n
      yield* this.wait(n)
    }
    this.camera.target[0] = 0
  }
  /** Marche sur place ou à reculons : `images` à la suite, quatre par tour. */
  private *walk(a: SpearActor, first: number, images: number[], rounds: number, dz: number): Steps {
    for (let t = 0; t < rounds * images.length * STEP; t++) {
      a.frames[0] = (first + images[Math.floor(t / STEP) % images.length]) * STEP
      if (t >= STEP) a.pos[2] += dz
      yield
    }
  }

  private people(): { player: SpearActor; cyrus: SpearActor } {
    return { player: actor(this.girl ? 63 : 61, [this.girl ? 64 : 62], [1, 0, 140]), cyrus: actor(13, [14], [1, 0, 60]) }
  }
  private beast(i: 0 | 1, visible: boolean): SpearActor {
    return actor(i ? 68 : 66, [i ? 69 : 67], [i ? 50 : -50, 0, -50], { playing: true, loop: true, speed: 0.5, visible })
  }
  /** Ombre au pied d'un personnage : elle le suit. */
  private under(a: SpearActor, dx: number, grows = false): SpearActor {
    const s = actor(65, [], [0, 0, 0], { scale: [1.2, 1, 1.2], visible: a.visible })
    const follow = function* (): Steps {
      for (;;) {
        s.pos = [a.pos[0] - dx, a.pos[1], a.pos[2] - 2]
        s.visible = a.visible
        if (grows) s.scale = [a.scale[0], 1, 1]
        yield
      }
    }
    this.side.push(follow())
    return s
  }

  private *play(): Steps {
    yield* this.arrival()
    this.side = []
    yield* this.guardians()
    yield* this.giratina()
  }

  // Les deux sphères tombent, Dialga et Palkia en sortent, le portail s'ouvre.
  private *arrival(): Steps {
    const { player, cyrus } = this.people()
    const beasts = [this.beast(0, false), this.beast(1, false)]
    const orbs = [-48, 48].map((x) => actor(79, [77, 78, 80, 81], [x, -10, -70]))
    this.actors = [actor(46, []), actor(24, [22, 23]), ...beasts, ...orbs, player, cyrus, ...beasts.map((b) => this.under(b, 0, true)), this.under(player, 1), this.under(cyrus, 1)]
    yield* this.fade(0, 12)
    yield* this.pan(60, -46)
    yield* this.read(14)
    yield* this.read(16)
    this.blur = true
    const drop = (o: SpearActor): void => void Object.assign(o, { playing: true, all: true })
    const appear = function* (this: SpearDemo, i: 0 | 1): Steps {
      const b = beasts[i]
      b.visible = true
      for (const x of [0, 0.6, 1, 1.2, 1.1, 1]) {
        b.scale[0] = x
        yield
      }
      this.cry(i ? PALKIA : DIALGA, i ? PAN : -PAN)
    }
    const sounds: [number, number, number][] = [
      [80, SE.fall, -PAN], [135, SE.fall, PAN], [165, SE.near, -PAN], [220, SE.near, PAN], [284, SE.rumble, 0], [310, SE.crack, 0],
      [338, SE.rumble, 0], [375, SE.crack, 0], [406, SE.rumble, 0], [432, SE.crack, 0], [470, SE.land, -PAN], [520, SE.land, PAN]
    ]
    drop(orbs[0])
    for (let t = 1; orbs[0].playing; t++) {
      if (t === 60) {
        this.shake = 2
        this.side.push(this.shaking())
        drop(orbs[1])
      }
      if (t === 120) this.shake = 4
      if (t === 210) this.shake = 6
      for (const [at, id, pan] of sounds) if (at === t) this.se(id, pan)
      yield
    }
    this.shake = 2
    this.side.push(appear.call(this, 0))
    this.se(SE.open, -PAN)
    while (orbs[1].playing) yield
    this.shakeTime = 4
    this.side.push(appear.call(this, 1))
    this.se(SE.open, PAN)
    yield* this.wait(30)
    this.shake = 0
    for (const peak of [8, 12]) {
      yield* this.light(peak, 1)
      yield* this.light(0, 2)
    }
    yield* this.light(16, 2)
    const holes = [-48, 48].map((x) => actor(84, [82, 83], [x, -5, -70], { scale: [0.1, 1, 0.1] }))
    this.actors = [...this.actors.filter((a) => !orbs.includes(a)), ...holes]
    yield* this.light(0, 1)
    for (const h of holes) Object.assign(h, { playing: true, loop: true, second: 'once' })
    const size = function* (to: number, d: number): Steps {
      for (let s = holes[0].scale[0]; d > 0 ? s < to : s > to; yield) {
        s += d
        for (const h of holes) h.scale = [s, 1, s]
      }
    }
    yield* size(0.8, 0.02)
    yield* this.read(18)
    yield* this.read(19)
    yield* size(0.1, -0.02)
    yield* this.fade(-16, 6)
    this.blur = false
  }

  // Créhelf, Créfollet et Créfadet, l'un après l'autre.
  private *guardians(): Steps {
    const { target } = this.camera
    this.camera = { ...LOW, target: [target[0], target[1] + 25, target[2]] }
    const trio: [mesh: number, anims: number[], species: number, total: number, cry: number, glow: number][] = [
      [59, [57, 58], 480, 210, 145, 100], [45, [43, 44], 481, 120, 119, 19], [17, [15, 16], 482, 120, 100, 18]
    ]
    const actors = trio.map(([mesh, anims], i) => actor(mesh, anims, [0, 0, 0], { visible: i === 0 }))
    this.actors = [...actors, actor(60, [])]
    this.events.push({ kind: 'fadeMusic', frames: 10 })
    yield* this.fade(0, 6)
    this.events.push({ kind: 'music', id: SONG.lake })
    for (const [i, [, , species, total, cry, glow]] of trio.entries()) {
      if (i) yield* this.light(0, 1)
      Object.assign(actors[i], { visible: true, playing: true, second: 'once' })
      for (let t = 0; t < total; t++) {
        if (t === glow) this.se(SE.glow)
        if (t === cry) this.cry(species)
        yield
      }
      yield* this.light(16, 1)
      actors[i].visible = false
    }
    // la console montre alors quatre secondes l'écran du haut (les trois lueurs) : un seul écran ici, on enchaîne
  }

  // Une ombre monte du sol et emporte Hélio.
  private *giratina(): Steps {
    const { target } = this.camera
    this.camera = { ...HIGH, target: [target[0], 0, target[2]] }
    const { player, cyrus } = this.people()
    const beasts = [this.beast(0, true), this.beast(1, true)]
    const form = (mesh: number, pos?: [number, number, number]): SpearActor => actor(mesh, [mesh - 1, mesh + 1], pos, { visible: false, second: 'loop' })
    const [rising, floating, spreading, waiting, striking] = [form(26, [0, -90, 0]), form(29), form(32), form(35), form(38)]
    const [shock, drops, ripple] = [actor(24, [22, 23]), actor(53, [51, 52]), actor(55, [54, 56])]
    const pool = actor(41, [40], undefined, { visible: false })
    const eyes = actor(42, [], undefined, { visible: false })
    this.actors = [
      actor(46, []), shock, drops, ripple, ...beasts, rising, floating, spreading, waiting, striking, pool, eyes, player, cyrus,
      ...beasts.map((b) => this.under(b, 0)), this.under(player, 1), this.under(cyrus, 1)
    ]
    const still = [0, 0, 0, 0]
    yield* this.fade(0, 6)
    yield* this.pan(60, 0, 20)
    yield* this.read(20)
    yield* this.pan(60, 70)
    yield* this.wait(10)
    this.side.push(this.walk(cyrus, SOUTH, still, 4, 0))
    yield* this.read(21)
    this.events.push({ kind: 'fadeMusic', frames: 10 })
    yield* this.read(22)
    yield* this.wait(30)
    yield* this.light(-6, 1, 2)
    yield* this.read(23)
    const turn = function* (this: SpearDemo): Steps {
      yield* this.walk(cyrus, SOUTH, still, 4, 0)
      yield* this.walk(cyrus, NORTH, still, 4, 0)
    }
    this.side.push(turn.call(this))
    yield* this.pan(90, -80)
    pool.playing = pool.visible = true
    this.events.push({ kind: 'music', id: SONG.rise })
    for (let t = 1; pool.playing; t++) {
      if ([15, 45, 75, 95, 115, 130, 145].includes(t)) this.se(SE.shadow)
      if (t === 60) this.side.push(this.walk(cyrus, NORTH, [1, 2, 3, 2], 2, 0.25))
      yield
    }
    pool.visible = false
    eyes.visible = rising.visible = rising.playing = true
    for (; rising.pos[1] < -50; rising.pos[1] += 0.5) yield
    while (rising.playing) yield
    rising.visible = false
    floating.pos[1] = rising.pos[1]
    Object.assign(floating, { visible: true, playing: true, loop: true })
    Object.assign(shock, { playing: true, second: 'once' })
    Object.assign(ripple, { playing: true, second: 'loop' })
    for (let t = 1; floating.pos[1] < 0; t++) {
      if (t === 1) this.se(SE.roar)
      if (t === 20) this.side.push(this.walk(cyrus, NORTH, still, 2, 0.25))
      if (t === 40) this.cry(DIALGA, -PAN)
      if (t === 65) this.cry(PALKIA, PAN)
      beasts[0].pos[2] -= t < 40 ? 0.25 : 0.5
      beasts[1].pos[2] -= t < 65 ? 0.25 : 0.5
      floating.pos[1] = Math.min(0, floating.pos[1] + 0.5)
      yield
    }
    yield* this.read(24)
    Object.assign(drops, { playing: true, second: 'once' })
    floating.visible = false
    spreading.visible = spreading.playing = true
    this.cry(GIRATINA)
    while (spreading.playing) yield
    drops.visible = spreading.visible = false
    Object.assign(waiting, { visible: true, playing: true, loop: true })
    yield* this.read(25)
    waiting.visible = false
    striking.visible = striking.playing = true
    this.events.push({ kind: 'music', id: SONG.strike })
    for (let t = 1; striking.playing; t++) {
      if (t === 170) this.say(26)
      if (t === 238) this.cry(GIRATINA)
      yield
    }
    this.level = -16
    this.events.push({ kind: 'fadeMusic', frames: 0 })
    while (this.talking) yield
    yield* this.wait(60)
  }
}
