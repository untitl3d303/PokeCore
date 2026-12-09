// Chat coop : envoi/réception (réseau), historique local, annonce automatique des captures.
import { useSyncExternalStore } from 'react'
import type { BattleView } from '@shared/battle'
import { CHAT_HISTORY, chatTargets, cleanChatMsg, type ChatChannel, type ChatMsg, type MonCard } from '@shared/coop/chat'
import { normalizeUsername } from '@shared/coop/netProtocol'
import type { Transport } from './transport'
import { getRoom, isAlly, others, teamMode } from './coopRoom'
import { getTransport, subscribe as subscribeNet } from './session'

export interface ChatLine {
  id: number
  from: string // '' = moi
  msg: ChatMsg
  at: number
}

let lines: ChatLine[] = []
let seq = 0
const subs = new Set<() => void>()

function push(from: string, msg: ChatMsg): void {
  lines = [...lines, { id: ++seq, from, msg, at: Date.now() }].slice(-CHAT_HISTORY)
  subs.forEach((f) => f())
}

export function useChat(): ChatLine[] {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => lines
  )
}

export function clearChat(): void {
  lines = []
  subs.forEach((f) => f())
}

function send(msg: ChatMsg): void {
  const t = getTransport()
  if (!t || !getRoom()) return
  for (const p of chatTargets(msg, others(), isAlly, teamMode())) void t.send(p, { type: 'chat', m: msg })
}

export function sendText(channel: ChatChannel, text: string): void {
  const msg = cleanChatMsg({ kind: 'text', channel, text })
  if (!msg) return
  push('', msg)
  send(msg)
}

// Ligne du jeu dans le chat (arrivées, départs, pause) : seulement chez moi.
export function pushNotice(text: string): void {
  push('', { kind: 'notice', channel: 'all', text })
}

export function sendMon(channel: ChatChannel, mon: MonCard): void {
  const msg = cleanChatMsg({ kind: 'mon', channel, mon })
  if (!msg) return
  push('', msg)
  send(msg)
}

function announceCapture(dex: number, level: number, shiny: boolean): void {
  // en mode Équipes : seulement aux alliés (canal équipe)
  const msg = cleanChatMsg({ kind: 'capture', channel: teamMode() ? 'team' : 'all', dex, level, shiny })
  if (!msg) return
  push('', msg)
  send(msg)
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
    if (raw.type !== 'chat' || !getRoom()) return
    const who = normalizeUsername(from)
    if (!others().includes(who)) return // seulement les joueurs de la partie
    const msg = cleanChatMsg((raw as { m?: unknown }).m)
    if (!msg) return
    if (msg.channel === 'team' && !isAlly(who)) return
    push(who, msg)
  })
}

// --- Captures : fin d'un combat sauvage avec résultat « capturé » ---
let lastResult: string | null = null
function onBattle(v: BattleView): void {
  const r = v.result
  if (r === 'caught' && lastResult !== 'caught' && v.foe?.dexNum && getRoom()) announceCapture(v.foe.dexNum, v.foe.level, !!v.foe.shiny)
  lastResult = r
}

let started = false
// Lancé une fois par la partie coop (useCoopGame).
export function startChat(): void {
  if (started) return
  started = true
  bind()
  subscribeNet(bind)
  window.api.onBattleUpdate(onBattle)
}
