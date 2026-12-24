// Épreuve de danse : quatre tours, un meneur puis trois suiveurs qui recopient. Le temps est celui de la
// musique ; le moment d'un appui est celui de l'évènement, pas celui de l'image suivante.
import { tr } from '@shared/lang/tr'
import { beatMs, turnBeats, turnMs, type JudgedStep } from '@shared/sinnohContestDance'
import type { DanceEnd, DanceOpen, DanceTurnView } from '@shared/sinnohContestDanceShow'
import { audio } from '../audio'
import { menuDirection } from './menuNav'
import type MapScene from './MapScene'
import { startClock, type DanceClock } from './sinnohContestClock'
import { BUTTONS, loadDancePics, paintDance, paintResults, QUIT, type DanceFrame } from './sinnohContestDanceDraw'
import { fit } from './sinnohContestScene'
import type { Pen, Spot } from './sinnohSealsDraw'
import { screen, type SealFont, type View } from './sinnohSealsScreen'

const R = 256
const REST = 4 // temps de repos avant chaque tour
const DIR = { up: 0, down: 1, left: 2, right: 3 } as const

type Mode = 'intro' | 'start' | 'dance' | 'outro' | 'end'
interface Turn { k: number; view: DanceTurnView; steps: JudgedStep[][]; seen: number[]; half: boolean }

