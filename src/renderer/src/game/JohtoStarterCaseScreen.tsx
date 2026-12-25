import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { Img } from '@shared/dsImg'
import type { DsUi } from '@shared/dsUi'
import { tr } from '@shared/lang/tr'
import { rowanPages, type RowanPage } from '@shared/rowanIntro'
import { CASE_H } from '@shared/starterCase'
import { caseMenuHit } from '@shared/starterCaseStage'
import { composeMachine, initialMachine, slotOf, spotHit, type JohtoCaseArt, type JohtoCaseData, type MachineStage } from '@shared/johtoStarterCase'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { getDialogStyle } from './dialogStyle'
import DsCanvas, { useArrowFrame } from './DsCanvas'
import { decodeDsImages, useDsSkinAlways } from './dsSkin'
import { isConfirmKey, menuDirection } from './menuNav'
import { useFit } from './RowanIntro'

// Choix du premier compagnon à Johto : la machine du labo et ses trois Balls, sur un seul écran large.
// Gauche / droite la font tourner ; la Ball de devant validée pose la question. « Non » ramène aux Balls.

type Press = 'ok' | 'back' | 'left' | 'right' | 'up' | 'down' | { slot: number } | { menu: number }

interface Props {
  data: JohtoCaseData<string>
  onDone: (pick: number) => void
  /** Images ou habillage impossibles à préparer : la liste de noms prend le relais. */
  onFail: () => void
}

const TICK = 1000 / 30
const GROW = 8

