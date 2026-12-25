import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { Img } from '@shared/dsImg'
import type { DsUi } from '@shared/dsUi'
import { tr } from '@shared/lang/tr'
import { rowanPages, type RowanPage } from '@shared/rowanIntro'
import { CASE_H, type StarterArt, type StarterCaseData } from '@shared/starterCase'
import { ballHit, caseMenuHit, composeCase, initialCase, type CaseStage } from '@shared/starterCaseStage'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { getDialogStyle } from './dialogStyle'
import DsCanvas, { useArrowFrame } from './DsCanvas'
import { decodeDsImages, useDsSkinAlways } from './dsSkin'
import { isConfirmKey, menuDirection } from './menuNav'
import { useFit } from './RowanIntro'

// Choix du premier compagnon à Sinnoh : la mallette et ses trois Balls, sur un seul écran large.
// On ne peut pas en sortir sans choisir : « non » ramène aux Balls.

type Press = 'ok' | 'back' | 'left' | 'right' | 'up' | 'down' | { ball: number } | { menu: number }

interface Props {
  data: StarterCaseData<string>
  onDone: (pick: number) => void
  /** Images ou habillage impossibles à préparer : la liste de noms prend le relais. */
  onFail: () => void
}

const TICK = 1000 / 30
const GROW = 8

export default function StarterCaseScreen({ data, onDone, onFail }: Props) {
  const ui = useDsSkinAlways()
  const [art, setArt] = useState<StarterArt<Img> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    void decodeDsImages(data.art).then(
      (a) => alive && setArt(a as StarterArt<Img>),
      () => alive && setFailed(true)
    )
    return () => {
      alive = false
    }
  }, [data])
  const broken = failed || ui === null
  useEffect(() => {
    if (broken) onFail()
  }, [broken])
  return art && ui ? <Scene data={data} art={art} ui={ui} onDone={onDone} /> : <div data-menu-lock className="absolute inset-0 z-40 bg-black" />
}

