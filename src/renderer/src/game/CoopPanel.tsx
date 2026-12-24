import type { CoopLive } from '@shared/coop/proximity'
import type { PresenceTable } from '@shared/coop/presence'
import { tr } from '@shared/lang/tr'
import { friendColor } from '@shared/miniMap'

interface Props {
  here: { group: number; index: number }
  friends: string[]
  table: PresenceTable
  live: CoopLive
  placeName: (group: number, map: number) => string
  onJoin: (name: string) => void
}

// Coop, en haut à droite (maquette choisie par le joueur, step 576) : barre penchée avec le lieu, les amis dans la zone et
// les bonus actifs, puis une ligne par autre joueur. Rejoindre seulement dans une zone déjà visitée. Style : assets/coopPanel.css.
export default function CoopPanel({ here, friends, table, live, placeName, onJoin }: Props) {
  const { bonus, join } = live
  const near = bonus?.names ?? []
  const lockTip = tr('Va dans cette zone une première fois pour pouvoir y rejoindre un ami', 'Go to this area once before you can join a friend there')
  const with_ = (n: string): boolean => {
    const f = table[n]?.state
    return !!f && f.group === here.group && f.map === here.index
  }
  // le point de la couleur de l'ami, la même que sur la Minimap
  const dot = (n: string) => <i className="cp-dot" style={{ background: friendColor(table[n]?.state.nameColor, friends.indexOf(n)) }} />
  const joinBtn = (n: string, label: React.ReactNode, cls: string) => (
    <button
      type="button"
      tabIndex={-1}
      className={cls}
      title={tr(`Rejoindre ${n}`, `Join ${n}`)}
      onClick={(e) => {
        e.currentTarget.blur()
        onJoin(n)
      }}
    >
      {label}
    </button>
  )
  return (
    <div className="cp">
      <div className="cp-bar">
        <strong>{placeName(here.group, here.index)}</strong>
        {near.map((n) => {
          const name = (
            <>
              {dot(n)}
              {n}
            </>
          )
          return with_(n) || !join.includes(n) ? <span key={n} className="cp-near">{name}</span> : <span key={n}>{joinBtn(n, name, 'cp-near')}</span>
        })}
        {bonus && bonus.xp > 1 && <span className="cp-x">{tr('XP', 'EXP')} ×{bonus.xp}</span>}
        {bonus && bonus.shiny > 1 && <span className="cp-x">Shiny ×{bonus.shiny}</span>}
      </div>
      {friends.filter((n) => !near.includes(n)).map((n) => {
        const f = table[n]?.state
        return (
          <div key={n} className={`cp-row ${f ? '' : 'is-off'}`}>
            <b>
              {dot(n)}
              {n}
            </b>
            <span>{!f ? tr('hors ligne', 'offline') : with_(n) ? tr('avec toi', 'with you') : placeName(f.group, f.map)}</span>
            {f && !with_(n) && (join.includes(n) ? joinBtn(n, tr('Rejoindre', 'Join'), 'cp-join') : <em title={lockTip}>{tr('jamais visité', 'not visited')}</em>)}
          </div>
        )
      })}
    </div>
  )
}
