import { useCallback, useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { COLOR_RGB } from '@shared/pokeblock'
import type { BlockCaseView, BlockLine, BlockMonLine } from '@shared/pokeblockCase'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import MenuFrame from './MenuFrame'

interface Props {
  onClose: () => void
  onPick?: (slot: number) => void // choix d'un bloc (mangeoire du Parc Safari) : le Coffret rend le rang, -1 = annulé
}

type Step = 'list' | 'actions' | 'party' | 'toss'

function Bar({ value, label, max = 255 }: { value: number; label: string; max?: number }): React.JSX.Element {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-32 shrink-0 truncate text-slate-300">{label}</span>
      <div className="h-2 flex-1 rounded bg-slate-800">
        <div className="h-2 rounded bg-[var(--accent)]" style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
      </div>
      <span className="w-9 text-right tabular-nums text-slate-200">{value}</span>
    </div>
  )
}

const Chip = ({ color, size = 18 }: { color: number; size?: number }): React.JSX.Element => (
  <span className="inline-block shrink-0 rounded-md border border-slate-500" style={{ width: size, height: size, backgroundColor: COLOR_RGB[color] ?? '#888' }} />
)

// Coffret à blocs (Émeraude) : liste, détail des saveurs, donner à un monstre, jeter. Les noms viennent de la ROM.
export default function BlockCaseScreen({ onClose, onPick }: Props) {
  const [view, setView] = useState<BlockCaseView | null | undefined>(undefined)
  const [sel, setSel] = useState(0)
  const [step, setStep] = useState<Step>('list')
  const [act, setAct] = useState(0)
  const [who, setWho] = useState(0)
  const [yes, setYes] = useState(1)
  const [msg, setMsg] = useState('')
  const pick = !!onPick

  const refresh = useCallback(async () => setView(await window.api.blockCaseView()), [])
  useEffect(() => void refresh(), [refresh])

  const blocks = view?.blocks ?? []
  const cur: BlockLine | undefined = blocks[sel]
  const actions = [tr('Donner', 'Give'), tr('Jeter', 'Toss'), tr('Retour', 'Back')]

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      const dir = menuDirection(e.keyCode)
      const move = dir === 'up' || dir === 'left' ? -1 : dir === 'down' || dir === 'right' ? 1 : 0
      if (isBackKey(e)) {
        if (step === 'list') (onPick ?? onClose)(-1)
        else setStep(step === 'toss' ? 'actions' : 'list')
        return
      }
      if (step === 'list') {
        if (move) setSel((s) => Math.max(0, Math.min(blocks.length - 1, s + move)))
        else if (isConfirmKey(e.keyCode) && cur) {
          if (onPick) onPick(sel)
          else {
            setAct(0)
            setStep('actions')
          }
        }
      } else if (step === 'actions') {
        if (move) setAct((a) => (a + move + actions.length) % actions.length)
        else if (isConfirmKey(e.keyCode)) {
          setMsg('')
          if (act === 0) {
            setWho(0)
            setStep('party')
          } else if (act === 1) {
            setYes(1)
            setStep('toss')
          } else setStep('list')
        }
      } else if (step === 'party') {
        const n = view?.party.length ?? 0
        if (move) setWho((w) => Math.max(0, Math.min(n - 1, w + move)))
        else if (isConfirmKey(e.keyCode) && view?.party[who]) {
          const uid = view.party[who].uid
          void window.api.blockGive(sel, uid).then((r) => {
            setMsg(r.message)
            if (r.view) setView(r.view)
            if (r.ok) {
              setSel((s) => Math.max(0, Math.min(s, (r.view?.blocks.length ?? 1) - 1)))
              setStep('list')
            }
          })
        }
      } else if (step === 'toss') {
        if (move) setYes((y) => (y === 0 ? 1 : 0))
        else if (isConfirmKey(e.keyCode)) {
          if (yes === 0) {
            void window.api.blockToss(sel).then((v) => {
              setView(v)
              setSel((s) => Math.max(0, Math.min(s, (v?.blocks.length ?? 1) - 1)))
              setMsg(tr('Le bloc est jeté.', 'The block is tossed.'))
            })
          }
          setStep('list')
        }
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [step, blocks.length, cur, sel, act, who, yes, view, onClose, onPick, actions.length])

  const mon: BlockMonLine | undefined = view?.party[who]
  const condNames = view?.conditions ?? []
  const keys = ['cool', 'beauty', 'cute', 'smart', 'tough'] as const

  return (
    <MenuFrame z={40}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold tracking-wide">{view?.title ?? ''}</h2>
        <div className="text-xs text-slate-400">
          {view ? `${blocks.length} / ${view.max}  ·  ` : ''}
          {pick ? tr('↑↓ choisir · Entrée valider · B annuler', '↑↓ choose · Enter confirm · B cancel') : tr('↑↓ bloc · Entrée menu · B fermer', '↑↓ block · Enter menu · B close')}
        </div>
      </div>
      {view === null && <p className="text-slate-300">{tr("Le Coffret n'existe que dans Émeraude.", 'The case only exists in Emerald.')}</p>}
      {view && (
        <div className="flex min-h-0 flex-1 gap-4">
          <div className="flex w-1/2 flex-col gap-1 overflow-y-auto rounded-2xl border border-slate-800 p-2">
            {blocks.length === 0 && <p className="p-3 text-slate-400">{tr('Aucun bloc.', 'No blocks.')}</p>}
            {blocks.map((b, i) => (
              <button
                key={i}
                type="button"
                tabIndex={-1}
                onClick={() => setSel(i)}
                className={`flex items-center gap-2 rounded-lg px-2 py-1 text-left text-sm ${i === sel ? 'bg-slate-700 ring-1 ring-[var(--accent)]' : 'hover:bg-slate-800'}`}
              >
                <Chip color={b.color} />
                <span className="flex-1 truncate">{b.name}</span>
                <span className="text-slate-300">{tr('Niv.', 'Lv.')} {b.level}</span>
              </button>
            ))}
          </div>
          <div className="flex w-1/2 flex-col gap-2">
            {step === 'party' || step === 'toss' ? null : cur ? (
              <div className="flex flex-col gap-2 rounded-2xl border border-slate-800 p-3">
                <div className="flex items-center gap-2 text-lg font-semibold">
                  <Chip color={cur.color} size={28} />
                  <span className="truncate">{cur.name}</span>
                </div>
                {cur.flavors.map((f) => (
                  <Bar key={f.name} label={f.name} value={f.value} max={Math.max(40, cur.level)} />
                ))}
                <Bar label={tr('Douceur', 'Smoothness')} value={cur.feel} max={99} />
              </div>
            ) : null}
            {step === 'actions' && (
              <div className="flex flex-col gap-1 rounded-2xl border border-slate-800 p-2">
                {actions.map((a, i) => (
                  <div key={a} className={`rounded-lg px-3 py-1 text-sm ${i === act ? 'bg-[var(--accent)] text-slate-950' : 'text-slate-200'}`}>
                    {a}
                  </div>
                ))}
              </div>
            )}
            {step === 'toss' && cur && (
              <div className="flex flex-col gap-2 rounded-2xl border border-slate-800 p-3">
                <p className="text-sm">{tr(`Jeter ${cur.name} ?`, `Toss ${cur.name}?`)}</p>
                {[tr('Oui', 'Yes'), tr('Non', 'No')].map((t, i) => (
                  <div key={t} className={`rounded-lg px-3 py-1 text-sm ${i === yes ? 'bg-[var(--accent)] text-slate-950' : 'text-slate-200'}`}>
                    {t}
                  </div>
                ))}
              </div>
            )}
            {step === 'party' && (
              <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto rounded-2xl border border-slate-800 p-2">
                <p className="px-1 text-xs text-slate-400">{tr('À qui donner ce bloc ?', 'Who gets this block?')}</p>
                {view.party.map((m, i) => (
                  <div key={m.uid} className={`rounded-lg px-2 py-1 text-sm ${i === who ? 'bg-slate-700 ring-1 ring-[var(--accent)]' : ''} ${m.egg ? 'opacity-40' : ''}`}>
                    {m.name} <span className="text-slate-400">{tr('Niv.', 'Lv.')} {m.level}</span>
                  </div>
                ))}
                {mon && !mon.egg && (
                  <div className="mt-2 flex flex-col gap-1 border-t border-slate-800 pt-2">
                    {keys.map((k, i) => (
                      <Bar key={k} label={condNames[i] ?? k} value={mon.cond[k]} />
                    ))}
                    <Bar label={tr('Lustre', 'Sheen')} value={mon.cond.sheen} />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {msg && <p className="rounded-xl bg-slate-800 px-3 py-2 text-sm">{msg}</p>}
    </MenuFrame>
  )
}
