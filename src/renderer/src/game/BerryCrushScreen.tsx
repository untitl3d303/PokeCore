import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { normalizeUsername } from '@shared/coop/netProtocol'
import { FIRST_BERRY_ITEM } from '@shared/berryTree'
import type { CrushPayload } from '@shared/berryCrushTypes'
import { audio } from '../audio'
import { getRoom, others } from '../net/coopRoom'
import { getGameRoom } from '../net/gameRoomService'
import { getTransport } from '../net/session'
import { CrushTable, liveIo } from '../net/berryCrushService'
import { buildCrushRes, SCREEN_H, SCREEN_W, type CrushRes, type Icon } from './berryCrushDraw'
import { bareScene, newAnim, sceneOf, stepIntro, stepPlay, type Anim } from './berryCrushAnim'
import { drawView, gainedPages, type CrushStep, type CrushView } from './berryCrushView'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'

const FRAME = 1000 / 60
const FINISH_FRAMES = 90

async function loadIcon(item: number): Promise<Icon | undefined> {
  const url = await window.api.getItemIcon(item)
  if (!url) return undefined
  const im = new Image()
  await new Promise((ok, ko) => ((im.onload = ok), (im.onerror = ko), (im.src = url)))
  const c = document.createElement('canvas')
  c.width = im.width
  c.height = im.height
  const x = c.getContext('2d')!
  x.drawImage(im, 0, 0)
  return { w: im.width, h: im.height, px: x.getImageData(0, 0, im.width, im.height).data }
}

interface State {
  data: CrushPayload
  res: CrushRes
  table: CrushTable
  step: CrushStep
  cursor: number
  page: number
  wait: number // images avant d'accepter une touche
  anim: Anim
  icons: (Icon | undefined)[]
  names: string[]
  me: number
  bye: string
  newRecord: boolean
  round: number // identifiant de la partie affichée
}

