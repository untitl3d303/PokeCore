import { useEffect, useRef, useState } from 'react'
import { formatPlayTime, type HofEntry, type HofPopup } from '@shared/coop/hallOfFame'
import { TEAM_NAMES } from '@shared/coop/teams'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { getBindings } from './controls'

// Panthéon coop (maquette validée par le joueur) : bandes sombres, fond rayé, les 6 monstres d'un coup, confettis,
// musique du Panthéon de la ROM. Équipe incomplète : petit message sans musique. A / Entrée / clic : fermer.
interface Props {
  popup: HofPopup
  group: number
  index: number
  onClose: () => void
}

const CONFETTI = ['#f0d040', '#e84a5a', '#5ad06a', '#5aa0f0', '#f08ac0', '#f0f0f0']
const BAND = '#2b3150'
const GOLD = '#f0d040'

function Confetti(): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const W = el.clientWidth
    const H = el.clientHeight
    const bits = Array.from({ length: 50 }, (_, i) => {
      const d = document.createElement('div')
      d.style.cssText = `position:absolute;left:0;top:0;width:9px;height:7px;background:${CONFETTI[i % CONFETTI.length]}`
      el.appendChild(d)
      return { d, x: Math.random() * W, y: Math.random() * H - H, v: 0.6 + Math.random() * 1.2, a: Math.random() * 6, s: 0.03 + Math.random() * 0.05 }
    })
    let raf = 0
    const step = (): void => {
      for (const b of bits) {
        b.y += b.v
        b.a += b.s
        if (b.y > H) b.y = -10
        b.d.style.transform = `translate(${b.x + Math.sin(b.a) * 12}px,${b.y}px) rotate(${b.a * 40}deg)`
      }
      raf = requestAnimationFrame(step)
    }
    step()
    return () => {
      cancelAnimationFrame(raf)
      bits.forEach((b) => b.d.remove())
    }
  }, [])
  return <div ref={box} className="pointer-events-none absolute inset-0 overflow-hidden" />
}

// Images de face de chaque monstre (clé = joueur + place)
function useSprites(entries: HofEntry[]): Record<string, string | null> {
  const [map, setMap] = useState<Record<string, string | null>>({})
  useEffect(() => {
    let alive = true
    void Promise.all(
      entries.flatMap((e) =>
        e.team.map((m, i) =>
          window.api
            .getBattleSprites(m.dex, m.shiny, { form: m.form })
            .then((s) => [`${e.player}/${i}`, s.front] as const)
            .catch(() => [`${e.player}/${i}`, null] as const)
        )
      )
    ).then((list) => {
      if (alive) setMap(Object.fromEntries(list))
    })
    return () => {
      alive = false
    }
  }, [entries])
  return map
}

