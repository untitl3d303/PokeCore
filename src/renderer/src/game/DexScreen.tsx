import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import { menuDirection } from './menuNav'
import MenuFrame from './MenuFrame'
import { word } from '@shared/lang/words'

interface Props {
  onClose: () => void
}

const KANTO_COUNT = 151 // dex de Kanto : numéros nationaux 1 à 151

// dex : grande image à gauche, liste des 151 espèces à droite (ligne choisie agrandie), ● = capturé.
export default function DexScreen({ onClose }: Props) {
  const [seen, setSeen] = useState<number[]>([])
  const [caught, setCaught] = useState<number[]>([])
  const [names, setNames] = useState<string[]>([])
  const [sel, setSel] = useState(1)
  const [info, setInfo] = useState<{ category: string; height: number; weight: number; text: string }[] | null>(null)
  const [sprite, setSprite] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void window.api.getDex().then((d) => {
      setSeen(d.seen)
      setCaught(d.caught)
    })
    void window.api.getDexInfo().then(setInfo)
    void window.api.getNames().then((n) => setNames(n?.species ?? []))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isBackKey(e)) {
        onClose()
        return
      }
      const dir = menuDirection(e.keyCode)
      if (!dir) return
      e.preventDefault()
      const step = dir === 'up' ? -1 : dir === 'down' ? 1 : dir === 'left' ? -10 : 10
      setSel((s) => Math.min(KANTO_COUNT, Math.max(1, s + step)))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    listRef.current?.querySelector(`[data-n="${sel}"]`)?.scrollIntoView({ block: 'nearest' })
    setSprite(null)
    if (!seen.includes(sel)) return
    let alive = true
    void window.api.getBattleSprites(sel, false).then((s) => {
      if (alive) setSprite(s.front)
    })
    return () => {
      alive = false
    }
  }, [sel, seen])

  const nameOf = (n: number): string => (seen.includes(n) ? names[n] || `${tr('n°', 'No.')}${n}` : '??????????')
  const inKanto = (list: number[]): number => list.filter((n) => n <= KANTO_COUNT).length
  const state = caught.includes(sel) ? tr('Capturé', 'Caught') : seen.includes(sel) ? tr('Vu', 'Seen') : tr('Jamais vu', 'Never seen')

  return (
    <MenuFrame>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-4">
          <h2 className="text-xl font-semibold tracking-wide">{word('Dex')}</h2>
          <span className="text-sm text-slate-400">
            {tr('Vus', 'Seen')} <b className="text-slate-100">{inKanto(seen)}</b> · {tr('Capturés', 'Caught')} <b className="text-[var(--accent)]">{inKanto(caught)}</b>
          </span>
        </div>
        <div className="text-xs text-slate-400">{tr('↑↓ espèce · ←→ ±10 · B fermer', '↑↓ species · ←→ ±10 · B close')}</div>
        <button type="button" tabIndex={-1} onClick={onClose} className="rounded-full bg-slate-800 px-3 py-1 text-sm hover:bg-slate-700">
          ✕
        </button>
      </div>
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="flex w-1/2 flex-col gap-3">
          <div className="flex aspect-square w-full items-center justify-center rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-800 to-slate-900">
            {sprite ? (
              <img src={sprite} alt="" className="h-4/5 w-4/5 object-contain" style={{ imageRendering: 'pixelated' }} />
            ) : (
              <span className="text-5xl text-slate-700">?</span>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden rounded-2xl border border-slate-800 bg-slate-900 p-3">
            <div className="flex items-baseline justify-between">
              <span className="text-lg font-semibold">
                {tr('n°', 'No.')}{String(sel).padStart(3, '0')} {nameOf(sel)}
              </span>
              <span className={`text-xs ${caught.includes(sel) ? 'text-[var(--accent)]' : 'text-slate-500'}`}>{state}</span>
            </div>
            {caught.includes(sel) && info?.[sel] && (
              <>
                <div className="mt-1 text-sm text-slate-400">
                  {word('MON')} {info[sel].category} · {tr('Taille', 'Height')} {(info[sel].height / 10).toFixed(1)} m · {tr('Poids', 'Weight')} {(info[sel].weight / 10).toFixed(1)} kg
                </div>
                <p className="mt-2 text-sm leading-relaxed text-slate-200">{info[sel].text.split('\n').join(' ')}</p>
              </>
            )}
          </div>
        </div>
        <div ref={listRef} className="flex min-w-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden px-3 py-2">
          {Array.from({ length: KANTO_COUNT }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              data-n={n}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur()
                setSel(n)
              }}
              style={{ transform: n === sel ? 'scale(1.04)' : 'scale(1)', transformOrigin: 'center' }}
              className={`flex items-center gap-3 rounded-xl border-2 px-3 py-1 text-left text-sm transition-transform duration-150 ${
                n === sel
                  ? 'border-[var(--accent)] bg-slate-800 font-semibold shadow-lg'
                  : 'border-transparent bg-slate-800/50 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <span className="w-10 text-slate-500">{String(n).padStart(3, '0')}</span>
              <span className="min-w-0 flex-1 truncate">{nameOf(n)}</span>
              <span className="w-4 text-[var(--accent)]">{caught.includes(n) ? '●' : ''}</span>
            </button>
          ))}
        </div>
      </div>
    </MenuFrame>
  )
}
