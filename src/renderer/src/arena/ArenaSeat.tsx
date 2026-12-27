// Une place de l'Arène : carte du joueur (son personnage, son pseudo) et ses cases d'équipe.
// L'équipe d'un adversaire n'est jamais montrée : seulement des balls noires, sans nom ni nombre.
import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { ArenaPlayer } from '@shared/arena/room'
import type { ArenaTeamMon } from '@shared/arena/team'
import { lookUrl } from '../game/avatarTexture'

// Ball noire dessinée en SVG : le rond central est exactement au centre.
export function BlackBall() {
  return (
    <svg className="arena-ball" viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="18" fill="#141416" stroke="#5f5f63" strokeWidth="2" />
      <path d="M2 20H14M26 20H38" stroke="#5f5f63" strokeWidth="2" />
      <circle cx="20" cy="20" r="5.5" fill="#141416" stroke="#5f5f63" strokeWidth="2" />
    </svg>
  )
}

// Personnage du joueur, de face (dessiné avec MA ROM à partir de son apparence).
function PlayerPic({ look }: { look: number[] | null }) {
  const [url, setUrl] = useState<string | null>(null)
  const key = look?.join() ?? ''
  useEffect(() => {
    let alive = true
    void (key ? lookUrl(key.split(',').map(Number)) : Promise.resolve(null)).then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [key])
  return <div className="arena-port">{url && <img src={url} alt="" />}</div>
}

interface Props {
  player: ArenaPlayer | undefined
  me: string
  host: string
  right: boolean // colonne de droite (carte en miroir)
  slots: number // cases d'équipe à montrer (0 = carte seule, tournoi)
  canSit: boolean // je peux prendre cette place libre
  canKick: boolean
  onSit: () => void
  onKick: () => void
  team?: ArenaTeamMon[] // ma propre équipe (jamais celle d'un autre)
  onTeam?: () => void // ouvrir « Mon équipe »
}

export default function ArenaSeat({ player: p, me, host, right, slots, canSit, canKick, onSit, onKick, team, onTeam }: Props) {
  const mine = p?.id === me
  const state = !p
    ? ''
    : p.ready
      ? ['ok', tr('✓ Prêt', '✓ Ready')]
      : mine
        ? p.valid
          ? ['ok', tr('Équipe valide', 'Team valid')]
          : ['ko', tr('Choisis ton équipe', 'Pick your team')]
        : p.valid
          ? ['', tr('Équipe prête', 'Team set')]
          : ['', tr('Prépare son équipe…', 'Preparing a team…')]
  return (
    <>
      <div className={`arena-frame arena-card ${right ? 'r' : ''}`}>
        <PlayerPic look={p?.look ?? null} />
        <div className="min-w-0 flex-1">
          {p ? (
            <>
              <div className="arena-name">{p.id}</div>
              <span className={`arena-tag ${p.id === host ? 'host' : ''}`}>{p.id === host ? tr('★ Hôte', '★ Host') : mine ? tr('Toi', 'You') : tr('Invité', 'Guest')}</span>
              {canKick && (
                <button type="button" tabIndex={-1} onClick={onKick} title={tr('Exclure de l’arène', 'Kick from the arena')} className="mx-2 text-xs text-slate-500 hover:text-rose-400">
                  ✕
                </button>
              )}
              {state && <div className={`arena-state ${state[0]}`}>{state[1]}</div>}
            </>
          ) : (
            <>
              <div className="arena-name text-slate-500">{tr('Place libre', 'Free seat')}</div>
              {canSit && (
                <button type="button" tabIndex={-1} onClick={onSit} className="arena-tag free">
                  {tr('＋ Prendre la place', '＋ Take the seat')}
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {Array.from({ length: slots }, (_, i) => {
        const m = mine ? team?.[i] : undefined
        return (
          <div key={i} className={`arena-slot ${mine ? 'pick' : ''}`} onClick={mine ? onTeam : undefined} title={mine ? tr('Choisir mon équipe', 'Pick my team') : ''}>
            <BlackBall />
            {mine && (
              <div className="min-w-0">
                <div className={`arena-mn truncate ${m ? '' : 'text-slate-500'}`}>{m ? (m.shiny ? '✦ ' : '') + m.name : '—'}</div>
                <div className="arena-ml">{m ? tr(`N. ${m.level}`, `Lv. ${m.level}`) : i === 0 ? tr('Clique pour choisir', 'Click to pick') : tr('Vide', 'Empty')}</div>
              </div>
            )}
          </div>
        )
      })}
    </>
  )
}
