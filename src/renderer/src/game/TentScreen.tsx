import { useEffect, useRef, useState, type ReactElement } from 'react'
import type { TentMonView, TentView } from '@shared/battleTent'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import MenuFrame from './MenuFrame'
import MonIcon from './MonIcon'

interface Props {
  mode: 'rent' | 'swap'
  onDone: (done: boolean) => void // location : toujours faite ; échange : false = pas d'échange
}

// Tente de combat de Poivressel : location (3 monstres parmi 6, comme l'écran de l'Usine) ou échange
// (un de mes monstres contre un monstre du dresseur battu). Flèches + Entrée, B = retour / pas d'échange.
export default function TentScreen({ mode, onDone }: Props) {
  const [view, setView] = useState<TentView | null>(null)
  const [sel, setSel] = useState(0)
  const [picks, setPicks] = useState<number[]>([]) // location : ordre du choix ; échange : [mon monstre]
  const [busy, setBusy] = useState(false)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    void window.api.tentView().then((v) => {
      setView(v)
      if (!v || v.offer.length === 0 || (mode === 'swap' && v.foes.length === 0)) doneRef.current(false) // rien à montrer : le script continue
    })
  }, [mode])

  const swapStep = mode === 'swap' && picks.length === 1 // 2e temps de l'échange : monstre du dresseur
  const list: TentMonView[] = (swapStep ? view?.foes : view?.offer) ?? []
  const confirmRow = mode === 'rent' && picks.length === 3
  const rows = list.length + (confirmRow ? 1 : 0)

  const send = (p: number[]): void => {
    setBusy(true)
    void window.api.tentPick(mode, p).then((ok) => {
      setBusy(false)
      if (ok) onDone(true)
    })
  }

  const choose = (i: number): void => {
    if (busy) return
    if (mode === 'rent') {
      if (i === list.length && confirmRow) return send(picks)
      setPicks((p) => (p.includes(i) ? p.filter((x) => x !== i) : p.length < 3 ? [...p, i] : p))
      return
    }
    if (!swapStep) {
      setPicks([i])
      setSel(0)
    } else send([picks[0], i])
  }
  const back = (): void => {
    if (busy) return
    if (mode === 'rent') setPicks((p) => p.slice(0, -1))
    else if (swapStep) {
      setSel(picks[0])
      setPicks([])
    } else onDone(false)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isBackKey(e)) {
        e.preventDefault()
        back()
        return
      }
      const dir = menuDirection(e.keyCode)
      if (dir === 'up' || dir === 'down') {
        e.preventDefault()
        setSel((s) => (s + (dir === 'up' ? -1 : 1) + rows) % Math.max(1, rows))
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        choose(Math.min(sel, rows - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // textes de l'écran de l'Usine lus dans la ROM (view.texts) ; sans eux, textes de secours
  const t = view?.texts
  const title =
    mode === 'rent'
      ? t
        ? `${t.title} (${picks.length}/3)`
        : tr(`Choisis 3 {#Mon} à louer (${picks.length}/3)`, `Choose 3 rental {#Mon} (${picks.length}/3)`)
      : swapStep
        ? tr(`Quel {#Mon} prendre à la place de ${view?.offer[picks[0]]?.name ?? ''} ?`, `Which {#Mon} to take instead of ${view?.offer[picks[0]]?.name ?? ''}?`)
        : tr('Quel {#Mon} veux-tu échanger ?', 'Which {#Mon} do you want to swap?')
  const romTitle = mode === 'swap' && t ? t.swapTitle : null
  const prompt = !t ? null : mode === 'rent' ? (picks.length < 3 ? t.pick[picks.length] : t.confirm) : swapStep ? t.swapTheirs : t.swapMine
  const help = mode === 'rent' ? tr('Entrée : choisir / retirer · B : retirer le dernier', 'Enter: pick / drop · B: drop the last one') : tr('Entrée : choisir · B : retour (pas d\'échange)', 'Enter: choose · B: back (no swap)')

  const row = (m: TentMonView, i: number): ReactElement => {
    const n = mode === 'rent' ? picks.indexOf(i) : -1
    return (
      <button
        key={i}
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur()
          setSel(i)
          choose(i)
        }}
        className={`flex items-center gap-3 rounded-xl border-2 px-3 py-1 text-left text-sm ${sel === i ? 'border-[var(--accent)] bg-slate-700' : 'border-transparent bg-slate-800/60 hover:bg-slate-800'}`}
      >
        <MonIcon n={m.dexNum} />
        <span className="w-28 font-semibold">
          {m.name} <span className="text-slate-400">N.{m.level}</span>
        </span>
        <span className="flex-1 text-xs text-slate-300">
          {m.moves.join(' · ')}
          {m.item && <span className="block text-slate-400">{tr('Objet', 'Item')} : {m.item}</span>}
        </span>
        {n >= 0 && <span className="rounded-full bg-[var(--accent)] px-2 text-slate-900">{n + 1}</span>}
      </button>
    )
  }

  return (
    <MenuFrame z={30} fit>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{romTitle ?? title}</h2>
        <span className="text-xs text-slate-400">{help}</span>
      </div>
      {prompt && <p className="text-sm">{romTitle && swapStep ? `${prompt} (${view?.offer[picks[0]]?.name ?? ''})` : prompt}</p>}
      {swapStep && view && (
        <p className="text-xs text-slate-400">
          {tr('Ton équipe', 'Your team')} : {view.offer.map((m) => m.name).join(', ')}
        </p>
      )}
      <div className="flex flex-col gap-1">{list.map(row)}</div>
      {confirmRow && (
        <button
          type="button"
          tabIndex={-1}
          onClick={() => choose(list.length)}
          className={`rounded-xl border-2 px-3 py-2 text-sm font-semibold ${sel === list.length ? 'border-[var(--accent)] bg-[var(--accent)] text-slate-900' : 'border-slate-600 bg-slate-800'}`}
        >
          {t ? t.yes : tr('Louer ces 3 {#Mon}', 'Rent these 3 {#Mon}')}
        </button>
      )}
    </MenuFrame>
  )
}
