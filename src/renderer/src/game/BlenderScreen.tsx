import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { answerBlender, newBlender, stepBlender, type BlenderGame } from '@shared/blender'
import { opponentBerries } from '@shared/blenderAi'
import type { BlenderPayload } from '@shared/blenderTypes'
import { FIRST_BERRY_ITEM } from '@shared/berryTree'
import { audio } from '../audio'
import { buildBlenderRes, drawBlender, SCREEN_H, SCREEN_W, type BlenderRes, type Icon } from './blenderDraw'
import { madeText, MessageBox, PlayerNames, placeStyle, ResultWindow, YesNo } from './blenderText'
import { BlendTable } from '../net/blendService'
import type { BlendSeat } from '@shared/coop/blendNet'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'

interface Props {
  opponents: number // VAR_0x8004 : 1 à 3 adversaires
  master: boolean // le Maître du mixeur joue (1 adversaire seulement)
  friends: string[] // coop : amis présents dans le hall (mélange à plusieurs proposé)
  onDone: () => void
}

type Stage = 'intro' | 'pick' | 'with' | 'wait' | 'play'
const FRAME = 1000 / 60
const rnd = (): number => Math.floor(Math.random() * 0x10000)
const bareText = (t: string): string => t.replace(/\n\n+$/, '')

