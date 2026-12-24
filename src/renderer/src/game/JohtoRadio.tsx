// Radio de Johto : onglet en bas à droite (place de la montre de Sinnoh), puis les deux écrans de la ROM.
// Souris : tourner le cadran. Clavier : flèches, Entrée (préréglages), Échap.
import { useEffect, useRef, useState } from 'react'
import { radioAt, radioBands, radioInDial, radioStatic, type RadioOpen, type RadioShowData } from '@shared/johtoRadio'
import type { ScriptState } from '@shared/scriptVm'
import { sinnohFlag } from '@shared/sinnohFlags'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { getPlayRegion } from './neighbors'
import { radioMusic, setRadioMusic } from './johtoRadioState'

const RADIO_CARD = 0x8a
const HEARD_BUENA = 0xab6 // drapeau du jour : le mot de passe a été entendu
const LINE_MS = 1100

interface Props {
  hidden: boolean
  story: () => ScriptState | null
  at: () => { group: number; index: number } | null
}

// réglage gardé d'une ouverture à l'autre, comme le jeu
let needle = { x: 128, y: 92 }

export default function JohtoRadio({ hidden, story, at }: Props) {
  const [owned, setOwned] = useState(false)
  const [open, setOpen] = useState(false)
  const read = useRef(story)
  read.current = story

  useEffect(() => {
    const id = window.setInterval(() => setOwned((getPlayRegion() as string) === 'johto' && !!read.current()?.flags.includes(sinnohFlag(RADIO_CARD))), 500)
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    if (hidden) setOpen(false)
  }, [hidden])

  if (hidden || !owned) return null
  return open ? (
    <Radio story={story} at={at} close={() => setOpen(false)} />
  ) : (
    <button
      type="button"
      tabIndex={-1}
      onClick={(e) => {
        e.currentTarget.blur()
        audio.se('select')
        setOpen(true)
      }}
      className="absolute bottom-0 right-0 z-10 cursor-pointer rounded-tl-lg border-2 border-b-0 border-r-0 border-slate-500 bg-slate-800/90 px-4 py-2 text-sm text-slate-100 hover:bg-slate-700"
    >
      {tr('Radio', 'Radio')}
    </button>
  )
}

