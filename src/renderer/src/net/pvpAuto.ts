// PvP automatique (case « PvP » du salon) : deux joueurs qui se croisent du regard après avoir reçu le dex
// se battent. Mise automatique de chaque côté = 10 000 ₽ ou tout son argent : le gagnant prend celle du perdant.
// Repose sur le combat entre joueurs existant (duelFlow) avec le drapeau « auto ».
import { normalizeUsername } from '@shared/coop/netProtocol'
import { eyesMeet, pvpStake, sameStake } from '@shared/coop/pvp'
import { sysIds } from '@shared/gameProfile'
import { isPaused } from '../game/controls'
import { getCoop } from './coopSync'
import { getRoom, isAlly } from './coopRoom'
import { propose, setReady, setStake } from './duelFlow'
import { active, getDuel, subscribeDuel } from './duelStore'
import { setAutoGuard } from './duelService'
import { isShielded } from './gameRoomService'

const CHECK_MS = 250
const COOLDOWN_MS = 20000 // même adversaire : pas de nouveau combat avant 20 s
const LOSS_COOLDOWN_MS = 120000 // après une défaite PvP : 2 min sans PvP automatique pour le perdant

let immuneUntil = 0 // j'ai perdu un PvP : protégé jusqu'à cette heure
let spectating = false // fin de la run (Mode K.O.) : plus de PvP

// Murs entre deux cases de la carte (fourni par le jeu) : vrai = rien ne bloque la vue.
let sightClear: (ax: number, ay: number, bx: number, by: number) => boolean = () => true
export function setSightCheck(f: (ax: number, ay: number, bx: number, by: number) => boolean): void {
  sightClear = f
}
export function setPvpSpectator(v: boolean): void {
  spectating = v
}

// Arrivé en cours de partie : 5 min de protection (moi ou l'autre).
const pvpOn = (): boolean => !!getRoom()?.settings.pvp && !spectating && Date.now() >= immuneUntil && !isShielded(getRoom()?.me ?? '')
const busy = (): boolean => isPaused() || active(getDuel().state) || !!getDuel().incoming

async function hasDex(): Promise<boolean> {
  try {
    const [st, status] = await Promise.all([window.api.getStory(), window.api.getSaveStatus()])
    return st.flags.includes(sysIds(status.region).dexGet)
  } catch {
    return false
  }
}

// Combat permis avec ce joueur ? (réglage PvP, pas allié, moi libre et avec le dex)
async function allowed(name: string): Promise<boolean> {
  if (!pvpOn() || isAlly(name) || isShielded(name)) return false
  if (isPaused()) return false
  return hasDex()
}

const lastFight = new Map<string, number>()
const facing = new Set<string>() // joueurs qui me regardaient au dernier contrôle (on ne relance qu'en se recroisant)
let starting = false

async function check(): Promise<void> {
  const sync = getCoop()
  const room = getRoom()
  if (!sync?.local || !room || !pvpOn() || starting) return
  const me = normalizeUsername(room.me)
  for (const [name, entry] of Object.entries(sync.table)) {
    const other = normalizeUsername(name)
    const meet = !entry.state.spectator && eyesMeet(sync.local, entry.state) && sightClear(sync.local.x, sync.local.y, entry.state.x, entry.state.y)
    const was = facing.has(other)
    if (meet) facing.add(other)
    else facing.delete(other)
    // un seul des deux lance (le nom le plus petit), seulement au moment où les regards se croisent
    if (!meet || was || me > other || busy()) continue
    if (Date.now() - (lastFight.get(other) ?? 0) < COOLDOWN_MS) continue
    starting = true
    try {
      if (await allowed(other)) {
        lastFight.set(other, Date.now())
        await propose(other, true)
      }
    } finally {
      starting = false
    }
    return
  }
}

// Préparation automatique : chacun met sa mise puis valide (une seule demande à la fois par état).
let pendingKey = ''
let lostSeen = ''
function autoSetup(): void {
  const d = getDuel()
  const s = d.state
  // PvP automatique perdu : 2 min de protection
  if (s?.auto && s.phase === 'done' && s.winner !== undefined && lostSeen !== s.id) {
    lostSeen = s.id
    if (s.winner !== d.side) immuneUntil = Date.now() + LOSS_COOLDOWN_MS
    lastFight.set(s.players[d.side === 0 ? 1 : 0], Date.now())
  }
  if (!s?.auto || s.phase !== 'setup') return
  const side = d.side
  const want = pvpStake(d.assets?.money ?? 0)
  const key = `${s.id}|${JSON.stringify(s.stakes)}|${s.ready.join()}`
  if (pendingKey === key) return
  pendingKey = key
  lastFight.set(s.players[side === 0 ? 1 : 0], Date.now())
  if (!sameStake(s.stakes[side], want)) void setStake(want)
  else if (!s.ready[side]) void setReady(true)
}

let started = false
// Lancé une fois par le jeu (GameView) ; ne fait rien tant que la case PvP du salon n'est pas cochée.
export function startPvpAuto(): void {
  if (started) return
  started = true
  setAutoGuard((from) => allowed(from))
  subscribeDuel(autoSetup)
  setInterval(() => void check(), CHECK_MS)
}
