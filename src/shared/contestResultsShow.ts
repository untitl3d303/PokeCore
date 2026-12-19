// Concours (Émeraude) : déroulé de l'écran des résultats, image par image, comme la console (tâches du jeu réécrites ; pur et testé).
// Le dessin est dans renderer/game/contestResultsDraw.ts ; ce module tient l'état (barres, étoiles, cœurs, fenêtre de texte, gagnant, confettis).
import type { ContestOutcome } from './contestShow'
import { CONTESTANT_COUNT } from './contestTypes'

export const BAR_SEGMENTS = 11
export const BAR_SEGMENT = 8
export const MAX_BAR = BAR_SEGMENTS * BAR_SEGMENT
export const BOX_X = 272 // la fenêtre de texte attend hors de l'écran (largeur écran + 32), centre du premier morceau
export const BOX_Y = 144
const SLIDE = 1088 // vitesse de glissement (en 256e de pixel par image, cumulée)
const WIN_MID = 80

export interface MonResult {
  relPre: number
  relR2: number
  barPre: number
  barR2: number
  lost: boolean
  stars: number
  hearts: number
}

const trunc = Math.trunc
const ceilDiv = (a: number, b: number): number => Math.ceil(a / b)

// Étoiles de la 1re manche (1 pour 63 points, 10 au plus) et cœurs de la 2e manche (1 pour 80, 10 au plus)
export const starsOf = (pts: number): number => Math.min(10, pts === 0 ? 0 : Math.max(1, ceilDiv(pts, 63)))
export const heartsOf = (pts: number): number => Math.min(10, pts === 0 ? 0 : Math.max(1, ceilDiv(Math.abs(pts), 80)))

export function computeResults(o: ContestOutcome): MonResult[] {
  let top = Math.max(...o.total.slice(0, CONTESTANT_COUNT))
  if (top < 0) top = Math.min(...o.total.slice(0, CONTESTANT_COUNT))
  const div = Math.max(1, Math.abs(top))
  const rel = (v: number): number => {
    let p = trunc((v * 1000) / div)
    if (p % 10 > 4) p += 10
    return trunc(p / 10)
  }
  const bar = (relative: number): number => {
    let b = trunc((relative * 0x5800) / 100)
    if ((b & 0xff) > 0x7f) b += 0x100
    return b >> 8
  }
  return Array.from({ length: CONTESTANT_COUNT }, (_, i) => {
    const relPre = rel(o.round1[i])
    const relR2 = rel(Math.abs(o.round2[i]))
    const r: MonResult = { relPre, relR2, barPre: bar(relPre), barR2: bar(relR2), lost: o.round2[i] < 0, stars: starsOf(o.round1[i]), hearts: heartsOf(o.round2[i]) }
    if (o.placing[i] !== 0) {
      const sum = r.barPre + (r.lost ? -r.barR2 : r.barR2)
      if (sum === MAX_BAR) {
        if (r.barR2 > 0 && !r.lost) r.barR2--
        else if (r.barPre > 0) r.barPre--
      }
    }
    return r
  })
}

export interface Confetti {
  x: number
  y: number
  x2: number
  tile: number
  a: number
  amp: number
  speed: number
  s3: number
  s4: number
}

export type BoxState = 'off' | 'in' | 'arrived' | 'out'

export interface ResultsView {
  frame: number
  fade: number // 0 = image nette, 16 = noir
  bgX: number
  bgY: number
  flash: number // 0 à 16 : éclat des étoiles et des cœurs
  stars: number[][] // par concurrent : 10 cases (0 vide, 1 en attente, 2 pleine)
  hearts: number[][] // par concurrent : 10 cases (0 vide, 1 en attente, 2 pleine)
  lost: boolean[] // la 2e manche a fait perdre des points (cœurs de l'autre couleur)
  bars: number[] // longueur de chaque barre (0 à 88)
  standing: (number | null)[] // place affichée à gauche de chaque concurrent
  highlight: number // concurrent entouré (-1 aucun) et son éclat
  highlightGlow: number
  iconFrame: number[] // image d'icône (0 ou 1)
  box: { state: BoxState; text: string; x: number; width: number }
  win0: [number, number] // fenêtre du bandeau (haut, bas)
  winnerX: number // centre du gagnant (hors écran = invisible)
  winnerOn: boolean
  confetti: Confetti[]
  over: boolean
}

