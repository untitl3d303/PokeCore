import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { Img } from '@shared/dsImg'
import { tr } from '@shared/lang/tr'
import { runJohto } from '@shared/johtoIntroFlow'
import { runRowan, type RowanResult } from '@shared/rowanFlow'
import type { RowanData, RowanPayload } from '@shared/rowanIntro'
import { compose, initialStage, menuHit, SCREEN, sceneX, type Stage } from '@shared/rowanStage'
import type { DsUi } from '@shared/dsUi'
import { audio } from '../audio'
import { isBackKey } from './controls'
import ChoiceBox from './ChoiceBox'
import { DialogFrame, useBoxLook } from './DialogBox'
import DsCanvas, { useArrowFrame, useLoop } from './DsCanvas'
import { decodeDsImages, useDsSkinAlways } from './dsSkin'
import { isConfirmKey, menuDirection } from './menuNav'
import { createRowanIo, type Press } from './rowanIo'
import RowanTv from './RowanTv'

// Discours d'ouverture de Sinnoh (et de Johto, même écran) sur un seul écran large, agrandi par pixels entiers.
// Images, répliques, musique et cri viennent de la ROM Platine du joueur ; seule la saisie des noms est à nous.

interface Props {
  data: RowanPayload
  onDone: (result: RowanResult) => void
  /** Scène impossible à dessiner : la partie commence sans elle. */
  onFail: () => void
}

// L'image remplit la fenêtre : hauteur de la console agrandie par un nombre entier, largeur selon la fenêtre.
interface Fit {
  k: number
  dpr: number
  width: number // pixels de l'image
  left: number // place dans la fenêtre, en points d'écran entiers
  top: number
}
export function useFit(): Fit {
  const read = (): Fit => {
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(window.innerWidth * dpr)
    const h = Math.round(window.innerHeight * dpr)
    const k = Math.max(1, Math.floor(Math.min(w / SCREEN.w, h / SCREEN.h)))
    const width = Math.max(SCREEN.w, 2 * Math.ceil(w / k / 2))
    return { k, dpr, width, left: Math.round((w - width * k) / 2) / dpr, top: Math.round((h - SCREEN.h * k) / 2) / dpr }
  }
  const [s, set] = useState(read)
  useEffect(() => {
    const on = (): void => set(read())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return s
}
/** Lignes de la page, coupées aux lettres déjà écrites. */
const typed = (p: NonNullable<Stage['page']>): string => [...p.lines.join('\n')].slice(0, p.shown + p.lines.length - 1).join('')
const css = (img: Img, y: number): string => `rgb(${[...img.rgba.subarray(y * img.width * 4, y * img.width * 4 + 3)].join()})`

export default function RowanIntro({ data, onDone, onFail }: Props) {
  const ui = useDsSkinAlways()
  const [art, setArt] = useState<RowanData['art'] | null>(null)
  const [tv, setTv] = useState<RowanData['tv']>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    // l'émission est facultative : illisible, on s'en passe
    const show = data.tv
      ? decodeDsImages({ back: data.tv.back, text: data.tv.text, lines: data.tv.lines, frame: data.tv.frame }).then(
          (t) => ({ ...(t as RowanData['art'] & NonNullable<RowanData['tv']>), bgm: data.tv!.bgm }),
          () => null
        )
      : Promise.resolve(null)
    void Promise.all([decodeDsImages(data.art), show]).then(
      ([a, t]) => {
        if (!alive) return
        setTv(t)
        setArt(a as RowanData['art'])
      },
      () => alive && setFailed(true)
    )
    return () => {
      alive = false
    }
  }, [data])

  // rien à dessiner : la partie commence dans la chambre, sans blocage
  const broken = failed || ui === null
  useEffect(() => {
    if (broken) onFail()
  }, [broken])

  // un seul objet tant que rien ne change : un nouveau ferait repartir le discours du début
  const scene = useMemo(() => art && { ...data, art, tv }, [data, art, tv])

  return scene && ui ? <Scene data={scene} ui={ui} onDone={onDone} /> : <div data-menu-lock className="absolute inset-0 z-40 bg-black" />
}

