import { useCallback, useEffect, useState } from 'react'
import { TYPE_COLOR, TYPE_FR } from '@shared/battle'
import type { MoveLearnMove, MoveLearnView } from '@shared/moveLearn'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { tr } from '@shared/lang/tr'
import { useUnysKit } from './unysKit'
import UnysLearn from './unysLearn'
import MoveInfo from './MoveInfo'

interface Props {
  uid: string
  only?: string[] // attaques de niveau à proposer une par une (Super Bonbon, évolution) ; absent = réapprendre au choix
  onDone: (message: string) => void
}

// Panneau « apprendre une attaque » hors combat : choisir l'attaque (réapprendre) puis celle à oublier.
export default function MoveLearnPanel({ uid, only, onDone }: Props) {
  const [view, setView] = useState<MoveLearnView | null>(null)
  const [queue, setQueue] = useState<string[] | null>(only ?? null)
  const [move, setMove] = useState<MoveLearnMove | null>(null) // attaque choisie : on demande quoi oublier
  const [cursor, setCursor] = useState(0)
  const [log, setLog] = useState<string[]>([])
  const unys = useUnysKit()

  useEffect(() => {
    void window.api.moveLearnGet(uid, only).then(setView)
  }, [uid, only])

  // file d'attente (Super Bonbon / évolution) : l'attaque en tête est proposée directement
  const current = queue && view ? view.moves.find((m) => m.id === queue[0]) ?? null : null
  useEffect(() => {
    if (queue && view && queue.length > 0 && !current) setQueue(queue.slice(1)) // déjà connue entre-temps
    if (queue && queue.length === 0) onDone(log.join(' '))
  }, [queue, view, current, log, onDone])

  const asking = move ?? current
  const finish = useCallback(
    (text: string) => {
      const next = [...log, text].filter(Boolean)
      setMove(null)
      setCursor(0)
      if (queue) {
        setLog(next)
        void window.api.moveLearnGet(uid, only).then(setView)
        setQueue(queue.slice(1))
      } else onDone(next.join(' '))
    },
    [log, queue, uid, only, onDone]
  )

  const learn = useCallback(
    async (m: MoveLearnMove, forget?: number) => {
      const res = await window.api.moveLearnDo(uid, m.id, forget)
      finish(res.message)
    },
    [uid, finish]
  )

  // options affichées : liste des attaques réapprenables, ou attaques connues (+ « ne pas apprendre »)
  const options: { label: string; m?: MoveLearnMove; run: () => void }[] = !view
    ? []
    : asking
      ? [
          ...view.known.map((k, i) => ({ label: tr(`Oublier ${k.name}`, `Forget ${k.name}`), m: k, run: () => void learn(asking, i) })),
          { label: tr(`Ne pas apprendre ${asking.name}`, `Don't learn ${asking.name}`), run: () => (queue ? finish(tr(`${view.monName} n'apprend pas ${asking.name}.`, `${view.monName} did not learn ${asking.name}.`)) : setMove(null)) }
        ]
      : view.moves.map((m) => ({
          label: `${(m.level ?? 0) > 0 ? `${tr('N.', 'Lv.')}${m.level}` : tr('CT/CS', 'TM/HM')} ${m.name}`,
          m,
          run: () => {
            if (view.known.length < 4) void learn(m)
            else {
              setMove(m)
              setCursor(0)
            }
          }
        }))

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (isBackKey(e)) {
        if (move && !queue) setMove(null)
        else if (asking && queue) options[options.length - 1]?.run()
        else onDone(log.join(' '))
        return
      }
      if (isConfirmKey(e.keyCode)) {
        if (options.length === 0) onDone(log.join(' '))
        else options[Math.min(cursor, options.length - 1)].run()
        return
      }
      const d = menuDirection(e.keyCode)
      if ((d === 'up' || d === 'down') && options.length > 0) setCursor((c) => (c + (d === 'up' ? options.length - 1 : 1)) % options.length)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  if (!view) return null
  const title = asking
    ? tr(`${view.monName} veut apprendre ${asking.name}. Quelle attaque oublier ?`, `${view.monName} wants to learn ${asking.name}. Which move should it forget?`)
    : view.moves.length > 0
      ? tr(`Quelle attaque ${view.monName} doit-il réapprendre ?`, `Which move should ${view.monName} relearn?`)
      : tr(`${view.monName} n'a aucune attaque à réapprendre.`, `${view.monName} has no moves to relearn.`)
  if (unys)
    return <UnysLearn kit={unys} title={title} asking={asking} known={view.known} options={options} cursor={Math.min(cursor, Math.max(0, options.length - 1))} onClose={() => onDone(log.join(' '))} />
  return (
    <div data-menu-lock className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70">
      <div className="flex max-h-[80vh] w-[28rem] flex-col gap-2 rounded-2xl border-2 border-[var(--accent)] bg-slate-900 p-4 text-slate-100">
        <p className="font-semibold">{title}</p>
        {asking && (
          <MoveRow m={asking} label={tr(`Nouvelle : ${asking.name}`, `New: ${asking.name}`)} active={false} onClick={() => undefined} />
        )}
        <div className="flex flex-col gap-1 overflow-auto">
          {options.map((o, i) => (
            <MoveRow key={o.label + i} m={o.m} label={o.label} active={i === cursor} onClick={o.run} onHover={() => setCursor(i)} />
          ))}
        </div>
        {/* place fixe : une fiche plus ou moins haute ferait bouger la liste sous la souris, qui changerait de ligne sans fin */}
        {options.length > 0 && (
          <div className="h-40 shrink-0 overflow-auto">
            <MoveInfo move={options[Math.min(cursor, options.length - 1)]?.m?.id ?? asking?.id} />
          </div>
        )}
        <p className="text-xs text-slate-400">{tr('↑↓ : choisir · Entrée : valider · Échap : ', '↑↓: choose · Enter: confirm · Esc: ')}{asking && queue ? tr('ne pas apprendre', "don't learn") : tr('retour', 'back')}</p>
      </div>
    </div>
  )
}

function MoveRow({ m, label, active, onClick, onHover }: { m?: MoveLearnMove; label: string; active: boolean; onClick: () => void; onHover?: () => void }) {
  const c = m ? TYPE_COLOR[m.type] : undefined
  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={onClick}
      onMouseEnter={onHover}
      className={`flex items-center gap-2 rounded-xl border-2 px-3 py-1 text-left text-sm ${active ? 'border-[var(--accent)] bg-slate-700' : 'border-transparent bg-slate-800/70'}`}
    >
      <span className="flex-1">{label}</span>
      {m && (
        <span className="flex items-center gap-2 text-xs text-slate-300">
          <span className="rounded-full px-2 py-0.5 font-semibold text-white" style={{ backgroundColor: c ?? '#64748b' }}>
            {TYPE_FR[m.type] ?? m.type}
          </span>
          {tr('Puiss.', 'Pow.')} {m.power || '—'} · PP {m.pp}
        </span>
      )}
    </button>
  )
}
