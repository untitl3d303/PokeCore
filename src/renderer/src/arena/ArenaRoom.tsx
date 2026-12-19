// Salle de l'Arène (maquette step 500) : places à gauche et à droite, anneau VS, format, règles.
// Sous la colonne de gauche : spectateurs, invitations, mon équipe ; sous celle de droite : Prêt et Lancer (step 532).
import { useEffect, useMemo, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { canStart, cupRunning, seated, type ArenaState } from '@shared/arena/room'
import { seatsOf, type ArenaFormat } from '@shared/arena/rules'
import { arenaInvite, arenaKick, arenaSend, leaveArena } from '../net/arenaService'
import { hostStartBattle } from '../net/arenaBattle'
import { hostStartCup } from '../net/arenaCup'
import ArenaBracket from './ArenaBracket'
import { getFriends } from '../net/session'
import ArenaRulesPanel from './ArenaRulesPanel'
import ArenaSeat from './ArenaSeat'
import ArenaTeamPicker from './ArenaTeamPicker'
import { useFitHeight } from './useFitHeight'
import { checkPick, clearPick, pickFits, useArenaPick } from './arenaPick'

const FORMATS: [ArenaFormat, string, string][] = [
  ['single', '1v1 simple', '1v1 single'],
  ['double', '1v1 double', '1v1 double'],
  ['multi', '2 contre 2', '2 vs 2'],
  ['cup4', 'Tournoi 4', 'Cup of 4'],
  ['cup8', 'Tournoi 8', 'Cup of 8']
]

// Places de chaque colonne selon le format (2 contre 2 : 0-1 = équipe A à gauche, 2-3 = équipe B à droite).
function columns(format: ArenaFormat): [number[], number[]] {
  const n = seatsOf(format)
  if (n === 2) return [[0], [1]]
  const half = n / 2
  return [Array.from({ length: half }, (_, i) => i), Array.from({ length: half }, (_, i) => i + half)]
}

export default function ArenaRoom({ state: s, me }: { state: ArenaState; me: string }) {
  const [msg, setMsg] = useState('')
  const [picking, setPicking] = useState(false)
  const { pick, check, busy } = useArenaPick()
  const fit = useFitHeight()
  const r = s.rules
  const rulesKey = JSON.stringify(r)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableRules = useMemo(() => r, [rulesKey]) // même objet tant que les règles ne changent pas (listes de l éditeur)
  // Règles changées (ou arène rejointe) : mon équipe est revérifiée ; une équipe du mauvais type est oubliée.
  useEffect(() => {
    if (!pickFits(r)) clearPick()
    void checkPick(r)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rulesKey])
  const isHost = s.host === me
  const mine = s.players.find((p) => p.id === me)
  const [left, right] = columns(r.format)
  const cup = r.format === 'cup4' || r.format === 'cup8'
  const slots = cup ? 0 : r.teamSize
  const spectators = s.players.filter((p) => p.seat === null)
  const friends = (getFriends()?.friends() ?? []).filter((f) => !s.players.some((p) => p.id === f))
    .sort((a, b) => Number(!!getFriends()?.isOnline(b)) - Number(!!getFriends()?.isOnline(a))) // connectés d'abord
  const fmtLabel = FORMATS.find((f) => f[0] === r.format)!
  const vs = r.format === 'multi' ? '2 VS 2' : cup ? tr('TOURNOI', 'CUP') : 'VS'

  async function invite(f: string): Promise<void> {
    const ok = await arenaInvite(f)
    setMsg(ok ? tr(`Invitation envoyée à ${f}.`, `Invitation sent to ${f}.`) : tr(`${f} est hors ligne.`, `${f} is offline.`))
  }
  const seat = (i: number) => (
    <ArenaSeat
      key={i}
      player={s.players.find((p) => p.seat === i)}
      me={me}
      host={s.host}
      right={right.includes(i)}
      slots={slots}
      canSit={!!mine}
      canKick={isHost && s.players.some((p) => p.seat === i && p.id !== me)}
      onSit={() => arenaSend({ type: 'seat', seat: i })}
      onKick={() => { const p = s.players.find((q) => q.seat === i); if (p) void arenaKick(p.id) }}
      team={check?.mons}
      onTeam={() => setPicking(true)}
    />
  )

  return (
    <>
      <div ref={fit.box} className="arena-fit">
        <div ref={fit.inner} className="arena">
          <div className="arena-col">
            {left.map(seat)}
            <div className="arena-side">
              <div className="arena-sec text-slate-400">
                <span className="arena-k">{tr('Spectateurs', 'Spectators')}</span>
                {spectators.length === 0 && <span>—</span>}
                {spectators.map((p) => <span key={p.id} className="arena-opt">{p.id}</span>)}
                {mine && mine.seat !== null && (
                  <button type="button" tabIndex={-1} onClick={() => arenaSend({ type: 'seat', seat: null })} className="arena-opt">
                    {tr('Regarder seulement', 'Just watch')}
                  </button>
                )}
              </div>
              {isHost && (
                <div className="arena-sec">
                  <span className="arena-k">{tr('Inviter', 'Invite')}</span>
                  {friends.length === 0 && <span className="text-slate-500">{tr('Aucun ami à inviter (onglet Amis du bouton réseau).', 'No friend to invite (Friends in the network button).')}</span>}
                  <div className="arena-friends">
                {friends.map((f) => (
                    <button key={f} type="button" tabIndex={-1} onClick={() => void invite(f)} className={`arena-opt ${getFriends()?.isOnline(f) ? '' : 'opacity-50'}`}>
                      ＋ {f}
                    </button>
                  ))}
                </div>
                  {msg && <span className="text-slate-400">{msg}</span>}
                </div>
              )}
              {mine && mine.seat !== null && (
                <div className="arena-sec">
                  <span className="arena-k">{tr('Mon équipe', 'My team')}</span>
                  <button type="button" tabIndex={-1} onClick={() => setPicking(true)} className="arena-opt on">
                    {pick ? tr('Changer', 'Change') : r.source === 'caught' ? tr('Choisir dans le PC', 'Pick from the PC') : tr('Choisir / créer', 'Pick / create')}
                  </button>
                  {busy && <span className="text-slate-400">{tr('vérification…', 'checking…')}</span>}
                  {!busy && check && check.problems.length === 0 && check.mons.length > 0 && <span className="text-emerald-400">{tr('✓ équipe acceptée', '✓ team accepted')}</span>}
                  {!busy && pick && check && check.problems.length > 0 && (
                    <span className="text-rose-300">{check.problems.slice(0, 3).map((p) => `${p.mon} : ${p.why}`).join(' · ')}{check.problems.length > 3 ? ' …' : ''}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="arena-center">
            <div className="arena-orb">
              <svg className="arena-crown" viewBox="0 0 340 340" aria-hidden="true">
                <circle className="c1" cx="170" cy="170" r="116" strokeWidth="3" strokeDasharray="46 5 14 5 5 5 70 14 9 5 3 26 38 5 12 5 5 40 60 8 4 5 22 20" />
                <circle className="c2" cx="170" cy="170" r="124" strokeWidth="1" strokeOpacity="0.65" strokeDasharray="140 18 40 60 90 24 30 80 120 40" />
                <circle className="c3" cx="170" cy="170" r="131" strokeWidth="5" strokeOpacity="0.85" strokeDasharray="2 3 2 3 2 3 2 3 2 70 2 3 2 3 2 110 2 3 2 3 2 3 2 3 2 3 2 3 2 90 2 3 2 160" />
                <circle className="c4" cx="170" cy="170" r="142" strokeWidth="2.5" strokeDasharray="110 113 0 0 70 153.2" />
                <circle className="c5" cx="170" cy="170" r="151" strokeWidth="7" strokeOpacity="0.9" strokeDasharray="1.5 10 1.5 10 1.5 10 1.5 250 1.5 10 1.5 10 1.5 10 1.5 10 1.5 300 1.5 10 1.5 200" />
              </svg>
              <div className="arena-orb-shell"><i className="top" /><i className="bot" /><i className="band" /></div>
              <div className="arena-fmt arena-orb-t1">{tr(`Arène de ${s.host}`, `${s.host}'s arena`)}</div>
              <div className="arena-orb-btn"><span className={`arena-vs ${vs.length > 2 ? 'long' : ''}`}>{vs}</span></div>
              <div className="arena-fmt arena-orb-t2">{tr(fmtLabel[1], fmtLabel[2])}</div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1">
              <span className="arena-k" style={{ width: 'auto', marginRight: 6 }}>{tr('Format', 'Format')}</span>
              {FORMATS.map(([id, fr, en]) => (
                <button key={id} type="button" tabIndex={-1} disabled={!isHost} onClick={() => arenaSend({ type: 'rules', rules: { ...r, format: id, teamSize: id === 'multi' ? 3 : r.format === 'multi' ? 6 : r.teamSize, pick: id === 'multi' ? 3 : r.format === 'multi' ? 6 : r.pick } })} className={`arena-opt ${r.format === id ? 'on' : ''}`}>
                  {tr(fr, en)}
                </button>
              ))}
            </div>
            <ArenaRulesPanel rules={r} canEdit={isHost} onChange={(rules) => arenaSend({ type: 'rules', rules })} />

            {s.cup && <ArenaBracket cup={s.cup} />}
            {s.battle && (
              <div className="arena-frame w-full px-3 py-2 text-center text-sm font-semibold text-white">
                {tr(`⚔ Combat en cours : ${s.battle.fighters.join(' contre ')}`, `⚔ Battle in progress: ${s.battle.fighters.join(' vs ')}`)}
              </div>
            )}
            <button type="button" tabIndex={-1} onClick={leaveArena} className="arena-opt">
              {isHost ? tr('Fermer l’arène', 'Close the arena') : tr('Quitter l’arène', 'Leave the arena')}
            </button>
          </div>

          <div className="arena-col r">
            {right.map(seat)}
            <div className="arena-go">
              {mine && mine.seat !== null && (
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!mine.valid}
                  title={mine.valid ? '' : tr('Choisis d’abord ton équipe', 'Pick your team first')}
                  onClick={() => arenaSend({ type: 'ready', ready: !mine.ready })}
                  className={`arena-ready ${mine.ready ? 'on' : ''}`}
                >
                  {mine.ready ? tr('✓ Prêt', '✓ Ready') : tr('Prêt', 'Ready')}
                </button>
              )}
              {isHost && (
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={!canStart(s) || !!s.battle || cupRunning(s)}
                  onClick={() => (cup ? hostStartCup(s) : hostStartBattle(s))}
                  className="arena-ready"
                >
                  {tr(`Lancer (${seated(s).filter((p) => p.ready).length}/${seatsOf(r.format)})`, `Start (${seated(s).filter((p) => p.ready).length}/${seatsOf(r.format)})`)}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      {picking && <ArenaTeamPicker rules={stableRules} onClose={() => setPicking(false)} />}
    </>
  )
}
