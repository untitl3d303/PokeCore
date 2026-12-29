import { useEffect, useState } from 'react'
import type { GameRules } from '@shared/rules'
import type { SaveStatus } from '@shared/mon'
import type { Region } from '@shared/game'
import { cleanVotePatch, votesNeeded } from '@shared/coop/rulesVote'
import RulesPanel from './RulesPanel'
import RestartPanel, { type RestartFn } from './RestartPanel'
import { getGameRoom, useGameRoom } from '../net/gameRoomService'
import { refreshShiny } from '../net/shinyHuntService'
import { tr } from '@shared/lang/tr'

// Paramètres > Partie : le même menu de règles que le lanceur et le salon.
// Mode et Random sont figés (partie commencée) ; le Random affiché est celui de la sauvegarde.
// En développement et en solo, tout est modifiable (la partie devient non certifiable).
const FROZEN: (keyof GameRules)[] = ['mode', 'permadeath', 'nuzlocke', 'random']

// Règles réellement appliquées : celles figées dans la sauvegarde l'emportent sur le choix du lanceur.
function applied(run: GameRules, st: SaveStatus): GameRules {
  const lk = st.lockedRules
  return {
    ...run,
    // Random figé à la fin du discours du Prof. ; avant, c'est celui choisi au lancement qui va s'appliquer.
    random: st.introDone ? st.random : run.random,
    mode: st.introDone ? (st.gameMode ?? run.mode) : run.mode,
    battleRules: st.introDone ? (st.battleRules ?? 'game') : run.battleRules,
    mega: st.introDone ? (st.mega ?? false) : run.mega,
    ...(lk ? { permadeath: lk.koMode ?? lk.permadeath, nuzlocke: lk.nuzlocke ?? run.nuzlocke } : {})
  }
}

