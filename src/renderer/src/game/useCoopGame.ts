import { isDiving } from './MapScene'
import { useEffect, useRef, useState } from 'react'
import type { LobbySettings, StartPosition } from '@shared/coop/lobby'
import { countBadges } from '@shared/coop/levelCap'
import { playerSeed } from '@shared/randomizer/options'
import type { CoopLive } from '@shared/coop/proximity'
import { friendBadgeCounts, toPlayerPos, type Dir, type PresenceTable } from '@shared/coop/presence'
import { getCoop, startCoop, stopCoop, type CoopSync } from '../net/coopSync'
import { startGymSync, stopGymSync } from '../net/gymSync'
import { startMechSync, stopMechSync } from '../net/mechSync'
import { getTransport } from '../net/session'
import { setRoom, setSpectator } from '../net/coopRoom'
import { baseOwnerHere } from '../net/secretBaseService'
import { setPvpSpectator } from '../net/pvpAuto'
import { clearChat, pushNotice, startChat } from '../net/chatService'
import { getGameRoom, noticesFor } from '../net/gameRoomService'
import { tr } from '@shared/lang/tr'
import { teamsOf } from '@shared/coop/gameRoom'
import { startPvpAuto } from '../net/pvpAuto'
import type { TeamMap } from '@shared/coop/teams'
import { getMyLook, getMyNameColor } from './avatarTexture'
import { bikeGirl } from './bikeState'
import { getMapRegion, getPlayRegion } from './neighbors'
import { followerDex, followerForm, followerTraits, onFollowerChange } from './follower'

// Ce que le salon transmet au jeu quand l'hôte lance.
export interface CoopLaunch {
  me: string
  players: string[]
  start: StartPosition
  settings: LobbySettings
  teams?: TeamMap // mode Équipes : équipe de chaque joueur
  late?: boolean // arrivé en cours de partie (bouclier PvP de 5 min)
  keepRun?: boolean // partie solo devenue coop : ses règles restent telles quelles
}

export interface CoopRuntime {
  active: boolean
  table: PresenceTable // amis connus (vide en solo)
  live: CoopLive // bonus de proximité actifs et amis que je peux rejoindre
  players: string[] // joueurs de la partie en ce moment (arrivées et départs compris)
  moved: (group: number, map: number, x: number, y: number, dir: Dir, flags: number[], surf?: boolean, bike?: boolean, run?: boolean) => void
  sync: CoopSync | null
  spectate: (on: boolean) => void // run finie : invisible pour les autres, plus de PvP
}

const NO_LIVE: CoopLive = { bonus: null, join: [] }

