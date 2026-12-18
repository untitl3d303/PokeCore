import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { SlotPayload } from '@shared/slotMachine'
import { answerQuit, newSlotGame, slotDone, stepSlot, type SlotGame, type SlotInput } from '@shared/slotGame'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { drawSlot, type SlotImages } from './slotDraw'
import { SlotMenuLayer } from './slotMenuLayer'
import { SlotDisplayLayer } from './slotDisplayLayer'
import { loadReelTimeImages } from './slotReelTimeLayer'
import { showScene } from '@shared/slotDisplay'

interface Props {
  luck: number // chance de la machine (GetSlotMachineId, 0..5)
  onDone: () => void
}

const W = 240
const H = 160
const FRAME = 1000 / 60
const rnd = (): number => Math.floor(Math.random() * 0x10000)

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, ko) => {
    const im = new Image()
    im.onload = () => ok(im)
    im.onerror = ko
    im.src = src
  })
}

// Machine à sous de la salle de jeux (Émeraude) : images, sons, textes et règles de la ROM, une image toutes les 1/60 s.
// Touches : bas = +1 jeton, droite = mise de 3 (R), A = lancer / arrêter le rouleau suivant (maintenu : paiement rapide),
// Tab = fiche d'aide (SELECT), Maj = tout le gain d'un coup (START), B = quitter.
export default function SlotMachineScreen({ luck, onDone }: Props) {
  const [data, setData] = useState<SlotPayload | null | undefined>(undefined)
  const [imgs, setImgs] = useState<SlotImages | null>(null)
  const [, setTick] = useState(0) // textes : rafraîchis quand la phase change
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<SlotGame | null>(null)
  const input = useRef<SlotInput>({})
  const held = useRef(false)
  const info = useRef(false)
  const fanfareUntil = useRef(0)
  const cursor = useRef(0)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    void window.api.getSlotMachine(luck).then(async (p) => {
      setData(p)
      if (!p) return doneRef.current() // données absentes : la machine ne s'allume pas, le script continue
      const { menu, overlay, info: inf, symbols, digits, bolt } = p.images
      const [a, b, c, d, e, f] = await Promise.all([menu, overlay, inf ?? menu, symbols, digits, bolt ?? digits].map(loadImage))
      const rt = p.meta.gfx.reelTime && p.reelTimeImages ? await loadReelTimeImages(p.meta.gfx.reelTime, p.reelTimeImages) : null
      setImgs({ menu: a, overlay: b, info: inf ? c : null, symbols: d, digits: e, bolt: bolt ? f : null, live: new SlotMenuLayer(p.meta.gfx), display: p.meta.gfx.display ? new SlotDisplayLayer(p.meta.gfx.display) : null, reelTime: rt })
      game.current = newSlotGame(p.meta.rules, Math.max(0, Math.min(5, luck)), p.coins, rnd, p.meta.gfx.display, rt ? p.meta.gfx.reelTime : null)
    })
  }, [luck])

  // boucle à 60 images par seconde
  useEffect(() => {
    if (!data || !imgs) return
    let raf = 0
    let last = performance.now()
    let acc = 0
    let phase = ''
    let ended = false
    const se = data.meta.se
    const loop = (now: number): void => {
      const g = game.current
      if (!g || ended) return
      acc += Math.min(now - last, 250)
      last = now
      while (acc >= FRAME) {
        acc -= FRAME
        const fanfare = performance.now() < fanfareUntil.current
        const inp = { ...input.current, aHeld: held.current, start: input.current.start && !fanfare }
        input.current = {}
        if (info.current) continue // fiche d'aide ouverte : le jeu attend
        stepSlot(g, inp, rnd)
        for (const ev of g.events) {
          if (ev === 'bet') void audio.playSe(se.bet)
          else if (ev === 'stop') void audio.playSe(se.stop)
          else if (ev === 'pin' && !fanfare) void audio.playSe(se.pin)
          else if (ev === 'jackpot' || ev === 'win') {
            fanfareUntil.current = performance.now() + 4000
            void audio.fanfare(ev === 'jackpot' ? se.jackpot : se.win).then((s) => (fanfareUntil.current = performance.now() + s * 1000))
          }
        }
        if (slotDone(g)) {
          ended = true
          void window.api.setSlotCoins(g.coins).then(() => doneRef.current())
          return
        }
      }
      if (g.phase !== phase) {
        phase = g.phase
        cursor.current = 0
        setTick((t) => t + 1)
      }
      const ctx = canvas.current?.getContext('2d')
      if (ctx) drawSlot(ctx, g, data.meta.gfx, imgs, info.current)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [data, imgs])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const g = game.current
      if (!g) return
      e.preventDefault()
      if (info.current) {
        info.current = false // toute touche ferme la fiche ; la scène de l'écran repart du début
        const sc = g.disp.scene
        if (sc !== -1 && g.dmeta) showScene(g.disp, g.dmeta, sc)
        return
      }
      if (g.phase === 'quit') {
        const dir = menuDirection(e.keyCode)
        if (dir === 'up' || dir === 'down') cursor.current = 1 - cursor.current
        else if (isConfirmKey(e.keyCode)) answerQuit(g, cursor.current === 0)
        else if (isBackKey(e)) answerQuit(g, false)
        setTick((t) => t + 1)
        return
      }
      const dir = menuDirection(e.keyCode)
      const i = input.current
      if (isConfirmKey(e.keyCode)) {
        if (!e.repeat) i.a = true
        held.current = true
      } else if (isBackKey(e)) i.b = true
      else if (dir === 'down') i.down = true
      else if (dir === 'right') i.r = true
      else if (e.key === 'Shift') i.start = true
      else if (e.key === 'Tab' && g.phase === 'bet' && data?.images.info) info.current = true
    }
    const onUp = (e: KeyboardEvent): void => {
      if (isConfirmKey(e.keyCode)) held.current = false
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onUp)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onUp)
    }
  }, [data])

  if (!data) return <div className="absolute inset-0 z-40 bg-black" />
  const g = game.current
  const t = data.meta.texts
  const msg = g?.phase === 'quit' ? t.quit : g?.msg ? t[g.msg] : null
  const pct = (v: number, of: number): string => `${(v / of) * 100}%`
  const box = 'absolute rounded border-4 border-slate-600 bg-white px-[2%] font-semibold text-slate-900 whitespace-pre-line'
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black">
      <div className="relative aspect-[3/2] max-h-[92%] w-full max-w-[min(100%,138vh)]">
        <canvas ref={canvas} width={W} height={H} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
        {msg && (
          <div className={`${box} flex items-center`} style={{ left: pct(4, W), top: pct(118, H), width: pct(232, W), height: pct(38, H), fontSize: 'clamp(10px, 2.4vw, 26px)' }}>
            {msg}
          </div>
        )}
        {g?.phase === 'quit' && (
          <div className={`${box} flex flex-col justify-center`} style={{ left: pct(180, W), top: pct(74, H), width: pct(54, W), height: pct(40, H), fontSize: 'clamp(10px, 2.4vw, 26px)' }}>
            {[tr('OUI', 'YES'), tr('NON', 'NO')].map((label, k) => (
              <div key={label}>
                {cursor.current === k ? '▶' : '  '} {label}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="mt-1 text-center text-xs text-slate-300">
        {tr('↓ : +1 jeton · → : mise de 3 · A : lancer / arrêter · Tab : aide · Maj : gain d’un coup · B : quitter', '↓: +1 coin · →: bet 3 · A: spin / stop · Tab: help · Shift: collect all · B: quit')}
      </div>
    </div>
  )
}
