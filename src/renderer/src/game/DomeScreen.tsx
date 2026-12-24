import { useEffect, useMemo, useRef, useState } from 'react'
import { DOME_PICK, type DomeView } from '@shared/frontierDome'
import { DOME_H, DOME_W, renderMatchCard, renderTrainerCard, renderTree, type DomeGfx } from '@shared/domeRender'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import MenuFrame from './MenuFrame'
import MonIcon from './MonIcon'

// info : fiche du prochain adversaire ; tree / prev : tableau consultable ; static : résultats d'un tour ; pick : 2 monstres sur 3
export type DomeMode = 'info' | 'tree' | 'prev' | 'static' | 'pick'

interface Props {
  mode: DomeMode
  onDone: (done: boolean) => void // pick : false = annulé
}
type Card = { kind: 'trainer' | 'match'; id: number }

const bytes = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const ICONS = [[88, 22], [120, 46], [88, 62]]
const box = (x: number, y: number, w: number, h: number) => ({ left: `${(x * 100) / DOME_W}%`, top: `${(y * 100) / DOME_H}%`, width: `${(w * 100) / DOME_W}%`, height: `${(h * 100) / DOME_H}%` })

// Écrans du Dôme de Combat, dessinés avec les images et les textes de la ROM. Flèches : se déplacer, Entrée : ouvrir, B : retour.
export default function DomeScreen({ mode, onDone }: Props) {
  const [view, setView] = useState<DomeView | null>(null)
  const [cursor, setCursor] = useState(0)
  const [card, setCard] = useState<Card | null>(null)
  const [picks, setPicks] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    void window.api.domeView().then((v) => {
      if (!v || v.trainers.length === 0) return doneRef.current(false) // rien à montrer : le script continue
      setView(v)
      setCursor(mode === 'pick' ? 0 : Math.max(0, v.player))
      if (mode === 'info' && v.opponent >= 0) setCard({ kind: 'trainer', id: v.opponent })
      else if (mode === 'info') doneRef.current(false)
    })
  }, [mode])

  const gfx = useMemo(() => (view ? (Object.fromEntries(Object.entries(view.art.gfx).map(([k, v]) => [k, bytes(v)])) as unknown as DomeGfx) : null), [view])

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!view || !gfx || !ctx) return
    const art = view.art
    let px: Uint8ClampedArray
    const t = card?.kind === 'trainer' ? view.trainers[card.id] : undefined
    const m = card?.kind === 'match' ? view.matches[card.id] : undefined
    if (t) px = renderTrainerCard(gfx, art.font, t)
    else if (m) px = renderMatchCard(gfx, art.font, { ...m, names: m.sides.map((i) => view.trainers[i]?.name ?? '') })
    else
      px = renderTree(gfx, art.font, {
        title: art.title,
        names: view.trainers.map((x) => x.name),
        seats: art.seats,
        buttons: art.buttons,
        lines: art.lines,
        reached: view.reached,
        out: view.trainers.map((x) => x.out),
        player: view.player,
        cursor: mode === 'static' ? -1 : cursor
      })
    ctx.putImageData(new ImageData(new Uint8ClampedArray(px), DOME_W, DOME_H), 0, 0)
  }, [view, gfx, card, cursor, mode])

  // bouton le plus proche dans la direction demandée (l'écart sur l'autre axe compte double)
  const move = (dx: number, dy: number): void => {
    const all = view?.art.buttons ?? []
    const [x, y] = all[cursor] ?? [0, 0]
    let best = cursor
    let score = Infinity
    all.forEach(([bx, by], i) => {
      const along = (bx - x) * dx + (by - y) * dy
      const s = along + 2 * Math.abs((bx - x) * dy) + 2 * Math.abs((by - y) * dx)
      if (along > 0 && s < score) [best, score] = [i, s]
    })
    setCursor(best)
  }
  const open = (i: number): void => setCard(i < 16 ? { kind: 'trainer', id: i } : { kind: 'match', id: i - 16 })
  const step = (d: number): void =>
    setCard((c) => {
      if (!c || !view) return c
      const n = c.kind === 'trainer' ? view.trainers.length : view.matches.length
      return { kind: c.kind, id: (c.id + d + n) % n }
    })

  const choose = (i: number): void => {
    if (busy || !view) return
    const next = picks.includes(i) ? picks.filter((x) => x !== i) : [...picks, i]
    setPicks(next)
    if (next.length < DOME_PICK) return
    setBusy(true)
    void window.api.domePick(next).then((ok) => {
      setBusy(false)
      if (ok) doneRef.current(true)
      else setPicks([])
    })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      const back = isBackKey(e)
      const ok = isConfirmKey(e.keyCode)
      if (!back && !ok && !dir) return
      e.preventDefault()
      if (!view) return
      if (mode === 'pick') {
        const n = view.team.length
        if (back) picks.length ? setPicks((p) => p.slice(0, -1)) : onDone(false)
        else if (dir === 'up' || dir === 'down') setCursor((c) => ((c % n) + (dir === 'up' ? -1 : 1) + n) % n)
        else if (ok) choose(cursor % n)
      } else if (card) {
        if (back || ok) mode === 'info' ? onDone(true) : setCard(null)
        else if (mode !== 'info' && dir) step(dir === 'left' || dir === 'up' ? -1 : 1)
      } else if (back || (ok && mode === 'static')) onDone(true)
      else if (ok) open(cursor)
      else if (dir && mode !== 'static') move(dir === 'left' ? -1 : dir === 'right' ? 1 : 0, dir === 'up' ? -1 : dir === 'down' ? 1 : 0)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!view) return null

  if (mode === 'pick') {
    const foe = view.trainers[view.opponent]
    return (
      <MenuFrame z={30} fit>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{tr(`Choisis 2 {#Mon} (${picks.length}/2)`, `Choose 2 {#Mon} (${picks.length}/2)`)}</h2>
          <span className="text-xs text-slate-400">{tr('Entrée : choisir / retirer · B : retour', 'Enter: pick / drop · B: back')}</span>
        </div>
        {foe && (
          <div className="flex items-center gap-3 rounded-xl bg-slate-800 px-3 py-1 text-sm">
            <span className="font-semibold">{`${foe.cls} ${foe.name}`.trim()}</span>
            {foe.mons.map((m, i) => (
              <span key={i} className="flex items-center gap-1 text-slate-300">
                <MonIcon n={m.dexNum} form={m.form} />
                {m.name}
              </span>
            ))}
          </div>
        )}
        {view.team.map((m, i) => (
          <button
            key={i}
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur()
              setCursor(i)
              choose(i)
            }}
            className={`flex items-center gap-3 rounded-xl border-2 px-3 py-1 text-left text-sm ${cursor % view.team.length === i ? 'border-[var(--accent)] bg-slate-700' : 'border-transparent bg-slate-800/60 hover:bg-slate-800'}`}
          >
            <MonIcon n={m.dexNum} form={m.form} />
            <span className="flex-1 font-semibold">{m.name}</span>
            {picks.includes(i) && <span className="rounded-full bg-[var(--accent)] px-2 text-slate-900">{picks.indexOf(i) + 1}</span>}
          </button>
        ))}
      </MenuFrame>
    )
  }

  const trainer = card?.kind === 'trainer' ? view.trainers[card.id] : undefined
  const match = card?.kind === 'match' ? view.matches[card.id] : undefined
  const pic = (b64: string | null | undefined, x: number, y: number, dim = false) =>
    b64 && <img alt="" src={`data:image/png;base64,${b64}`} className="absolute" style={{ ...box(x, y, 64, 64), imageRendering: 'pixelated', filter: dim ? 'grayscale(1)' : undefined }} />
  const icon = (n: number, x: number, y: number, dim = false, form?: number) => (
    <div key={`${x}-${y}`} className="absolute flex items-center justify-center" style={{ ...box(x, y, 32, 32), filter: dim ? 'grayscale(1)' : undefined }}>
      <MonIcon n={n} form={form} className="!h-full !w-full" />
    </div>
  )
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black" style={{ containerType: 'size' }}>
      <div
        className="relative"
        style={{ width: 'min(100cqw, 150cqh)', height: 'min(66.666cqw, 100cqh)' }}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          const x = ((e.clientX - r.left) * DOME_W) / r.width
          const y = ((e.clientY - r.top) * DOME_H) / r.height
          if (card) return mode === 'info' ? onDone(true) : setCard(null)
          if (mode === 'static') return onDone(true)
          const i = view.art.buttons.findIndex(([bx, by]) => Math.abs(bx - x) <= 8 && Math.abs(by - y) <= 8)
          if (i >= 0) {
            setCursor(i)
            open(i)
          }
        }}
      >
        <canvas ref={canvas} width={DOME_W} height={DOME_H} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
        {trainer && pic(trainer.pic, 16, 32)}
        {trainer && trainer.mons.map((m, i) => icon(m.dexNum, ICONS[i]?.[0] ?? 88, ICONS[i]?.[1] ?? 62, false, m.form))}
        {match?.sides.map((s, k) => {
          const t = view.trainers[s]
          if (!t) return null
          return (
            <div key={k}>
              {pic(t.pic, k ? 160 : 16, 56, match.lost[k])}
              {t.mons.map((m, i) => icon(m.dexNum, k ? 128 : 80, 40 + i * 24, match.lost[k], m.form))}
            </div>
          )
        })}
        {mode !== 'info' && (
          <button
            type="button"
            tabIndex={-1}
            className="absolute right-1 top-1 rounded-lg bg-black/70 px-2 py-0.5 text-xs text-white"
            onClick={(e) => {
              e.stopPropagation()
              card ? setCard(null) : onDone(true)
            }}
          >
            {tr('B : retour', 'B: back')}
          </button>
        )}
      </div>
    </div>
  )
}
