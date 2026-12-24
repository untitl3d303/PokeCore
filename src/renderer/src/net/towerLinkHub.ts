// L'unique défi à deux de cette fenêtre : branché sur le salon de la partie, lu par le script (guichet) et par l'écran (TowerLinkLayer).
import { useSyncExternalStore } from 'react'
import type { LinkSnap, ChooseResult } from './towerLinkService'
import { TowerLinkService } from './towerLinkService'
import { liveIo } from './berryCrushService'
import { getRoom, others } from './coopRoom'
import { getGameRoom } from './gameRoomService'
import { getTransport } from './session'
import { STAND, LINKUP } from '@shared/towerLink'

const IDLE: LinkSnap = { phase: 'idle', mate: '', mates: [], invite: null, view: null, solo: false, notice: '' }
let service: TowerLinkService | null = null
let snap: LinkSnap = IDLE
const subs = new Set<() => void>()
function changed(): void {
  snap = service?.snap() ?? IDLE
  subs.forEach((f) => f())
}
export const useTowerLink = (): LinkSnap => useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => snap)
export const towerLink = (): TowerLinkService | null => service

// Monté par le jeu (TowerLinkLayer) : écoute les invitations même loin du guichet. Renvoie de quoi débrancher.
export function attachTowerLink(): () => void {
  let timer: ReturnType<typeof setInterval> | null = null
  let bound: unknown = null
  const bind = (): void => {
    const t = getTransport()
    const room = getRoom()
    const key = t && room ? t : null
    if (key === bound) return void service?.tick()
    bound = key
    service?.close()
    service = t && room
      ? new TowerLinkService(
          liveIo(t, room.me, () => [getRoom()?.me ?? '', ...others()], () => getGameRoom()?.state?.host),
          { call: (req) => window.api.towerLink(req), onUpdate: (cb) => window.api.onTowerLink(cb) },
          changed
        )
      : null
    changed()
  }
  bind()
  timer = setInterval(bind, 1000)
  return () => {
    if (timer) clearInterval(timer)
    service?.close()
    service = null
    bound = null
    changed()
  }
}

// Ce que le script du guichet demande (game/tentHost).
export const towerLinkHost = {
  choose: (): Promise<ChooseResult> => service?.choose() ?? Promise.resolve('alone'),
  ready: (): Promise<{ code: number; n: number }> => service?.ready() ?? Promise.resolve({ code: LINKUP.FAILED, n: 0 }),
  battle: (): Promise<boolean> => service?.battle() ?? Promise.resolve(false),
  stand: (retire: boolean): Promise<number> => service?.stand(retire) ?? Promise.resolve(retire ? STAND.I_RETIRE : STAND.MATE_RETIRE),
  leave: (): void => service?.leave(),
  scriptDone: (): void => service?.scriptDone()
}