export interface ResultsHooks {
  se: (kind: 'place' | 'boo' | 'pin') => void
  cry: () => void
}

type Texts = { announce: string; preliminary: string; round2: string; winner: string }

// L'état de départ : les étoiles et les cœurs sont déjà posés en attente, comme le jeu les écrit au chargement
export function newResultsView(res: MonResult[], player: number): ResultsView {
  return {
    frame: 0, fade: 16, bgX: 0, bgY: 0, flash: 0,
    stars: res.map((r) => Array.from({ length: 10 }, (_, j) => (j < r.stars ? 1 : 0))),
    lost: res.map((r) => r.lost),
    hearts: res.map((r) => Array.from({ length: 10 }, (_, j) => (j < r.hearts ? 1 : 0))),
    bars: [0, 0, 0, 0], standing: [null, null, null, null], highlight: -1, highlightGlow: 0,
    iconFrame: res.map((_, i) => (i === player ? 1 : 0)),
    box: { state: 'off', text: '', x: BOX_X, width: 0 }, win0: [WIN_MID, WIN_MID], winnerX: BOX_X, winnerOn: false, confetti: [], over: false
  }
}

export class ResultsShow {
  v: ResultsView
  private gen: Generator<void>
  private pressed = false
  private rnd: () => number
  private boxTimer = -1
  private boxDist = 0
  private boxTarget = 0
  private boxText = ''
  private flashDelay = 0
  private flashDown = false
  private flashing = false
  private bars: { who: number; target: number; down: boolean }[] = []
  private winnerSlide = 0 // 0 attend, 1 arrive, 2 arrivé, 3 sort, 4 sorti
  private makeConfetti = false
  private bounce: { who: number; timer: number; frame: number } | null = null
  private glow: { delay: number; coeff: number; down: boolean } | null = null

  constructor(
    private o: ContestOutcome,
    private res: MonResult[],
    private texts: Texts,
    private names: { nickname: string; trainer: string }[],
    private hooks: ResultsHooks,
    private widthOf: (text: string) => number, // largeur du texte en pixels (police du jeu ; 8 de plus et arrondi à la case)
    rnd: () => number = Math.random
  ) {
    this.v = newResultsView(res, o.player)
    this.rnd = rnd
    this.gen = this.script()
  }

  press(): void {
    this.pressed = true
  }

  step(): void {
    const v = this.v
    v.frame++
    v.bgX = (v.bgX + 2) % 255
    v.bgY = (v.bgY + 1) % 255
    this.tasks()
    if (!v.over) this.gen.next()
    this.pressed = false
  }

  private winner(): number {
    return Math.max(0, this.o.placing.indexOf(0))
  }