export default function HallOfFamePopup({ popup, group, index, onClose }: Props): React.JSX.Element {
  const entries = popup.kind === 'wait' ? [popup.entry] : popup.entries
  const sprites = useSprites(entries)
  const close = useRef(onClose)
  close.current = onClose

  // musique du Panthéon (ROM) ; la carte reprend la sienne à la fermeture
  useEffect(() => {
    if (popup.kind === 'wait') return
    let alive = true
    void window.api.endingData().then((d) => {
      if (alive && d?.hofSong) void audio.playSong(d.hofSong, { loop: true, fadeMs: 300 })
    })
    return () => {
      alive = false
      void audio.restoreMapMusic(group, index)
    }
  }, [popup, group, index])

  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (e.repeat) return
      if (e.keyCode === getBindings().interact.code || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault()
        close.current()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const mon = (e: HofEntry, i: number, px: number) => {
    const src = sprites[`${e.player}/${i}`]
    const m = e.team[i]
    return src ? (
      <img key={i} src={src} alt={m.name} title={`${m.name} · ${tr('N.', 'Lv.')}${m.level}`} draggable={false} style={{ imageRendering: 'pixelated', width: px, height: px }} />
    ) : (
      <span key={i} className="block" style={{ width: px, height: px }} />
    )
  }

  let top: React.ReactNode
  let bottom: React.ReactNode
  let body: React.ReactNode
  if (popup.kind === 'solo') {
    const e = popup.entries[0]
    top = (
      <>
        <span>{e.player}</span>
        <span style={{ color: GOLD }}>{tr('MAÎTRE DE LA LIGUE', 'LEAGUE CHAMPION')}</span>
        <span>{tr('TEMPS', 'TIME')} {formatPlayTime(e.playSeconds)}</span>
      </>
    )
    bottom = tr('Bienvenue au PANTHÉON !', 'Welcome to the HALL OF FAME!')
    body = <div className="grid grid-cols-3 justify-items-center gap-x-12 gap-y-2">{e.team.map((_, i) => mon(e, i, 128))}</div>
  } else if (popup.kind === 'team') {
    const px = popup.entries.length <= 2 ? 80 : 56
    top = (
      <>
        <span>
          {tr('ÉQUIPE', 'TEAM')} {TEAM_NAMES[popup.team]?.toUpperCase()}
        </span>
        <span style={{ color: GOLD }}>{popup.entries.map((e) => e.player).join(' + ')}</span>
      </>
    )
    bottom = tr('Bienvenue au PANTHÉON !', 'Welcome to the HALL OF FAME!')
    body = (
      <div className={`flex flex-col ${popup.entries.length <= 2 ? 'gap-4' : 'gap-1'}`}>
        {popup.entries.map((e) => (
          <div key={e.player} className="flex items-center gap-3">
            <div className="min-w-[120px] px-2 py-1 text-sm leading-snug text-slate-100" style={{ background: BAND }}>
              {e.player}
              <br />
              <span style={{ color: GOLD }}>{formatPlayTime(e.playSeconds)}</span>
            </div>
            <div className="flex gap-1">{e.team.map((_, i) => mon(e, i, px))}</div>
          </div>
        ))}
      </div>
    )
  } else {
    const e = popup.entry
    top = tr('PANTHÉON', 'HALL OF FAME')
    bottom = tr(`Plus que ${popup.missing.join(', ')}`, `Waiting for ${popup.missing.join(', ')}`)
    body = (
      <div className="flex flex-col items-center gap-3">
        <div className="border-[3px] px-5 py-3 text-center leading-relaxed text-slate-100" style={{ background: BAND, borderColor: GOLD }}>
          {tr(`${e.player} a battu la Ligue !`, `${e.player} beat the League!`)}
          <br />
          {tr('Temps', 'Time')} {formatPlayTime(e.playSeconds)}
          <br />
          <span style={{ color: GOLD }}>{tr("L'équipe entrera au Panthéon quand tous auront gagné", 'The team enters the Hall of Fame once everyone has won')}</span>
        </div>
        <div className="flex gap-1">{e.team.map((_, i) => mon(e, i, 56))}</div>
      </div>
    )
  }

  const band = 'flex items-center justify-center gap-6 px-4 font-bold tracking-wider text-slate-100 [text-shadow:2px_2px_0_#11142a]'
  return (
    <div className="absolute inset-0 z-50 flex cursor-pointer select-none items-center justify-center bg-black/60" onClick={() => close.current()}>
      <div className="flex w-[min(92vw,760px)] flex-col border-4" style={{ borderColor: '#11142a' }}>
        <div className={`${band} h-12 text-base`} style={{ background: BAND }}>
          {top}
        </div>
        <div className="relative flex min-h-[340px] items-center justify-center py-4" style={{ background: 'repeating-linear-gradient(#cdd5ec 0 3px,#bcc5e2 3px 6px)' }}>
          <div className="relative">{body}</div>
          {popup.kind !== 'wait' && <Confetti />}
        </div>
        <div className={`${band} h-14 text-xl`} style={{ background: BAND }}>
          {bottom}
        </div>
      </div>
    </div>
  )
}
