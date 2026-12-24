// Épreuve des capacités : choix de l'attaque et du juge à droite (écran tactile), passages sur la scène à
// gauche. Le jeu côté application joue le tour ; ici on le raconte.
import { tr } from '@shared/lang/tr'
import type { ShowOpen, ShowStep, ShowTurn, ShowView } from '@shared/sinnohContestShow'
import { audio } from '../audio'
import type MapScene from './MapScene'
import { fit, loadScenePics, paintStage, put, wrap, type ScenePics, type Stage } from './sinnohContestScene'
import type { Pen, Spot } from './sinnohSealsDraw'
import { screen, type SealFont, type View } from './sinnohSealsScreen'

const R = 256
const JUDGE_X = [41, 128, 216]
const MOVE_BOXES: [number, number][] = [[8, 8], [136, 8], [8, 104], [136, 104]]
const stepTime = (s: ShowStep): number => 1300 + Math.min(1500, s.text.length * 22)

type Mode = 'show' | 'move' | 'judge' | 'end'

/** Joue les quatre tours ; rend les notes (cœurs en dixièmes), ou null si l'épreuve est abandonnée. */
export async function actingScreen(scene: MapScene, open: ShowOpen, font: SealFont): Promise<number[] | null> {
  const pics: ScenePics = await loadScenePics(open.art, open.mons)
  const snd = open.art.sounds
  const sfx = (id: number): void => void (id >= 0 && audio.playSe(id))
  let view: ShowView = open.view
  // ce qui est affiché : en retard sur `view` tant que le tour se raconte
  const shown = { order: view.order, totals: [...view.totals], voltage: [...view.voltage] }
  let queue: ShowStep[] = [...open.intro]
  let step: ShowStep | null = null
  let started = 0
  let who: number | undefined
  let moveType: number | undefined
  let entered = 0
  let mode: Mode = 'show'
  let move = 0
  let asking = false
  let notes: number[] | null = null
  let result: number[] | null = null
  let pending = false // tour demandé, pas encore reçu
  let gone = false
  let timer = 0

  const next = (): void => {
    step = queue.shift() ?? null
    started = performance.now()
    if (!step) {
      shown.order = view.order
      shown.totals = [...view.totals]
      shown.voltage = [...view.voltage]
      who = moveType = undefined
      mode = view.done ? 'end' : 'move'
      return
    }
    if (step.move !== undefined) {
      moveType = step.move
      entered = started
      const cry = step.who === undefined ? undefined : open.mons[step.who]?.dex
      if (cry) void audio.playCry(cry)
    } else if (step.who !== who) moveType = undefined
    if (step.who !== undefined && step.who !== who) {
      who = step.who
      if (step.move === undefined) entered = 0
    }
    if (step.who !== undefined && step.hearts) shown.totals[step.who] += step.hearts
    if (step.judge !== undefined && step.level !== undefined) shown.voltage[step.judge] = step.level
    if (step.se) sfx(snd[step.se])
  }

  const stage = (): Stage => {
    const now = performance.now()
    const idle = mode === 'move' || mode === 'judge'
    return {
      order: shown.order,
      totals: shown.totals,
      voltage: shown.voltage,
      names: open.mons.map((m) => m.name),
      text: mode === 'move' ? open.labels.choose[view.turn] ?? '' : mode === 'judge' ? open.labels.judge : step?.text ?? '',
      who: idle ? 0 : who,
      move: idle ? undefined : moveType,
      judge: idle ? undefined : step?.judge,
      mark: step?.mark,
      hearts: idle ? 0 : step?.hearts,
      age: now - started,
      enter: idle || !entered ? 9999 : now - entered,
      more: mode === 'show' && !!step
    }
  }

  const pips = (pen: Pen, n: number, x: number, y: number, max: number): void => {
    for (let k = 0; k < max; k++) {
      if (k < n && pics.heart.width) put(pen, pics.heart, x + k * 9, y)
      else { pen.g.fillStyle = k < n ? '#e83828' : 'rgba(0,0,0,.18)'; pen.g.fillRect(x + k * 9 - 3, y - 3, 6, 6) }
    }
  }

  const touch = (pen: Pen): void => {
    const { g } = pen
    const bg = mode === 'move' ? pics.movesBg : mode === 'judge' ? pics.judgesBg : pics.title
    if (bg.width) g.drawImage(bg, R, 0)
    else { g.fillStyle = '#f870b8'; g.fillRect(R, 0, 256, 192) }
    if (mode === 'show') {
      fit(pen, font, open.labels.contest, R + 128, 118, 164, 1, '#404040', '#f8f8f8')
      fit(pen, font, open.labels.rank, R + 128, 150, 132, 1, '#404040', '#f8f8f8')
    } else if (mode === 'move') {
      open.moves.forEach((m, i) => {
        const [x, y] = [R + MOVE_BOXES[i][0], MOVE_BOXES[i][1]]
        pen.panel(x + 3, y + 4, 106, 82, view.usable[i] ? '#f8f8f8' : '#a8a0b0', ['#e86048', '#4890e8', '#e868a8', '#48a850', '#c89828'][m.type])
        fit(pen, font, m.name, x + 56, y + 6, 100, 1)
        put(pen, pics.types[m.type], x + 24, y + 29)
        pips(pen, m.hearts, x + 56, y + 29, m.hearts)
        wrap(font, m.text, 100).slice(0, 4).forEach((l, k) => fit(pen, font, l, x + 7, y + 37 + k * 12, 100))
      })
    } else if (mode === 'judge') {
      open.judges.forEach((name, j) => {
        const x = R + JUDGE_X[j]
        fit(pen, font, name, x, 20, 66, 1, '#f8f8f8', '#602848')
        put(pen, pics.judges[j], x, 58)
        for (let k = 0; k < 5; k++) pips(pen, k < view.voltage[j] ? 1 : 0, x - 20 + k * 10, 92, 1)
      })
      fit(pen, font, `${open.moves[move].name}`, R + 128, 158, 220, 1, '#f8f8f8', '#902020')
      pen.text(tr('Retour', 'Back'), R + 128, 172, 1, '#f8f8f8', '#902020')
    } else {
      pen.panel(R + 24, 20, 208, 152)
      fit(pen, font, open.labels.contest, R + 128, 28, 196, 1)
      const ranking = [0, 1, 2, 3].sort((a, b) => view.totals[b] - view.totals[a])
      ranking.forEach((w, k) => {
        fit(pen, font, open.mons[w].name, R + 40, 52 + k * 22, 120, 0, w === 0 ? '#c01858' : undefined)
        put(pen, pics.heart, R + 180, 60 + k * 22)
        pen.text(String(view.totals[w]), R + 216, 52 + k * 22, 2)
      })
      pen.text(tr('A : terminer', 'A: finish'), R + 128, 148, 1)
    }
  }

  const QUIT: Spot = { id: 'quit', x: 196, y: 1, w: 58, h: 15 }
  const spots = (): Spot[] => {
    if (mode === 'move') return [...open.moves.map((_m, i) => ({ id: `m${i}`, x: R + MOVE_BOXES[i][0], y: MOVE_BOXES[i][1], w: 112, h: 88 })), QUIT]
    if (mode === 'judge') return [...[0, 1, 2].map((j) => ({ id: `j${j}`, x: R + JUDGE_X[j] - 36, y: 8, w: 72, h: 120 })), { id: 'back', x: R + 8, y: 136, w: 240, h: 54 }, QUIT]
    if (mode === 'end') return [{ id: 'end', x: R + 24, y: 20, w: 208, h: 152 }]
    return [] // pendant le récit : « Quitter » se clique (voir click), A passe le message
  }

  const paint = (pen: Pen): void => {
    pen.g.clearRect(0, 0, 512, 192)
    paintStage(pen, pics, font, stage())
    if (mode !== 'end') {
      pen.panel(QUIT.x, QUIT.y, QUIT.w, QUIT.h)
      fit(pen, font, open.labels.quit, QUIT.x + QUIT.w / 2, QUIT.y, 52, 1)
    }
    touch(pen)
    if (asking) {
      pen.g.fillStyle = 'rgba(0,0,0,.55)'
      pen.g.fillRect(0, 0, 512, 192)
      pen.panel(R + 28, 52, 200, 96)
      pen.text(tr('Abandonner le concours ?', 'Give up the contest?'), R + 128, 64, 1)
      pen.text(tr('Rien ne sera perdu.', 'Nothing will be lost.'), R + 128, 82, 1)
      for (const [id, x, label] of [['no', 40, tr('Non', 'No')], ['yes', 148, tr('Oui', 'Yes')]] as const) {
        pen.panel(R + x, 112, 68, 26, id === 'yes' ? '#f8c8c8' : '#c8e8f8')
        pen.text(label, R + x + 34, 116, 1)
      }
    }
  }

  const music = snd.music >= 0
  if (music) void audio.playSong(snd.music, { loop: true })
  next()

  await screen(scene, (close, go, redraw) => {
    const main: View = {
      spots,
      paint,
      act: async (id) => {
        if (id === 'quit') ask()
        else if (id === 'end') {
          result = notes
          close()
        } else if (id === 'back') mode = 'move'
        else if (id[0] === 'm' && mode === 'move') {
          const i = Number(id.slice(1))
          if (!view.usable[i]) return
          move = i
          mode = 'judge'
          sfx(snd.decide)
        } else if (id[0] === 'j' && mode === 'judge') {
          sfx(snd.decide)
          pending = true
          const out: ShowTurn | null = await window.api.sinnohContest({ kind: 'turn', move, judge: Number(id.slice(1)) }).catch(() => null)
          pending = false
          if (gone) return
          if (!out) return close() // le concours n'existe plus côté jeu
          view = out.view
          notes = out.notes ?? notes
          queue = out.steps
          mode = 'show'
          next()
        }
      },
      back: () => {
        if (mode === 'judge') mode = 'move'
        else if (mode === 'end') {
          result = notes
          close()
        } else ask()
      },
      // un clic n'importe où (ou A) fait avancer le récit ; sur « Quitter » il pose la question
      click: (x, y) => {
        if (mode !== 'show' || pending) return false
        if (x >= QUIT.x && x < QUIT.x + QUIT.w && y >= QUIT.y && y < QUIT.y + QUIT.h) ask()
        else if (performance.now() - started > 120) next()
        return true
      }
    }
    let paused = 0
    const question: View = {
      spots: () => [{ id: 'no', x: R + 40, y: 112, w: 68, h: 26 }, { id: 'yes', x: R + 148, y: 112, w: 68, h: 26 }],
      paint,
      act: (id) => {
        if (id === 'yes') return close()
        resume()
      },
      back: () => resume()
    }
    const ask = (): void => {
      asking = true
      paused = performance.now()
      go(question)
    }
    const resume = (): void => {
      asking = false
      started += performance.now() - paused
      if (entered) entered += performance.now() - paused
      go(main)
    }
    timer = window.setInterval(() => {
      if (!asking && mode === 'show' && step && performance.now() - started > stepTime(step)) next()
      redraw()
    }, 60)
    return main
  }, font, {
    width: 512,
    help: tr('Souris : cliquer. Clavier : flèches, A valider ou passer le message, Retour.', 'Mouse: click. Keys: arrows, A to confirm or skip the message, Back.')
  })
  gone = true
  window.clearInterval(timer)
  return result
}
