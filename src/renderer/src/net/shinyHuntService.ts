// Mode Shiny Hunt : mon dex Shiny (lu dans la sauvegarde) + celui des autres joueurs (reçu par le réseau).
import { useSyncExternalStore } from 'react'
import type { BattleView } from '@shared/battle'
import { normalizeUsername } from '@shared/coop/netProtocol'
import { cleanShinyMsg, type HunterInfo, type ShinyHuntView, type ShinyNetMsg } from '@shared/shinyHunt'
import type { Transport } from './transport'
import { getRoom, onRoom, others } from './coopRoom'
import { getTransport, subscribe as subscribeNet } from './session'

export interface ShinyBoard {
  mine: ShinyHuntView | null
  me: string // mon nom ('' en solo)
  friends: Record<string, HunterInfo> // reçus des autres joueurs (noms en minuscules)
}

let board: ShinyBoard = { mine: null, me: '', friends: {} }
const subs = new Set<() => void>()
const emit = (): void => subs.forEach((f) => f())

export function useShinyBoard(): ShinyBoard {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => board
  )
}

// Tous les chasseurs de la partie (moi compris), dans l'ordre des joueurs du salon.
export function hunters(b: ShinyBoard, meLabel: string): HunterInfo[] {
  const me: HunterInfo = { name: b.me || meLabel, dex: b.mine?.dex ?? [], total: b.mine?.total ?? 0, log: b.mine?.log ?? [] }
  return [me, ...others().map((p) => b.friends[p] ?? { name: p, dex: [], total: 0, log: [] })]
}

function payload(reply: boolean): ShinyNetMsg | null {
  const m = board.mine
  if (!m?.rules) return null
  return { type: 'shiny', dex: m.dex, total: m.total, log: m.log, ...(reply ? { reply: true } : {}) }
}

function sendTo(names: string[], reply = false): void {
  const t = getTransport()
  const msg = payload(reply)
  if (!t || !getRoom() || !msg) return
  for (const p of names) void t.send(p, msg)
}

let lastSent = ''
let known = new Set<string>()

// Relit la sauvegarde ; envoie aux autres si mon dex a changé, et aux nouveaux arrivants.
export async function refreshShiny(): Promise<void> {
  const v = await window.api.getShinyHunt().catch(() => null)
  if (!v) return
  const room = getRoom()
  board = { ...board, mine: v, me: room ? normalizeUsername(room.me) : '' }
  emit()
  if (!v.rules || !room) return
  const key = JSON.stringify([v.dex, v.total, v.log.length])
  const list = others()
  const fresh = list.filter((p) => !known.has(p))
  known = new Set(list)
  if (key !== lastSent) {
    lastSent = key
    sendTo(list, true)
  } else if (fresh.length > 0) sendTo(fresh, true)
}

// --- Réception ---
let bound: Transport | null = null
let off: (() => void) | null = null
function bind(): void {
  const t = getTransport()
  if (t === bound) return
  off?.()
  off = null
  bound = t
  if (!t) return
  off = t.onMessage((from, raw) => {
    if (raw.type !== 'shiny' || !getRoom()) return
    const who = normalizeUsername(from)
    if (!others().includes(who)) return
    const m = cleanShinyMsg(raw)
    if (!m) return
    board = { ...board, friends: { ...board.friends, [who]: { name: who, dex: m.dex, total: m.total, log: m.log } } }
    emit()
    if (m.reply) sendTo([who])
  })
}

// Fin d'un combat : la sauvegarde est écrite juste après, on relit un peu plus tard.
let lastResult: string | null = null
function onBattle(v: BattleView): void {
  if (v.result && v.result !== lastResult) setTimeout(() => void refreshShiny(), 800)
  lastResult = v.result
}

let started = false
let timer: ReturnType<typeof setInterval> | null = null
// Lancé par l'onglet Shiny (solo et coop). Relecture régulière : évolutions, joueurs arrivés en cours de partie.
export function startShinyHunt(): () => void {
  if (!started) {
    started = true
    bind()
    subscribeNet(bind)
    onRoom(() => void refreshShiny())
    window.api.onBattleUpdate(onBattle)
  }
  void refreshShiny()
  timer ??= setInterval(() => void refreshShiny(), 10000)
  return () => {
    if (timer) clearInterval(timer)
    timer = null
  }
}

export function clearShinyHunt(): void {
  board = { mine: null, me: '', friends: {} }
  lastSent = ''
  known = new Set()
  emit()
}
