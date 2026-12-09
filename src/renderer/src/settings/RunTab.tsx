import { useEffect, useState } from 'react'
import type { GameRules } from '@shared/rules'
import type { SaveStatus } from '@shared/mon'
import RulesPanel from './RulesPanel'
import RestartPanel, { type RestartFn } from './RestartPanel'
import { tr } from '@shared/lang/tr'

// Paramètres > Partie : le même menu de règles que le lanceur et le salon.
// Mode et Random sont figés (partie commencée) ; le Random affiché est celui de la sauvegarde.
// Règles réellement appliquées : celles figées dans la sauvegarde l'emportent sur le choix du lanceur.
function applied(run: GameRules, st: SaveStatus): GameRules {
  const lk = st.lockedRules
  return {
    ...run,
    // Random figé à la fin du discours du Prof. ; avant, c'est celui choisi au lancement qui va s'appliquer.
    random: st.introDone ? st.random : run.random,
    mode: st.gameMode ?? run.mode,
    ...(lk ? { permadeath: lk.koMode ?? lk.permadeath, nuzlocke: lk.nuzlocke ?? run.nuzlocke } : {})
  }
}

export default function RunTab({ onRestart }: { onRestart?: RestartFn }) {
  const [rules, setRules] = useState<GameRules | null>(null)
  const [capNow, setCapNow] = useState<number | null>(null)
  useEffect(() => {
    void Promise.all([window.api.getRun(), window.api.getSaveStatus()]).then(([r, st]) => setRules(applied(r, st)))
  }, [])
  useEffect(() => {
    void window.api.levelCapNow().then(setCapNow)
  }, [rules])
  if (!rules) return null
  const change = (patch: Partial<GameRules>): void => {
    const { random: _ignored, mode: _mode, ...rest } = patch
    setRules({ ...rules, ...rest })
    void Promise.all([window.api.setRun(rest), window.api.getSaveStatus()]).then(([r, st]) => setRules(applied(r, st)))
  }
  return (
    <div>
      <p className="mb-3 text-xs text-slate-400">{tr('Choisies par l’hôte de la partie. S’appliquent aux prochains combats et rencontres.', 'Chosen by the host of the game. They apply to the next battles and encounters.')}</p>
      <RulesPanel value={rules} onChange={change} modeLocked randomLocked capNow={capNow} />
      {onRestart && <RestartPanel onRestart={onRestart} />}
    </div>
  )
}
