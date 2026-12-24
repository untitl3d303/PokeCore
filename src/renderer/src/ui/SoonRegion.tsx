import { SOON_REGIONS, type RegionInfo } from '@shared/game'
import { tr } from '@shared/lang/tr'

export function SoonTag() {
  return <span className="rounded bg-sky-500/20 px-2 py-0.5 text-xs text-sky-300">{tr('Bientôt', 'Coming soon')}</span>
}

// Région annoncée mais pas encore ouverte : case grisée, jamais cliquable ni prise par le clavier.
function SoonRegion({ r }: { r: RegionInfo }) {
  return (
    <div aria-disabled="true" className="hud-choice flex w-full cursor-default flex-col gap-0.5 rounded-xl border-2 border-transparent bg-slate-800/50 px-4 py-3 text-left text-slate-300 opacity-60">
      <div className="flex items-center gap-2 text-lg font-bold">
        {r.name}
        <SoonTag />
      </div>
      <div className="text-sm text-slate-400">{r.game}</div>
    </div>
  )
}

export default function SoonRegions() {
  return (
    <>
      {SOON_REGIONS.map((r) => (
        <SoonRegion key={r.id} r={r} />
      ))}
    </>
  )
}
