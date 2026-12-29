// Cri du {#Mon} de la fiche : bouton, et cri à l'ouverture (coupable).
import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { playCry } from '../../audio/gen7Sound'

const KEY = 'pokecoop-dex-cry'
const known = (): boolean => {
  try {
    return localStorage.getItem(KEY) !== '0'
  } catch {
    return true
  }
}

export default function DexCry({ species, form }: { species: number; form: number }): React.JSX.Element {
  const [auto, setAuto] = useState(known)
  const [missing, setMissing] = useState(false)
  const play = (): void => void playCry(species, form).then((ok) => setMissing(!ok))
  useEffect(() => {
    setMissing(false)
    if (known()) play()
  }, [species, form])
  const toggle = (): void => {
    setAuto(!auto)
    try {
      localStorage.setItem(KEY, auto ? '0' : '1')
    } catch {
      // pas de stockage : le choix ne vaut que pour cette fiche
    }
  }
  if (missing) return <span className="ml-auto text-[11px] text-slate-500">{tr('Cri : pas encore trouvé pour cette espèce.', 'Cry: not found yet for this species.')}</span>
  return (
    <span className="ml-auto flex items-center gap-2">
      <label className="flex items-center gap-1 text-[11px] text-slate-400">
        <input type="checkbox" tabIndex={-1} checked={auto} onChange={toggle} />
        {tr('à l’ouverture', 'on open')}
      </label>
      <button type="button" tabIndex={-1} data-cry onClick={play} className="rounded-full border border-slate-700 px-3 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700">
        ♪ {tr('Cri', 'Cry')}
      </button>
    </span>
  )
}
