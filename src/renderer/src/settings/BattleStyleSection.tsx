import { useEffect, useState } from 'react'
import type { BattleChoice, BattleStyleView } from '@shared/battleStyle'
import { tr } from '@shared/lang/tr'
import { clearRomCaches } from '../game/neighbors'
import { AddDsButton } from './DsWarning'
import { Section, chip } from './Section'

const why = (denied: 'rom' | 'gens'): string =>
  denied === 'rom' ? tr('Il manque la ROM de ce jeu.', 'This game’s ROM is missing.') : tr('Ce jeu n’a pas les générations cochées dans la partie.', 'This game lacks the generations picked for this run.')

/** Réglage « Combats » : de quel jeu viennent monstres, décor et animations, ensemble. */
export default function BattleStyleSection() {
  const [view, setView] = useState<BattleStyleView | null>(null)
  const refresh = (): void => void window.api.battleStyleView().then(setView)
  useEffect(refresh, [])
  const pick = (v: BattleChoice): void => {
    void window.api.battleStyleSet(v).then((r) => {
      clearRomCaches()
      setView(r)
    })
  }
  if (!view) return null
  const auto = view.options.find((o) => o.id === view.auto)?.title ?? ''
  const choices: { id: BattleChoice; title: string; denied: 'rom' | 'gens' | null }[] = [
    { id: 'auto', title: `${tr('Automatique', 'Automatic')}${tr(' : ', ': ')}${auto}`, denied: null },
    ...view.options
  ]
  // un choix devenu impossible (ROM retirée, générations cochées) : « Automatique » est ce qui joue
  const chosen = choices.find((c) => c.id === view.choice && !c.denied)?.id ?? 'auto'
  const blocked = view.options.filter((o) => o.denied)
  return (
    <Section
      title={tr('Combats', 'Battles')}
      help={tr(
        'De quel jeu viennent les {#Mon} en combat, leur décor et les animations (attaques, envoi, capture), tous ensemble. Automatique suit le jeu joué et les générations cochées. Les règles, les cadres et les textes ne changent pas, ni les images hors combat. S’applique au prochain combat.',
        'Which game the {#Mon} in battle, their field and the animations (moves, send-out, capture) come from, all together. Automatic follows the game you play and the generations picked. Rules, boxes, text and pictures outside battle do not change. Applies to the next battle.'
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            tabIndex={-1}
            disabled={c.denied !== null}
            title={c.denied ? why(c.denied) : undefined}
            className={`${chip(chosen === c.id)} disabled:opacity-40`}
            onClick={(e) => {
              e.currentTarget.blur()
              pick(c.id)
            }}
          >
            {c.title}
          </button>
        ))}
        {view.options.some((o) => o.id === 'unys' && o.denied === 'rom') && <AddDsButton onDone={refresh} />}
      </div>
      {blocked.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-slate-400">
          {(['rom', 'gens'] as const).map((d) => {
            const names = blocked.filter((o) => o.denied === d).map((o) => o.title)
            return names.length ? (
              <li key={d}>
                {names.join(', ')}
                {tr(' : ', ': ')}
                {why(d)}
              </li>
            ) : null
          })}
        </ul>
      )}
    </Section>
  )
}
