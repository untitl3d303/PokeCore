// Décors 3D (Platine et HeartGold) : choix tout prêts, aperçu, puis le détail ligne par ligne.
import { useEffect, useSyncExternalStore } from 'react'
import { AUTO_STEPS, decorValues, type DecorChoice, type DecorScale, type DecorValues } from '@shared/decorAuto'
import { tr } from '@shared/lang/tr'
import { ensureDecorAuto } from '../game/decorAutoRun'
import { getDisplay, saveDisplay, subscribeDisplay } from './displayStore'
import DecorPreview from './DecorPreview'
import { Chips, Row, Section } from './Section'

const stepName = (step: number): string =>
  [tr('Net', 'Sharp'), tr('Net sans anti-crénelage', 'Sharp without anti-aliasing'), tr('Léger', 'Light'), tr('Console', 'Console')][Math.min(step, AUTO_STEPS.length - 1)]

export default function DecorSection() {
  const display = useSyncExternalStore(subscribeDisplay, getDisplay)
  const values = decorValues(display)
  useEffect(ensureDecorAuto, [display.decor])

  const pick = (decor: DecorChoice): void => saveDisplay({ ...getDisplay(), decor })
  // toucher une ligne : « Personnalisé », en partant des valeurs affichées
  const set = (part: Partial<DecorValues>): void => saveDisplay({ ...getDisplay(), decor: 'custom', decorCustom: { ...values, ...part } })

  const card = (id: DecorChoice, label: string, help: string) => (
    <button
      key={id}
      type="button"
      tabIndex={-1}
      aria-pressed={display.decor === id}
      className={`hud-choice flex flex-col gap-1 rounded-xl border-2 px-3 py-2 text-left ${display.decor === id ? 'border-[var(--accent)]' : 'border-slate-700 hover:border-slate-500'}`}
      onClick={(e) => {
        e.currentTarget.blur()
        pick(id)
      }}
    >
      <span className="font-semibold">{label}</span>
      <span className="text-xs text-slate-400">{help}</span>
    </button>
  )
  const current = stepName(display.decorAuto?.step ?? 0)

  return (
    <Section title={tr('Décors 3D', '3D scenery')}>
      <div className="flex gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {card('auto', tr('Automatique (conseillé)', 'Automatic (recommended)'), tr(`Le plus net que votre PC supporte. Choix actuel : ${current}`, `The sharpest your PC can handle. Current choice: ${current}`))}
          <div className="grid grid-cols-2 gap-2">
            {card('sharp', tr('Net', 'Sharp'), tr('Taille de l’écran, bords doux', 'Screen size, soft edges'))}
            {card('light', tr('Léger', 'Light'), tr('Deux fois plus fin que la console', 'Twice as fine as the console'))}
            {card('console', 'Console', tr('Comme sur la DS', 'As on the DS'))}
            {card('custom', tr('Personnalisé', 'Custom'), tr('Réglé ci-dessous', 'Set below'))}
          </div>
        </div>
        <DecorPreview values={values} viewZoom={display.viewZoom} />
      </div>
      <div className="mt-3">
        <Row label={tr('Mise à l’échelle', 'Scaling')} help={tr('Netteté des maisons et objets', 'Sharpness of houses and objects')}>
          <Chips<DecorScale> value={values.scale} onPick={(scale) => set({ scale })} options={[['console', 'Console'], ['x2', '×2'], ['screen', tr('Écran', 'Screen')]]} />
        </Row>
        <Row label={tr('Anti-crénelage', 'Anti-aliasing')} help={tr('Bord des toits et objets', 'Edges of roofs and objects')}>
          <Chips<boolean> value={values.aa} onPick={(aa) => set({ aa })} options={[[false, tr('Non', 'Off')], [true, tr('Léger', 'Light')]]} />
        </Row>
        <Row label={tr('Sol et herbe', 'Ground and grass')} help={tr('Fort : arrondit les formes', 'Strong: rounds the shapes')}>
          <Chips<DecorValues['ground']> value={values.ground} onPick={(ground) => set({ ground })} options={[[0, 'Original'], [1, tr('Léger', 'Light')], [2, tr('Fort', 'Strong')]]} />
        </Row>
      </div>
    </Section>
  )
}
