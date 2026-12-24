// Résultats du concours (écran du Hall après la dernière manche), comme la console : fond qui défile, titre du concours, étoiles et cœurs des deux
// manches, barres qui se remplissent, places, gagnant mis en valeur, bandeau avec le monstre et les confettis. Les images viennent de la ROM
// (contest.json, champ hall : contestHall) ; les points viennent du concours joué (processus principal : session) ; le déroulé est dans shared/contestResultsShow.
import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { ContestHallPayload } from '@shared/contestHallGfx'
import type { ContestSession } from '@shared/contestHall'
import { BOX_Y, computeResults, ResultsShow } from '@shared/contestResultsShow'
import { audio } from '../audio'
import { buildResultsRes, drawResults, H, W, type Img, type ResultsRes } from './contestResultsDraw'
import { isConfirmKey } from './menuNav'
import { isBackKey } from './controls'
import { placeStyle } from './blenderText'

const FRAME = 1000 / 60
const NAME_ROWS = [0, 1, 2, 3]
const css = (c: number): string => `rgb(${Math.round(((c & 31) * 255) / 31)},${Math.round((((c >> 5) & 31) * 255) / 31)},${Math.round((((c >> 10) & 31) * 255) / 31)})`

async function loadImg(url: string | null | undefined): Promise<Img | null> {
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

interface Loaded {
  hall: ContestHallPayload
  s: ContestSession
  res: ResultsRes
  show: ResultsShow
  icons: (Img | null)[]
  winner: Img | null
}

export default function ContestResultsScreen({ onDone }: { onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [data, setData] = useState<Loaded | null>(null)
  const [, setTick] = useState(0)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const [hall, r] = await Promise.all([window.api.contestHall(), window.api.contestResults()])
      if (cancelled) return
      const o = r?.session.outcome
      if (!hall || !r || !o) return doneRef.current()
      const s = r.session
      const g = hall.hall.results
      const winner = Math.max(0, o.placing.indexOf(0))
      const icons = await Promise.all(s.names.map((n) => window.api.getMonIcon(n.species, n.form).then(loadImg).catch(() => null)))
      const sprites = await window.api.getBattleSprites(s.names[winner].species, s.names[winner].shiny, { form: s.names[winner].form }).catch(() => null)
      const winImg = await loadImg(sprites?.front).catch(() => null)
      if (cancelled) return
      void audio.playSong(g.sounds.music, { loop: true, fadeMs: 150 })
      const show = new ResultsShow(o, computeResults(o), g.texts, s.names, { se: (k) => void audio.playSe(g.sounds[k]), cry: () => void audio.playCry(s.names[winner].species) }, (t) => t.length * 6)
      setData({ hall, s, res: buildResultsRes(g, o.category, o.rank), show, icons, winner: winImg })
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!data) return
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const img = ctx.createImageData(W, H)
    let raf = 0
    let last = performance.now()
    let acc = 0
    let n = 0
    const loop = (now: number): void => {
      acc += Math.min(now - last, 250)
      last = now
      while (acc >= FRAME) {
        acc -= FRAME
        data.show.step()
        if (data.show.v.over) return doneRef.current()
      }
      drawResults(img.data, data.show.v, data.res, { icons: data.icons, winner: data.winner })
      ctx.putImageData(img, 0, 0)
      if (++n % 3 === 0) setTick((t) => t + 1)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [data])

  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      e.preventDefault()
      if (isConfirmKey(e.keyCode) || isBackKey(e)) data?.show.press()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [data])

  if (!data) return <div className="absolute inset-0 z-30 bg-black" />
  const v = data.show.v
  const wp = data.hall.hall.results.windowPal
  const o = data.s.outcome!
  const text = 'absolute whitespace-pre-line font-semibold leading-none'
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black">
      <div className="relative aspect-[3/2] max-h-[96%] w-full max-w-[min(100%,144vh)]">
        <canvas ref={canvas} width={W} height={H} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
        {v.fade < 8 &&
          NAME_ROWS.map((i) => (
            <div key={i} className={`${text} flex items-center overflow-hidden`} style={{ ...placeStyle(56, (4 + 3 * i) * 8 + 1, 96, 14), color: css(wp[i === o.player ? 2 : 1]), fontSize: 'clamp(7px, 1.55vw, 16px)', textShadow: `1px 1px 0 ${css(wp[8])}` }}>
              <span className="truncate" style={{ width: '50%' }}>{data.s.names[i].nickname}</span>
              <span className="truncate">/{data.s.names[i].trainer}</span>
            </div>
          ))}
        {v.box.state !== 'off' && (
          <div className={`${text} flex items-center justify-center text-center`} style={{ ...placeStyle(v.box.x - 32 + 8, BOX_Y - 16 + 8, v.box.width * 8, 16), color: css(wp[12]), fontSize: 'clamp(7px, 1.6vw, 17px)', textShadow: `1px 1px 0 ${css(wp[8])}`, whiteSpace: 'nowrap' }}>
            {v.box.text}
          </div>
        )}
      </div>
      <div className="mt-1 text-center text-xs text-slate-300">{v.winnerOn || v.box.text ? tr('A : continuer', 'A: continue') : ''}</div>
    </div>
  )
}
