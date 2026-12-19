// Mixeur à baies (Émeraude), contre 1 à 3 adversaires de la salle : logique image par image (60 par seconde), sans affichage.
// Comportement du jeu ; le hasard est injecté (`rnd` : entier de 0 à 65535). Les images, textes et sons viennent de la ROM.
import { gestureOpponent1, gestureOpponent2, gestureOpponent3, opponentBerries, type Gesture, type Score } from './blenderAi'
import { addSparks, stepFx, throwBerry, type Fx, ARROW_POS, ARROW_QUADRANT } from './blenderFx'
import { mixBlock, type BlendBerry, type Pokeblock } from './pokeblock'

export type { Score }
export const MAX_PROGRESS = 1000
export const MIN_SPEED = 0x80
export const ARROW_FALL = 0x5800 // tour que fait la flèche pendant la chute
const HIT_START = [32, 224, 96, 160] // début de la zone de chaque flèche (en 256es de tour, décalé de 24)
const START_ARROW = [0, 0xc000, 0x4000, 0x8000] // positions de départ possibles de la flèche
const ARROW_START_ID = [1, 1, 0] // pour 2, 3 et 4 joueurs : rang dans START_ARROW
export const SLOT_OF = [[255, 0, 1, 255], [255, 0, 1, 2], [0, 1, 2, 3]] as const // joueur de chaque côté, selon 2, 3 ou 4 joueurs
const SPEED_DIV = [1, 1, 2, 3, 4] // la vitesse monte d'autant moins qu'ils sont nombreux

export type BlenderPhase = 'fadeIn' | 'throw' | 'fall' | 'land' | 'countdown' | 'play' | 'ending' | 'ranking' | 'results' | 'made' | 'again' | 'cant' | 'done'
export interface BlenderPlayer {
  name: string
  item: number // numéro d'objet de la baie
  berry: BlendBerry
}
export interface BlenderGame {
  phase: BlenderPhase
  t: number // images écoulées dans la phase
  players: BlenderPlayer[]
  opponents: number
  master: boolean
  slotOf: number[] // joueur -> côté de sa flèche (255 : aucun)
  playerAt: number[] // côté -> joueur (255 : aucun)
  arrowPos: number
  speed: number
  maxRpm: number // centièmes de tours par minute (16 bits)
  rpm: number // vitesse du moment
  progress: number
  maxProgress: number
  scale: number // taille du centre (256 = normal)
  bgX: number
  bgY: number
  frames: number // durée du mélange
  slowdown: number
  scores: number[][] // par joueur : parfaits, bien, ratés
  cmd: (Score | null)[] // gestes reçus pour l'image suivante
  sent: Score | null
  didInput: boolean[]
  missTasks: { player: number; t: number }[]
  lit: boolean[] // flèche allumée par côté
  flash: number[] // image de l'éclair de chaque flèche (-1 : aucun)
  throwIdx: number
  fx: Fx[]
  places: number[]
  block: Pokeblock | null
  again: boolean
  message: 'noBerries' | 'caseFull' | null
  events: string[]
  remote: boolean // adversaires = des amis en ligne : leurs gestes arrivent dans inbox, les miens partent par outbox
  inbox: { player: number; s: Score }[]
  outbox: Score[]
}

export function newBlender(player: BlenderPlayer, opponentNames: string[], rivals: BlendBerry[], rivalItems: number[], master: boolean): BlenderGame {
  const opponents = opponentNames.length
  const n = opponents + 1
  const slotOf = [255, 255, 255, 255]
  const playerAt = [...SLOT_OF[n - 2]]
  playerAt.forEach((p, slot) => {
    if (p !== 255) slotOf[p] = slot
  })
  return {
    phase: 'fadeIn', t: 0, opponents, master, slotOf, playerAt,
    players: [player, ...opponentNames.map((name, i) => ({ name, item: rivalItems[i], berry: rivals[i] }))],
    arrowPos: 0, speed: 0, maxRpm: 0, rpm: 0, progress: 0, maxProgress: 0, scale: 80, bgX: 0, bgY: 0, frames: 0, slowdown: 0,
    scores: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], cmd: [null, null, null, null], sent: null, didInput: [false, false, false, false], missTasks: [],
    lit: [false, false, false, false], flash: [-1, -1, -1, -1], throwIdx: 0, fx: [], places: [], block: null, again: false, message: null, events: [], remote: false, inbox: [], outbox: []
  }
}

// Baies des adversaires (numéros d'objet) d'après celle du joueur
export const rivalBerries = opponentBerries

