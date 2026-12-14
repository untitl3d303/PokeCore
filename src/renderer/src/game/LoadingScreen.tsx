// Écran de chargement (style HUD, assets/hud.css) : pendant que le son et la carte chargent, une fiche du {#Dex} tirée au hasard
// (image, nom, catégorie, taille, poids, description : tout lu dans la ROM), écrite lettre par lettre ; nouvelle fiche quelques secondes après.
import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { word } from '@shared/lang/words'

interface Entry {
  category: string
  height: number
  weight: number
  text: string
}
interface Card {
  n: number // numéro national (fiche, image)
  place: number // place dans le dex régional (numéro affiché)
  name: string
  entry: Entry
  sprite: string | null
}
interface DexData {
  info: Entry[]
  list: number[]
  names: string[]
}

const TYPE_MS = 8 // une lettre
const HOLD_MS = 5500 // fiche complète affichée avant la suivante
const line = 'rgb(var(--hud-rgb))'
const dim = 'rgb(var(--hud-rgb) / 0.22)'
const soft = 'rgb(var(--hud-soft-rgb))'

function Corners(): React.JSX.Element {
  const c = 'absolute h-3 w-3'
  const b = `2px solid ${line}`
  return (
    <>
      <span className={`${c} left-0 top-0`} style={{ borderLeft: b, borderTop: b }} />
      <span className={`${c} right-0 top-0`} style={{ borderRight: b, borderTop: b }} />
      <span className={`${c} bottom-0 left-0`} style={{ borderLeft: b, borderBottom: b }} />
      <span className={`${c} bottom-0 right-0`} style={{ borderRight: b, borderBottom: b }} />
    </>
  )
}

