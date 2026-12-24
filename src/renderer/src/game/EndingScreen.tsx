import { useEffect, useRef, useState } from 'react'
import type { TeamMonView } from '@shared/team'
import type { EndingView } from '@shared/ending'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { getBindings } from './controls'
import { MAX_SPECIES } from '@shared/randomizer/options'
import { MonFrontOnce } from './gbaMonAnimCanvas'
import type { MonAnims } from '@shared/monAnim'

// Fin du jeu (special 272 GameClear) : Panthéon (l'équipe, un monstre à la fois puis tous ensemble, musique de la ROM),
// puis le générique de la ROM page par page, puis « FIN ». Touche A / Entrée : passer plus vite.
interface Props {
  onDone: () => void
}

type Phase = { k: 'hof'; i: number } | { k: 'team' } | { k: 'credits'; i: number } | { k: 'end' }

const MON_MS = 3500
const TEAM_MS = 6000
const PAGE_MS = 3200
const END_MS = 4000

export default function EndingScreen({ onDone }: Props) {
  const [data, setData] = useState<EndingView | null>(null)
  const [team, setTeam] = useState<TeamMonView[]>([])
  const [sprites, setSprites] = useState<(string | null)[]>([])
  const [anims, setAnims] = useState<(MonAnims | undefined)[]>([]) // Émeraude : chaque créature présentée s'anime
  const [phase, setPhase] = useState<Phase | null>(null)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    let alive = true
    void (async () => {
      const [d, t] = await Promise.all([window.api.endingData().catch(() => null), window.api.getTeam().catch(() => [])])
      const mons = t.slice(0, 6)
      const sp = await Promise.all(mons.map((m) => window.api.getBattleSprites(m.dex <= MAX_SPECIES ? m.dex : 0, m.shiny, { form: m.form }).catch(() => null)))
      if (!alive) return
      setData(d)
      setTeam(mons)
      setSprites(sp.map((s) => s?.front ?? null))
      setAnims(sp.map((s) => s?.anim))
      if (d?.hofSong) void audio.playSong(d.hofSong, { loop: true })
      setPhase(mons.length > 0 ? { k: 'hof', i: 0 } : { k: 'team' })
    })()
    return () => {
      alive = false
    }
  }, [])

  const next = (): void => {
    setPhase((p) => {
      if (!p) return p
      const credits = data?.credits ?? []
      if (p.k === 'hof') return p.i + 1 < team.length ? { k: 'hof', i: p.i + 1 } : { k: 'team' }
      if (p.k === 'team') return credits.length > 0 ? { k: 'credits', i: 0 } : { k: 'end' }
      if (p.k === 'credits') return p.i + 1 < credits.length ? { k: 'credits', i: p.i + 1 } : { k: 'end' }
      return p
    })
  }

  // avance automatique ; cri du monstre présenté
  useEffect(() => {
    if (!phase) return
    if (phase.k === 'credits' && phase.i === 0 && data?.creditsSong) void audio.playSong(data.creditsSong, { loop: false }) // Émeraude : chanson du générique
    if (phase.k === 'hof' && team[phase.i]) void audio.playCry(team[phase.i].dex)
    if (phase.k === 'end') {
      audio.stopSong(2500)
      const t = window.setTimeout(() => done.current(), END_MS)
      return () => window.clearTimeout(t)
    }
    const ms = phase.k === 'hof' ? MON_MS : phase.k === 'team' ? TEAM_MS : PAGE_MS
    const t = window.setTimeout(next, ms)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.repeat) return
      if (e.keyCode === getBindings().interact.code || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        next()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const monCard = (m: TeamMonView, i: number, big: boolean) => (
    <div key={m.uid} className="flex flex-col items-center gap-1">
      {sprites[i] && big ? (
        <MonFrontOnce anim={anims[i]} src={sprites[i] as string} alt={m.species} className="h-[192px] w-[192px]" />
      ) : sprites[i] ? (
        <img src={sprites[i] as string} alt={m.species} draggable={false} style={{ imageRendering: 'pixelated', width: 96, height: 96 }} />
      ) : (
        <span className="block" style={{ width: big ? 192 : 96, height: big ? 192 : 96 }} />
      )}
      <span className={big ? 'text-2xl font-bold' : 'text-sm font-semibold'}>{m.name}</span>
      <span className={big ? 'text-base text-amber-200' : 'text-xs text-amber-200'}>
        {m.species} · {tr('N.', 'Lv.')}{m.level}
      </span>
    </div>
  )

  const credits = data?.credits ?? []
  return (
    <div className="absolute inset-0 z-50 flex cursor-pointer select-none flex-col items-center justify-center bg-black text-slate-100" onClick={next}>
      {phase?.k === 'hof' && team[phase.i] && (
        <div key={phase.i} className="flex animate-[fadein_0.6s_ease] flex-col items-center gap-4">
          <span className="text-sm uppercase tracking-[0.3em] text-amber-300">{tr('Panthéon', 'Hall of Fame')}</span>
          {monCard(team[phase.i], phase.i, true)}
        </div>
      )}
      {phase?.k === 'team' && (
        <div className="flex animate-[fadein_0.6s_ease] flex-col items-center gap-6 px-4 text-center">
          <span className="text-sm uppercase tracking-[0.3em] text-amber-300">{tr('Panthéon', 'Hall of Fame')}</span>
          <div className="grid grid-cols-3 gap-6">{team.map((m, i) => monCard(m, i, false))}</div>
          <p className="text-xl font-bold">{tr(`Félicitations, ${data?.player ?? 'Red'} !`, `Congratulations, ${data?.player ?? 'Red'}!`)}</p>
          <p className="text-sm text-slate-300">{tr('Tu es le nouveau Maître de la Ligue {#Mon}.', 'You are the new {#Mon} League Champion.')}</p>
        </div>
      )}
      {phase?.k === 'credits' && credits[phase.i] && data?.images?.length ? (
        <img src={data.images[Math.floor((phase.i * data.images.length) / credits.length)]} alt="" draggable={false} className="absolute inset-0 h-full w-full object-contain opacity-50" style={{ imageRendering: 'pixelated' }} />
      ) : null}
      {phase?.k === 'credits' && credits[phase.i] && (
        <div key={phase.i} className="relative flex animate-[fadein_0.8s_ease] flex-col items-center gap-4 px-4 text-center [text-shadow:0_1px_3px_#000]">
          <p className="whitespace-pre-line text-lg font-semibold text-amber-300">{credits[phase.i].title}</p>
          <p className="whitespace-pre-line text-xl leading-relaxed">{credits[phase.i].names}</p>
        </div>
      )}
      {phase?.k === 'end' && <p className="animate-[fadein_1.5s_ease] text-4xl font-bold tracking-widest">{tr('FIN', 'THE END')}</p>}
      <style>{'@keyframes fadein { from { opacity: 0 } to { opacity: 1 } }'}</style>
    </div>
  )
}
