import { useEffect, useMemo, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { word } from '@shared/lang/words'
import { TEAM_COLORS, TEAM_NAMES } from '@shared/coop/teams'
import { shinyLabel } from '@shared/rules'
import { coopSummary, mergedLog, ownedDex, ranking, SHINY_DEX_SIZE } from '@shared/shinyHunt'
import { getRoom, teamMode } from '../net/coopRoom'
import { clearShinyHunt, hunters, startShinyHunt, useShinyBoard } from '../net/shinyHuntService'

// Mode Shiny Hunt : onglet sur le bord droit (classement / résumé, dernières captures, dex Shiny) et compteur de chaîne.

const icons = new Map<number, Promise<string | null>>()
const iconOf = (n: number): Promise<string | null> => {
  let p = icons.get(n)
  if (!p) {
    p = window.api.getMonIcon(n).catch(() => null)
    icons.set(n, p)
  }
  return p
}

function MonIcon({ n }: { n: number }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void iconOf(n).then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [n])
  return (
    <div
      className="h-8 w-8 shrink-0"
      style={url ? { backgroundImage: `url(${url})`, backgroundSize: '32px 64px', backgroundPosition: '0 0', imageRendering: 'pixelated' } : undefined}
    />
  )
}

let namesCache: string[] | null = null
function useSpeciesNames(): string[] {
  const [names, setNames] = useState<string[]>(namesCache ?? [])
  useEffect(() => {
    if (namesCache) return
    void window.api.getNames().then((n) => {
      namesCache = n?.species ?? []
      setNames(namesCache)
    })
  }, [])
  return names
}

// Compteur de chaîne (en haut à droite) : affiché tant que la chaîne tient.
export function ChainBadge() {
  const { mine } = useShinyBoard()
  const names = useSpeciesNames()
  const c = mine?.chain
  if (!mine?.rules?.chain || !c) return null
  return (
    <div className="flex items-center gap-2 rounded-lg border border-emerald-500/60 bg-slate-900/85 px-2 py-1 text-xs text-slate-100" title={tr('Chaîne de captures : capture encore la même espèce', 'Catch combo: catch the same species again')}>
      <MonIcon n={c.dex} />
      <div className="flex flex-col leading-tight">
        <span className="font-bold text-emerald-300">{tr(`Chaîne ×${c.count}`, `Combo ×${c.count}`)}</span>
        <span className="text-slate-300">
          {names[c.dex] || c.species} · {shinyLabel(c.odds)}
        </span>
      </div>
    </div>
  )
}

