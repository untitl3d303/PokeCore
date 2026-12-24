// L'émission de télé qui suit le discours de Sinnoh : noir, musique, apparition, puis un appui passe à la chambre.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Img } from '@shared/dsImg'
import { composeTv, TV_SCROLL, type RowanTvArt } from '@shared/rowanTv'
import { audio } from '../audio'
import { isBackKey } from './controls'
import DsCanvas from './DsCanvas'
import { isConfirmKey } from './menuNav'

const TICK = 100
// les temps du jeu, en millisecondes : silence, musique seule, puis fondus
const MUSIC_AT = 2000
const FADE_AT = 5000
const FADE = 400

interface Props {
  art: RowanTvArt<Img>
  bgm: number
  k: number
  dpr: number
  left: number
  top: number
  width: number
  onDone: () => void
}

export default function RowanTv({ art, bgm, k, dpr, left, top, width, onDone }: Props) {
  const [t, setT] = useState(0)
  // début de l'apparition et de la disparition, en ms
  const at = useRef({ now: 0, in: FADE_AT, out: Infinity, music: false, over: false })
  const done = useRef(onDone)
  done.current = onDone

  const press = (): void => {
    const s = at.current
    if (s.now < s.in) s.in = s.now // encore noir : on montre la télé tout de suite
    else if (s.now >= s.in + FADE && s.out === Infinity) s.out = s.now
  }

  useEffect(() => {
    const start = performance.now()
    const timer = window.setInterval(() => {
      const s = at.current
      s.now = performance.now() - start
      if (!s.music && (s.now >= MUSIC_AT || s.now >= s.in)) {
        s.music = true
        if (bgm >= 0) void audio.playSong(bgm, { loop: true, fadeMs: 0 })
      }
      if (s.now >= s.out + FADE && !s.over) {
        s.over = true
        audio.stopSong(400)
        done.current()
      }
      setT(s.now)
    }, TICK)
    const key = (e: KeyboardEvent): void => {
      if (!isConfirmKey(e.keyCode) && !isBackKey(e) && e.key.toLowerCase() !== 'b') return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) press()
    }
    window.addEventListener('keydown', key, true)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('keydown', key, true)
    }
  }, [bgm])

  const s = at.current
  const light = Math.max(0, Math.min(1, (t - s.in) / FADE, 1 - (t - s.out) / FADE))
  const image = useMemo(() => composeTv(art, (Math.max(0, t - s.in) / 1000) * TV_SCROLL, light), [art, t])

  return (
    <div data-menu-lock data-rowan className="absolute inset-0 z-40 cursor-pointer overflow-hidden bg-black" onClick={press}>
      <DsCanvas img={image} k={k} dpr={dpr} style={{ position: 'absolute', left: left + (((width - 256) / 2) * k) / dpr, top }} />
    </div>
  )
}
