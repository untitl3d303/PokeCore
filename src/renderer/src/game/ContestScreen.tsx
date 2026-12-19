import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { AnimEngine } from '@shared/animEngine'
import { POS } from '@shared/contestLayout'
import { beginRound, chooseMoves, isOver, newContest, playTurn, type PlayerEntry } from '@shared/contest'
import type { ContestPayload } from '@shared/contestGfxTypes'
import type { Contest } from '@shared/contestState'
import { CONTESTANT_COUNT, moveOf } from '@shared/contestTypes'
import type { ContestSeKey } from '@shared/contestLayout'
import { CURTAIN_UP, eventBeats, idleStep, moveHearts, newView, stepBeat, type Beat, type ContestOutcome, type ContestView } from '@shared/contestShow'
import { audio } from '../audio'
import { buildContestRes, drawContest, SCREEN_H, SCREEN_W, type ContestRes, type Icon } from './contestDraw'
import { placeStyle } from './blenderText'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import MoveAnimation, { canPlayMove, type MoveAnimAssets } from './MoveAnimation'

export interface ContestOpen {
  slot: number // case d'équipe du concurrent
  category: number // 0 sang-froid, 1 beauté, 2 grâce, 3 intelligence, 4 robustesse
  rank: number // 0 normal, 1 super, 2 hyper, 3 maître
  gameCleared?: boolean
  fromScript?: boolean // inscription faite par le script du Hall : adversaires et jeu fini viennent du concours en cours
}
interface Props extends ContestOpen {
  onDone: (outcome: ContestOutcome | null) => void
}

const FRAME = 1000 / 60
const text = 'absolute whitespace-pre-line font-semibold leading-tight'

async function loadIcon(num: number, shiny: boolean): Promise<Icon | null> {
  const s = await window.api.getBattleSprites(num, shiny)
  const url = s.back ?? s.front
  if (!url) return null
  const im = new Image()
  await new Promise((ok, ko) => ((im.onload = ok), (im.onerror = ko), (im.src = url)))
  const c = document.createElement('canvas')
  c.width = im.width
  c.height = im.height
  const x = c.getContext('2d')!
  x.drawImage(im, 0, 0)
  return { w: im.width, h: im.height, px: x.getImageData(0, 0, im.width, im.height).data }
}

// Couleur du texte d'un concurrent : la palette de texte du jeu (cases 10 à 13 de la palette 15 du fond) si elle est dans l'image, sinon des teintes proches
const FALLBACK = ['#c02020', '#2050c0', '#208030', '#a06000']
const css = (c555: number): string => `rgb(${Math.round(((c555 & 31) * 255) / 31)},${Math.round((((c555 >> 5) & 31) * 255) / 31)},${Math.round((((c555 >> 10) & 31) * 255) / 31)})`

