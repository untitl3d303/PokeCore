// Fiche d'une attaque (type, catégorie, chiffres, effet en clair, description) : la même sur tous les écrans.
import { useEffect, useState } from 'react'
import type { MoveDetail, MoveKey } from '@shared/moveDetail'
import { TYPE_COLOR, TYPE_FR } from '@shared/battle'
import { tr } from '@shared/lang/tr'

// les textes dépendent de la partie (ROM, génération) : le cache ne vit que le temps d'un écran
// keep : garde la fiche précédente en attendant la nouvelle (sinon l'écran saute à chaque ligne survolée)
export function useMoveDetail(key: MoveKey | undefined, keep = false): MoveDetail | null {
  const [got, setGot] = useState<{ key: MoveKey; detail: MoveDetail | null } | null>(null)
  useEffect(() => {
    if (key === undefined || key === '') return
    let alive = true
    void window.api
      .moveDetails([key])
      .then((l) => alive && setGot({ key, detail: l[0] }))
      .catch(() => alive && setGot({ key, detail: null }))
    return () => {
      alive = false
    }
  }, [key])
  if (key === undefined || key === '') return null
  return got && (keep || got.key === key) ? got.detail : null
}

/** Effet puis description, sans les chiffres (déjà affichés par l'écran). */
export function MoveText({ detail, className = '' }: { detail: MoveDetail; className?: string }) {
  return (
    <div className={`flex flex-col gap-0.5 text-left ${className}`}>
      {detail.effects.map((e) => (
        <div key={e} className="font-semibold text-white">
          {e}
        </div>
      ))}
      {detail.desc && <div className="text-slate-300">{detail.desc}</div>}
    </div>
  )
}

/** Fiche complète : chiffres, effet et description. pp : ceux de l'attaque du monstre montré. */
export default function MoveInfo({ move, pp, className = '' }: { move: MoveKey | undefined; pp?: [number, number]; className?: string }) {
  const d = useMoveDetail(move, true)
  if (!d) return null
  return (
    <div data-move-info className={`border-2 border-[var(--accent)] bg-slate-900 px-3 py-2 text-left text-[13px] leading-snug text-slate-200 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-[14px] text-white">{d.name}</b>
        <span className="px-2 text-[12px] font-bold text-white" style={{ backgroundColor: TYPE_COLOR[Object.keys(TYPE_FR).find((k) => TYPE_FR[k] === d.type) ?? d.type] ?? '#64748b' }}>
          {d.type}
        </span>
        <span>
          {d.category} · {tr('Puiss.', 'Pow.')} {d.power || '—'} · {tr('Préc.', 'Acc.')} {d.accuracy || '—'} · PP {pp ? `${pp[0]}/${pp[1]}` : d.pp}
        </span>
      </div>
      <MoveText detail={d} className="mt-1" />
    </div>
  )
}
