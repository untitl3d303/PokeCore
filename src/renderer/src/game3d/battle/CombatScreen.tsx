// « Combat 3D » : préparation puis combat. La préparation est retenue à part de toute sauvegarde du jeu.
import { useEffect, useRef, useState } from 'react'
import type { Setup7 } from '@shared/battle7View'
import { tr } from '@shared/lang/tr'
import { useMenuNav } from '../../ui/useMenuNav'
import RomMissing from '../dex/RomMissing'
import { useCatalog } from './catalog'
import FightScreen from './FightScreen'
import PrepScreen from './PrepScreen'
import { DEFAULT_SETUP, fightOf } from './setup'
import { BTN } from './ui'
import type { FightConfig } from './useFight'

export default function CombatScreen({ onClose }: { onClose: () => void }): React.JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const { catalog, error } = useCatalog()
  const [setup, setSetup] = useState<Setup7 | null>(null)
  const [fight, setFight] = useState<{ config: FightConfig; n: number } | null>(null)
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    void window.api.battle7.loadSetup().then((s) => setSetup({ ...DEFAULT_SETUP, ...s }))
  }, [])
  // le combat et l'éditeur d'équipe ont leur propre navigation, au-dessus
  useMenuNav(root, { priority: 6, enabled: !fight && !editing, onBack: onClose })

  const change = (next: Setup7): void => {
    setSetup(next)
    void window.api.battle7.saveSetup(next)
  }
  const start = (): void => {
    if (!catalog || !setup) return
    void fightOf(setup, catalog.presets, catalog.stages.map((s) => s.id)).then((config) => setFight((f) => ({ config, n: (f?.n ?? 0) + 1 })))
  }

  return (
    <div ref={root} className="fixed inset-0 z-40 bg-slate-950 text-slate-100">
      {fight ? (
        <FightScreen key={fight.n} config={fight.config} onRematch={start} onPrep={() => setFight(null)} onQuit={onClose} />
      ) : catalog && setup ? (
        <PrepScreen catalog={catalog} setup={setup} onChange={change} onStart={start} onClose={onClose} onEditing={setEditing} />
      ) : (
        <div className="flex h-full flex-col items-center justify-center gap-3">
          {error ? <div className="max-w-2xl"><RomMissing {...error} /></div> : <p className="text-center text-sm">{tr('Lecture de la ROM d’Ultra-Soleil…', 'Reading the Ultra Sun ROM…')}</p>}
          <button type="button" data-nav-default onClick={onClose} className={BTN}>{tr('Retour', 'Back')}</button>
        </div>
      )}
    </div>
  )
}