// Concours (Émeraude) : choix de l'attaque (haut/bas + A, B revient), puis les 5 appels rejoués avec les textes de la ROM ; rend ses places à l'appelant.
export default function ContestScreen({ slot, category, rank, gameCleared, fromScript, onDone }: Props) {
  const [data, setData] = useState<ContestPayload | null | undefined>(undefined)
  const [, setTick] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const view = useRef<ContestView | null>(null)
  const res = useRef<ContestRes | null>(null)
  const mons = useRef<(Icon | null)[]>([])
  const game = useRef<Contest | null>(null)
  const queue = useRef<{ beats: Beat[]; i: number; f: number; done: () => void } | null>(null)
  const waiter = useRef<((k: 'a' | 'b' | 'up' | 'down') => void) | null>(null)
  const pressA = useRef(false)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const dead = useRef(false)
  const payload = useRef<ContestPayload | null>(null)
  const lastMove = useRef(0)
  const assets = useRef<MoveAnimAssets | null>(null)
  const animIdle = useRef(true) // vrai : aucune animation d'attaque en cours (le temps « anim » n'attend pas)
  const [anim, setAnim] = useState<{ id: number; n: number } | null>(null)
  const animN = useRef(0)
  const startAnim = (id: number): void => {
    if (!assets.current || !canPlayMove(assets.current, id)) return
    animIdle.current = false
    setAnim({ id, n: ++animN.current })
  }
  const endAnim = (): void => {
    animIdle.current = true
    setAnim(null)
  }

  // animations d'attaque de la ROM : préparées en arrière-plan, le concours n'attend jamais après elles
  useEffect(() => {
    let alive = true
    void window.api
      .getMoveAnim()
      .then(async (a) => {
        if (!a || !alive) return
        let engine: AnimEngine | null = null
        try {
          const rom = await window.api.getRomBytes()
          if (rom) engine = AnimEngine.create(rom, a.data)
        } catch {
          engine = null
        }
        if (alive) assets.current = { ...a, engine }
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  const run = (beats: Beat[]): Promise<void> => new Promise((done) => (queue.current = { beats, i: 0, f: 0, done }))
  const key = (): Promise<'a' | 'b' | 'up' | 'down'> => new Promise((ok) => (waiter.current = ok))

  useEffect(() => {
    dead.current = false
    let cancelled = false
    void window.api.contestGet(slot, fromScript).then(async (p) => {
      if (cancelled) return
      if (!p) return doneRef.current(null)
      const c = newContest(p.data, { category: category as 0, rank, player: p.player as PlayerEntry, gameCleared: gameCleared ?? p.gameCleared, opponents: p.opponents }, Math.random)
      game.current = c
      res.current = buildContestRes(p.gfx)
      view.current = newView(c)
      mons.current = await Promise.all(c.mons.map((m, i) => loadIcon(m.species, i === c.player && p.shiny).catch(() => null)))
      if (cancelled) return
      payload.current = p
      setData(p)
      void drive(p, c)
    })
    return () => {
      cancelled = true
      dead.current = true
    }
  }, [])

  const moveName = (p: ContestPayload, n: number): string => (n > 0 && n < p.moveNames.length ? p.moveNames[n] : p.extraNames[n] ?? p.data.texts.invalidMove[moveOf(p.data, n).category] ?? '')

  // Choix de l'attaque : A ou B ouvre la liste, haut / bas pointe, A valide, B referme
  async function chooseMove(c: Contest, v: ContestView, p: ContestPayload): Promise<number> {
    const usable = c.mons[c.player].moves.map((m, i) => (m ? i : -1)).filter((i) => i >= 0)
    for (;;) {
      const k = await key()
      if (dead.current) return -1
      if (k !== 'a' && k !== 'b') continue
      v.mode = 'select'
      v.cursor = usable.includes(lastMove.current) ? lastMove.current : usable[0]
      void sound(p, 'select')
      for (;;) {
        const s = await key()
        if (dead.current) return -1
        const at = usable.indexOf(v.cursor)
        if (s === 'up' || s === 'down') {
          v.cursor = usable[(at + usable.length + (s === 'up' ? -1 : 1)) % usable.length]
          void sound(p, 'select')
        } else {
          void sound(p, 'select')
          v.mode = 'scene'
          if (s === 'a') return (lastMove.current = v.cursor)
          break
        }
      }
    }
  }

  async function drive(p: ContestPayload, c: Contest): Promise<void> {
    const v = view.current!
    const ctx = { data: p.data, moveName: (n: number) => moveName(p, n) }
    await run([CURTAIN_UP])
    while (!isOver(c) && !dead.current) {
      const ev = beginRound(c)
      await run(eventBeats(ev, c, ctx))
      const choice = ev.t === 'roundStart' && ev.playerCanAppeal ? await chooseMove(c, v, p) : 0
      if (dead.current) return
      chooseMoves(c, Math.max(0, choice))
      for (let i = 0; i < CONTESTANT_COUNT && !dead.current; i++) await run(playTurn(c).flatMap((e) => eventBeats(e, c, ctx)))
    }
    if (dead.current) return
    const f = c.finalResult!
    doneRef.current({ category: c.category, rank: c.rank, player: c.player, round1: [...c.round1], round2: f.round2, total: f.total, placing: f.placing, place: f.placing[c.player] })
  }

  const sound = async (p: ContestPayload | null, k: ContestSeKey): Promise<void> => {
    const n = p?.gfx.se[k]
    if (n != null) void audio.playSe(n)
  }
  const playRef = useRef((k: ContestSeKey): void => void sound(payload.current, k))

  // boucle à 60 images par seconde : les temps s'enchaînent, l'image est redessinée
  useEffect(() => {
    if (!data) return
    const ctx = canvas.current?.getContext('2d')
    const img = ctx?.createImageData(SCREEN_W, SCREEN_H)
    let raf = 0
    let last = performance.now()
    let acc = 0
    let n = 0
    const loop = (now: number): void => {
      acc += Math.min(now - last, 250)
      last = now
      while (acc >= FRAME) {
        acc -= FRAME
        const q = queue.current
        const v = view.current!
        if (q) {
          const b = q.beats[q.i]
          if (!b) {
            queue.current = null
            q.done()
          } else {
            if (q.f === 0 && b.se) playRef.current(b.se)
            if (q.f === 0 && b.anim) startAnim(b.anim)
            stepBeat(v, b, q.f)
            q.f++
            const skip = b.anim ? animIdle.current && q.f > 1 : b.talk && pressA.current && q.f > 12
            if (q.f >= b.frames || skip) {
              if (b.anim) endAnim()
              ;(q.i++, (q.f = 0), (pressA.current = false))
            }
          }
        }
        if (!q) pressA.current = false
        idleStep(v)
      }
      if (ctx && img && res.current && view.current && game.current) {
        const v = view.current
        const c = game.current
        const mv = v.mode === 'select' ? moveHearts(c.data, c.mons[c.player].moves[v.cursor]) : null
        drawContest(img.data, v, res.current, mons.current, mv)
        ctx.putImageData(img, 0, 0)
      }
      if (++n % 3 === 0) setTick((t) => t + 1) // le texte et les noms n'ont pas besoin des 60 images par seconde
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [data])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!data) return
      e.preventDefault()
      if (e.repeat && !menuDirection(e.keyCode)) return
      const dir = menuDirection(e.keyCode)
      if (isConfirmKey(e.keyCode)) {
        pressA.current = true
        waiter.current?.('a')
        waiter.current = null
      } else if (isBackKey(e)) {
        waiter.current?.('b')
        waiter.current = null
      } else if (dir === 'up' || dir === 'down') {
        waiter.current?.(dir)
        waiter.current = null
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const v = view.current
  const c = game.current
  if (!data || !v || !c) return <div className="absolute inset-0 z-40 bg-black" />
  const select = v.mode === 'select'
  const moves = c.mons[c.player].moves
  const effect = (m: number): number => moveOf(data.data, m).effect
  const textColor = (who: number): string => (data.gfx.bg.pal[15 * 16 + 10 + who] ? css(data.gfx.bg.pal[15 * 16 + 10 + who]) : FALLBACK[who])
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black">
      <div className="relative aspect-[3/2] max-h-[92%] w-full max-w-[min(100%,138vh)]">
        <canvas ref={canvas} width={SCREEN_W} height={SCREEN_H} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
        {anim && assets.current && (
          <MoveAnimation
            key={anim.n}
            assets={assets.current}
            moveId={anim.id}
            attacker={0}
            target={1}
            center={(side) => ({ x: POS[side === 0 ? 'mon' : 'judge'][0], y: POS[side === 0 ? 'mon' : 'judge'][1] })}
            sceneW={SCREEN_W}
            sceneH={SCREEN_H}
            species={[v.curMon >= 0 ? c.mons[v.curMon].species : null, null]}
            onMons={() => undefined}
            onDone={endAnim}
          />
        )}
        {v.curtain >= 120 &&
          c.mons.map((m, who) => (
            <div key={who} className={`${text} flex items-center`} style={{ ...placeStyle(144 + 4, v.order[who] * 40 + 1, 92, 14), color: textColor(who), fontSize: 'clamp(7px, 1.6vw, 17px)' }}>
              <span className="truncate">{m.nickname}</span>
              <span className="ml-auto truncate pl-1">/{m.trainer}</span>
            </div>
          ))}
        {!select && v.text && (
          <div className={`${text} flex items-center text-slate-900`} style={placeStyle(12, 118, 128, 36)}>
            {v.text}
          </div>
        )}
        {select && (
          <>
            {moves.map((m, i) => (
              <div key={i} className={`${text} text-white`} style={{ ...placeStyle(13, 88 + i * 16 + 1, 68, 14), fontSize: 'clamp(7px, 1.7vw, 18px)', opacity: m ? 1 : 0.4 }}>
                {m ? moveName(data, m) : '-'}
              </div>
            ))}
            <div className={`${text} text-white`} style={placeStyle(128, 88, 8, 16)}>/</div>
            <div className={`${text} text-white`} style={{ ...placeStyle(92, 120, 140, 34), fontSize: 'clamp(7px, 1.6vw, 16px)' }}>
              {moves[v.cursor] ? data.data.texts.effectDesc[effect(moves[v.cursor])] : ''}
            </div>
          </>
        )}
      </div>
      <div className="mt-1 text-center text-xs text-slate-300">{tr('Haut / bas : choisir · A : valider / continuer · B : revenir', 'Up / down: choose · A: confirm / continue · B: back')}</div>
    </div>
  )
}