export default function RunTab({ onRestart }: { onRestart?: RestartFn }) {
  const [rules, setRules] = useState<GameRules | null>(null)
  const [region, setRegion] = useState<Region>('kanto')
  const [capNow, setCapNow] = useState<number | null>(null)
  const [started, setStarted] = useState(false)
  const [draft, setDraft] = useState<Partial<GameRules>>({}) // coop : changements à proposer au vote
  const room = useGameRoom().state
  useEffect(() => {
    void Promise.all([window.api.getRun(), window.api.getSaveStatus()]).then(([r, st]) => {
      setRules(applied(r, st))
      setRegion(st.region)
      setStarted(st.introDone)
    })
  }, [room?.settings])
  useEffect(() => {
    void window.api.levelCapNow().then(setCapNow)
  }, [rules])
  if (!rules) return null

  if (room) {
    // Coop : règles du groupe, figées ; seul un vote (majorité des joueurs présents) les change.
    const me = getGameRoom()?.me ?? ''
    const shown: GameRules = { ...rules, ...room.settings, random: rules.random, mode: rules.mode, permadeath: rules.permadeath, nuzlocke: rules.nuzlocke, ...draft }
    const patch = cleanVotePatch(draft, room.settings)
    const v = room.vote
    const voted = v && (v.yes.includes(me) ? 'yes' : v.no.includes(me) ? 'no' : null)
    const act = (m: Parameters<NonNullable<ReturnType<typeof getGameRoom>>['act']>[0]): void => getGameRoom()?.act(m)
    return (
      <div>
        <p className="mb-3 text-xs text-slate-400">
          {tr(
            'Partie coop : les règles ont été fixées au premier lancement. Pour les changer, propose un vote : il passe si la majorité des joueurs présents dit oui. Mode, Mode K.O., Nuzlocke et Random ne changent jamais.',
            'Co-op game: the rules were set at the first launch. To change them, start a vote: it passes if most players present say yes. Mode, Faint mode, Nuzlocke and Random never change.'
          )}
        </p>
        {v && (
          <div className="mb-3 rounded-2xl border border-[var(--accent)] bg-slate-900/80 p-3 text-sm text-slate-200">
            <div className="font-semibold">{tr(`Vote proposé par ${v.by}`, `Vote started by ${v.by}`)}</div>
            <div className="text-xs text-slate-400">{Object.keys(v.patch).map((k) => `${k} → ${JSON.stringify((v.patch as Record<string, unknown>)[k])}`).join(' · ')}</div>
            <div className="mt-1 text-xs text-slate-400">
              {tr(`Oui ${v.yes.length} · Non ${v.no.length} · il faut ${votesNeeded(room.players.length)} oui`, `Yes ${v.yes.length} · No ${v.no.length} · ${votesNeeded(room.players.length)} yes needed`)}
            </div>
            <div className="mt-2 flex gap-2">
              <button type="button" tabIndex={-1} className={`rounded-xl px-4 py-1.5 font-semibold ${voted === 'yes' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800'}`} onClick={() => act({ type: 'ballot', by: me, yes: true })}>
                {tr('Oui', 'Yes')}
              </button>
              <button type="button" tabIndex={-1} className={`rounded-xl px-4 py-1.5 font-semibold ${voted === 'no' ? 'bg-red-500 text-slate-950' : 'bg-slate-800'}`} onClick={() => act({ type: 'ballot', by: me, yes: false })}>
                {tr('Non', 'No')}
              </button>
            </div>
          </div>
        )}
        <RulesPanel region={region} value={shown} onChange={(p) => setDraft((d) => ({ ...d, ...p }))} coop readOnly={!!v} modeLocked randomLocked capNow={capNow} />
        {!v && Object.keys(patch).length > 0 && (
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              tabIndex={-1}
              className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-bold text-slate-950 hover:brightness-110"
              onClick={() => {
                act({ type: 'vote', by: me, patch })
                setDraft({})
              }}
            >
              {tr('Proposer ce changement au vote', 'Put this change to a vote')}
            </button>
            <button type="button" tabIndex={-1} className="rounded-xl bg-slate-800 px-4 py-2 text-sm" onClick={() => setDraft({})}>
              {tr('Annuler', 'Cancel')}
            </button>
          </div>
        )}
        {onRestart && <RestartPanel onRestart={onRestart} />}
      </div>
    )
  }

  const dev = import.meta.env.DEV && !!onRestart // en jeu seulement : dans le lanceur, la partie ouverte n'est pas forcément celle qu'on prépare
  const change = (patch: Partial<GameRules>): void => {
    if (dev && FROZEN.some((k) => k in patch)) {
      const next = { ...rules, ...patch }
      setRules(next)
      void window.api
        .devRules(next)
        .then((r) => Promise.all([r, window.api.getSaveStatus()]))
        .then(([r, st]) => {
          setRules(applied(r, st))
          void refreshShiny() // l'onglet Shiny apparaît ou disparaît tout de suite
        })
      return
    }
    // partie commencée : la règle de combat est celle de la sauvegarde, pas un réglage du lanceur
    if (patch.battleRules && started) {
      setRules({ ...rules, battleRules: patch.battleRules })
      void window.api.setBattleRules(patch.battleRules)
      return
    }
    if (patch.mega !== undefined && started) {
      setRules({ ...rules, mega: patch.mega })
      void window.api.setSaveMega(patch.mega)
      return
    }
    const { random: _ignored, mode: _mode, ...rest } = patch
    setRules({ ...rules, ...rest })
    void Promise.all([window.api.setRun(rest), window.api.getSaveStatus()]).then(([r, st]) => setRules(applied(r, st)))
  }
  return (
    <div>
      <p className="mb-3 text-xs text-slate-400">{tr('S’appliquent aux prochains combats et rencontres.', 'They apply to the next battles and encounters.')}</p>
      {dev && <p className="mb-3 text-xs text-amber-300">{tr('Mode développement : mode, Mode K.O., Nuzlocke et Random modifiables en cours de partie (la partie devient non certifiable).', 'Development mode: mode, Faint mode, Nuzlocke and Random can be changed mid-game (the game becomes not certifiable).')}</p>}
      <RulesPanel region={region} value={rules} onChange={change} modeLocked={!dev} randomLocked={!dev} capNow={capNow} battleLocked={started && !onRestart} />
      {onRestart && <RestartPanel onRestart={onRestart} />}
    </div>
  )
}
