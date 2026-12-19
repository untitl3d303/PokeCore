import { useEffect, useRef, useState } from 'react'
import { CLOCK_CENTER, periodMarks, startClockSet, stepClockSet, type ClockSet, type WallClockPayload } from '@shared/wallClock'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'

interface Props {
  mode: 'start' | 'view' // start : StartWallClock (régler, demande confirmation) ; view : Special_ViewWallClock (regarder)
  gender: 0 | 1 // couleur du cadran : garçon / fille (VAR_0x8004 du script)
  onDone: () => void
}

const W = 240
const H = 160

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => {
    const im = new Image()
    im.onload = () => ok(im)
    im.onerror = ko
    im.src = src
  })
}

// Horloge murale d'Émeraude : cadran, aiguilles et textes de la ROM ; les aiguilles montrent l'heure du PC
// (le temps du jeu suit le PC : src/shared/gameClock.ts). Régler = confirmer « Est-ce la bonne heure ? ».
export default function WallClockScreen({ mode, gender, onDone }: Props) {
  const [data, setData] = useState<WallClockPayload | null | undefined>(undefined)
  const [imgs, setImgs] = useState<{ bg: HTMLImageElement; hands: HTMLImageElement } | null>(null)
  const [now, setNow] = useState(() => new Date())
  // heure réglée (mode start) : les aiguilles suivent gauche / droite tenus, image par image comme le jeu
  const [clock, setClock] = useState<ClockSet>(() => startClockSet(new Date().getHours(), new Date().getMinutes()))
  const held = useRef({ left: false, right: false })
  const askingRef = useRef(false)
  const [asking, setAsking] = useState(false)
  const [cursor, setCursor] = useState(0) // 0 = oui, 1 = non
  askingRef.current = asking
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    void window.api.getWallClock(mode, gender).then(async (d) => {
      setData(d)
      if (d) setImgs({ bg: await loadImage(d.bg), hands: await loadImage(d.hands) })
    })
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [mode, gender])

  // 60 images par seconde : l'aiguille tourne tant qu'une flèche est tenue (clavier ou manette : elle émet des touches)
  useEffect(() => {
    if (mode !== 'start' || !data) return
    let last = performance.now()
    let acc = 0
    let raf = 0
    const loop = (t: number): void => {
      acc += Math.min(250, t - last)
      last = t
      let steps = 0
      while (acc >= 1000 / 60) {
        acc -= 1000 / 60
        steps++
      }
      if (steps > 0 && !askingRef.current) {
        const h = held.current
        const dir: -1 | 0 | 1 = h.right ? 1 : h.left ? -1 : 0
        setClock((c) => {
          let n = c
          for (let i = 0; i < steps; i++) n = stepClockSet(n, dir)
          return n.minuteAngle === c.minuteAngle && n.hours === c.hours && n.minutes === c.minutes ? c : n
        })
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const key = (down: boolean) => (e: KeyboardEvent): void => {
      const d = menuDirection(e.keyCode)
      if (d === 'left') held.current.left = down
      else if (d === 'right') held.current.right = down
    }
    const kd = key(true)
    const ku = key(false)
    const reset = (): void => {
      held.current = { left: false, right: false }
    }
    window.addEventListener('keydown', kd, true)
    window.addEventListener('keyup', ku, true)
    window.addEventListener('blur', reset)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', kd, true)
      window.removeEventListener('keyup', ku, true)
      window.removeEventListener('blur', reset)
    }
  }, [mode, data])

  // pas d'horloge dans le cache : le script continue sans écran
  useEffect(() => {
    if (data === null) onDone()
  }, [data, onDone])

  useEffect(() => {
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!ctx || !data || !imgs) return
    ctx.imageSmoothingEnabled = false
    const m = data.meta
    ctx.fillStyle = m.backdrop[gender]
    ctx.fillRect(0, 0, W, H)
    // marques AM / PM derrière le cadran (visibles par son trou), puis le cadran, puis les aiguilles
    const shownH = mode === 'start' ? clock.hours : now.getHours()
    const marks = periodMarks(shownH)
    for (const k of ['pm', 'am'] as const) {
      const h = m.hands[k]
      ctx.drawImage(imgs.hands, h.x, 0, h.w, h.h, CLOCK_CENTER.x + marks[k].x - h.w / 2, CLOCK_CENTER.y + marks[k].y - h.h / 2, h.w, h.h)
    }
    ctx.drawImage(imgs.bg, 0, 0)
    const ang = mode === 'start' ? { minute: clock.minuteAngle, hour: clock.hourAngle } : { minute: now.getMinutes() * 6, hour: (now.getHours() % 12) * 30 + Math.floor(now.getMinutes() / 10) * 5 }
    for (const k of ['minute', 'hour'] as const) {
      const h = m.hands[k]
      const a = ang[k] % 360
      const [dx, dy] = m.coords[a] ?? [0, 0]
      ctx.save()
      ctx.translate(CLOCK_CENTER.x + dx, CLOCK_CENTER.y + dy)
      ctx.beginPath()
      ctx.rect(-h.w / 2, -h.h / 2, h.w, h.h) // la console coupe l'image tournée à son carré
      ctx.clip()
      ctx.rotate((a * Math.PI) / 180)
      ctx.drawImage(imgs.hands, h.x, 0, h.w, h.h, -h.w / 2, -h.h / 2, h.w, h.h)
      ctx.restore()
    }
  }, [data, imgs, now, clock, mode, gender])

  useEffect(() => {
    if (!data) return
    const onKey = (e: KeyboardEvent): void => {
      const back = isBackKey(e)
      const ok = !back && isConfirmKey(e.keyCode)
      if (mode === 'view') {
        if (ok || back) onDone()
        return
      }
      if (!asking) {
        if (ok && !e.repeat && clock.minuteAngle % 6 === 0) {
          setCursor(0)
          setAsking(true)
        }
        return
      }
      const d = menuDirection(e.keyCode)
      if (d === 'up' || d === 'down') setCursor((c) => 1 - c)
      else if (back || (ok && cursor === 1)) {
        audio.se('select')
        setAsking(false)
      } else if (ok) {
        audio.se('select')
        onDone()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [data, mode, asking, cursor, onDone, clock.minuteAngle])

  if (!data) return <div className="absolute inset-0 z-40 bg-black" />
  const m = data.meta
  const pct = (v: number, of: number): string => `${(v / of) * 100}%`
  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center" style={{ background: m.backdrop[gender] }}>
      <div className="relative aspect-[3/2] max-h-full w-full max-w-[min(100%,150vh)]">
        <canvas ref={canvas} width={W} height={H} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
        {/* libellé du bouton A (fenêtre 6x2 tuiles en (24, 16)) */}
        <div
          className="absolute flex items-center font-bold"
          style={{ left: pct(192, W), top: pct(128, H), width: pct(48, W), height: pct(16, H), color: m.label.fg, textShadow: `1px 1px 0 ${m.label.shadow}`, fontSize: 'clamp(10px, 2.6vw, 28px)' }}
        >
          {mode === 'start' ? m.texts.confirm : m.texts.cancel}
        </div>
        {asking && (
          <>
            <div
              className="absolute flex items-center rounded border-4 border-slate-600 bg-white px-[2%] font-semibold text-slate-900"
              style={{ left: pct(20, W), top: pct(130, H), width: pct(200, W), height: pct(26, H), fontSize: 'clamp(10px, 2.6vw, 28px)' }}
            >
              {m.texts.question}
            </div>
            <div
              className="absolute flex flex-col justify-center rounded border-4 border-slate-600 bg-white px-[1%] font-semibold text-slate-900"
              style={{ left: pct(186, W), top: pct(70, H), width: pct(50, W), height: pct(40, H), fontSize: 'clamp(10px, 2.6vw, 28px)' }}
            >
              {[tr('OUI', 'YES'), tr('NON', 'NO')].map((label, i) => (
                <button
                  key={label}
                  type="button"
                  tabIndex={-1}
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => {
                    audio.se('select')
                    if (i === 0) onDone()
                    else setAsking(false)
                  }}
                  className="text-left"
                >
                  {cursor === i ? '▶' : '  '} {label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