export default function ShinyHuntPanel({ hidden }: { hidden: boolean }) {
  const board = useShinyBoard()
  const names = useSpeciesNames()
  const [open, setOpen] = useState(false)
  const [missingOnly, setMissingOnly] = useState(false)

  useEffect(() => {
    const stop = startShinyHunt()
    return () => {
      stop()
      clearShinyHunt()
    }
  }, [])

  const rules = board.mine?.rules
  const meLabel = tr('Moi', 'Me')
  const list = useMemo(() => hunters(board, meLabel), [board, meLabel])
  if (!rules || hidden) return null

  const room = getRoom()
  const teams = teamMode() ? room?.teams : undefined
  const coop = rules.style === 'coop'
  const owned = ownedDex(list, rules.style, list[0].name, teams)
  const ranks = coop ? [] : ranking(list, teams, (t) => tr(`Équipe ${TEAM_NAMES[t]}`, `Team ${TEAM_NAMES[t]}`))
  const sum = coopSummary(list)
  const recent = mergedLog(list, 8)
  const nameOf = (n: number): string => names[n] || `${tr('n°', 'No.')}${n}`
  const dex = Array.from({ length: SHINY_DEX_SIZE }, (_, i) => i + 1).filter((n) => !missingOnly || !owned.has(n))
  const mineCount = [...owned].filter((n) => n <= SHINY_DEX_SIZE).length

  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur()
          setOpen((o) => !o)
        }}
        className={`absolute top-1/2 z-20 -translate-y-1/2 rounded-l-lg border border-r-0 border-emerald-500/60 bg-slate-900/90 px-1.5 py-3 text-xs font-semibold text-emerald-300 hover:bg-slate-800 [writing-mode:vertical-rl] ${open ? 'right-80' : 'right-0'}`}
        title={tr('Shiny Hunt', 'Shiny Hunt')}
      >
        ✨ Shiny {mineCount}/{SHINY_DEX_SIZE}
      </button>
      {open && (
        <aside className="absolute bottom-10 right-0 top-14 z-20 flex w-80 flex-col gap-3 overflow-y-auto rounded-l-xl border border-r-0 border-slate-700 bg-slate-950/95 p-3 text-xs text-slate-100">
          <h2 className="text-sm font-bold">
            ✨ Shiny Hunt · {coop ? tr('Coop', 'Co-op') : teams ? tr('Rival par équipe', 'Team rival') : tr('Rival', 'Rival')}
          </h2>

          {coop ? (
            <section className="flex flex-col gap-1">
              <p className="text-sm">
                <strong className="text-emerald-300">{sum.caught}</strong> / {SHINY_DEX_SIZE} {tr('espèces', 'species')} · <strong>{sum.missing}</strong> {tr('manquantes', 'missing')}
              </p>
              {list.length > 1 && (
                <ul className="flex flex-wrap gap-x-3 text-slate-300">
                  {list.map((h) => (
                    <li key={h.name}>
                      {h.name} : {h.total}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : (
            <section className="flex flex-col gap-1">
              <h3 className="font-semibold uppercase tracking-wide text-slate-400">{tr('Classement', 'Ranking')}</h3>
              <ol className="flex flex-col gap-1">
                {ranks.map((r, i) => (
                  <li key={r.label} className="flex items-center gap-2 rounded-lg bg-slate-800/70 px-2 py-1" title={r.members.join(', ')}>
                    <span className="w-5 font-bold text-slate-400">{i + 1}.</span>
                    {r.team > 0 && <span className="h-2.5 w-2.5 rounded-full" style={{ background: TEAM_COLORS[r.team] }} />}
                    <span className="flex-1 truncate font-semibold">{r.label}</span>
                    <span className="text-emerald-300">{r.caught}</span>
                    <span className="text-slate-400">· {tr(`${r.missing} manquants`, `${r.missing} missing`)}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <section className="flex flex-col gap-1">
            <h3 className="font-semibold uppercase tracking-wide text-slate-400">{tr('Dernières captures', 'Recent catches')}</h3>
            {recent.length === 0 && <p className="text-slate-500">{tr('Aucun Shiny pour l’instant.', 'No Shiny yet.')}</p>}
            {recent.map((e, i) => (
              <div key={`${e.name}-${e.at}-${i}`} className="flex items-center gap-2">
                <MonIcon n={e.dex} />
                <span className="flex-1 truncate">
                  <strong>{e.name}</strong> · {nameOf(e.dex)} {tr('N.', 'Lv.')}
                  {e.level}
                </span>
              </div>
            ))}
          </section>

          <section className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold uppercase tracking-wide text-slate-400">
                {word('Dex')} Shiny · {mineCount}/{SHINY_DEX_SIZE}
              </h3>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur()
                  setMissingOnly((m) => !m)
                }}
                className={`rounded-full px-2 py-0.5 ${missingOnly ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 text-slate-300'}`}
              >
                {tr('Manquants', 'Missing')}
              </button>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {dex.map((n) => (
                <div
                  key={n}
                  title={`${n}. ${nameOf(n)}`}
                  className={`flex flex-col items-center rounded-md border py-0.5 ${owned.has(n) ? 'border-emerald-400 bg-emerald-500/25' : 'border-slate-800 bg-slate-900'}`}
                >
                  <MonIcon n={n} />
                  <span className={`text-[9px] ${owned.has(n) ? 'text-emerald-200' : 'text-slate-500'}`}>{n}</span>
                </div>
              ))}
            </div>
          </section>
        </aside>
      )}
    </>
  )
}
