// Voltorbataille (Casino de HeartGold) : la table de jeu dans une fenêtre par-dessus la carte.
// Souris : cliquer un panneau, les boutons « mémo » et « quitter ». Clavier : flèches, A retourner, M mémo,
// V 1 2 3 pour marquer, Retour quitter. Quitter en cours de manche : les jetons de la manche sont empochés.
import {
  COIN_MAX, BOTTOM_X, MEMO_BACK, MEMO_BUTTON, QUIT_BUTTON, TOGGLES, endRound, flip, newRound, newSession, risky, shownLevel, toggleMemo,
  type VoltorbArt, type VoltorbSprite, type VoltorbTables, type VoltorbView
} from '@shared/johtoVoltorb'
import { tr } from '@shared/lang/tr'
import { isPaused, setControlsPaused } from './controls'
import { moveCursor } from './menuNav'
import type MapScene from './MapScene'
import { drawVoltorb, fill, loadVoltorbImages, type VoltorbImages } from './johtoVoltorbDraw'
import { CLOSED, tableUi } from './johtoVoltorbUi'

const ASK_MS = 20000
const within = <T>(work: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([work.catch(() => null), new Promise<null>((done) => setTimeout(() => done(null), ms))])

/** 1 : la table a été jouée (ou quittée) ; -1 : impossible à montrer. */
export async function playJohtoVoltorb(scene: MapScene): Promise<number> {
  const host = scene.game.canvas?.parentElement
  const data = host ? await within(window.api.johtoScene({ kind: 'voltorb' }), ASK_MS) : null
  const img = data ? await within(loadVoltorbImages(data.art), ASK_MS) : null
  if (!host || !data || !img) return -1
  const coins = await window.api.storyOp('checkcoins', [])
  const player = (await window.api.getSaveStatus()).trainerName
  if (scene.sys.isActive()) await open(scene, host, data.art, data.tables, img, coins, player)
  return 1
}

async function open(scene: MapScene, host: HTMLElement, art: VoltorbArt, tables: VoltorbTables, img: VoltorbImages, owned: number, player: string): Promise<void> {
  const ui = tableUi(host, art.sounds)
  const { say, next, press, tell, choose, sleep, play } = ui
  const g = ui.canvas.getContext('2d')!
  const wasPaused = isPaused()
  setControlsPaused(true)

  const t = art.texts
  const session = newSession()
  let round = newRound(tables, session)
  const view: VoltorbView = { round, coins: owned, gain: 0, cursor: null, memo: false, mark: null, page: null, hidden: true, anim: null, revealed: false, effect: null }

  const paint = (): void => drawVoltorb(g, img, art, view, player)
  const effect = async (card: number, frames: VoltorbSprite[], ms: number): Promise<void> => {
    for (const sprite of frames) {
      view.effect = { card, sprite }
      paint()
      await sleep(ms)
    }
    view.effect = null
  }

  /** Jetons de la manche versés tout de suite (rien ne se perd si la table se ferme), puis comptés à l'écran. */
  const award = async (): Promise<void> => {
    const gain = view.gain
    const added = Math.max(0, Math.min(gain, COIN_MAX - view.coins))
    round.coins = 0
    if (added) await window.api.storyOp('addcoins', [added])
    say(fill(t[40].replace(/\r/g, ''), gain, player))
    const from = view.coins
    let skip = false
    ui.onSkip(() => (skip = true))
    for (let k = 1; k <= added && !skip; k += Math.max(1, Math.ceil(added / 60))) {
      view.coins = from + k
      view.gain = gain - k
      if (k % 4 < 2) play(art.sounds.pay)
      paint()
      await sleep(30)
    }
    ui.onSkip(null)
    view.coins = from + added
    view.gain = 0
    play(art.sounds.payEnd)
    paint()
    await press()
  }

  const info = async (): Promise<void> => {
    for (;;) {
      const n = await choose(t[20], [t[21], t[22], t[23], t[24]])
      if (n === 3) return
      view.page = n
      paint()
      await tell(t[25 + n])
      view.page = null
      paint()
    }
  }

  const flipCard = async (i: number): Promise<void> => {
    if (round.open[i]) return play(art.sounds.no)
    view.memo = false
    view.mark = null
    if (risky(round, i)) {
      say(t[29])
      play(art.sounds.alert)
      await sleep(1200)
    }
    play(art.sounds.turn)
    for (let step = 0; step < 3; step++) {
      view.anim = { card: i, step }
      paint()
      await sleep(80)
    }
    view.anim = null
    const got = flip(round, i)
    paint()
    if (got === 'voltorb') {
      play(art.sounds.bomb)
      await effect(i, art.boom, 70)
      play(art.sounds.lost)
      view.gain = 0
      say(t[32])
      paint()
      return press()
    }
    if (got === 'first') say(fill(t[30], round.cards[i], round.coins))
    else if (got === 'mult' || (got === 'won' && round.cards[i] > 1)) say(fill(t[31], round.cards[i], round.coins))
    await effect(i, art.spark, 60)
    const step = Math.max(1, Math.ceil((round.coins - view.gain) / 30))
    while (view.gain < round.coins) {
      view.gain = Math.min(round.coins, view.gain + step)
      play(art.sounds.count)
      paint()
      await sleep(25)
    }
    paint()
  }

  /** Une manche : jusqu'au Voltorbe, à la victoire ou à l'abandon. */
  const playRound = async (): Promise<void> => {
    let cursor = 0
    view.cursor = cursor
    while (round.outcome === 'none') {
      view.cursor = cursor
      paint()
      if (!ui.shown()) say(fill(t[0], shownLevel(round.level)))
      const i = await next()
      let quit = i.k === 'back' && view.mark === null
      if (i.k === 'back') view.mark = null
      else if (i.k === 'memo') {
        view.memo = !view.memo
        view.mark = null
        play(art.sounds.select)
      } else if (i.k === 'mark') {
        toggleMemo(round, cursor, i.n)
        play(art.sounds.memo)
      } else if (i.k === 'dir') {
        if (view.mark === null) cursor = moveCursor(cursor, i.dir, 25, 5)
        else view.mark = moveCursor(view.mark, i.dir, 4, 2)
      } else if (i.k === 'confirm') {
        if (view.mark !== null) {
          toggleMemo(round, cursor, view.mark)
          play(art.sounds.memo)
        } else if (!view.memo) await flipCard(cursor)
        else if (!round.open[cursor]) view.mark = 0
      } else if (i.k === 'click') {
        const x = i.x - BOTTOM_X
        const near = (cx: number, cy: number, r: number): boolean => Math.abs(x - cx) <= r && Math.abs(i.y - cy) <= r
        const mark = view.memo ? TOGGLES.findIndex(([cx, cy]) => near(cx + 12, cy + 12, 12)) : -1
        if (mark >= 0) {
          toggleMemo(round, cursor, mark)
          play(art.sounds.memo)
        } else if (near(MEMO_BUTTON.x, MEMO_BUTTON.y + 16, 24) || (view.memo && near(MEMO_BACK[0] + 12, MEMO_BACK[1] + 12, 12))) {
          view.memo = !view.memo
          view.mark = null
          play(art.sounds.select)
        }
        else if (near(QUIT_BUTTON.x, QUIT_BUTTON.y, 24)) quit = true
        else if (x >= 0 && x < 164 && i.y >= 4 && i.y < 164) {
          cursor = Math.min(4, Math.floor((i.y - 4) / 32)) * 5 + Math.min(4, Math.floor(Math.max(0, x - 4) / 32))
          view.cursor = cursor
          if (!view.memo) await flipCard(cursor)
        }
      }
      if (quit) {
        play(art.sounds.decide)
        const text = round.coins ? fill(t[34], round.coins) : t[37]
        if ((await choose(text.replace(/\f/g, '\n'), [tr('Oui', 'Yes'), tr('Non', 'No')], 1)) === 0) return
        say('')
      }
    }
  }
  const table = async (): Promise<void> => {
    let played = false
    let congratulated = false
    for (;;) {
      if (view.coins >= COIN_MAX) return tell(t[14])
      const before = round.level
      round = newRound(tables, session)
      Object.assign(view, { round, gain: 0, cursor: null, memo: false, mark: null, hidden: true, revealed: false })
      paint()
      if (played && before !== round.level) {
        const up = round.level < before
        play(up ? art.sounds.up : art.sounds.down)
        await tell(fill(t[up ? 41 : 43], shownLevel(round.level)))
        if (up && !congratulated) {
          congratulated = true
          await tell(t[42])
        }
      }
      for (;;) {
        const n = await choose(fill(t[15], shownLevel(round.level)), [t[17], t[18], t[19]])
        if (n === 2) return
        if (n === 0) break
        await info()
      }
      view.hidden = false
      say('')
      await playRound()
      played = true
      view.cursor = null
      view.memo = false
      view.mark = null
      if (round.outcome === 'won') {
        paint()
        play(art.sounds.won)
        await tell(t[33])
      }
      const outcome = round.outcome
      if (outcome !== 'lost' && view.gain) await award()
      // la grille entière se montre, puis on repart
      view.revealed = true
      play(art.sounds.turn)
      paint()
      say(`${ui.shown()}\n▼`)
      await press()
      endRound(session, round)
    }
  }

  // la carte disparaît : la table se ferme, les jetons de la manche en cours sont empochés
  const leave = (): void => ui.close()
  scene.events.once('shutdown', leave)
  scene.events.once('destroy', leave)
  try {
    await table()
  } catch (e) {
    if (e !== CLOSED) throw e
    const added = Math.min(round.coins, COIN_MAX - view.coins)
    if (round.outcome !== 'lost' && added > 0) await window.api.storyOp('addcoins', [added])
  } finally {
    scene.events.off('shutdown', leave)
    scene.events.off('destroy', leave)
    ui.remove()
    setControlsPaused(wasPaused)
  }
}
