import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { RoulettePayload } from '@shared/rouletteTypes'
import { answerRoulette, canEnterRoulette, newRoulette, rouletteMinBet, stepRoulette, type RouletteGame, type RouletteInput } from '@shared/rouletteGame'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { buildRouletteRes, drawRoulette, SCREEN_H, SCREEN_W, type RouletteRes } from './rouletteDraw'

interface Props {
  vars: number // VAR_0x8004 du script : bit 0 = table (0 : mise 1, 1 : mise 3), bit 7 = tarif spécial du jour
  onDone: (outOfCoins: boolean) => void
}

const FRAME = 1000 / 60
const rnd = (): number => Math.floor(Math.random() * 0x10000)
type Entry = 'poor' | 'special' | 'min' | 'play'

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => {
    const im = new Image()
    im.onload = () => ok(im)
    im.onerror = ko
    im.src = src
  })
}

// Roulette de la salle de jeux (Émeraude) : images, textes et règles de la ROM, une image toutes les 1/60 s.
// Touches : flèches = choisir la case / la colonne / la ligne, A = miser puis arrêter l'attente, B = refuser / quitter.
export default function RouletteScreen({ vars, onDone }: Props) {
  const [data, setData] = useState<RoulettePayload | null | undefined>(undefined)
  const [res, setRes] = useState<RouletteRes | null>(null)
  const [entry, setEntry] = useState<Entry>('min')
  const [, setTick] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<RouletteGame | null>(null)
  const input = useRef<RouletteInput>({})
  const cursor = useRef(0)
  const fanfareUntil = useRef(0)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const table = vars & 1
  const special = (vars & 0x80) !== 0

  useEffect(() => {
    void window.api.getRoulette().then(async (p) => {
      setData(p)
      if (!p) return doneRef.current(false) // données absentes : la roulette ne s'allume pas, le script continue
      const im = await loadImage(p.sprites)
      const c = document.createElement('canvas')
      c.width = im.width
      c.height = im.height
      const x = c.getContext('2d')!
      x.drawImage(im, 0, 0)
      setRes(buildRouletteRes(p.meta, { w: im.width, h: im.height, px: x.getImageData(0, 0, im.width, im.height).data }))
      const r = p.meta.rules
      setEntry(!canEnterRoulette(r, table, special, p.coins) ? 'poor' : special && table === 1 ? 'special' : 'min')
    })
  }, [table, special])

  // boucle à 60 images par seconde
  useEffect(() => {
    if (!data || !res || entry !== 'play') return
    const g = newRoulette(data.meta.rules, { table, special, coins: data.coins, hasShroomish: data.hasShroomish, hasTaillow: data.hasTaillow })
    game.current = g
    const ctx = canvas.current?.getContext('2d')
    const img = ctx?.createImageData(SCREEN_W, SCREEN_H)
    let raf = 0
    let last = performance.now()
    let acc = 0
    let phase = ''
    let shown: string | null = null
    let frame = 0
    let ended = false
    const loop = (now: number): void => {
      if (ended) return
      acc += Math.min(now - last, 250)
      last = now
      while (acc >= FRAME) {
        acc -= FRAME
        frame++
        const inp = { ...input.current, soundBusy: performance.now() < fanfareUntil.current }
        input.current = {}
        stepRoulette(g, inp, rnd)
        for (const ev of g.events) {
          if (ev === 'select') audio.se('select')
          else if (ev === 'bet' && data.se) void audio.playSe(data.se.bet)
          else if (ev === 'tick' && data.se) void audio.playSe(data.se.pin)
          else if ((ev === 'win' || ev === 'jackpot') && data.se) {
            fanfareUntil.current = performance.now() + 4000
            void audio.fanfare(ev === 'jackpot' ? data.se.jackpot : data.se.win).then((s) => (fanfareUntil.current = performance.now() + s * 1000))
          }
        }
        if (g.phase === 'end') {
          ended = true
          void window.api.setSlotCoins(g.coins).then(() => doneRef.current(g.outOfCoins))
          return
        }
      }
      if (g.phase !== phase || g.msg !== shown) {
        if (g.phase !== phase) cursor.current = 0
        phase = g.phase
        shown = g.msg
        setTick((t) => t + 1)
      }
      if (ctx && img) {
        drawRoulette(img.data, g, res, frame)
        ctx.putImageData(img, 0, 0)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [data, res, entry, table, special])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!data) return
      e.preventDefault()
      if (e.repeat) return
      const dir = menuDirection(e.keyCode)
      const a = isConfirmKey(e.keyCode)
      const b = isBackKey(e)
      if (entry !== 'play') {
        if (entry === 'poor') {
          if (a || b) doneRef.current(true)
        } else if (entry === 'special') {
          if (a || b) setEntry('min')
        } else if (dir === 'up' || dir === 'down') {
          cursor.current = 1 - cursor.current
          setTick((t) => t + 1)
        } else if (b || (a && cursor.current === 1)) doneRef.current(false)
        else if (a) setEntry('play')
        return
      }
      const g = game.current
      if (!g) return
      if (g.phase === 'ask') {
        if (dir === 'up' || dir === 'down') cursor.current = 1 - cursor.current
        else if (a) answerRoulette(g, cursor.current === 0)
        else if (b) answerRoulette(g, false)
        setTick((t) => t + 1)
        return
      }
      const i = input.current
      if (a) i.a = true
      else if (b) i.b = true
      else if (dir) i[dir] = true
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [data, entry])

  if (!data) return <div className="absolute inset-0 z-40" />
  const g = game.current
  const t = data.meta.texts
  const minBet = rouletteMinBet(data.meta.rules, table, special)
  const fill = (s: string): string => s.replace('{STR1}', String(g?.msg === 'won' ? g.payoutText : minBet))
  const msg = entry === 'poor' ? t.notEnough : entry === 'special' ? t.special : entry === 'min' ? t.minBet : g?.msg ? t[g.msg] : null
  const askYesNo = entry === 'min' || (entry === 'play' && g?.phase === 'ask')
  const pct = (v: number, of: number): string => `${(v / of) * 100}%`
  const box = 'absolute rounded border-4 border-slate-600 bg-white px-[2%] font-semibold text-slate-900 whitespace-pre-line'
  const tb = data.meta.textBox
  return (
    <div className={`absolute inset-0 z-40 flex flex-col items-center justify-center ${entry === 'play' ? 'bg-black' : ''}`}>
      <div className="relative aspect-[3/2] max-h-[92%] w-full max-w-[min(100%,138vh)]">
        {entry === 'play' && <canvas ref={canvas} width={SCREEN_W} height={SCREEN_H} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />}
        {msg && (
          <div className={`${box} flex items-center`} style={{ left: pct(tb.left * 8, SCREEN_W), top: pct(tb.top * 8, SCREEN_H), width: pct(tb.width * 8, SCREEN_W), height: pct(tb.height * 8, SCREEN_H), fontSize: 'clamp(10px, 2.4vw, 26px)' }}>
            {fill(msg)}
          </div>
        )}
        {askYesNo && (
          <div className={`${box} flex flex-col justify-center`} style={{ left: pct(180, SCREEN_W), top: pct(74, SCREEN_H), width: pct(54, SCREEN_W), height: pct(40, SCREEN_H), fontSize: 'clamp(10px, 2.4vw, 26px)' }}>
            {[tr('OUI', 'YES'), tr('NON', 'NO')].map((label, k) => (
              <div key={label}>
                {cursor.current === k ? '▶' : '  '} {label}
              </div>
            ))}
          </div>
        )}
      </div>
      {entry === 'play' && <div className="mt-1 text-center text-xs text-slate-300">{tr('Flèches : choisir · A : miser / continuer · B : quitter', 'Arrows: choose · A: bet / continue · B: quit')}</div>}
    </div>
  )
}