  // Tâches qui tournent en parallèle du déroulé : éclat, barres, fenêtre de texte, gagnant, confettis, icône qui rebondit, bord du gagnant
  private tasks(): void {
    const v = this.v
    if (this.flashing && ++this.flashDelay === 2) {
      this.flashDelay = 0
      v.flash += this.flashDown ? -1 : 1
      if (v.flash === 16) this.flashDown = true
      else if (v.flash === 0) this.flashDown = false
    }
    for (const b of [...this.bars]) {
      const cur = v.bars[b.who]
      const limit = b.down ? cur <= 0 : cur >= MAX_BAR
      if (cur !== b.target) v.bars[b.who] = limit ? b.target : cur + (b.down ? -1 : 1)
      else this.bars.splice(this.bars.indexOf(b), 1)
    }
    const bx = v.box
    if (bx.state === 'in') {
      bx.x -= (this.boxDist + SLIDE) >> 8
      this.boxDist = (this.boxDist + SLIDE) & 255
      if (bx.x <= this.boxTarget) {
        bx.x = this.boxTarget
        bx.state = 'arrived'
      }
    } else if (bx.state === 'arrived') {
      if (this.boxTimer >= 0 && --this.boxTimer < 0) this.slideOut()
    } else if (bx.state === 'out') {
      bx.x -= (this.boxDist + SLIDE) >> 8
      this.boxDist = (this.boxDist + SLIDE) & 255
      if (bx.x < -224) {
        bx.x = BOX_X
        bx.state = 'off'
      }
    }
    if (this.winnerSlide === 1 && v.winnerOn) {
      // 10 images d'attente (le cri part à la dixième), puis le gagnant glisse jusqu'au centre
      const waited = v.frame - this.cryAt
      if (waited === 10) this.hooks.cry()
      if (waited >= 10) {
        v.winnerX = Math.max(120, v.winnerX - 6)
        if (v.winnerX === 120) this.winnerSlide = 2
      }
    } else if (this.winnerSlide === 3) {
      v.winnerX -= 6
      if (v.winnerX < -32) {
        v.winnerOn = false
        this.winnerSlide = 4
      }
    }
    if (this.makeConfetti) {
      if (v.frame % 5 === 0 && v.confetti.length < 40) {
        const r = (n: number): number => Math.floor(this.rnd() * n)
        v.confetti.push({ x: r(240) - 20, y: 44, x2: 0, tile: r(17), a: r(512), amp: r(24) + 16, speed: r(256) + 48, s3: 0, s4: 0 })
      }
    }
    for (const c of [...v.confetti]) {
      c.s3 += c.a
      c.x2 = Math.round((Math.sin(((c.s3 >> 8) & 255) * (Math.PI / 128)) * c.amp))
      c.x += (c.s4 + c.speed) >> 8
      c.s4 = (c.s4 + c.speed) & 255
      c.y++
      if (c.x > 248 || c.y > 116 || !this.makeConfetti) v.confetti.splice(v.confetti.indexOf(c), 1)
    }
    if (this.bounce && ++this.bounce.timer > 14) {
      this.bounce.timer = 0
      v.iconFrame[this.bounce.who] = this.bounce.frame
      this.bounce.frame ^= 1
    }
    if (this.glow && ++this.glow.delay === 1) {
      this.glow.delay = 0
      v.highlightGlow = this.glow.coeff
      this.glow.coeff += this.glow.down ? -1 : 1
      if (this.glow.coeff === 16) this.glow.down = true
      else if (this.glow.coeff === 0) this.glow.down = false
    }
  }
  private cryAt = 0

  private boxIs(state: BoxState): boolean {
    return this.v.box.state === state
  }
  private slideIn(text: string, timer: number): void {
    const w = Math.min(30, Math.floor((this.widthOf(text) + 9) / 8))
    this.v.box = { state: 'in', text, x: BOX_X, width: w }
    this.boxTarget = Math.floor((240 - (w + 2) * 8) / 2) + 32
    this.boxTimer = timer
    this.boxDist = 0
  }
  private slideOut(): void {
    this.v.box.state = 'out'
    this.boxDist = 0
  }

