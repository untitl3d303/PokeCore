// Concours (Émeraude) : mise en scène. Transforme les événements du moteur (contestState.ContestEvent) en « temps » joués l'un après l'autre
// par l'écran : texte de la ROM, cœurs qui se remplissent un à un, étoiles, symboles du juge, applaudimètre, curseur de points.
// Pur : l'écran applique `apply` / `tick` sur la vue et joue le son `se` ; il n'y a ni horloge ni hasard ici.
import type { Contest, ContestEvent } from './contestState'
import type { ContestData } from './contestTypes'
import { SLIDER_MAX, SYMBOL, type ContestSeKey } from './contestLayout'

export interface ContestView {
  order: number[] // order[concurrent] = rang du cadre (0 = en haut)
  hearts: number[] // cœurs affichés (positif = rouges, négatif = noirs), -16 à 16
  stars: number[] // étoiles de condition (0-3)
  status: number[] // 0 rien, 1 nerveux, 2 saute son tour
  slider: number[] // décalage du petit cœur de la jauge (0-56)
  sliderOn: boolean
  curMon: number // concurrent sur scène (-1 = personne)
  monX: number // décalage horizontal du monstre (glisse depuis la droite)
  monShake: number
  text: string
  bubble: number // symbole du juge (-1 = caché)
  nextTurn: number[] // -1 caché, 0-3 numéro, 4 mélangé
  applause: number // niveau affiché (0-5)
  applauseX: number // -70 (dehors) à 0 ; null = caché
  applauseShown: boolean
  curtain: number // 0 fermé, 160 levé
  mode: 'scene' | 'select'
  cursor: number
  blink: number // cadre qui clignote (-1 = aucun)
  blinkT: number // images restantes du clignotement du cadre (0 = fini)
  eye: number[] // oeil du juge de chaque concurrent : -1 éteint, sinon dosage de la couleur (0 à 16)
  eyeDir: number[] // 1 monte, -1 descend
}

export const newView = (c: Contest): ContestView => ({
  order: [...c.order], hearts: [0, 0, 0, 0], stars: [0, 0, 0, 0], status: [0, 0, 0, 0], slider: [0, 0, 0, 0], sliderOn: false, curMon: -1, monX: 0, monShake: 0,
  text: '', bubble: -1, nextTurn: [-1, -1, -1, -1], applause: 0, applauseX: -70, applauseShown: false, curtain: 0, mode: 'scene', cursor: 0, blink: -1,
  blinkT: 0, eye: [-1, -1, -1, -1], eyeDir: [1, 1, 1, 1]
})

// Ce que l'appelant reçoit à la fin : points des deux manches, total et place de chacun (0 = 1er) ; `place` = celle du joueur
export interface ContestOutcome {
  category: number
  rank: number
  player: number // indice du joueur dans les tableaux
  round1: number[]
  round2: number[]
  total: number[]
  placing: number[]
  place: number
}

export interface Beat {
  frames: number
  text?: string | null // remplace le texte affiché (null = efface)
  apply?: (v: ContestView) => void
  tick?: (v: ContestView, f: number) => void // f = image courante (0 à frames - 1)
  se?: ContestSeKey
  talk?: boolean // texte à lire : A raccourcit l'attente
  anim?: number // numéro d'attaque dont l'écran joue l'animation ; le temps dure jusqu'à la fin de l'animation (ou `frames` au plus)
}

export interface ShowCtx {
  data: ContestData
  moveName: (move: number) => string
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))
export const heartsOf = (points: number): number => clamp(Math.trunc(points / 10), -16, 16)
export const sliderOf = (points: number): number => clamp(Math.trunc(points / 10) * 2, 0, SLIDER_MAX)

const subst = (t: string, v: Record<string, string>): string => t.replace(/\{STR(\d)\}/g, (_, k: string) => v[k] ?? '')
export const BLINK_FRAMES = 24 // clignotement du cadre du concurrent dont c'est le tour
export const ANIM_MAX = 300 // une animation d'attaque trop longue est coupée (5 s)
const READ = 80 // images de lecture d'une phrase (la console attend ~1,3 s)