export default function LoadingScreen({ pct }: { pct: number }) {
  const data = useRef<DexData | null>(null)
  const [card, setCard] = useState<Card | null>(null)
  const [shown, setShown] = useState(0)
  const [turn, setTurn] = useState(0)

  // Tire une fiche (jamais deux fois la même de suite) ; l'ancienne reste affichée tant que l'image de la nouvelle charge.
  useEffect(() => {
    let alive = true
    void (async () => {
      if (!data.current) {
        const [info, list, names] = await Promise.all([
          window.api.getDexInfo().catch(() => null),
          window.api.getRegionalDex().catch(() => [] as number[]),
          window.api.getNames().catch(() => null)
        ])
        if (!info) return
        data.current = { info, list: list.length > 0 ? list : Array.from({ length: 151 }, (_, i) => i + 1), names: names?.species ?? [] }
      }
      const { info, list, names } = data.current
      const ok = list.map((n, i) => ({ n, place: i + 1 })).filter(({ n }) => info[n]?.text?.trim() && n !== card?.n)
      if (ok.length === 0) return
      const { n, place } = ok[Math.floor(Math.random() * ok.length)]
      const sprite = await window.api
        .getBattleSprites(n, false)
        .then((s) => s.front)
        .catch(() => null)
      if (!alive) return
      setCard({ n, place, name: names[n] || `${tr('n°', 'No.')}${n}`, entry: info[n], sprite })
      setShown(0)
    })()
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn])

  const text = card ? card.entry.text.split('\n').join(' ').replace(/\s+/g, ' ').trim() : ''

  // Écriture lettre par lettre, puis pause, puis fiche suivante.
  useEffect(() => {
    if (!card) return
    const t = shown < text.length ? setTimeout(() => setShown((s) => s + 1), TYPE_MS) : setTimeout(() => setTurn((x) => x + 1), HOLD_MS)
    return () => clearTimeout(t)
  }, [card, shown, text.length])

  const p = Math.max(0, Math.min(1, pct))

  return (
    <div className="hud-bg absolute inset-0 z-50 flex items-center justify-center overflow-hidden bg-black text-slate-100">
      <div className="hud-grid" />
      <div className="hud-scan" />
      <div className="relative flex w-[min(760px,92%)] flex-col gap-4">
        {/* En-tête */}
        <div className="flex items-end justify-between gap-4 uppercase">
          <div className="text-2xl tracking-[0.35em]" style={{ color: soft, textShadow: `0 0 12px rgb(var(--hud-rgb) / 0.6)` }}>
            {tr('Chargement', 'Loading')}
            <span className="animate-pulse">_</span>
          </div>
          <div className="pb-1 text-xs tracking-[0.2em]" style={{ color: 'rgb(var(--hud-soft-rgb) / 0.6)' }}>
            {tr('Fiche', 'Entry')} {word('DEX')}
            {card && ` · ${tr('n°', 'No.')}${String(card.place).padStart(3, '0')}`}
          </div>
        </div>
        <div className="hud-ruler" style={{ margin: '-6px 0 0' }} />

        {/* Fiche */}
        <div className="hud-panel relative flex min-h-[230px] gap-5 p-5">
          {card ? (
            <>
              <div className="relative flex h-44 w-44 shrink-0 items-center justify-center" style={{ border: `1px solid ${dim}`, background: 'radial-gradient(circle, rgb(var(--hud-rgb) / 0.12), transparent 70%)' }}>
                <Corners />
                <div className="absolute left-1/2 top-2 bottom-2 w-px" style={{ background: dim }} />
                <div className="absolute left-2 right-2 top-1/2 h-px" style={{ background: dim }} />
                {card.sprite ? (
                  <img key={card.n} src={card.sprite} alt="" className="relative h-36 w-36 object-contain" style={{ imageRendering: 'pixelated' }} />
                ) : (
                  <span className="relative text-5xl" style={{ color: dim }}>?</span>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate text-2xl font-semibold uppercase tracking-wider" style={{ color: '#fff', textShadow: `0 0 10px rgb(var(--hud-rgb) / 0.5)` }}>
                    {card.name}
                  </span>
                  <span className="shrink-0 font-mono text-sm" style={{ color: line }}>
                    #{String(card.n).padStart(3, '0')}
                  </span>
                </div>
                <div className="text-sm uppercase tracking-[0.15em]" style={{ color: soft }}>
                  {word('Mon')} {card.entry.category}
                </div>
                <div className="flex gap-2 text-xs uppercase tracking-wider">
                  {[
                    [tr('Taille', 'Height'), `${(card.entry.height / 10).toFixed(1)} m`],
                    [tr('Poids', 'Weight'), `${(card.entry.weight / 10).toFixed(1)} kg`]
                  ].map(([k, v]) => (
                    <span key={k} className="hud-btn px-3 py-1" style={{ background: 'rgb(var(--hud-panel-rgb) / 0.9)', border: `1px solid ${dim}` }}>
                      <span style={{ color: 'rgb(var(--hud-soft-rgb) / 0.6)' }}>{k}</span> <b className="text-white">{v}</b>
                    </span>
                  ))}
                </div>
                <div className="h-px w-full" style={{ background: dim }} />
                <p className="text-[15px] leading-relaxed text-slate-200">
                  {text.slice(0, shown)}
                  {shown < text.length && <span className="animate-pulse" style={{ color: line }}>▌</span>}
                </p>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm uppercase tracking-[0.3em]" style={{ color: 'rgb(var(--hud-soft-rgb) / 0.5)' }}>
              {tr('Analyse en cours', 'Scanning')}…
            </div>
          )}
        </div>

        {/* Barre de chargement graduée */}
        <div className="flex items-center gap-3">
          <div className="relative h-4 flex-1" style={{ border: `1px solid ${dim}`, background: 'rgb(var(--hud-panel-rgb) / 0.6)' }}>
            <div className="h-full transition-[width] duration-150" style={{ width: `${Math.round(p * 100)}%`, background: 'linear-gradient(90deg, var(--hud-btn), var(--hud-line))', boxShadow: 'var(--hud-glow)' }} />
            <div className="absolute inset-0" style={{ background: 'repeating-linear-gradient(90deg, transparent 0 10px, var(--hud-base2) 10px 12px)' }} />
          </div>
          <span className="w-12 text-right font-mono text-sm" style={{ color: soft }}>
            {Math.round(p * 100)}%
          </span>
        </div>
      </div>
    </div>
  )
}
