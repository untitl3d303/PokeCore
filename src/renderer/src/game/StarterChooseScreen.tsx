import { useEffect, useRef, useState } from 'react'
import type { StarterChooseView, StarterSprite } from '@shared/starterChoose'
import { tr } from '@shared/lang/tr'
import { GBA_FRAME_MS } from '@shared/gait'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'

interface Props {
  onChosen: (index: number) => void // 0, 1, 2 (ordre de la ROM) ; -1 = écran absent du cache
}

const W = 240
const H = 160
const SW = Math.ceil((H * 16) / 9) // écran 16/9 : la scène 240 x 160 au centre, décor prolongé par ses colonnes de bord
const EX = Math.floor((SW - W) / 2)
const CENTER = { x: 120, y: 64 } // le cercle et le monstre choisi viennent au centre (comme le jeu)

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => {
    const im = new Image()
    im.onload = () => ok(im)
    im.onerror = ko
    im.src = src
  })
}

// Trajet du cercle et du monstre choisis, de la Ball vers le centre : 4 px par image en x, 2 en y (comme le jeu).
function travelFrames(from: readonly number[]): number {
  return Math.max(Math.ceil(Math.abs(from[0] - CENTER.x) / 4), Math.ceil(Math.abs(from[1] - CENTER.y) / 2), 1)
}

// Image de l'animation `anim` à l'instant `frames` (en images GBA) : indice dans la bande du sprite.
function frameAt(s: StarterSprite, anim: number, frames: number): number {
  const a = s.anims[anim] ?? s.anims[0]
  const total = a.reduce((n, f) => n + Math.max(1, f.d), 0)
  let t = frames % total
  for (const f of a) {
    t -= Math.max(1, f.d)
    if (t < 0) return f.i
  }
  return a[0]?.i ?? 0
}