  // Une manche : étoiles ou cœurs posés un à un, la barre rejoint chaque étape ; le jeu attend la fin du clignotement avant chaque lot
  private *round(round2: boolean): Generator<void> {
    const v = this.v
    for (let n = 0; ; n++) {
      while (v.flash !== 0) yield
      let started = 0
      let inc = 0
      let dec = 0
      for (let i = 0; i < CONTESTANT_COUNT; i++) {
        const r = this.res[i]
        const count = round2 ? r.hearts : r.stars
        if (n >= count) continue
        const j = count - n - 1 // la case la plus à droite des cases en attente d'abord
        if (round2) v.hearts[i][j] = 2
        else v.stars[i][j] = 2
        let t = Math.floor(((round2 ? r.barR2 : r.barPre) * 65536) / count) * (n + 1)
        if ((t & 0xffff) > 0x7fff) t += 0x10000
        t >>= 16
        const target = round2 ? (r.lost ? -t + r.barPre : t + r.barPre) : t
        this.bars.push({ who: i, target, down: round2 && r.lost })
        started++
        if (round2 && r.lost) dec++
        else inc++
      }
      if (dec) this.hooks.se('boo')
      if (inc) this.hooks.se('pin')
      if (started === 0) return
      do yield
      while (this.bars.length > 0)
    }
  }

  private *wait(n: number): Generator<void> {
    for (let i = 0; i < n; i++) yield
  }

  private *script(): Generator<void> {
    const v = this.v
    const t = this.texts
    for (let i = 15; i >= 0; i--) {
      v.fade = i
      yield
    }
    // annonce, puis résultats de la 1re manche
    this.flashing = true
    this.slideIn(t.announce, 120)
    while (!this.boxIs('off')) yield
    yield* this.wait(21)
    this.slideIn(t.preliminary, -1)
    while (!this.boxIs('arrived')) yield
    yield* this.round(false)
    this.slideOut()
    while (!this.boxIs('off')) yield
    yield* this.wait(21)
    this.slideIn(t.round2, -1)
    while (!this.boxIs('arrived')) yield
    yield* this.round(true)
    this.slideOut()
    while (!this.boxIs('off')) yield
    // places
    yield* this.wait(31)
    let printed = 0
    for (let i = 0; i < CONTESTANT_COUNT; i++) {
      const place = this.o.placing[i]
      this.standingTimers.push({ who: i, left: (3 - place) * 40 + 1, place })
    }
    while (printed < CONTESTANT_COUNT) {
      for (const s of [...this.standingTimers]) {
        if (--s.left <= 0) {
          v.standing[s.who] = s.place
          this.hooks.se('place')
          this.standingTimers.splice(this.standingTimers.indexOf(s), 1)
          printed++
        }
      }
      if (printed < CONTESTANT_COUNT) yield
    }
    yield* this.wait(31)
    const w = this.winner()
    v.highlight = w
    this.glow = { delay: 0, coeff: 1, down: false }
    this.bounce = { who: w, timer: 0, frame: 0 }
    yield* this.wait(21)
    const line = t.winner.replace('{STR1}', this.names[w].trainer).replace('{STR2}', this.names[w].nickname)
    this.slideIn(line, -1)
    // bandeau du gagnant
    v.win0 = [WIN_MID, WIN_MID]
    v.winnerOn = true
    v.winnerX = BOX_X
    this.winnerSlide = 1
    this.cryAt = v.frame
    this.makeConfetti = true
    for (let c = 2; ; c += 2) {
      const n = Math.min(32, c)
      v.win0 = [WIN_MID - n, WIN_MID + n]
      yield
      if (n === 32) break
    }
    while (this.winnerSlide !== 2) yield
    yield* this.wait(121)
    this.winnerSlide = 3
    while (this.winnerSlide !== 4) yield
    for (let top = v.win0[0]; top < WIN_MID; ) {
      top = Math.min(WIN_MID, top + 2)
      v.win0 = [top, 160 - top]
      yield
    }
    v.win0 = [WIN_MID, WIN_MID]
    this.makeConfetti = false
    // attend A, puis fondu au noir
    while (!this.pressed) yield
    for (let i = 1; i <= 16; i++) {
      v.fade = i
      yield
    }
    v.over = true
  }
  private standingTimers: { who: number; left: number; place: number }[] = []
}
