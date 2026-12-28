// Invitation acceptée dans une partie que je ne connais pas encore : avec quelle sauvegarde j'y vais ?
// Ma progression reste à moi : si l'hôte supprime sa partie, je peux la reprendre ailleurs (ou la relancer moi-même).
import { useEffect, useRef, useState } from 'react'
import type { SlotSummary } from '@shared/mon'
import { startedWith, type MultiSave } from '@shared/coop/multiSave'
import { tr } from '@shared/lang/tr'
import { REGIONS } from '@shared/game'
import { useMenuNav } from '../ui/useMenuNav'
import { playTime } from '../SlotPicker'

interface Props {
  host: string
  me: string
  multi: MultiSave[]
  onPick: (slotId: string | null) => void // null = nouvelle histoire
  onBack: () => void
}

export default function JoinSavePicker({ host, me, multi, onPick, onBack }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [slots, setSlots] = useState<SlotSummary[] | null>(null)
  useMenuNav(ref, { onBack })
  useEffect(() => {
    void window.api.listSlots().then(setSlots)
  }, [])
  const groupOf = (id: string): MultiSave | undefined => multi.find((m) => m.slotId === id)
  // les parties déjà jouées avec lui d'abord : c'est souvent celle-là qu'on reprend
  const ours = new Set(startedWith(multi, host).map((m) => m.slotId))
  const sorted = slots && [...slots].sort((a, b) => Number(ours.has(b.id)) - Number(ours.has(a.id)))
  const row = 'flex w-full flex-col items-start rounded-xl border-2 border-transparent bg-slate-800/60 px-4 py-2 text-left hover:border-[var(--accent)] hover:bg-slate-800 focus:border-[var(--accent)]'
  return (
    <div ref={ref} className="flex h-full w-full items-center justify-center bg-slate-900 p-6 text-slate-100">
      <div className="flex max-h-full w-full max-w-lg flex-col gap-3">
        <div className="text-xl font-bold text-[var(--accent)]">{tr(`Rejoindre ${host}`, `Join ${host}`)}</div>
        <p className="text-sm text-slate-300">{tr('Avec quelle sauvegarde ? Ta progression reste dans ta sauvegarde, même si les autres suppriment la leur.', 'With which save? Your progress stays in your save, even if the others delete theirs.')}</p>
        {REGIONS.length > 1 && (
          <p className="text-sm text-slate-400">{tr('Tous les joueurs sont dans la même région. Si tu choisis une sauvegarde de l’autre région, une nouvelle histoire commence à la place.', 'All players are in the same region. If you pick a save from the other region, a new story starts instead.')}</p>
        )}
        <div className="flex flex-col gap-2 overflow-y-auto">
          <button type="button" data-nav-default onClick={() => onPick(null)} className={row}>
            <span className="font-bold">＋ {tr('Nouvelle histoire', 'New story')}</span>
            <span className="text-xs text-slate-400">{tr('(nouvel emplacement, tes autres sauvegardes ne bougent pas)', '(new slot, your other saves stay untouched)')}</span>
          </button>
          {slots === null && <p className="text-sm text-slate-500">{tr('Chargement…', 'Loading…')}</p>}
          {sorted?.map((s) => {
            const g = groupOf(s.id)
            return (
              <button key={s.id} type="button" onClick={() => onPick(s.id)} className={row}>
                <span className="font-bold">
                  {s.introDone ? s.trainerName : tr('Partie pas commencée', 'Not started')} <span className="text-sm font-normal text-[var(--accent)]">⏱ {playTime(s.playSeconds)}</span>
                </span>
                <span className="text-xs text-slate-400">
                  {REGIONS.length > 1 && `${REGIONS.find((r) => r.id === s.region)?.name ?? 'Kanto'} · `}🏅 {s.badges}/8 · {tr('équipe', 'team')} {s.party.length}
                  {g ? tr(` · multi avec ${g.players.filter((n) => n !== me).join(', ')}`, ` · co-op with ${g.players.filter((n) => n !== me).join(', ')}`) : tr(' · solo', ' · solo')}
                </span>
              </button>
            )
          })}
        </div>
        <button type="button" onClick={onBack} className="self-start rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700">
          {tr('← Retour', '← Back')}
        </button>
      </div>
    </div>
  )
}
