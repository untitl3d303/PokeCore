// Onglet « Graphismes » : décors 3D, zoom de la carte, fenêtre, performances.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { SINNOH_PLAYABLE } from '@shared/sinnohGate'
import { RESOLUTIONS, VIEW_ZOOMS, type WindowSettings } from '@shared/settings'
import { tr } from '@shared/lang/tr'
import { getDisplay, saveDisplay, subscribeDisplay } from './displayStore'
import DecorSection from './DecorSection'
import Quality3dSection from './Quality3dSection'
import PerfSection from './PerfSection'
import { Chips, Row, Section, chip } from './Section'

export default function GraphicsTab() {
  const display = useSyncExternalStore(subscribeDisplay, getDisplay)
  const [win, setWin] = useState<WindowSettings | null>(null)

  useEffect(() => {
    void window.api.getWindow().then(setWin)
  }, [])

  const applyWindow = (next: WindowSettings): void => {
    setWin(next)
    void window.api.setWindow(next).then(setWin)
  }

  const sameSize = (w: number, h: number): boolean => win !== null && win.width === w && win.height === h

  return (
    <div className="space-y-3 text-sm">
      {(SINNOH_PLAYABLE || JOHTO_PLAYABLE) && <DecorSection />}
      {GEN7_PLAYABLE && <Quality3dSection />}

      <Section title={tr('Tous les jeux', 'All games')}>
        <Row label={tr('Zoom de la carte', 'Map zoom')} help={tr('Voir plus large autour de vous', 'See a wider area around you')}>
          <Chips value={display.viewZoom} onPick={(viewZoom) => saveDisplay({ ...display, viewZoom })} options={VIEW_ZOOMS.map((z): [number, string] => [z.value, z.label])} />
        </Row>
      </Section>

      <Section title={tr('Fenêtre', 'Window')}>
        <div className="flex flex-wrap gap-2">
          {RESOLUTIONS.map((r) => (
            <button
              key={`${r.width}x${r.height}`}
              type="button"
              tabIndex={-1}
              disabled={win === null}
              className={chip(!!win && !win.fullscreen && sameSize(r.width, r.height))}
              onClick={(e) => {
                e.currentTarget.blur()
                if (win) applyWindow({ width: r.width, height: r.height, fullscreen: false })
              }}
            >
              {r.width} × {r.height}
            </button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--accent)]"
            checked={win?.fullscreen ?? false}
            disabled={win === null}
            onChange={(e) => win && applyWindow({ ...win, fullscreen: e.target.checked })}
          />
          {tr('Plein écran', 'Fullscreen')}
        </label>
      </Section>

      <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4">
        <PerfSection />
      </div>
    </div>
  )
}
