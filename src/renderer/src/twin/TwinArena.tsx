// « Ensemble » : l'Arène du lanceur, ouverte dans les deux moitiés. La partie 1 crée l'arène, la partie 2 y entre seule ;
// chez un ami, le duo entre à deux.
import { useEffect } from 'react'
import { tr } from '@shared/lang/tr'
import ArenaBattle from '../arena/ArenaBattle'
import ArenaInviteBanner from '../arena/ArenaInviteBanner'
import LauncherArena from '../arena/LauncherArena'
import { Shell } from '../coop/LobbyScreen'
import { getMyLook } from '../game/avatarTexture'
import { useArenaBattle } from '../net/arenaBattle'
import { arenaInvite, joinArenaRoom, useArena } from '../net/arenaService'
import { getMate, getTransport, useNet } from '../net/session'

/** Entre dans l'arène de `host`, avec l'autre moitié si c'est quelqu'un d'autre. */
export async function joinArenaHere(host: string): Promise<void> {
  const link = getMate(), t = getTransport()
  if (!link || !t || (await window.api.getDsRom().catch(() => null))?.status !== 'ok') return // l'écran dit ce qui manque
  joinArenaRoom(t, link.me, host, getMyLook(), link.mate === host ? '' : link.mate)
}

export default function TwinArena({ onJoin, onBack }: { onJoin: (host: string) => void; onBack: () => void }) {
  const net = useNet(), arena = useArena(), fight = useArenaBattle()
  const mine = arena.role === 'host'
  useEffect(() => {
    const link = getMate()
    if (mine && link?.mate) void arenaInvite(link.mate).then(() => link.order({ type: 'arena', host: link.me }))
  }, [mine, net.mate])
  const busy = !!fight.id && (fight.side !== null || fight.watching)
  return (
    <>
      <ArenaInviteBanner onOpenTab={() => undefined} onJoin={onJoin} />
      <Shell
        title={tr('Arène', 'Arena')}
        tab="arena"
        onTab={onBack}
        onBack={busy ? undefined : onBack}
        footer={<button type="button" tabIndex={-1} onClick={onBack} className="hud-ear-l font-semibold">{tr('← Retour', '← Back')}</button>}
      >
        <LauncherArena onJoin={onJoin} />
      </Shell>
      <ArenaBattle me={net.username} />
    </>
  )
}