const proximity = (g: BlenderGame, player: number): 'best' | 'good' | 'miss' => {
  const pos = (g.arrowPos >> 8) + 24
  const start = HIT_START[g.slotOf[player]]
  if (pos >= start && pos < start + 48) return pos >= start + 20 && pos < start + 28 ? 'best' : 'good'
  return 'miss'
}

function applyScore(g: BlenderGame, player: number, s: Score, rnd: () => number): void {
  const div = SPEED_DIV[g.opponents + 1]
  const slot = g.slotOf[player]
  const sc = g.scores[player]
  if (s === 'best') {
    if (g.speed < 1500) g.speed += Math.trunc(384 / div)
    else {
      g.speed += Math.trunc(128 / div)
      const m = Math.trunc(g.speed / 100) - 10 // secousse de l'écran
      if (g.bgX === 0) g.bgX = (rnd() % m) - Math.trunc(m / 2)
      if (g.bgY === 0) g.bgY = (rnd() % m) - Math.trunc(m / 2)
    }
    g.progress = Math.min(MAX_PROGRESS, g.progress + Math.trunc(g.speed / 55))
    sc[0]++
  } else if (s === 'good') {
    if (g.speed < 1500) g.speed += Math.trunc(256 / div)
    g.progress += Math.trunc(g.speed / 70)
    sc[1]++
  } else {
    g.speed = Math.max(MIN_SPEED, g.speed - Math.trunc(256 / div))
    if (sc[2] < 999) sc[2]++
  }
  g.fx.push({ kind: 'score', score: s, x: ARROW_POS[slot][0] - 10 * ARROW_QUADRANT[slot][0], y: ARROW_POS[slot][1] - 10 * ARROW_QUADRANT[slot][1], t: 0 })
  addSparks(g.fx, g.arrowPos, rnd)
  g.events.push(s)
}

// Gestes des adversaires pour l'image suivante (tâches du jeu)
function opponentsAct(g: BlenderGame, rnd: () => number): void {
  for (let p = 1; p <= g.opponents; p++) {
    const inZone =
      p === 1 || (g.master && g.opponents === 1)
        ? proximity(g, 1) === 'best'
        : (() => {
            const v = ((g.arrowPos + 0x1800) & 0xffff) >> 8
            const start = HIT_START[g.slotOf[p]]
            return v > start + 20 && v < start + 40
          })()
    if (!inZone) {
      g.didInput[p] = false
      continue
    }
    if (g.didInput[p]) continue
    g.didInput[p] = true
    let gesture: Gesture
    if (p === 1 && g.master && g.opponents === 1) gesture = 'best'
    else gesture = (p === 1 ? gestureOpponent1 : p === 2 ? gestureOpponent2 : gestureOpponent3)(g.speed, rnd)
    if (gesture === 'miss-later') g.missTasks.push({ player: p, t: 0 })
    else if (gesture !== 'none') g.cmd[p] = gesture
  }
  for (let i = g.missTasks.length - 1; i >= 0; i--) {
    if (++g.missTasks[i].t > 5) {
      g.cmd[g.missTasks[i].player] = 'miss'
      g.missTasks.splice(i, 1)
    }
  }
}

const rpmOf = (speed: number): number => Math.floor((60 * 60 * 100 * speed) / 0x10000)

function spin(g: BlenderGame): void {
  g.arrowPos = (g.arrowPos + g.speed) & 0xffff
}
function updateRpm(g: BlenderGame): void {
  g.rpm = rpmOf(g.speed)
  if (g.maxRpm < g.rpm) g.maxRpm = g.rpm & 0xffff
}
function restoreBg(g: BlenderGame): void {
  if (g.bgX < 0) g.bgX++
  else if (g.bgX > 0) g.bgX--
  if (g.bgY < 0) g.bgY++
  else if (g.bgY > 0) g.bgY--
}
const go = (g: BlenderGame, phase: BlenderPhase): void => {
  g.phase = phase
  g.t = 0
}

