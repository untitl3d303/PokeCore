import { useEffect, useState } from 'react'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { megaBlocked } from '@shared/mega'
import { shownBattleRules, hasRecentGens, type BattleRules } from '@shared/battleRules'
import type { GameRules } from '@shared/rules'
import { tr } from '@shared/lang/tr'

// Règle de partie « Règles de combat » : fiche du menu des règles (lanceur, salon, Paramètres > Partie).

/** ROM d'Ultra-Soleil là ? (null = pas encore su). */
export function useUltraReady(): boolean | null {
  const [ready, setReady] = useState<boolean | null>(null)
  useEffect(() => {
    if (GEN7_PLAYABLE) void window.api.ultraReady().then(setReady)
  }, [])
  return ready
}

interface Props {
  value: GameRules
  ready: boolean | null
  started: boolean // partie déjà commencée : rien n'est choisi à sa place
  readOnly: boolean
  onChange: (battleRules: BattleRules) => void
  onMega: (mega: boolean) => void
}

export default function BattleRulesCard({ value, ready, started, readOnly, onChange, onMega }: Props) {
  const shown = ready === false ? 'game' : shownBattleRules(value, started) // sans la ROM, la partie se joue comme le jeu
  // 6e ou 7e génération cochée avant tout choix : on écrit Ultra-Soleil, pour que tout le groupe ait la même règle
  const place = !started && !readOnly && ready === true && value.battleRules === undefined && hasRecentGens(value.random)
  useEffect(() => {
    if (place) onChange('ultra')
  }, [place])
  // Méga : grisé avec sa raison tant qu'une condition manque ; allumé d'office dans une partie neuve qui les remplit
  const blocked = megaBlocked(value.random, shown === 'ultra')
  const megaShown = !blocked && (value.mega ?? (!started && ready === true))
  const megaPlace = !started && !readOnly && ready === true && value.mega === undefined && !blocked && value.battleRules === 'ultra'
  useEffect(() => {
    if (megaPlace) onMega(true)
  }, [megaPlace])
  const option = (id: BattleRules, label: string, note: string, off: boolean): React.ReactNode => (
    <button
      type="button"
      tabIndex={-1}
      aria-pressed={shown === id}
      disabled={readOnly || off}
      className={`rp-it ${off ? 'rp-off' : ''}`}
      onClick={(e) => {
        e.currentTarget.blur()
        onChange(id)
      }}
    >
      <i className="rp-led" />
      {label}
      <span className="rp-note">{note}</span>
    </button>
  )
  return (
    <section className="rp-card">
      <h4>{tr('Règles de combat', 'Battle rules')}</h4>
      <div className="rp-list">
        {option('game', tr('Comme le jeu', 'Like the game'), tr('combats d’origine', 'original battles'), false)}
        {option('ultra', tr('Ultra-Soleil', 'Ultra Sun'), tr('7e génération', '7th generation'), ready !== true)}
      </div>
      <p className="rp-help">
        {ready === false
          ? tr('Ultra-Soleil grisé : il manque sa ROM, d’où viennent les noms et les textes des attaques, talents et objets récents.', 'Ultra Sun greyed out: its ROM is missing, and recent move, Ability and item names and texts come from it.')
          : shown === 'ultra'
            ? tr('Types (dont la Fée), dégâts, statuts, météo, talents, statistiques et attaques de la 7e génération. XP et capture restent celles du jeu. La Zone de Combat, la Tour de Combat et les équipes louées gardent les règles du jeu.', '7th generation types (Fairy included), damage, status, weather, Abilities, stats and moves. EXP and catching stay as in the game. The Battle Frontier, Battle Tower and rental teams keep the game’s rules.')
            : tr('Les combats suivent le jeu joué.', 'Battles follow the game you are playing.')}
      </p>
      <div className="rp-list">
        <button
          type="button"
          tabIndex={-1}
          data-mega-rule
          aria-pressed={megaShown}
          disabled={readOnly || !!blocked}
          className={`rp-it ${blocked ? 'rp-off' : ''}`}
          onClick={(ev) => {
            ev.currentTarget.blur()
            onMega(!megaShown)
          }}
        >
          <i className="rp-led" />
          {tr('Méga-Évolutions', 'Mega Evolutions')}
          <span className="rp-note">{tr('par les champions', 'from Gym Leaders')}</span>
        </button>
      </div>
      {blocked && <p className="rp-help">{blocked}</p>}
    </section>
  )
}