const SYMBOL_SE: Record<number, ContestSeKey> = { [SYMBOL.swirl]: 'failure', [SYMBOL.one]: 'success', [SYMBOL.two]: 'success', [SYMBOL.first]: 'warp', [SYMBOL.last]: 'warp', [SYMBOL.question]: 'warp', [SYMBOL.star]: 'bell' }
const JUDGE_SYMBOL: Record<string, number> = { first: SYMBOL.first, last: SYMBOL.last, scramble: SYMBOL.question, star: SYMBOL.star, combo: SYMBOL.one, comboDone: SYMBOL.two, repeat: SYMBOL.swirl }

export const say = (text: string, frames = READ): Beat => ({ frames, text, talk: true })

// Texte de la ROM avec les noms : {STR1} = surnom, {STR2} = attaque, {STR3} = humeur ou attaque ou surnom selon la phrase
export function fill(which: string, who: string, move: string, third = ''): string {
  return subst(which, { '1': who, '2': move, '3': third })
}

export function heartBeats(who: number, from: number, delta: number): Beat[] {
  const start = heartsOf(from)
  const end = heartsOf(from + delta)
  const beats: Beat[] = [{ frames: 1, apply: (v) => void (v.hearts[who] = start) }]
  const step = end >= start ? 1 : -1
  for (let h = start + step; step > 0 ? h <= end : h >= end; h += step) beats.push({ frames: 15, apply: (v) => void (v.hearts[who] = h), se: delta > 0 ? 'heart' : 'boo' })
  return beats
}

export function eventBeats(ev: ContestEvent, c: Contest, ctx: ShowCtx): Beat[] {
  const t = c.data.texts
  const nick = (i: number): string => c.mons[i].nickname
  switch (ev.t) {
    case 'intro':
      return []
    case 'roundStart': {
      const text = (ev.playerCanAppeal ? t.extra.appealNo : t.extra.appealCant)
      return [{ frames: 1, apply: (v) => void ((v.order = [...ev.order]), (v.hearts = [0, 0, 0, 0]), (v.nextTurn = [-1, -1, -1, -1]), (v.bubble = -1), (v.curMon = -1), (v.mode = 'scene')), text: fill(text, String(ev.appeal + 1), '') }]
    }
    case 'turnStart':
      return [{ frames: 1, apply: (v) => void ((v.curMon = -1), (v.blink = ev.contestant), (v.blinkT = BLINK_FRAMES), (v.bubble = -1)) }]
    case 'skipTurn':
      return [{ ...say(fill(t.extra.watching, nick(ev.contestant), '')), apply: (v) => void ((v.blink = ev.contestant), (v.blinkT = BLINK_FRAMES)) }]
    case 'tooNervous':
      return [{ frames: 24, se: 'turn', apply: (v) => void ((v.curMon = ev.contestant), (v.monX = 120)), tick: (v, f) => void (v.monX = Math.round(120 * (1 - (f + 1) / 24))) }, say(fill(t.extra.tooNervous, nick(ev.contestant), ctx.moveName(ev.move)))]
    case 'move':
      return [
        { frames: 24, se: 'turn', apply: (v) => void ((v.curMon = ev.contestant), (v.monX = 120)), tick: (v, f) => void (v.monX = Math.round(120 * (1 - (f + 1) / 24))) },
        say(fill(t.extra.appealed, nick(ev.contestant), ctx.moveName(ev.move))),
        { frames: ANIM_MAX, anim: ev.move },
        { frames: 30, tick: (v, f) => void (v.monShake = f % 6 < 3 ? 2 : -2), apply: () => undefined },
        { frames: 1, apply: (v) => void (v.monShake = 0) }
      ]
    case 'message': {
      const text = t.appealResult[ev.id] ?? ''
      if (!text) return []
      return [say(fill(text, nick(ev.contestant), ctx.moveName(ev.move), t.extra.moods[ev.mood] ?? ''))]
    }
    case 'hearts':
      return heartBeats(ev.contestant, ev.from, ev.delta)
    case 'judge': {
      const sym = JUDGE_SYMBOL[ev.symbol] ?? SYMBOL.question
      return [{ frames: 85, se: SYMBOL_SE[sym], apply: (v) => void (v.bubble = sym) }, { frames: 1, apply: (v) => void (v.bubble = -1) }]
    }
    case 'condition':
      return [{ frames: 30, se: ev.change === 'gain' ? 'expMax' : 'lose', apply: (v) => void (v.stars[ev.contestant] = ev.stars) }]
    case 'status':
      return [{ frames: 1, apply: (v) => void ((v.status[ev.contestant] = ev.nervous ? 1 : ev.skipsNext ? 2 : 0), (v.eye[ev.contestant] = ev.attention ? Math.max(0, v.eye[ev.contestant]) : -1)) }]
    case 'combo':
      return []
    case 'repeat':
      return [say(fill(t.extra.repeated, nick(ev.contestant), ''))]
    case 'cantNext':
      return [say(fill(t.extra.cantNext, nick(ev.contestant), ''))]
    case 'crowd': {
      if (ev.kind === 'none') return []
      if (ev.kind === 'watching') return [say(fill(t.extra.crowdWatch, '', '', nick(c.excitement.freezer)))]
      const word = t.conditions[ctx.data.moves[c.status[ev.contestant].currMove]?.category ?? 4] ?? ''
      const text = ev.kind === 'down' ? t.extra.notWell : ev.level <= 4 ? t.extra.overGreat : t.extra.crowdGoing
      const level = Math.min(5, ev.level)
      return [
        { frames: 15, apply: (v) => void ((v.applauseShown = true), (v.applause = clamp(level - ev.change, 0, 5)), (v.applauseX = -70)), tick: (v, f) => void (v.applauseX = -70 + Math.round(70 * ((f + 1) / 15))) },
        { frames: 20, apply: (v) => void (v.applause = level), se: ev.kind === 'up' ? 'icon' : 'boo' },
        say(fill(text, nick(ev.contestant), '', word)),
        { frames: 15, tick: (v, f) => void (v.applauseX = -Math.round(70 * ((f + 1) / 15))), apply: () => undefined },
        { frames: 1, apply: (v) => void ((v.applauseShown = false), (v.applause = ev.level > 4 ? 0 : level)) }
      ]
    }
    case 'roundEnd': {
      const targets = ev.points.map(sliderOf)
      return [
        { frames: 1, apply: (v) => void ((v.nextTurn = [...ev.nextOrder]), (v.sliderOn = true)) },
        { frames: SLIDER_MAX + 1, se: 'icon', tick: (v) => void v.slider.forEach((x, i) => (v.slider[i] = x < targets[i] ? Math.min(targets[i], x + 1) : Math.max(targets[i], x - 1))) },
        say(fill(t.roundResult[ev.attention[c.player]] ?? '', nick(c.player), ''))
      ]
    }
    case 'final':
      return [{ ...say(t.extra.outOfTime, 70), apply: (v) => void ((v.nextTurn = [-1, -1, -1, -1]), (v.sliderOn = false), (v.curMon = -1)) }, { frames: 24, se: 'curtainDown', tick: (v, f) => void (v.curtain = Math.max(0, 160 - (f + 1) * 7)), apply: () => undefined }]
  }
}