// Croque-Baies (guichet du Coin Direct) : 2 à 4 amis écrasent leurs baies. Images, phrases et sons de la ROM.
// Touches : A = écraser (au rythme, ensemble) / valider, flèches = choisir, B = revenir ou quitter.
export default function BerryCrushScreen({ onDone }: { onDone: () => void }) {
  const [ready, setReady] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const st = useRef<State | null>(null)
  const names = useRef<Record<number, string>>({})
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    let dead = false
    void (async () => {
      const [data, all] = await Promise.all([window.api.berryCrushGet(), window.api.getNames()])
      const transport = getTransport()
      if (dead) return
      if (!data) return doneRef.current()
      names.current = all?.items ?? {}
      const res = buildCrushRes(data.assets)
      const room = getRoom()
      const io = transport && room ? liveIo(transport, room.me, () => [getRoom()?.me ?? '', ...others()], () => getGameRoom()?.state?.host) : null
      const table = new CrushTable(io ?? { me: 'moi', order: () => ['moi'], send: () => undefined, listen: () => () => undefined }, data.assets.rules)
      st.current = { data, res, table, step: io && others().length ? 'pick' : 'solo', cursor: 0, page: 0, wait: 20, anim: newAnim(2), icons: [], names: [], me: 0, bye: '', newRecord: false, round: 0 }
      if (data.assets.se.music !== null) void audio.playSong(data.assets.se.music, { loop: true })
      setReady(true)
    })()
    return () => {
      dead = true
      st.current?.table.close()
      st.current = null
    }
  }, [])

  const bagList = (s: State): number[] => Object.keys(s.data.bag).map(Number)
  const berryName = (item: number): string => names.current[item] ?? String(item - FIRST_BERRY_ITEM + 1)
  const se = (id: number): void => void audio.playSe(id)
  const go = (s: State, step: CrushStep, wait = 15): void => {
    s.step = step
    s.cursor = 0
    s.page = 0
    s.wait = wait
  }

  // La partie commence chez moi : noms, images des baies, intro
  const enterRound = (s: State): void => {
    const seats = s.table.seats
    const mine = normalizeUsername(getRoom()?.me ?? '')
    s.round = s.table.id
    s.names = seats.map((x) => (x.name === mine ? s.data.player : (getRoom()?.players.find((p) => normalizeUsername(p) === x.name) ?? x.name)))
    s.me = s.table.mySeat
    s.anim = newAnim(seats.length)
    s.icons = []
    const icons = s.icons
    seats.forEach((x, i) => void loadIcon(x.item).then((ic) => (icons[i] = ic)))
    go(s, 'run')
  }

  // Résultats reçus : ma baie et ma poudre sont rangées (une seule fois par partie)
  const store = (s: State): void => {
    const r = s.table.results!
    const before = s.data.records[r.items.length - 2] ?? 0
    s.newRecord = r.win && r.speed > before
    void window.api.berryCrushFinish(s.table.id, s.me, r).then((p) => {
      if (p) s.data = p
    })
    se(s.data.assets.se.crunch)
    if (!r.win) se(s.data.assets.se.fail)
  }

  const frame = (s: State): void => {
    const t = s.table
    if (s.wait > 0) s.wait--
    if (t.phase === 'cancelled' && s.step !== 'bye') {
      s.bye = s.data.assets.texts.dropped
      go(s, 'bye', 30)
    } else if (t.phase === 'play' && t.id !== s.round) enterRound(s)
    if (s.step === 'run') {
      if (s.anim.intro) {
        for (const id of stepIntro(s.anim, s.res, s.icons, s.data.assets.se)) se(id)
        return
      }
      t.frame()
      const hits = t.hits
      t.hits = 0
      for (const id of stepPlay(s.anim, s.res, s.data.assets.rules, t.tick, hits, t.syncHit, s.data.assets.se)) se(id)
      if (t.phase === 'done') {
        store(s)
        go(s, 'finish', FINISH_FRAMES)
      }
      return
    }
    if (s.step === 'finish') {
      stepPlay(s.anim, s.res, s.data.assets.rules, t.tick, 0, false, s.data.assets.se)
      if (s.wait === 0) go(s, t.results?.win ? 'results' : 'gained')
    } else t.frame() // attente d'une revanche : un départ du salon l'annule
  }

  const view = (s: State): CrushView => {
    const t = s.table
    const lobby = t.lobbySeats()
    const rows =
      s.step === 'pick'
        ? bagList(s).map((i) => ({ label: berryName(i), count: `x${s.data.bag[i]}` }))
        : lobby.map((x) => ({ label: x.name, count: berryName(x.item) }))
    const running = s.step === 'run' || s.step === 'finish'
    const flash = s.step === 'finish' && s.wait > FINISH_FRAMES - 12 ? (t.results?.win ? 'win' : 'fail') : null
    const scene = running || s.step === 'results' || s.step === 'gained' ? sceneOf(s.anim, s.names, s.me, s.step === 'run' && !s.anim.intro ? t.tick.timer : null, flash) : bareScene()
    return {
      step: s.step,
      scene,
      cursor: s.cursor,
      rows,
      canStart: t.canStart(),
      starter: lobby[0]?.name ?? '',
      page: s.page,
      results: t.results,
      names: s.names,
      me: s.me,
      berries: (t.results?.items ?? []).map(berryName),
      powder: s.data.powder,
      newRecord: s.newRecord,
      bye: s.bye
    }
  }

  useEffect(() => {
    const s0 = st.current
    const ctx = canvas.current?.getContext('2d')
    if (!ready || !s0 || !ctx) return
    const img = ctx.createImageData(SCREEN_W, SCREEN_H)
    let raf = 0
    let last = performance.now()
    let acc = 0
    const loop = (now: number): void => {
      const s = st.current
      if (!s) return
      acc += Math.min(now - last, 250)
      last = now
      while (acc >= FRAME) {
        acc -= FRAME
        frame(s)
      }
      drawView(img.data, s.res, view(s))
      ctx.putImageData(img, 0, 0)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    // fenêtre en arrière-plan : la partie de l'hôte doit continuer pour les autres
    const hidden = window.setInterval(() => {
      const s = st.current
      if (!s || !document.hidden) return
      for (let i = 0; i < 6; i++) frame(s)
      last = performance.now()
    }, 100)
    return () => {
      cancelAnimationFrame(raf)
      window.clearInterval(hidden)
    }
  }, [ready])

  useEffect(() => {
    const close = (s: State): void => {
      s.table.leave()
      doneRef.current()
    }
    const onKey = (e: KeyboardEvent): void => {
      const s = st.current
      if (!s) return
      e.preventDefault()
      const a = isConfirmKey(e.keyCode)
      const b = isBackKey(e)
      if (s.step === 'run') {
        // B abandonne : la partie s'arrête pour tous, rien n'est perdu
        if (a && !e.repeat && !s.anim.intro) s.table.key(true)
        else if (b && !e.repeat) close(s)
        return
      }
      if (e.repeat || s.wait > 0) return
      const dir = menuDirection(e.keyCode)
      const sel = s.data.assets.se.select
      if (a) se(sel)
      if (s.step === 'solo' || s.step === 'bye') {
        if (a || b) close(s)
      } else if (s.step === 'pick') {
        const list = bagList(s)
        if (dir === 'up' || dir === 'down') s.cursor = Math.max(0, Math.min(list.length - 1, s.cursor + (dir === 'up' ? -1 : 1)))
        else if (a && list[s.cursor] !== undefined) {
          s.table.join(list[s.cursor])
          go(s, 'wait')
        } else if (b) close(s)
      } else if (s.step === 'wait') {
        if (a) s.table.start()
        else if (b) close(s)
      } else if (s.step === 'results') {
        if (!a) return
        if (s.page < 2) (s.page++, (s.wait = 30))
        else go(s, 'gained', 30)
      } else if (s.step === 'gained') {
        if (!a) return
        if (s.page + 1 < gainedPages(s.res, view(s)).length) (s.page++, (s.wait = 15))
        else go(s, 'again')
      } else if (s.step === 'again') {
        if (dir === 'up' || dir === 'down') s.cursor = dir === 'up' ? 0 : 1
        else if (b || (a && s.cursor === 1)) close(s)
        else if (a) {
          if (!bagList(s).length) {
            s.bye = s.data.assets.texts.noBerries
            s.table.leave()
            go(s, 'bye', 30)
          } else {
            s.table.again()
            if (s.table.phase === 'lobby') go(s, 'pick')
          }
        }
      }
    }
    const onUp = (e: KeyboardEvent): void => {
      if (st.current?.step === 'run' && isConfirmKey(e.keyCode)) st.current.table.key(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onUp)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onUp)
    }
  })

  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black">
      <canvas ref={canvas} width={SCREEN_W} height={SCREEN_H} className="aspect-[3/2] max-h-[92%] w-full max-w-[min(100%,138vh)]" style={{ imageRendering: 'pixelated' }} />
      <div className="mt-1 text-center text-xs text-slate-300">{tr('Flèches : choisir · A : valider / écraser · B : quitter', 'Arrows: choose · A: confirm / crush · B: leave')}</div>
    </div>
  )
}
