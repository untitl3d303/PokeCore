import { useEffect, useRef, useState } from 'react'
import type { SlotSummary } from '@shared/mon'
import { REGIONS } from '@shared/game'
import { tr, trLang } from '@shared/lang/tr'
import { word } from '@shared/lang/words'

export const NEW_SLOT = 'new'

export function playTime(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  return `${h} h ${String(m).padStart(2, '0')} min`
}

function when(iso: string | null): string {
  if (!iso) return tr('jamais', 'never')
  try {
    return new Date(iso).toLocaleString(trLang() === 'en' ? 'en-GB' : 'fr-FR')
  } catch {
    return iso
  }
}

export function MonSprite({ dex, form, shiny, name }: { dex: number; form?: number; shiny: boolean; name: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void window.api.getBattleSprites(dex, shiny, { form }).then((s) => alive && setSrc(s.front))
    return () => {
      alive = false
    }
  }, [dex, shiny, form])
  return <div className="h-12 w-12 shrink-0">{src && <img src={src} alt={name} title={name} className="h-12 w-12" style={{ imageRendering: 'pixelated' }} />}</div>
}

interface Props {
  slots: SlotSummary[]
  selected: string
  onSelect: (id: string) => void
  onDelete: (id: string) => void
}

// Choix de la sauvegarde (même style que les listes du Sac) : une ligne par partie + « Nouvelle partie ».
export default function SlotPicker({ slots, selected, onSelect, onDelete }: Props) {
  const [confirm, setConfirm] = useState<string | null>(null)
  const selRef = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    selRef.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  // mp-card / mp-create / mp-act : même style HUD que l'onglet Multi (assets/hudMulti.css)
  const row = (on: boolean, kind = 'mp-card'): string =>
    `${kind} flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2 text-left transition-transform duration-150 ${
      on ? 'border-[var(--accent)] bg-slate-800 shadow-lg' : 'border-transparent bg-slate-800/50 hover:bg-slate-800'
    }`
  const pop = (on: boolean) => ({ transform: on ? 'scale(1.02)' : 'scale(1)' })
  return (
    <div className="flex flex-col gap-2 px-2 py-1">
      {slots.map((s) => (
        <div key={s.id} className="mp-row flex items-stretch gap-2">
          <button ref={selected === s.id ? selRef : undefined} type="button" tabIndex={-1} style={pop(selected === s.id)} aria-pressed={selected === s.id} onClick={(e) => { e.currentTarget.blur(); onSelect(s.id) }} className={row(selected === s.id)}>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="mp-name text-base font-bold">{s.trainerName}</span>
                <span className="text-sm text-[var(--accent)]">⏱ {playTime(s.playSeconds)}</span>
                <span className="text-xs text-slate-400">🏅 {s.badges}/8 · {word('Dex')} {s.dexCaught}</span>
                <span className="text-xs text-slate-400">{REGIONS.find((r) => r.id === s.region)?.name ?? 'Kanto'}</span>
              </div>
              <div className="text-xs text-slate-500">{tr('Sauvegardé : ', 'Saved: ')}{when(s.savedAt)}</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {s.party.length === 0 && <span className="text-xs text-slate-500">{tr('Pas encore de {#Mon}', 'No {#Mon} yet')}</span>}
                {s.party.map((p, i) => (
                  <div key={i} className="flex flex-col items-center">
                    <MonSprite dex={p.dex} form={p.form} shiny={p.shiny} name={p.name} />
                    <span className="text-[10px] text-slate-400">{tr('N.', 'Lv.')}{p.level}</span>
                  </div>
                ))}
              </div>
            </div>
          </button>
          <button
            type="button"
            tabIndex={-1}
            title={tr('Supprimer cette sauvegarde', 'Delete this save')}
            onClick={() => {
              if (confirm === s.id) {
                setConfirm(null)
                onDelete(s.id)
              } else setConfirm(s.id)
            }}
            className="mp-act mp-del rounded-xl bg-slate-800 px-3 text-sm hover:bg-rose-900"
          >
            {confirm === s.id ? tr('Sûr ?', 'Sure?') : '✕'}
          </button>
        </div>
      ))}
      <button ref={selected === NEW_SLOT ? selRef : undefined} type="button" tabIndex={-1} style={pop(selected === NEW_SLOT)} aria-pressed={selected === NEW_SLOT} onClick={(e) => { e.currentTarget.blur(); onSelect(NEW_SLOT) }} className={row(selected === NEW_SLOT, 'mp-create')}>
        <span className="mp-title text-base font-bold">+ {tr('Nouvelle partie', 'New game')}</span>
        <span className="mp-sub text-xs text-slate-500">{tr('(nouvel emplacement, les autres ne bougent pas)', '(new slot, the others stay untouched)')}</span>
      </button>
    </div>
  )
}