function Radio({ story, at, close }: Omit<Props, 'hidden'> & { close: () => void }) {
  const [data, setData] = useState<RadioOpen | null>(null)
  const [failed, setFailed] = useState(false)
  const [pos, setPos] = useState(needle)
  const [show, setShow] = useState<RadioShowData | null>(null)
  const [shown, setShown] = useState<string[]>([])
  const tuned = useRef<{ station: number; strength: number } | null>(null)
  const turn = useRef(0) // chaque nouvelle demande annule les précédentes
  const last = useRef<Record<number, number>>({})
  const timer = useRef(0)
  const playing = useRef(false) // vrai air d'émission (ni jingle ni publicité) : il survit à la fermeture

  const later = (ms: number, f: () => void, mine: number): void => {
    timer.current = window.setTimeout(() => mine === turn.current && f(), ms)
  }
  const sound = (music: number | null, s: RadioShowData): void => {
    if (music === null) return
    setRadioMusic(s.effect)
    void audio.radioPlay(music)
  }

  /** Fait défiler des lignes, deux à la fois, puis passe à la suite. */
  const scroll = (all: string[], mine: number, then: () => void, i = 0): void => {
    if (i >= all.length) return later(LINE_MS * 2, then, mine)
    const line = tuned.current?.strength === 1 ? radioStatic(all[i]) : all[i]
    setShown((old) => [...old.slice(-1), line])
    later(LINE_MS, () => scroll(all, mine, then, i + 1), mine)
  }

  const play = async (station: number, ads = false): Promise<void> => {
    const mine = ++turn.current
    window.clearTimeout(timer.current)
    playing.current = false
    const where = at()
    const s = where && ((await window.api.johtoScene({ kind: 'radio', what: 'show', ...where, station, ads, last: last.current[station] }).catch(() => null)) as unknown as RadioShowData | null)
    if (mine !== turn.current) return
    if (!s) {
      setShow(null)
      return setShown([tr('Que des parasites...', 'Only static...')])
    }
    setShow((old) => (ads && old ? { ...old, title: s.title, host: s.host } : s))
    playing.current = !ads && s.music !== null && s.music >= 0
    // une publicité coupe la musique
    sound(s.music, ads ? { ...s, effect: null } : s)
    scroll(s.lines, mine, () => {
      if (s.heard) {
        const st = story()
        if (st && !st.flags.includes(sinnohFlag(HEARD_BUENA))) {
          st.flags.push(sinnohFlag(HEARD_BUENA))
          void window.api.setStory(st)
        }
      }
      const jingle = s.jingle
      if (!jingle) return void (s.lines.length && play(station))
      playing.current = false
      setRadioMusic(null)
      void audio.radioPlay(jingle.music)
      setShown([])
      scroll(jingle.lines, mine, () => later(2000, () => void play(station, true), mine))
    })
  }

  const tune = (x: number, y: number): void => {
    if (!data || !radioInDial(data.hits, x, y)) return
    needle = { x, y }
    setPos(needle)
    const got = radioAt(data.area, data.hits, x, y)
    const before = tuned.current
    tuned.current = got
    if (got?.station === before?.station) return
    if (got) return void play(got.station)
    turn.current++
    window.clearTimeout(timer.current)
    playing.current = false
    setShow(null)
    setShown([])
    setRadioMusic(null)
    void audio.radioPlay(-1)
  }

  // ouverture : images et cadran, puis la fréquence déjà réglée
  useEffect(() => {
    const where = at()
    let alive = true
    void (where ? window.api.johtoScene({ kind: 'radio', what: 'open', ...where }) : Promise.resolve(null))
      .catch(() => null)
      .then((d) => {
        if (!alive) return
        if (d) setData(d as unknown as RadioOpen)
        else setFailed(true)
      })
    return () => {
      alive = false
      turn.current++
      window.clearTimeout(timer.current)
    }
  }, [])
  useEffect(() => {
    if (!data) return
    tuned.current = null
    const got = radioAt(data.area, data.hits, needle.x, needle.y)
    if (got) tune(needle.x, needle.y)
    else if (radioMusic()) audio.radioOff(true)
  }, [data])

  const leave = (): void => {
    // la radio continue seulement sur une émission qui a son propre air
    if (!playing.current) audio.radioOff(true)
    audio.se('select')
    close()
  }

  const preset = (n: number): void => {
    const d = data && radioBands(data.area, data.hits)[n * 2]
    if (d) tune(d.x, d.y)
    else if (data && (data.area === 'rocket' || data.area === 'mahogany' || data.area === 'alph')) {
      const b = radioBands(data.area, data.hits)[0]
      tune(b.x, b.y)
    }
  }
  const nextPreset = (): void => {
    const n = data ? Math.max(1, radioBands(data.area, data.hits).length / 2) : 1
    preset(tuned.current ? (tuned.current.station + 1) % n : 0)
  }

  const keys = useRef((_: KeyboardEvent): void => {})
  keys.current = (e) => {
    e.preventDefault()
    e.stopImmediatePropagation()
    if (isBackKey(e)) return leave()
    if (isConfirmKey(e.keyCode)) return void (e.repeat || nextPreset())
    const dir = menuDirection(e.keyCode)
    if (dir) tune(pos.x + (dir === 'left' ? -4 : dir === 'right' ? 4 : 0), pos.y + (dir === 'up' ? -4 : dir === 'down' ? 4 : 0))
  }
  useEffect(() => {
    const on = (e: KeyboardEvent): void => keys.current(e)
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  }, [])

  const drag = (e: React.PointerEvent<HTMLDivElement>): void => {
    if (e.type !== 'pointerdown' && !(e.buttons & 1)) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = Math.round(((e.clientX - r.left) * 256) / r.width)
    const y = Math.round(((e.clientY - r.top) * 192) / r.height)
    const button = data?.hits.buttons.findIndex((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) ?? -1
    if (button < 0) tune(x, y)
    else if (e.type === 'pointerdown') preset(button)
  }

  // position en pixels de l'écran DS (256 x 192)
  const box = (x: number, y: number, w: number, h: number): React.CSSProperties => ({ position: 'absolute', left: `${x / 2.56}%`, top: `${y / 1.92}%`, width: `${w / 2.56}%`, height: `${h / 1.92}%` })
  const text = 'overflow-hidden whitespace-nowrap font-mono leading-[1.3] text-slate-800 [font-size:4.6cqw] [text-shadow:0.3cqw_0.3cqw_0_#cbd5e1]'
  const screen: React.CSSProperties = { position: 'relative', width: 'min(100cqw - 16px, (100cqh - 70px) * 2 / 3)', aspectRatio: '4 / 3', containerType: 'inline-size', flex: 'none' }
  const img = (png: string): React.ReactNode => <img src={`data:image/png;base64,${png}`} alt="" draggable={false} className="absolute inset-0 h-full w-full [image-rendering:pixelated]" />

  return (
    <div className="fixed inset-0 z-40 flex select-none flex-col items-center justify-center gap-1 bg-black/90 [container-type:size]">
      {!data && <p className="text-slate-200">{failed ? tr('La radio ne peut pas être affichée.', 'The radio cannot be shown.') : tr('Allumage...', 'Turning on...')}</p>}
      {data && (
        <>
          <div style={screen} className="bg-black">
            {img(data.art.top)}
            <div style={box(32, 127, 128, 18)} className={text}>{show?.host}</div>
            <div style={box(14, 150, 232, 36)} className={text}>
              {shown.map((l, i) => (
                <div key={i} className="[font-size:3.5cqw] [line-height:1.4]">{l}</div>
              ))}
            </div>
          </div>
          <div style={screen} className="cursor-pointer bg-black" onPointerDown={drag} onPointerMove={drag}>
            {img(data.art.bottom)}
            <div style={box(40, 7, 176, 18)} className={`${text} text-center`}>{show?.title}</div>
            {data.art.cursor ? (
              <img
                src={`data:image/png;base64,${data.art.cursor.png}`}
                alt=""
                draggable={false}
                className="absolute [image-rendering:pixelated]"
                style={{ left: `${(pos.x + data.art.cursor.x) / 2.56}%`, top: `${(pos.y + data.art.cursor.y) / 1.92}%` }}
                onLoad={(e) => (e.currentTarget.style.width = `${e.currentTarget.naturalWidth / 2.56}%`)}
              />
            ) : (
              <div style={box(pos.x - 4, pos.y - 4, 8, 8)} className="rounded-full border-2 border-red-500" />
            )}
          </div>
        </>
      )}
      <div className="flex items-center gap-4 text-sm text-slate-300">
        <span>{tr('Cliquer ou flèches : régler · Entrée : chaîne suivante', 'Click or arrows: tune · Enter: next station')}</span>
        <button type="button" tabIndex={-1} onClick={leave} className="cursor-pointer rounded-lg bg-slate-700 px-3 py-1 text-slate-100 hover:bg-slate-600">
          {tr('Fermer (Échap)', 'Close (Esc)')}
        </button>
      </div>
    </div>
  )
}