// Sac du Prof. Seko (Émeraude) : décor, balles, main, cercle et textes lus dans la ROM ; la balle désignée bouge.
// A : le monstre sort dans le cercle avec son cri, la question de la ROM, OUI / NON.
export default function StarterChooseScreen({ onChosen }: Props) {
  const [data, setData] = useState<StarterChooseView | null | undefined>(undefined)
  const [imgs, setImgs] = useState<Record<string, HTMLImageElement> | null>(null)
  const [sel, setSel] = useState(1) // la main commence au-dessus de la balle du milieu
  const [asking, setAsking] = useState(false)
  const [cursor, setCursor] = useState(0) // 0 = oui, 1 = non
  const [arrived, setArrived] = useState(false) // le cercle et le monstre sont au centre : la question peut s'afficher
  const [monImg, setMonImg] = useState<HTMLImageElement | null>(null)
  const [fronts, setFronts] = useState<(string | null)[]>([])
  const [names, setNames] = useState<string[]>([])
  const canvas = useRef<HTMLCanvasElement>(null)
  const chosen = useRef(onChosen)
  chosen.current = onChosen

  useEffect(() => {
    let alive = true
    void (async () => {
      const d = await window.api.getStarterChoose().catch(() => null)
      if (!alive) return
      setData(d)
      if (!d) return
      const entries = await Promise.all(Object.entries(d.images).map(async ([k, v]) => [k, await loadImage(v)] as const))
      const sp = await Promise.all(d.starters.map((n) => window.api.getBattleSprites(n, false).then((s) => s.front).catch(() => null)))
      const nm = await window.api.getNames().catch(() => null)
      if (!alive) return
      setImgs(Object.fromEntries(entries))
      setFronts(sp)
      setNames(d.starters.map((n) => nm?.species[n] ?? ''))
    })()
    return () => {
      alive = false
    }
  }, [])

  // pas de sac dans le cache : le script continue (aucun starter donné)
  useEffect(() => {
    if (data === null) chosen.current(-1)
  }, [data])

  // dessin : décor, balles (celle désignée bouge), main au-dessus de la balle désignée
  useEffect(() => {
    const cv = canvas.current
    const ctx = cv?.getContext('2d')
    if (!ctx || !data || !imgs) return
    ctx.imageSmoothingEnabled = false
    const bgImg = imgs['starter-bg.png']
    let raf = 0
    const t0 = performance.now()
    const draw = (): void => {
      const frames = Math.floor((performance.now() - t0) / GBA_FRAME_MS)
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, SW, H)
      for (let x = 0; x < EX; x++) ctx.drawImage(bgImg, 0, 0, 1, H, x, 0, 1, H)
      for (let x = EX + W; x < SW; x++) ctx.drawImage(bgImg, W - 1, 0, 1, H, x, 0, 1, H)
      ctx.translate(EX, 0)
      ctx.drawImage(bgImg, 0, 0)
      const ball = data.sprites.ball
      data.balls.forEach(([x, y], i) => {
        const f = frameAt(ball, i === sel && !asking ? 1 : 0, frames)
        ctx.drawImage(imgs[ball.file], f * ball.w, 0, ball.w, ball.h, x - ball.w / 2, y - ball.h / 2, ball.w, ball.h)
      })
      if (!asking) {
        const hand = data.sprites.hand
        const [bx, by] = data.balls[sel]
        const dy = data.hand[1] - data.balls[1][1] // main = balle - 32 (position de départ 120, 56 au-dessus de la balle 120, 88)
        ctx.drawImage(imgs[hand.file], frameAt(hand, 0, frames) * hand.w, 0, hand.w, hand.h, bx - hand.w / 2, by + dy - hand.h / 2, hand.w, hand.h)
      } else {
        const c = data.sprites.circle
        const from = data.balls[sel]
        const n = travelFrames(from)
        const k = Math.min(1, frames / n)
        const cx = from[0] + (CENTER.x - from[0]) * k
        const cy = from[1] + (CENTER.y - from[1]) * k
        const sc = 0.2 + 0.8 * k // le cercle et le monstre grossissent en route
        ctx.drawImage(imgs[c.file], 0, 0, c.w, c.h, cx - (c.w * sc) / 2, cy - (c.h * sc) / 2, c.w * sc, c.h * sc)
        if (monImg) ctx.drawImage(monImg, cx - (64 * sc) / 2, cy - (64 * sc) / 2, 64 * sc, 64 * sc)
      }
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [data, imgs, sel, asking, monImg])

  // monstre choisi : image chargée, puis cri et question à l'arrivée au centre (Task_AskConfirmStarter)
  useEffect(() => {
    setArrived(false)
    setMonImg(null)
    if (!asking || !data) return
    let alive = true
    const src = fronts[sel]
    if (src) void loadImage(src).then((im) => alive && setMonImg(im), () => undefined)
    const t = window.setTimeout(() => {
      if (!alive) return
      void audio.playCry(data.starters[sel])
      setArrived(true)
    }, travelFrames(data.balls[sel]) * GBA_FRAME_MS)
    return () => {
      alive = false
      window.clearTimeout(t)
    }
  }, [asking, sel, data, fronts])

  useEffect(() => {
    if (!data || !imgs) return
    const onKey = (e: KeyboardEvent): void => {
      const back = isBackKey(e)
      const ok = !back && isConfirmKey(e.keyCode)
      const d = menuDirection(e.keyCode)
      if (!asking) {
        if (d === 'left' || d === 'right') {
          setSel((s) => (s + (d === 'left' ? 2 : 1)) % 3)
          audio.se('select')
        } else if (ok) {
          audio.se('select')
          setCursor(0)
          setAsking(true)
        }
        return
      }
      if (!arrived) return // le monstre n'est pas encore au centre
      if (d === 'up' || d === 'down') setCursor((c) => 1 - c)
      else if (back || (ok && cursor === 1)) {
        audio.se('select')
        setAsking(false)
      } else if (ok) {
        audio.se('select')
        chosen.current(sel)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [data, imgs, asking, arrived, cursor, sel])

  if (!data || !imgs) return <div className="absolute inset-0 z-40 bg-black" />
  const pct = (v: number, of: number): string => `${(v / of) * 100}%`
  const box = 'absolute rounded border-4 border-slate-600 bg-white px-[2%] font-semibold text-slate-900'
  const font = { fontSize: `clamp(10px, calc(100cqw * ${(W / SW).toFixed(3)} * 0.026), 28px)` }
  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center bg-black">
      <div className="relative" style={{ aspectRatio: '16 / 9', width: 'min(100%, calc(100vh * 16 / 9))', containerType: 'inline-size' }}>
        <canvas ref={canvas} width={SW} height={H} className="absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />
        <div className="absolute inset-y-0" style={{ left: `${(EX / SW) * 100}%`, width: `${(W / SW) * 100}%` }}>
        {asking && arrived && names[sel] && (
          <div className={`${box} flex items-center justify-center`} style={{ left: pct(CENTER.x - 44, W), top: pct(8, H), width: pct(88, W), height: pct(20, H), ...font }}>
            {names[sel]}
          </div>
        )}
        <div className={`${box} flex items-center whitespace-pre-line`} style={{ left: pct(4, W), top: pct(118, H), width: pct(232, W), height: pct(38, H), ...font }}>
          {asking ? (arrived ? data.texts[1] : '') : data.texts[0]}
        </div>
        {asking && arrived && (
          <div className={`${box} flex flex-col justify-center px-[1%]`} style={{ left: pct(186, W), top: pct(70, H), width: pct(50, W), height: pct(40, H), ...font }}>
            {[tr('OUI', 'YES'), tr('NON', 'NO')].map((label, i) => (
              <button
                key={label}
                type="button"
                tabIndex={-1}
                onMouseEnter={() => setCursor(i)}
                onClick={() => {
                  audio.se('select')
                  if (i === 0) chosen.current(sel)
                  else setAsking(false)
                }}
                className="text-left"
              >
                {cursor === i ? '▶' : '  '} {label}
              </button>
            ))}
          </div>
        )}
        </div>
      </div>
    </div>
  )
}