export default function JohtoStarterCaseScreen({ data, onDone, onFail }: Props) {
  const ui = useDsSkinAlways()
  const [art, setArt] = useState<JohtoCaseArt<Img> | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    void decodeDsImages(data.art).then(
      (a) => alive && setArt(a as JohtoCaseArt<Img>),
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

function Scene({ data, art, ui, onDone }: { data: JohtoCaseData<string>; art: JohtoCaseArt<Img>; ui: DsUi<Img>; onDone: (i: number) => void }) {
  const [stage, setStage] = useState(initialMachine)
  const ref = useRef<MachineStage>(stage)
  const handler = useRef<((p: Press) => void) | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  const { k, dpr, width, left, top } = useFit()
  const arrow = useArrowFrame(!!stage.page?.waiting)

  useEffect(() => {
    let alive = true
    let cursor = 0 // Ball de devant
    let looking = false // son contenu est montré
    const set = (patch: Partial<MachineStage>): void => {
      if (!alive) return
      ref.current = { ...ref.current, ...patch }
      setStage(ref.current)
    }
    ref.current = initialMachine()
    // balancement de la Ball regardée, sursauts pendant la question
    const idle = window.setInterval(() => {
      const s = ref.current
      if ((s.view === 'idle' && looking) || s.view === 'confirm') set({ frame: s.frame + 1 })
    }, TICK * 3)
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
        handler.current = (p) => (p === 'ok' || p === 'back' || typeof p === 'object') && end()
        show()
      })
    const say = async (text: string): Promise<void> => {
      const pages = rowanPages(text)
      for (let i = 0; i < pages.length; i++) {
        await type(pages[i])
        if (i === pages.length - 1) return
        set({ page: { ...ref.current.page!, waiting: true } })
        for (let p = await next(); p !== 'ok' && p !== 'back' && typeof p !== 'object'; p = await next());
      }
    }
    // la question, sur la dernière page : sa place reste à l'écran pendant Oui / Non
    const confirm = async (): Promise<boolean> => {
      const options = [tr('Oui', 'Yes'), tr('Non', 'No')]
      let at = 0
      set({ menu: { options, cursor: at } })
      for (;;) {
        const p = await next()
        if (p === 'back') at = 1
        else if (typeof p === 'object' && 'menu' in p) at = p.menu
        else if (p !== 'ok') {
          if (p === 'up' || p === 'down') {
            at = 1 - at
            se(data.sounds.move)
            set({ menu: { options, cursor: at } })
          }
          continue
        }
        se(data.sounds.move)
        set({ menu: null })
        return at === 0
      }
    }
    const run = async (view: MachineStage['view'], count: number, step: number, hold: number): Promise<void> => {
      for (let i = 0; i < count; i++) {
        set({ view, frame: step > 0 ? i : count - 1 - i })
        await wait(hold)
      }
    }
    // la créature de la Ball de devant : elle grandit dans son rond, crie, puis sa phrase
    const look = async (): Promise<void> => {
      looking = true
      set({ view: 'idle', frame: 0 })
      for (let i = 1; i <= GROW; i++) {
        set({ preview: { i: cursor, grow: i / GROW } })
        await wait(1)
      }
      void audio.playCry(data.dex[cursor])
    }
    const describe = (): Promise<void> =>
      say(data.looks[cursor] ?? tr(`Cette {#Ball} contient\n${data.names[cursor]} !`, `This {#Ball} holds\n${data.names[cursor]}!`))
    // place 1 (à droite) : la Ball suivante ; place 2 (à gauche) : la précédente
    const rotate = async (to: number): Promise<void> => {
      looking = false
      set({ preview: null, page: null })
      se(data.sounds.turn)
      await run('turn', art.turn.length, to === 1 ? -1 : 1, 1)
      cursor = (cursor + to) % 3
      await look()
    }
    const play = async (): Promise<void> => {
      await say(data.intro)
      let told = true // la phrase à l'écran est à jour
      for (;;) {
        if (!told) await describe()
        told = true
        const p = await next()
        const to = p === 'left' ? 1 : p === 'right' ? 2 : typeof p === 'object' && 'slot' in p ? p.slot : p === 'ok' ? 0 : -1
        if (to < 0) continue
        if (to > 0) {
          await rotate(to)
          told = false
          continue
        }
        if (!looking) {
          set({ page: null })
          await look()
          told = false
          continue
        }
        se(data.sounds.move)
        looking = false
        set({ preview: null, page: null })
        await run('zoom', art.zoom.length, 1, 1)
        set({ view: 'confirm', frame: 0, preview: { i: cursor, grow: 1 } })
        await say(data.asks[cursor] ?? tr(`${data.names[cursor]} !\nTu prends celui-ci ?`, `${data.names[cursor]}!\nWill you take this one?`))
        if (await confirm()) break
        set({ preview: null, page: null })
        await run('zoom', art.zoom.length, -1, 1)
        looking = true
        set({ view: 'idle', frame: 0, preview: { i: cursor, grow: 1 } })
        told = false
      }
      se(data.sounds.choose)
      set({ page: null, preview: null })
      se(data.sounds.open)
      for (let i = 0; i < art.open.length; i++) {
        set({ view: 'open', frame: i, flash: Math.max(0, (i / art.open.length - 0.65) / 0.35) })
        await wait(2)
      }
      set({ flash: 1 })
      await wait(6)
      done.current(cursor)
    }
    // le son doit d'abord être passé à la ROM HeartGold ; l'attente est bornée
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

  const image = useMemo(() => composeMachine(art, ui, stage, arrow ?? 0, width), [art, ui, stage, arrow, width])

  const click = (e: ReactMouseEvent<HTMLDivElement>): void => {
    const s = ref.current
    const x = ((e.clientX - left) * dpr) / k
    const y = ((e.clientY - top) * dpr) / k
    if (s.menu) {
      const i = caseMenuHit(ui, s.menu.options, x, y, width)
      if (i >= 0) handler.current?.({ menu: i })
      return
    }
    const slot = s.view === 'idle' ? spotHit(data.spots, x, y, width) : -1
    handler.current?.(slot >= 0 ? { slot } : 'ok')
  }

  return (
    <div data-menu-lock data-starter-case className="absolute inset-0 z-40 cursor-pointer overflow-hidden bg-black" onClick={click}>
      <DsCanvas img={image} k={k} dpr={dpr} style={{ position: 'absolute', left, top: Math.max(0, top), height: (CASE_H * k) / dpr }} />
    </div>
  )
}