async function loadIcon(item: number): Promise<Icon | null> {
  const url = await window.api.getItemIcon(item)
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

// Mixeur à baies du hall des concours (Émeraude) : images, textes et sons de la ROM, règles et adversaires du jeu.
// Touches : A = mélanger au bon moment / continuer, flèches = choisir, B = revenir.
export default function BlenderScreen({ opponents, master, friends, onDone }: Props) {
  const [data, setData] = useState<BlenderPayload | null | undefined>(undefined)
  const [res, setRes] = useState<BlenderRes | null>(null)
  const [stage, setStage] = useState<Stage>('intro')
  const [page, setPage] = useState(0)
  const [sel, setSel] = useState(0)
  const [yes, setYes] = useState(0)
  const [, setTick] = useState(0)
  const canvas = useRef<HTMLCanvasElement>(null)
  const game = useRef<BlenderGame | null>(null)
  const pressA = useRef(false)
  const bag = useRef<Record<number, number>>({})
  const blocks = useRef({ count: 0, max: 40 })
  const items = useRef<number[]>([])
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const table = useRef<BlendTable | null>(null)
  const mates = useRef<string[]>([]) // amis de ce mélange, dans l'ordre des joueurs 2 à 4
  const beginRef = useRef<(r: BlendSeat[]) => void>(() => undefined)
  useEffect(() => {
    const t = new BlendTable({
      change: () => setTick((k) => k + 1),
      go: (r) => beginRef.current(r),
      hit: (name, s) => {
        const i = mates.current.indexOf(name)
        if (i >= 0 && game.current?.remote) game.current.inbox.push({ player: i + 1, s })
      }
    })
    table.current = t
    return () => t.close()
  }, [])

  useEffect(() => {
    void window.api.blenderGet().then(async (p) => {
      setData(p)
      if (!p) return doneRef.current()
      bag.current = p.bag
      blocks.current = { count: p.blockCount, max: p.max }
      const icons = new Map<number, Icon>()
      setRes(buildBlenderRes(p.meta, icons))
      for (const item of Object.keys(p.bag).map(Number)) void loadIcon(item).then((ic) => ic && icons.set(item, ic))
    })
  }, [])

  const t = data?.meta.texts
  const pages = t ? t.start.split(/\n\n+/).filter(Boolean) : []
  const names = (): string[] => {
    const n = data!.meta.texts.names // monsieur, gamin, gamine, maître, type, mademoiselle
    return opponents === 1 ? [master ? n[3] : n[0]] : opponents === 2 ? [n[4], n[2]] : [n[5], n[1], n[2]]
  }
  const start = (item: number): void => {
    const d = data!
    const mine = d.infos[item - FIRST_BERRY_ITEM]
    const rivalIdx = opponentBerries(item - FIRST_BERRY_ITEM, mine.flavors, opponents, master)
    const info = (b: number) => ({ id: FIRST_BERRY_ITEM + b, flavors: d.infos[b].flavors, smoothness: d.infos[b].smoothness })
    items.current = [item, ...rivalIdx.map((b) => FIRST_BERRY_ITEM + b)]
    game.current = newBlender({ name: d.player, item, berry: { id: item, flavors: mine.flavors, smoothness: mine.smoothness } }, names(), rivalIdx.map(info), rivalIdx.map((b) => FIRST_BERRY_ITEM + b), master)
    setStage('play')
  }
  // Départ avec des amis : mêmes règles, leurs gestes viennent du réseau
  beginRef.current = (rivals) => {
    const d = data!
    const item = list[sel]
    const info = (it: number) => ({ id: it, flavors: d.infos[it - FIRST_BERRY_ITEM].flavors, smoothness: d.infos[it - FIRST_BERRY_ITEM].smoothness })
    items.current = [item, ...rivals.map((r) => r.item)]
    mates.current = rivals.map((r) => r.name)
    game.current = newBlender({ name: d.player, item, berry: info(item) }, mates.current, rivals.map((r) => info(r.item)), rivals.map((r) => r.item), false)
    game.current.remote = true
    setStage('play')
  }
  const list = Object.keys(bag.current).map(Number)

  // boucle à 60 images par seconde
  useEffect(() => {
    if (stage !== 'play' || !data || !res || !game.current) return
    const g = game.current
    const se = data.meta.se
    const sound: Record<string, number | null> = { best: se.best, good: se.good, miss: se.miss, tray: se.tray, bounce: se.bounce, pin: se.pin, fall: se.fall, door: se.door }
    const ctx = canvas.current?.getContext('2d')
    const img = ctx?.createImageData(SCREEN_W, SCREEN_H)
    let raf = 0
    let last = performance.now()
    let acc = 0
    let phase = ''
    let finishing = false
    const loop = (now: number): void => {
      acc += Math.min(now - last, 250)
      last = now
      while (acc >= FRAME) {
        acc -= FRAME
        const a = pressA.current
        pressA.current = false
        stepBlender(g, a, rnd)
        for (const s of g.outbox.splice(0)) table.current?.hit(s, mates.current)
        for (const ev of g.events) if (sound[ev] != null) void audio.playSe(sound[ev]!)
        if (g.phase === 'made' && !finishing && g.block) {
          finishing = true
          void window.api.blenderFinish(items.current, g.maxRpm, g.block).then((r) => {
            bag.current = r.bag
            blocks.current.count = r.blockCount
          })
        }
        if (g.phase === 'done') {
          if (g.again) (setPage(0), setSel(0), setStage('intro'))
          else doneRef.current()
          return
        }
      }
      if (g.phase !== phase) {
        phase = g.phase
        if (phase === 'again') setYes(0)
        if (phase === 'play' && se.motor != null) void audio.playSe(se.motor)
        setTick((k) => k + 1)
      } else if (g.phase === 'ranking' || g.phase === 'results') if (g.t % 8 === 0) setTick((k) => k + 1)
      if (ctx && img) {
        drawBlender(img.data, g, res)
        ctx.putImageData(img, 0, 0)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [stage, data, res])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!data) return
      e.preventDefault()
      if (e.repeat) return
      const dir = menuDirection(e.keyCode)
      const a = isConfirmKey(e.keyCode)
      const b = isBackKey(e)
      if (stage === 'intro') {
        if (a) {
          if (page + 1 < pages.length) setPage(page + 1)
          else list.length ? setStage('pick') : doneRef.current()
        } else if (b) doneRef.current()
      } else if (stage === 'pick') {
        if (dir === 'up' || dir === 'down') setSel((s) => Math.max(0, Math.min(list.length - 1, s + (dir === 'up' ? -1 : 1))))
        else if (a && list[sel] !== undefined) friends.length > 0 ? (setYes(0), setStage('with')) : start(list[sel])
        else if (b) doneRef.current()
      } else if (stage === 'with') {
        if (dir === 'up' || dir === 'down') setYes(dir === 'up' ? 0 : 1)
        else if (b) setStage('pick')
        else if (a && yes === 1) start(list[sel])
        else if (a) {
          table.current?.join(list[sel])
          setStage('wait')
        }
      } else if (stage === 'wait') {
        if (a) table.current?.start()
        else if (b) {
          table.current?.leave()
          setStage('pick')
        }
      } else {
        const g = game.current
        if (!g) return
        if (g.phase === 'again') {
          if (dir === 'up' || dir === 'down') setYes(dir === 'up' ? 0 : 1)
          else if (a || b) {
            answerBlender(g, a && yes === 0, { berriesLeft: Object.keys(bag.current).length > 0, caseFull: blocks.current.count >= blocks.current.max })
            setTick((k) => k + 1)
          }
        } else if (a) pressA.current = true
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!data || !t) return <div className="absolute inset-0 z-40 bg-black" />
  const g = game.current
  const playing = stage === 'play' && g
  const msg = stage === 'intro' ? bareText(pages[page] ?? '') : playing && g.phase === 'made' ? madeText(g, t, data.colors).replace(/\n$/, '') : playing && g.phase === 'again' ? t.again : playing && g.phase === 'cant' ? bareText(g.message === 'noBerries' ? t.noBerries : t.caseFull) : null
  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black">
      <div className="relative aspect-[3/2] max-h-[92%] w-full max-w-[min(100%,138vh)]">
        {playing ? <canvas ref={canvas} width={SCREEN_W} height={SCREEN_H} className="h-full w-full" style={{ imageRendering: 'pixelated' }} /> : <div className="h-full w-full bg-[#101018]" />}
        {playing && g && (
          <>
            <PlayerNames g={g} />
            <ResultWindow g={g} texts={t} infos={data.infos} />
          </>
        )}
        {msg !== null && <MessageBox text={msg} />}
        {playing && g.phase === 'again' && <YesNo cursor={yes} yes={tr('OUI', 'YES')} no={tr('NON', 'NO')} />}
        {stage === 'with' && (
          <div className="absolute rounded border-4 border-slate-600 bg-white p-2 font-semibold text-slate-900" style={placeStyle(104, 40, 128, 40)}>
            <div>{yes === 0 ? '▶' : '\u00a0\u00a0'} {tr('Avec mes amis', 'With my friends')}</div>
            <div>{yes === 1 ? '▶' : '\u00a0\u00a0'} {tr('Avec les gens du hall', 'With people here')}</div>
          </div>
        )}
        {stage === 'wait' && (
          <div className="absolute rounded border-4 border-slate-600 bg-white p-2 font-semibold text-slate-900" style={placeStyle(24, 32, 192, 88)}>
            <div>{tr('Prêts à mélanger :', 'Ready to blend:')}</div>
            {table.current?.seats().map((s) => (
              <div key={s.name} className="flex justify-between">
                <span>{s.name}</span>
                <span>{data.infos[s.item - FIRST_BERRY_ITEM]?.name}</span>
              </div>
            ))}
            <div className="mt-1 text-sm text-slate-600">
              {table.current?.canStart()
                ? tr('A : lancer la machine', 'A: start the machine')
                : (table.current?.seats().length ?? 0) > 1
                  ? tr(`${table.current?.seats()[0].name} lance la machine`, `${table.current?.seats()[0].name} starts the machine`)
                  : tr('Tes amis doivent parler à quelqu’un d’un mixeur et choisir « Avec mes amis ».', 'Your friends must talk to someone at a blender and pick “With my friends”.')}
            </div>
          </div>
        )}
        {stage === 'pick' && (
          <div className="absolute rounded border-4 border-slate-600 bg-white p-2 font-semibold text-slate-900" style={placeStyle(120, 8, 112, 104)}>
            {list.map((item, i) => (
              <div key={item} className="flex justify-between">
                <span>{sel === i ? '▶' : '\u00a0\u00a0'} {data.infos[item - FIRST_BERRY_ITEM].name}</span>
                <span>x{bag.current[item]}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="mt-1 text-center text-xs text-slate-300">{tr('Flèches : choisir · A : valider / mélanger · B : revenir', 'Arrows: choose · A: confirm / blend · B: back')}</div>
    </div>
  )
}
