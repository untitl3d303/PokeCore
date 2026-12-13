import { tr } from '@shared/lang/tr'
import { CHAIN_TIERS, chainOdds, cleanShinyHunt, type ShinyHuntRules } from '@shared/shinyHunt'
import { shinyLabel } from '@shared/rules'
import { chip } from './RulesPanel'

// Sous-menu du Shiny Hunt : coop ou rival, chaîne de captures (façon Let's Go). Mêmes réglages pour tout le salon.
interface Props {
  value: ShinyHuntRules
  odds: number // taux de Shiny choisi (1 sur N) : la table de la chaîne en dépend
  coop: boolean
  teams: boolean
  onChange: (r: ShinyHuntRules) => void
  readOnly: boolean
}

export default function ShinyHuntPanel({ value: r, odds, coop, teams, onChange, readOnly }: Props) {
  const put = (p: Partial<ShinyHuntRules>): void => {
    if (!readOnly) onChange(cleanShinyHunt({ ...r, ...p }))
  }
  const Style = ({ id, label, help }: { id: ShinyHuntRules['style']; label: string; help: string }) => (
    <button
      type="button"
      tabIndex={-1}
      title={help}
      disabled={readOnly}
      aria-pressed={r.style === id}
      className={chip(r.style === id)}
      onClick={(e) => {
        e.currentTarget.blur()
        put({ style: id })
      }}
    >
      {label}
    </button>
  )
  const Chk = ({ k, label, help, off }: { k: 'chain' | 'chainIvs'; label: string; help: string; off?: boolean }) => (
    <label title={help} className={`flex items-center gap-2 text-sm ${readOnly || off ? 'opacity-50' : 'cursor-pointer'}`}>
      <input type="checkbox" tabIndex={-1} disabled={readOnly || off} checked={r[k]} onChange={(e) => put({ [k]: e.target.checked })} className="h-4 w-4 accent-[var(--accent)]" />
      {label}
    </label>
  )
  return (
    <div className="grid gap-3 rounded-xl border border-slate-700 bg-slate-950/40 p-3 md:grid-cols-2">
      <Box title={tr('Partie', 'Game')}>
        <div className="flex flex-wrap gap-2">
          <Style id="coop" label={tr('🤝 Coop', '🤝 Co-op')} help={tr('Tous ensemble : un seul {#Dex} Shiny à remplir', 'All together: one shared Shiny {#Dex} to fill')} />
          <Style id="rival" label={tr('⚔ Rival', '⚔ Rival')} help={tr('Compétition : le plus de Shiny gagne', 'Competition: most Shiny wins')} />
        </div>
        <p className="text-xs text-slate-400">
          {r.style === 'coop'
            ? tr('Coop : chaque Shiny capturé par un joueur compte pour tout le monde.', 'Co-op: every Shiny caught by a player counts for everyone.')
            : teams
              ? tr('Rival par équipe : classement des équipes (Shiny de l’équipe réunis).', 'Team rival: teams are ranked (the team’s Shiny combined).')
              : tr('Rival : classement des joueurs. Coche « Équipes » plus bas pour jouer par équipe.', 'Rival: players are ranked. Tick “Teams” below to play in teams.')}
          {!coop && tr(' En solo : ton propre {#Dex} Shiny.', ' Solo: your own Shiny {#Dex}.')}
        </p>
        <p className="text-xs text-slate-400">{tr('Un Shiny reçu par échange ne compte pas (sauf évolution par échange).', 'A Shiny received by trade does not count (except trade evolutions).')}</p>
      </Box>
      <Box title={tr('Chaîne de captures', 'Catch combo')}>
        <Chk k="chain" label={tr('Chaîne de captures', 'Catch combo')} help={tr('Capturer la même espèce à la suite augmente le taux de Shiny de cette espèce', 'Catching the same species in a row raises that species’ Shiny rate')} />
        <Chk k="chainIvs" off={!r.chain} label={tr('IV parfaits garantis', 'Guaranteed perfect IVs')} help={tr('La chaîne garantit aussi des IV à 31', 'The combo also guarantees IVs of 31')} />
        {r.chain && (
          <table className="mt-1 text-xs text-slate-300">
            <thead>
              <tr className="text-slate-400">
                <th className="pr-3 text-left font-semibold">{tr('Chaîne', 'Combo')}</th>
                {r.chainIvs && <th className="pr-3 text-left font-semibold">{tr('IV max', 'Max IVs')}</th>}
                <th className="text-left font-semibold">{tr('Taux', 'Rate')}</th>
              </tr>
            </thead>
            <tbody>
              {CHAIN_TIERS.map((t, i) => {
                const next = CHAIN_TIERS[i + 1]
                return (
                  <tr key={t.from}>
                    <td className="pr-3">{next ? `${t.from} – ${next.from - 1}` : `${t.from}+`}</td>
                    {r.chainIvs && <td className="pr-3">{t.ivs === 0 ? '0' : tr(`${t.ivs} min.`, `${t.ivs} min.`)}</td>}
                    <td>{shinyLabel(chainOdds(odds, t.from))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        {r.chain && (
          <p className="text-xs text-slate-400">
            {tr('Casse la chaîne : capturer une autre espèce, laisser fuir ou mettre K.O. l’espèce chaînée, perdre un combat.', 'Breaks the combo: catching another species, letting the combo species flee or knocking it out, losing a battle.')}
          </p>
        )}
      </Box>
    </div>
  )
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-1.5 rounded-xl border border-slate-700 px-3 pb-2 pt-1">
      <legend className="px-1 text-sm font-semibold text-slate-200">{title}</legend>
      {children}
    </fieldset>
  )
}
