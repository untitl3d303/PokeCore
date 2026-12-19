import { useEffect, useState } from 'react'
import MenuFrame from './MenuFrame'
import { tr } from '@shared/lang/tr'
import { contacts, type RematchView } from '@shared/emRematch'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection, moveCursor } from './menuNav'
import { fillText } from './dialogBus'

interface Props {
  data: RematchView
  flags: ReadonlySet<number>
  want: Record<number, number> // revanches en attente par ligne
  call: (row: number) => string // texte de l'appel de ce dresseur (ROM)
  onClose: () => void
}

// PokéNav (Émeraude) : liste des dresseurs enregistrés au Match Call ; « ! » = veut une revanche ; Entrée = l'appeler.
export default function PokenavScreen({ data, flags, want, call, onClose }: Props) {
  const list = contacts({ want, steps: 0, wild: 0, trainers: 0 }, data.rows, flags)
  const [cur, setCur] = useState(0)
  const [said, setSaid] = useState<string | null>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.repeat) return
      if (isBackKey(e)) {
        e.preventDefault()
        if (said !== null) setSaid(null)
        else onClose()
        return
      }
      if (said !== null) {
        if (isConfirmKey(e.keyCode)) setSaid(null)
        return
      }
      const dir = menuDirection(e.keyCode)
      if (dir) setCur((c) => moveCursor(c, dir, list.length, 1))
      else if (isConfirmKey(e.keyCode) && list[cur]) setSaid(call(list[cur].row))
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <MenuFrame z={40} backdrop="bg-black/80" className="items-center">
      <h2 className="text-lg font-bold">{tr('POKéNAV — Match Call', 'POKéNAV — Match Call')}</h2>
      {list.length === 0 && <p className="text-sm text-slate-400">{tr('Aucun dresseur enregistré. Après un combat, un dresseur peut te donner son numéro.', 'No trainer registered yet. After a battle, a trainer may give you their number.')}</p>}
      <div className="flex w-full max-w-xl flex-1 flex-col gap-1 overflow-y-auto">
        {list.map((c, i) => (
          <button
            key={c.row}
            onClick={() => (setCur(i), setSaid(call(c.row)))}
            className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left ${i === cur ? 'border-amber-400 bg-slate-800' : 'border-slate-700 bg-slate-950/60'}`}
          >
            <span className="w-5 text-center text-lg text-red-400" title={tr('Veut un combat', 'Wants a battle')}>{c.wants ? '!' : ''}</span>
            <span className="flex-1 font-semibold">{data.names[c.trainer] ?? '?'}</span>
            <span className="text-xs text-slate-400">{data.places[c.row] ?? ''}</span>
          </button>
        ))}
      </div>
      {said !== null && (
        <div className="w-full max-w-xl whitespace-pre-line rounded-xl border border-amber-400/60 bg-slate-950 p-3 text-sm" onClick={() => setSaid(null)}>
          {fillText(said)}
        </div>
      )}
      <p className="text-xs text-slate-500">{tr('Haut / Bas : choisir · Entrée : appeler · Retour : fermer', 'Up / Down: choose · Enter: call · Back: close')}</p>
    </MenuFrame>
  )
}
