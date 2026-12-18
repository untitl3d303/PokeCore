import { useEffect, useState, useSyncExternalStore } from 'react'
import { FPS_LIMITS, gpuModesFor, type PerfSettings, type PerfStatus } from '@shared/perf'
import { getDisplay, saveDisplay, subscribeDisplay } from './displayStore'
import { tr } from '@shared/lang/tr'

const chip = (on: boolean): string =>
  `rounded-xl px-3 py-1 text-sm ${on ? 'bg-[var(--accent)] text-slate-900' : 'bg-slate-700 text-slate-100 hover:bg-slate-600'}`

const webgl = (): Record<string, string> => ({
  enabled: tr('carte graphique', 'graphics card'),
  enabled_on: tr('carte graphique', 'graphics card'),
  enabled_force: tr('carte graphique (forcée)', 'graphics card (forced)'),
  unavailable_software: tr('logiciel (processeur)', 'software (CPU)'),
  disabled_software: tr('logiciel (processeur)', 'software (CPU)'),
  unavailable_off: tr('désactivé (dessin 2D)', 'disabled (2D drawing)'),
  disabled_off: tr('désactivé (dessin 2D)', 'disabled (2D drawing)')
})

// Performances : FPS (en direct) + moteur graphique et vsync (au prochain démarrage).
export default function PerfSection() {
  const display = useSyncExternalStore(subscribeDisplay, getDisplay)
  const [st, setSt] = useState<PerfStatus | null>(null)

  useEffect(() => {
    void window.api.getPerf().then(setSt)
  }, [])

  const savePerf = (next: PerfSettings): void => void window.api.setPerf(next).then(setSt)
  const pending = st !== null && (st.saved.gpu !== st.active.gpu || st.saved.vsync !== st.active.vsync)
  const modes = st ? gpuModesFor(st.platform) : []
  const fallback = st?.active.gpu === 'auto' ? st.active.autoFallback : null

  return (
    <section>
      <h3 className="mb-1 font-semibold">{tr('Performances', 'Performance')}</h3>
      <label className="flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[var(--accent)]"
          checked={display.showFps}
          onChange={(e) => saveDisplay({ ...display, showFps: e.target.checked })}
        />
        {tr('Afficher les FPS (images par seconde) en haut à gauche', 'Show FPS (frames per second) at the top left')}
      </label>

      <p className="mb-2 mt-3 text-xs text-slate-400">
        {tr(
          'Limite d’images par seconde de la carte. Moins = moins de chauffe et de batterie. S’applique tout de suite. Avec la vsync, la limite se cale sur l’écran pour rester fluide (écran 165 Hz : 60 → 55, 120 → 82 ; « Max » = fréquence de l’écran).',
          'Frames per second limit of the map. Lower = less heat and battery use. Applies right away. With vsync, the limit is matched to the screen to stay smooth (165 Hz screen: 60 → 55, 120 → 82; “Max” = screen refresh rate).'
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {FPS_LIMITS.map((f) => (
          <button
            key={f.value}
            type="button"
            tabIndex={-1}
            className={chip(display.fpsLimit === f.value)}
            onClick={(e) => {
              e.currentTarget.blur()
              saveDisplay({ ...display, fpsLimit: f.value })
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      <label className="mt-3 flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[var(--accent)]"
          checked={st?.saved.vsync ?? true}
          disabled={st === null}
          onChange={(e) => st && savePerf({ ...st.saved, vsync: e.target.checked })}
        />
        {tr(
          'Synchronisation verticale (vsync) : calée sur l’écran, sans déchirure. Décochée : au-delà de la fréquence de l’écran.',
          'Vertical sync (vsync): matched to the screen, no tearing. Unchecked: can go beyond the screen refresh rate.'
        )}
      </label>

      <h4 className="mb-1 mt-4 font-semibold">{tr('Accélération matérielle', 'Hardware acceleration')}</h4>
      <div className="flex flex-wrap gap-2">
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            tabIndex={-1}
            title={m.help}
            disabled={st === null}
            className={chip(st?.saved.gpu === m.id)}
            onClick={(e) => {
              e.currentTarget.blur()
              if (st) savePerf({ ...st.saved, gpu: m.id })
            }}
          >
            {m.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-400">{modes.find((m) => m.id === st?.saved.gpu)?.help}</p>
      {st && (
        <p className="mt-1 text-xs text-slate-400">
          {tr('En ce moment :', 'Currently:')} {webgl()[st.webgl] ?? st.webgl}
          {st.webgl2 && st.webgl2 !== st.webgl && ` · WebGL2 : ${webgl()[st.webgl2] ?? st.webgl2}`}
          {fallback && tr(` — mode sûr choisi après un plantage : ${modes.find((m) => m.id === fallback)?.label ?? fallback}`, ` — safe mode chosen after a crash: ${modes.find((m) => m.id === fallback)?.label ?? fallback}`)}
        </p>
      )}
      {pending && (
        <div className="mt-2 flex items-center gap-3 text-xs">
          <span className="text-amber-300">{tr('Pris en compte au prochain démarrage.', 'Applied at the next start.')}</span>
          <button type="button" tabIndex={-1} className={chip(true)} onClick={() => void window.api.relaunch()}>
            {tr('Redémarrer maintenant', 'Restart now')}
          </button>
        </div>
      )}
    </section>
  )
}