function Scene({ data, ui, onDone }: { data: RowanData; ui: DsUi<Img>; onDone: (r: RowanResult) => void }) {
  const [stage, setStage] = useState(initialStage)
  const [name, setName] = useState<{ who: 'player' | 'rival'; value: string; def: string; done: (v: string) => void } | null>(null)
  const ref = useRef<Stage>(stage)
  const [watching, setWatching] = useState<RowanResult | null>(null) // discours fini, émission en cours
  const handler = useRef<((p: Press) => void) | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  const { k, dpr, width, left, top } = useFit()
  const arrow = useArrowFrame(!!stage.page?.waiting)

  useEffect(() => {
    let alive = true
    const set = (patch: Partial<Stage>): void => {
      if (!alive) return
      ref.current = { ...ref.current, ...patch }
      setStage(ref.current)
    }
    ref.current = initialStage()
    const io = createRowanIo({
      data,
      ui,
      alive: () => alive,
      stage: () => ref.current,
      set,
      press: (h) => (handler.current = h),
      askName: (who, def) =>
        new Promise((resolve) =>
          setName({
            who,
            def,
            value: def,
            done: (v) => {
              setName(null)
              resolve(v.trim().slice(0, 10) || def)
            }
          })
        )
    })
    // le son doit d'abord être passé à la ROM Platine ; l'attente est bornée
    void audio.whenReady(() => {}, 4000).then(async () => {
      if (!alive) return
      const result = data.johto
        ? await runJohto(io, data.texts, data.johto, data.pseudo, new Date().getHours())
        : await runRowan(io, data.texts, data.pseudo)
      if (!alive) return
      if (!data.tv) return done.current(result)
      handler.current = null
      setWatching(result)
    })
    return () => {
      alive = false
      handler.current = null
    }
  }, [data, ui])

  useEffect(() => {
    if (name || watching) return
    const key = (e: KeyboardEvent): void => {
      const press: Press | null = isConfirmKey(e.keyCode) ? 'ok' : isBackKey(e) || e.key.toLowerCase() === 'b' ? 'back' : menuDirection(e.keyCode)
      if (!press) return
      e.preventDefault()
      e.stopImmediatePropagation()
      // touche maintenue : seules les flèches se répètent, jamais la validation
      if (e.repeat && (press === 'ok' || press === 'back')) return
      handler.current?.(press)
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [name, watching])

  // affichage moderne (Paramètres > Style) : à Johto, boîte et menus au style de l'interface, posés par-dessus l'image
  const modern = useBoxLook() === 'hud' && !!data.johto
  const idle = data.johto?.idle
  const times = useMemo(() => idle?.map((s) => s.time), [idle])
  const pose = useLoop(times, !!stage.creature?.dance)
  // l'image n'est refaite que si elle change : pas à chaque lettre quand la boîte est posée par-dessus
  const { page, menu, ...scene } = stage
  const over = modern ? { page: null, menu: null, arrow: 0 } : { page, menu, arrow: arrow ?? 0 }
  const image = useMemo(() => {
    const creature = scene.creature?.dance && idle ? { ...scene.creature, ...idle[pose] } : scene.creature
    return compose(data.art, ui, { ...scene, creature, page: over.page, menu: over.menu }, over.arrow, width)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, ui, width, idle, pose, over.page, over.menu, over.arrow, scene.veil, scene.flash, scene.bg, scene.prof, scene.rival, scene.boy, scene.girl, scene.ball, scene.hint, scene.creature, scene.block])

  const click = (e: ReactMouseEvent<HTMLDivElement>): void => {
    if (name) return
    const s = ref.current
    const x = ((e.clientX - left) * dpr) / k - sceneX(width)
    if (s.menu) {
      if (modern) return // les boutons du menu répondent eux-mêmes
      const i = menuHit(s.menu, x, ((e.clientY - top) * dpr) / k)
      if (i >= 0) handler.current?.({ menu: i })
      return
    }
    // choix garçon / fille : à Sinnoh la fille est à gauche, à Johto c'est le garçon
    const picking = !s.page?.waiting && s.boy.a > 0 && s.girl.a > 0
    const girl = data.johto ? x >= SCREEN.w / 2 : x < SCREEN.w / 2
    handler.current?.(picking ? (girl ? 'girl' : 'boy') : 'ok')
  }

  if (watching && data.tv)
    return <RowanTv art={data.tv} bgm={data.tv.bgm} k={k} dpr={dpr} left={left} top={top} width={width} onDone={() => done.current(watching)} />

  return (
    // au-dessus et au-dessous de l'image : la couleur de sa première et de sa dernière ligne
    <div data-menu-lock data-rowan className="absolute inset-0 z-40 cursor-pointer overflow-hidden" style={{ background: `linear-gradient(${css(image, 0)} 50%, ${css(image, SCREEN.h - 1)} 50%)` }} onClick={click}>
      <DsCanvas img={image} k={k} dpr={dpr} style={{ position: 'absolute', left, top }} />
      {modern && stage.menu && (
        <div className="absolute left-[6%] top-[8%] z-20" onClick={(e) => e.stopPropagation()}>
          <ChoiceBox options={stage.menu.options} cursor={stage.menu.cursor} onHover={() => {}} onPick={(i) => handler.current?.({ menu: i })} />
        </div>
      )}
      {modern && stage.page && (
        <div className="pointer-events-none absolute inset-x-0 bottom-10 z-10 flex justify-center px-4">
          <div className="w-full max-w-3xl">
            <DialogFrame text={typed(stage.page)} waiting={stage.page.waiting} />
          </div>
        </div>
      )}
      {name && (
        <div className="absolute inset-x-[25%] cursor-default top-[30%] z-50 rounded-lg border-4 border-slate-700 bg-white p-3 text-slate-900 shadow-xl">
          <p className="mb-2 text-sm font-semibold">{name.who === 'player' ? tr('Ton nom', 'Your name') : tr('Le nom de ton rival', 'Your rival’s name')}</p>
          <input
            autoFocus
            value={name.value}
            maxLength={10}
            onChange={(e) => setName({ ...name, value: e.target.value })}
            onKeyDown={(e) => {
              // Entrée au clavier ; le bouton de validation de la manette envoie la touche « Interagir »
              if (e.key !== 'Enter' && !(!e.nativeEvent.isTrusted && isConfirmKey(e.keyCode))) return
              e.preventDefault()
              e.stopPropagation()
              if (!e.repeat) name.done(name.value)
            }}
            className="w-full rounded border-2 border-slate-400 px-2 py-1 text-lg font-bold outline-none focus:border-[var(--accent)]"
          />
          <button type="button" tabIndex={-1} onClick={() => name.done(name.value)} className="mt-2 rounded bg-[var(--accent)] px-3 py-1 text-sm font-bold text-white">
            OK
          </button>
        </div>
      )}
    </div>
  )
}