/** Joue la danse ; rend les quatre notes (joueur en premier), ou null si l'épreuve est abandonnée. */
export async function danceScreen(scene: MapScene, open: DanceOpen, font: SealFont): Promise<number[] | null> {
  const pics = await loadDancePics(open)
  const snd = open.sounds
  const sfx = (id: number): void => void (id >= 0 && audio.playSe(id))
  const song = { seq: snd.song, bpm: open.bpm, steps: open.steps, windows: [] }
  const beat = beatMs(song)
  const length = turnMs(song, open.layout)
  const startOf = (k: number): number => (REST + k * (turnBeats(open.layout) + REST)) * beat

  let mode: Mode = 'intro'
  let page = 0
  let since = performance.now()
  let clock: DanceClock | null = null
  let turn: Turn | null = null
  let next = 0 // prochain tour à demander
  let asked = false
  const totals = [0, 0, 0, 0] // points des tours finis
  const moves: ({ dir: number; at: number } | undefined)[] = []
  const marks: ({ points: number; at: number } | undefined)[] = []
  let pressed = { dir: -1, at: 0 }
  let end: DanceEnd | null = null
  let result: number[] | null = null
  let gone = false
  let asking = false
  let close: () => void = () => {}

  const points = (s: JudgedStep[]): number => s.reduce((a, p) => a + p.points, 0)
  const lost = (): void => {
    console.error('[concours] la danse ne répond plus')
    close()
  }

  const react = (who: number, s: JudgedStep): void => {
    const now = performance.now()
    moves[who] = { dir: s.dir, at: now }
    marks[who] = { points: s.points, at: now }
  }

  const ask = async (k: number): Promise<void> => {
    asked = true
    turn?.steps.forEach((list, who) => (totals[who] += points(list)))
    turn = null
    const view = await window.api.sinnohContest({ kind: 'danceTurn', turn: k }).catch(() => null)
    asked = false
    if (gone) return
    if (!view) return lost()
    turn = { k, view, steps: [[], view.steps[1], view.steps[2], view.steps[3]], seen: [0, 0, 0, 0], half: view.order[0] !== 0 }
    next = k + 1
    moves.length = marks.length = 0
    sfx(snd.go)
  }

  const finish = async (): Promise<void> => {
    asked = true
    turn?.steps.forEach((list, who) => (totals[who] += points(list)))
    turn = null
    end = await window.api.sinnohContest({ kind: 'danceEnd' }).catch(() => null)
    asked = false
    if (gone) return
    if (!end) return lost()
    end.notes.forEach((n, i) => (totals[i] = n))
    mode = 'outro'
    page = 0
    since = performance.now()
    audio.stopSong(600)
    sfx(snd.end)
  }

  /** Avance la danse jusqu'à l'instant présent. */
  const tick = (): void => {
    if (mode !== 'dance' || !clock || asked) return
    const t = clock.at(performance.now())
    if (!turn) {
      if (next === 0) void ask(0)
      return
    }
    const local = t - startOf(turn.k)
    if (local >= length + beat) {
      if (next >= 4) void finish()
      else void ask(next)
      return
    }
    // le joueur menait : sa moitié est close, les autres préparent leur copie (marge pour un appui en attente)
    if (!turn.half && local >= length / 2 - beat / 8) {
      turn.half = true
      const mine = turn
      void window.api.sinnohContest({ kind: 'danceHalf', turn: mine.k }).catch(() => null).then((view) => {
        if (!view || turn !== mine) return
        mine.view = view
        for (const who of [1, 2, 3]) mine.steps[who] = view.steps[who]
      })
    }
    for (const who of [1, 2, 3]) {
      const s = turn.steps[who]
      while (turn.seen[who] < s.length && s[turn.seen[who]].at <= local) react(who, s[turn.seen[who]++])
    }
  }

  /** Un appui sur le sens `dir`, au moment `at` de l'évènement. */
  const press = (dir: number, at: number): void => {
    if (mode !== 'dance' || asking || !clock) return
    pressed = { dir, at: performance.now() }
    if (!turn) return
    const mine = turn
    const local = clock.at(at) - startOf(mine.k)
    const lead = mine.view.order[0] === 0
    const to = (lead ? length / 2 : length) - beat / 4
    if (local < (lead ? 0 : length / 2) || local >= to || mine.steps[0].length >= open.steps) return
    moves[0] = { dir, at: performance.now() }
    void window.api.sinnohContest({ kind: 'danceStep', turn: mine.k, at: local, dir }).catch(() => null).then((s) => {
      if (!s) return
      mine.steps[0].push(s)
      marks[0] = { points: s.points, at: performance.now() }
      sfx(s.points === 2 ? snd.great : s.points === 1 ? snd.good : snd.miss)
    })
  }

  const advance = async (): Promise<void> => {
    if (performance.now() - since < 120) return
    since = performance.now()
    if (mode === 'intro') {
      if (++page < open.intro.length) return
      mode = 'start'
      const made = await startClock(snd.song, ready)
      if (gone) return
      clock = made
      mode = 'dance'
    } else if (mode === 'outro' && ++page >= (end?.text.length ?? 0)) mode = 'end'
  }

  const frame = (): DanceFrame => {
    const now = performance.now()
    const t = clock ? clock.at(now) : -1
    const order = turn?.view.order ?? [3, 2, 1, 0]
    const local = turn && mode === 'dance' ? t - startOf(turn.k) : undefined
    const seen = (who: number): JudgedStep[] => (!turn ? [] : who === 0 ? turn.steps[0] : turn.steps[who].slice(0, turn.seen[who]))
    const dancers = order.map((who) => ({
      who,
      move: moves[who] && { dir: moves[who]!.dir, age: now - moves[who]!.at },
      mark: marks[who] && { points: marks[who]!.points, age: now - marks[who]!.at },
      total: totals[who] + points(seen(who))
    }))
    const track: DanceFrame['marks'] = []
    if (turn) {
      const me = order.indexOf(0)
      // ronds : ce que le joueur doit recopier, chaque pas du meneur une moitié plus tard
      if (me > 0) for (const s of seen(order[0])) track.push({ step: { ...s, slot: s.slot + turnBeats(open.layout) }, place: me, kind: 2 })
      order.forEach((who, place) => seen(who).forEach((step) => track.push({ step, place, kind: who === 0 ? 0 : 1 })))
    }
    const lead = order[0] === 0
    const banner = !turn ? '' : lead ? (local! < length / 2 ? open.labels.lead : tr('Les autres recopient.', 'The others copy you.'))
      : local! < length / 2 ? tr(`${open.mons[order[0]]?.name} mène : regardez.`, `${open.mons[order[0]]?.name} leads: watch.`) : open.labels.copy
    const mine = turn && local !== undefined && local >= 0 && (lead ? local < length / 2 : local >= length / 2 && local < length)
    return {
      dancers,
      layout: open.layout,
      beat,
      marks: track,
      cursor: local !== undefined && local >= 0 && local <= length ? local / length : undefined,
      banner,
      box: mode === 'intro' || mode === 'start' ? open.intro[Math.min(page, open.intro.length - 1)] ?? '' : mode === 'outro' ? end?.text[page] ?? '' : undefined,
      count: local !== undefined && local < 0 && local > -3 * beat ? Math.ceil(-local / beat) : undefined,
      pulse: t >= 0 && t % beat < Math.min(120, beat / 3),
      pressed: now - pressed.at < 130 ? pressed.dir : -1,
      left: mine ? Math.max(0, open.steps - turn!.steps[0].length) : undefined
    }
  }

  const paint = (pen: Pen): void => {
    paintDance(pen, pics, font, open, frame())
    if (mode === 'end') paintResults(pen, pics, font, open, end?.notes ?? totals)
    else {
      pen.panel(QUIT.x, QUIT.y, QUIT.w, QUIT.h)
      fit(pen, font, open.labels.quit, QUIT.x + QUIT.w / 2, QUIT.y, 52, 1)
    }
    if (asking) {
      pen.g.fillStyle = 'rgba(0,0,0,.55)'
      pen.g.fillRect(0, 0, 512, 192)
      pen.panel(R + 20, 44, 216, 112)
      pen.text(tr('Abandonner le concours ?', 'Give up the contest?'), R + 128, 52, 1)
      pen.text(tr('Rien ne sera perdu.', 'Nothing will be lost.'), R + 128, 70, 1)
      pen.text(mode === 'dance' ? tr('La danse continue !', 'The dance goes on!') : '', R + 128, 90, 1, '#c01858')
      for (const [id, x, label] of [['no', 40, tr('Non', 'No')], ['yes', 148, tr('Oui', 'Yes')]] as const) {
        pen.panel(R + x, 112, 68, 26, id === 'yes' ? '#f8c8c8' : '#c8e8f8')
        pen.text(label, R + x + 34, 116, 1)
      }
    }
  }

  if (snd.intro >= 0) void audio.playSong(snd.intro, { loop: true })
  const ready = snd.song >= 0 ? audio.warmSong(snd.song) : Promise.resolve()
  let timer = 0
  await screen(scene, (done, go, redraw) => {
    close = done
    const held = new Set<number>()
    let down = false
    const quit = (): void => {
      asking = true
      held.clear()
      down = false
      go(question)
    }
    const stay = (): void => {
      asking = false
      since = performance.now()
      go(main)
    }
    const spots = (): Spot[] => (mode === 'end' ? [{ id: 'end', x: R + 24, y: 16, w: 208, h: 160 }] : [])
    const main: View = {
      spots,
      paint,
      act: (id) => {
        if (id === 'end') {
          result = end?.notes ?? null
          done()
        }
      },
      back: () => {
        if (mode !== 'end') return quit()
        result = end?.notes ?? null
        done()
      },
      // flèches : des pas pendant la danse, sans répétition automatique
      hold: (code, isDown, at) => {
        const dir = menuDirection(code)
        if (!dir) return false
        if (!isDown) held.delete(code)
        else if (!held.has(code)) {
          held.add(code)
          press(DIR[dir], at)
        }
        return true
      },
      // souris : le pas part à l'enfoncement du bouton, pas au relâchement
      pointer: (x, y, isDown, at) => {
        if (isDown && !down) {
          const i = BUTTONS.findIndex(([bx, by, w, h]) => x - R >= bx && x - R < bx + w && y >= by && y < by + h)
          if (i >= 0) press(i, at)
        }
        down = isDown
      },
      // « Quitter » à la souris ; ailleurs, un clic (ou A) passe le message. Pendant la danse, A ne fait rien.
      click: (x, y) => {
        if (mode === 'end') return false
        if (x >= QUIT.x && x < QUIT.x + QUIT.w && y >= QUIT.y && y < QUIT.y + QUIT.h) quit()
        else if (mode === 'intro' || mode === 'outro') void advance()
        return true
      }
    }
    const question: View = {
      spots: () => [{ id: 'no', x: R + 40, y: 112, w: 68, h: 26 }, { id: 'yes', x: R + 148, y: 112, w: 68, h: 26 }],
      paint,
      act: (id) => (id === 'yes' ? done() : stay()),
      back: () => stay()
    }
    timer = window.setInterval(() => {
      tick()
      if (!asking && (mode === 'intro' || mode === 'outro') && performance.now() - since > 3500) void advance()
      redraw()
    }, 30)
    return main
  }, font, {
    width: 512,
    help: tr('Souris : cliquer les quatre boutons. Clavier : les quatre flèches pour danser, A passer le message, Retour.', 'Mouse: click the four buttons. Keys: arrows to dance, A to skip the message, Back.')
  })
  gone = true
  window.clearInterval(timer)
  audio.stopSong(200)
  return result
}