export const CURTAIN_UP: Beat = { frames: 24, se: 'curtainUp', tick: (v, f) => void (v.curtain = Math.min(160, (f + 1) * 7)), apply: () => undefined }

// Une image de plus pour les effets qui tournent seuls : oeil du juge (va et vient), clignotement du cadre
export function idleStep(v: ContestView): void {
  if (v.blinkT > 0) v.blinkT--
  for (let i = 0; i < v.eye.length; i++) {
    if (v.eye[i] < 0) continue
    v.eye[i] += v.eyeDir[i]
    if (v.eye[i] >= 16 || v.eye[i] <= 0) v.eyeDir[i] = -v.eyeDir[i]
  }
}

// Joue l'image `f` d'un temps : `apply` à la première, `tick` à chacune
export function stepBeat(v: ContestView, b: Beat, f: number): void {
  if (f === 0) {
    if (b.text !== undefined) v.text = b.text ?? ''
    b.apply?.(v)
  }
  b.tick?.(v, f)
}

// Cœurs d'attrait et de brouillage d'une attaque (menu de choix) : 0 si la valeur dépend de la situation
export function moveHearts(data: ContestData, move: number): { category: number; appeal: number; jam: number } {
  const mv = data.moves[move]
  const eff = mv ? data.effects[mv.effect] : undefined
  const n = (v: number | undefined): number => (v === undefined || v === 255 ? 0 : Math.min(8, Math.trunc(v / 10)))
  return { category: mv?.category ?? 4, appeal: n(eff?.appeal), jam: n(eff?.jam) }
}