// Partie coop : réglages du salon appliqués, positions échangées, bonus et plafond mis à jour côté jeu.
// badgeBase : drapeau du 1er badge du jeu de la partie (0x820 Kanto, 0x867 Hoenn)
export function useCoopGame(coop: CoopLaunch | null | undefined, badgeBase: () => number = () => 0x820): CoopRuntime {
  const [table, setTable] = useState<PresenceTable>({})
  const [live, setLive] = useState<CoopLive>(NO_LIVE)
  const sync = useRef<CoopSync | null>(null)
  const spec = useRef(false)
  const [players, setPlayers] = useState<string[]>([])

  // compagnon sorti, rangé ou changé : les amis le voient tout de suite (sans attendre un pas)
  useEffect(
    () =>
      onFollowerChange(() => {
        const l = sync.current?.local
        if (l) sync.current?.setLocal({ ...l, petFemale: undefined, petShiny: undefined, pet: followerDex() ?? undefined, petForm: followerForm(), ...followerTraits() })
      }),
    []
  )

  useEffect(() => {
    if (!coop) return
    // Toutes les règles du salon ; Random « par joueur » : graine mélangée avec mon nom (même calcul partout).
    const r = coop.settings.random
    // Rejoindre une sauvegarde coop impose les règles en cours, y compris à une sauvegarde déjà commencée.
    if (!coop.keepRun) {
      const rules = { ...coop.settings, battleRules: coop.settings.battleRules ?? ('game' as const), mega: coop.settings.mega ?? false, random: r ? { ...r, seed: playerSeed(r, coop.me) } : null }
      void window.api.setRun(rules).then(() => window.api.forceGroupRules(rules))
    }
    setRoom({ me: coop.me, players: coop.players, teams: coop.teams, settings: coop.settings })
    setPlayers(coop.players)
    startChat()
    startPvpAuto()
    const t = getTransport()
    if (!t) return
    const s = startCoop(t, coop.me, coop.players)
    sync.current = s
    // arènes partagées : l'hôte de la partie arbitre (à défaut, le même joueur pour tous)
    startGymSync(t, coop.me, () => getGameRoom()?.state?.host ?? [coop.me, ...s.friends].sort()[0], () => [coop.me, ...s.friends])
    startMechSync(t, coop.me, () => getGameRoom()?.state?.host ?? [coop.me, ...s.friends].sort()[0], () => [coop.me, ...s.friends])
    let alive = true
    const push = (): void => {
      setTable(s.table)
      void window.api.setCoop(toPlayerPos(s.table, s.local), friendBadgeCounts(s.table)).then((b) => {
        if (alive) setLive((old) => (JSON.stringify(old) === JSON.stringify(b) ? old : b))
      })
    }
    const off = s.subscribe(push)
    // Partie en cours : arrivées, départs, équipes et hôte suivent l'état diffusé (gameRoomService).
    const offRoom = getGameRoom()?.onChange((prev, next) => {
      const names = next.players.map((p) => p.name)
      // vote accepté : les nouvelles règles s'appliquent chez chacun (mode et Random ne se votent pas)
      if (prev && JSON.stringify(prev.settings) !== JSON.stringify(next.settings)) {
        const { random: _r, mode: _m, ...rest } = next.settings
        void window.api.setRun(rest).then(() => alive && push()) // bonus coupé ou allumé : affichage à jour tout de suite
        if (prev.settings.battleRules !== next.settings.battleRules) void window.api.setBattleRules(next.settings.battleRules ?? 'game')
        if (prev.settings.mega !== next.settings.mega) void window.api.setSaveMega(next.settings.mega === true)
      }
      setRoom({ me: coop.me, players: names, teams: next.settings.teams ? teamsOf(next) : undefined, settings: next.settings })
      s.setPlayers(names)
      setPlayers(names)
      noticesFor(prev, next).forEach(pushNotice)
    })
    if (coop.late && coop.settings.pvp) pushNotice(tr('Tu es protégé du PvP pendant 5 min.', 'You are protected from PvP for 5 min.'))
    return () => {
      alive = false
      off()
      offRoom?.()
      setRoom(null)
      clearChat()
      stopCoop()
      stopGymSync()
      stopMechSync()
      sync.current = null
      setTable({})
      setLive(NO_LIVE)
      void window.api.setCoop([], [])
    }
  }, [coop])

  return {
    spectate: (on) => {
      spec.current = on
      setSpectator(on)
      setPvpSpectator(on)
      const l = sync.current?.local
      if (l) sync.current?.setLocal({ ...l, spectator: on || undefined })
    },
    active: !!coop,
    table,
    live,
    players,
    sync: getCoop(),
    moved: (group, map, x, y, dir, flags, surf, bike, run) => {
      const badges = (getMapRegion() as string) === 'sinnoh' ? countBadges((f) => flags.includes(f), 'sinnoh') : countBadges((f) => flags.includes(f - 0x820 + badgeBase()))
      sync.current?.setLocal({ group, map, x, y, dir, badges, look: getMyLook(getPlayRegion()) ?? undefined, ...(getMyNameColor() >= 0 ? { nameColor: getMyNameColor() } : {}), ...(surf ? { surf: true } : {}), ...(bike ? { bike: true } : {}), ...(isDiving() ? { dive: true } : {}), ...(run ? { run: true } : {}), girl: bikeGirl(), ...(spec.current ? { spectator: true } : {}), pet: followerDex() ?? undefined, petForm: followerForm(), ...followerTraits(), ...(baseOwnerHere() ? { base: baseOwnerHere() } : {}) })
    }
  }
}