// Une image. `a` : touche A enfoncée à cette image (front montant, géré par l'appelant).
export function stepBlender(g: BlenderGame, a: boolean, rnd: () => number): void {
  g.events = stepFx(g.fx)
  g.t++
  const n = g.opponents + 1
  switch (g.phase) {
    case 'fadeIn':
      if (g.t > 18) go(g, 'throw')
      break
    case 'throw':
      if (g.t === 1) g.fx.push(throwBerry(g.slotOf[g.throwIdx], g.players[g.throwIdx].item)), g.throwIdx++
      else if (g.t > 62) {
        if (g.throwIdx >= n) {
          g.arrowPos = START_ARROW[ARROW_START_ID[n - 2]] - ARROW_FALL + 0x10000 & 0xffff
          g.events.push('fall')
          go(g, 'fall')
        } else g.t = 0
      }
      break
    case 'fall':
      g.arrowPos = (g.arrowPos + 0x200) & 0xffff
      g.scale += 4
      if (g.scale > 255) {
        g.scale = 256
        g.arrowPos = START_ARROW[ARROW_START_ID[n - 2]]
        g.events.push('door')
        for (const p of g.playerAt) if (p !== 255) g.lit[g.slotOf[p]] = true
        go(g, 'land')
      }
      break
    case 'land': {
      // secousse de l'écran quand la machine se pose
      if (g.t === 1) g.bgX = g.bgY = 0
      const strength = g.t < 10 ? 16 : 8
      for (const k of ['bgX', 'bgY'] as const) {
        if (g[k] === 0) g[k] = (rnd() % strength) - strength / 2
        else g[k] += g[k] < 0 ? 1 : -1
      }
      if (g.t === 20) {
        g.bgX = g.bgY = 0
        g.fx.push({ kind: 'count', n: 0, state: 0, y: 0, delay: 0 })
        go(g, 'countdown')
      }
      break
    }
    case 'countdown':
      if (g.events.includes('go-end')) g.t = -3 // 3 images avant le début, comme les états du jeu
      if (g.t === 0) (g.speed = MIN_SPEED), (g.frames = 0), (g.slowdown = 0), go(g, 'play')
      break
    case 'play': {
      spin(g)
      g.frames = Math.min(99 * 3600 + 59 * 60, g.frames + 1)
      // geste du joueur
      if (a) {
        g.sent = proximity(g, 0)
        g.flash[g.slotOf[0]] = 0
        if (g.remote) g.outbox.push(g.sent)
      }
      if (++g.slowdown > 5) {
        if (g.speed > MIN_SPEED) g.speed--
        g.slowdown = 0
      }
      if (g.sent) (g.cmd[0] = g.sent), (g.sent = null)
      for (const h of g.inbox.splice(0)) {
        if (h.player < 1 || h.player >= n) continue
        g.flash[g.slotOf[h.player]] = 0
        applyScore(g, h.player, h.s, rnd)
      }
      for (let p = 0; p < n; p++) {
        const s = g.cmd[p]
        g.cmd[p] = null
        if (s) applyScore(g, p, s, rnd)
      }
      if (g.maxProgress < g.progress) g.maxProgress += 2
      updateRpm(g)
      restoreBg(g)
      if (!g.remote) opponentsAct(g, rnd)
      if (g.maxProgress >= MAX_PROGRESS) {
        g.progress = MAX_PROGRESS
        g.missTasks = []
        go(g, 'ending')
      }
      break
    }
    case 'ending':
      spin(g)
      if (g.t > 1) {
        g.speed -= 32
        if (g.speed <= 0) (g.speed = 0), (g.places = rank(g)), go(g, 'ranking')
      }
      updateRpm(g)
      restoreBg(g)
      break
    case 'ranking':
      updateRpm(g)
      if (a && g.t >= 70) go(g, 'results')
      break
    case 'results':
      if (a && g.t >= 26) {
        g.block = mixBlock(g.players.slice(0, n).map((p) => ({ ...p.berry, id: p.item })), g.maxRpm, () => rnd() / 0x10000)
        g.events.push('made')
        go(g, 'made')
      }
      break
    case 'made':
      if (a) go(g, 'again')
      break
    case 'cant':
      if (a) go(g, 'done')
      break
    default:
      break
  }
  // clignotement des flèches
  for (let s = 0; s < 4; s++) if (g.flash[s] >= 0 && ++g.flash[s] > 15) g.flash[s] = -1
}

// Classement : plus de parfaits, puis plus de bien, puis moins de ratés (tri du jeu)
export function rank(g: BlenderGame): number[] {
  const n = g.opponents + 1
  const points = g.scores.map((s) => 1000000 * s[0] + 1000 * s[1] + 1000 - s[2])
  const places = Array.from({ length: n }, (_, i) => i)
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      if (points[places[i]] > points[places[j]]) {
        const tmp = places[i]
        places[i] = places[j]
        places[j] = tmp
      }
  return places
}

// Réponse à « une autre baie ? » : oui seulement s'il reste des baies et de la place pour un bloc
export function answerBlender(g: BlenderGame, yes: boolean, state: { berriesLeft: boolean; caseFull: boolean }): void {
  if (g.phase !== 'again') return
  g.again = false
  if (yes && !state.berriesLeft) g.message = 'noBerries'
  else if (yes && state.caseFull) g.message = 'caseFull'
  else g.again = yes
  go(g, g.message ? 'cant' : 'done')
}

export const blenderMaxRpmText = (rpm: number): string => `${Math.floor(rpm / 100)}.${String(rpm % 100).padStart(2, '0')}`
