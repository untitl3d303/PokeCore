import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { KantoSlotPayload } from '@shared/kantoSlotTypes'
import { answerKantoQuit, kantoDone, keptCoins, newKantoGame, stepKanto, type KantoInput } from '@shared/kantoSlotGame'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { drawKanto, KantoMachineLayer, type KantoImages } from './kantoSlotDraw'

interface Props {
  data: KantoSlotPayload
  luck: number // chance de la machine (GetRandomSlotMachineId, 0..5)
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

// Machine à sous du casino de Céladopole : mêmes commandes que celle d'Émeraude (bas = +1 jeton, droite = mise de 3,
// A = lancer / arrêter, Tab = fiche des gains, Maj = tout le gain d'un coup, B = quitter).
// Pas de symbole « rejouer » ni de bonus dans ces jeux.
// Les jetons sont écrits dans la sauvegarde dès qu'ils changent : quitter en pleine partie ne perd que la mise jouée.
export default function KantoSlotScreen({ data, luck, onDone }: Props) {
  const [imgs, setImgs] = useState<KantoImages | null>(null)
  const [, setTick] = useState(0) // textes : rafraîchis quand la phase change
  const canvas = useRef<HTMLCanvasElement>(null)
  const [game] = useState(() => newKantoGame(data.meta.rules, luck, data.coins))
  const input = useRef<KantoInput>({})
  const held = useRef(false)
  const fanfareUntil = useRef(0)
  const cursor = useRef(0)
  const saved = useRef(data.coins)
  const writing = useRef<Promise<void>>(Promise.resolve())
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  const persist = (): void => {
    const coins = keptCoins(game)
    if (coins === saved.current) return
    saved.current = coins
    writing.current = writing.current.then(() => window.api.setSlotCoins(coins)).catch(() => undefined)
  }

  useEffect(() => {
    const { symbols, digits, fairy, help } = data.images
    void Promise.all([symbols, digits, fairy, help].map(loadImage)).then(([a, b, c, d]) => setImgs({ symbols: a, digits: b, fairy: c, help: d }))
  }, [data])

  // boucle à 60 images par seconde
  useEffect(() => {
    if (!imgs) return
    const machine = new KantoMachineLayer(data.meta.gfx)
    const se = data.meta.se
    let raf = 0
    let last = performance.now()
    let acc = 0
    let phase = ''
    let ended = false
    const loop = (now: number): void => {
      if (ended) return
      acc += Math.min(now - last, 250)
      last = now
      while (acc >= FRAME) {
        acc -= FRAME
        const inp = { ...input.current, aHeld: held.current, fanfare: performance.now() < fanfareUntil.current }
        input.current = {}
        stepKanto(game, inp, rnd)
        for (const ev of game.events) {
          if (ev === 'jackpot' || ev === 'win') {
            fanfareUntil.current = performance.now() + 4000
            void audio.fanfare(se[ev]).then((s) => (fanfareUntil.current = performance.now() + s * 1000))
          } else void audio.playSe(se[ev])
        }
        persist()
        if (kantoDone(game)) {
          ended = true
          void writing.current.then(() => doneRef.current())
          return
        }
      }
      if (game.phase !== phase) {
        phase = game.phase
        cursor.current = 0
        setTick((t) => t + 1)
      }
      const ctx = canvas.current?.getContext('2d')
      if (ctx) drawKanto(ctx, game, data.meta.gfx, imgs, machine)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [data, imgs, game])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      if (game.phase === 'quit') {
        const dir = menuDirection(e.keyCode)
        if (dir === 'up' || dir === 'down') cursor.current = 1 - cursor.current
        else if (isConfirmKey(e.keyCode) && !e.repeat) answerKantoQuit(game, cursor.current === 0)
        else if (isBackKey(e)) answerKantoQuit(game, false)
        persist()
        setTick((t) => t + 1)
        return
      }
      const i = input.current
      if (game.phase === 'help') {
        if (!e.repeat) i.help = true // toute touche referme la fiche
        return
      }
      const dir = menuDirection(e.keyCode)
      if (isConfirmKey(e.keyCode)) {
        if (!e.repeat) i.a = true
        held.current = true
      } else if (isBackKey(e)) i.b = true
      else if (dir === 'down') i.down = true
      else if (dir === 'right') i.r = true
      else if (e.key === 'Shift') i.start = true
      else if (e.key === 'Tab' && !e.repeat) i.help = true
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
  }, [game])

  const msg = game.phase === 'quit' ? data.meta.texts.quit : game.phase === 'empty' ? data.meta.texts.none : null
  const pct = (v: number, of: number): string => `${(v / of) * 100}%`
  const box = 'absolute rounded border-4 border-slate-600 bg-white px-[2%] font-semibold text-slate-900 whitespace-pre-line'
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black">
      <div className="relative aspect-[3/2] max-h-[92%] w-full max-w-[min(100%,138vh)]">
        <canvas ref={canvas} width={W} height={H} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
        {/* bandeau des commandes, à sa place dans le jeu : en haut de l'écran */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-end overflow-hidden whitespace-nowrap bg-slate-700 px-[1%] text-white" style={{ height: pct(16, H), fontSize: 'clamp(8px, 1.4vw, 16px)' }}>
          {tr('↓ : +1 jeton · → : mise de 3 · A : lancer / arrêter · Tab : aide · Maj : gain d’un coup · B : quitter', '↓: +1 coin · →: bet 3 · A: spin / stop · Tab: help · Shift: collect all · B: quit')}
        </div>
        {msg && (
          <div className={`${box} flex items-center`} style={{ left: pct(4, W), top: pct(118, H), width: pct(232, W), height: pct(38, H), fontSize: 'clamp(10px, 2.4vw, 26px)' }}>
            {msg}
          </div>
        )}
        {game.phase === 'quit' && (
          <div className={`${box} flex flex-col justify-center`} style={{ left: pct(180, W), top: pct(74, H), width: pct(54, W), height: pct(40, H), fontSize: 'clamp(10px, 2.4vw, 26px)' }}>
            {[tr('OUI', 'YES'), tr('NON', 'NO')].map((label, k) => (
              <div key={label}>
                {cursor.current === k ? '▶' : '  '} {label}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