function Scene({ data, art, ui, onDone }: { data: StarterCaseData<string>; art: StarterArt<Img>; ui: DsUi<Img>; onDone: (i: number) => void }) {
  const [stage, setStage] = useState(initialCase)
  const ref = useRef<CaseStage>(stage)
  const handler = useRef<((p: Press) => void) | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  const { k, dpr, width, left, top } = useFit()
  const arrow = useArrowFrame(!!stage.page?.waiting)

  useEffect(() => {
    let alive = true
    let ticks = 0
    const set = (patch: Partial<CaseStage>): void => {
      if (!alive) return
      ref.current = { ...ref.current, ...patch }
      setStage(ref.current)
    }
    ref.current = initialCase()
    // balancement de la Ball désignée et va-et-vient du curseur
    const idle = window.setInterval(() => {
      const s = ref.current
      if (s.view !== 'table' || s.cursor === null || s.preview) return
      ticks++
      set({ wobble: s.wobble + 1, bob: Math.round(3 * Math.sin((ticks / 16) * Math.PI)) })
    }, TICK)
    const wait = (n: number): Promise<void> => new Promise((r) => window.setTimeout(() => alive && r(), n * TICK))
    const next = (): Promise<Press> =>
      new Promise((resolve) => {
        handler.current = (p) => {
          handler.current = null
          resolve(p)
        }
      })
    const se = (id: number): void => void (id >= 0 && audio.playSe(id))
    // lettre à lettre, après ce qui est déjà à l'écran (kept) ; un appui finit la page d'un coup
    const type = ({ lines, kept }: RowanPage): Promise<void> =>
      new Promise((resolve) => {
        const total = [...lines.join('')].length
        let shown = kept
        const show = (): void => set({ page: { lines, shown, waiting: false } })
        const end = (): void => {
          window.clearInterval(timer)
          handler.current = null
          shown = total
          show()
          resolve()
        }
        const timer = window.setInterval(() => {
          if (!alive) return window.clearInterval(timer)
          if (++shown >= total) end()
          else show()
        }, getDialogStyle().speed)
        handler.current = (p) => (p === 'ok' || p === 'back' || (typeof p === 'object')) && end()
        show()
      })
    const say = async (text: string, hold: boolean): Promise<void> => {
      const pages = rowanPages(text)
      for (let i = 0; i < pages.length; i++) {
        await type(pages[i])
        if (i === pages.length - 1 && !hold) return
        set({ page: { ...ref.current.page!, waiting: true } })
        for (let p = await next(); p !== 'ok' && p !== 'back' && typeof p !== 'object'; p = await next());
        se(data.sounds.move)
      }
    }
    const pickBall = async (from: number): Promise<number> => {
      let cursor = from
      set({ view: 'table', cursor, wobble: 0 })
      for (;;) {
        const p = await next()
        if (typeof p === 'object' && 'ball' in p) {
          set({ cursor: p.ball, wobble: 0 })
          return p.ball
        }
        if (p === 'ok') return cursor
        const to = cursor + (p === 'left' ? -1 : p === 'right' ? 1 : 0)
        if (to === cursor || to < 0 || to >= art.balls.length) continue
        cursor = to
        se(data.sounds.move)
        set({ cursor, wobble: 0 })
      }
    }
    const confirm = async (): Promise<boolean> => {
      const options = [tr('Oui', 'Yes'), tr('Non', 'No')]
      let cursor = 0
      set({ menu: { options, cursor } })
      for (;;) {
        const p = await next()
        if (p === 'back') cursor = 1
        else if (typeof p === 'object' && 'menu' in p) cursor = p.menu
        else if (p !== 'ok') {
          if (p === 'up' || p === 'down') {
            cursor = 1 - cursor
            se(data.sounds.move)
            set({ menu: { options, cursor } })
          }
          continue
        }
        se(data.sounds.move)
        set({ menu: null })
        return cursor === 0
      }
    }
    const play = async (): Promise<void> => {
      set({ view: 'open', frame: 0 })
      await wait(8)
      se(data.sounds.open)
      for (let f = 0; f < art.open.length; f++) {
        set({ frame: f })
        await wait(2)
      }
      for (let f = 0; f < art.zoom.length; f++) {
        set({ view: 'zoom', frame: f })
        await wait(1)
      }
      set({ view: 'table' })
      await say(data.intro[0], true)
      await say(data.intro[1], false)
      let cursor = 0
      for (;;) {
        cursor = await pickBall(cursor)
        se(data.sounds.move)
        for (let i = 1; i <= GROW; i++) {
          set({ page: null, preview: { i: cursor, grow: i / GROW, frame: 0 } })
          await wait(1)
        }
        void audio.playCry(data.dex[cursor])
        await say(data.asks[cursor] ?? tr(`${data.names[cursor]} !\nTu prends celui-ci ?`, `${data.names[cursor]}!\nWill you take this one?`), false)
        if (await confirm()) return done.current(cursor)
        for (let i = GROW - 1; i >= 0; i--) {
          set({ page: null, preview: { i: cursor, grow: i / GROW, frame: 0 } })
          await wait(1)
        }
        set({ preview: null })
        set({ page: { lines: rowanPages(data.intro[1]).at(-1)!.lines, shown: 999, waiting: false } })
      }
    }
    // le son doit d'abord être passé à la ROM Platine ; l'attente est bornée
    void audio.whenReady(() => {}, 4000).then(async () => {
      if (alive) await play()
    })
    return () => {
      alive = false
      handler.current = null
      window.clearInterval(idle)
    }
  }, [data, art])

  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      const press: Press | null = isConfirmKey(e.keyCode) ? 'ok' : isBackKey(e) || e.key.toLowerCase() === 'b' ? 'back' : menuDirection(e.keyCode)
      // tout est retenu : ni Échap ni le menu ne font sortir du choix
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!press || (e.repeat && (press === 'ok' || press === 'back'))) return
      handler.current?.(press)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [])

  const image = useMemo(() => composeCase(art, ui, stage, arrow ?? 0, width), [art, ui, stage, arrow, width])

  const click = (e: ReactMouseEvent<HTMLDivElement>): void => {
    const s = ref.current
    const x = ((e.clientX - left) * dpr) / k
    const y = ((e.clientY - top) * dpr) / k
    if (s.menu) {
      const i = caseMenuHit(ui, s.menu.options, x, y, width)
      if (i >= 0) handler.current?.({ menu: i })
      return
    }
    const ball = s.view === 'table' && !s.preview && !s.page?.waiting ? ballHit(art, x, y, width) : -1
    handler.current?.(ball >= 0 ? { ball } : s.view === 'table' && s.cursor !== null && !s.preview ? 'down' : 'ok')
  }

  return (
    <div data-menu-lock data-starter-case className="absolute inset-0 z-40 cursor-pointer overflow-hidden bg-black" onClick={click}>
      <DsCanvas img={image} k={k} dpr={dpr} style={{ position: 'absolute', left, top: Math.max(0, top), height: (CASE_H * k) / dpr }} />
    </div>
  )
}
