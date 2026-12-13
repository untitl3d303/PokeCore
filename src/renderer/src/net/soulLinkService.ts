// Soul Link : envoie ma table de captures liées aux autres joueurs, reçoit les leurs, et laisse le processus
// principal appliquer les liens (morts, PC, équipe). Modèle : shinyHuntService.ts.
import { normalizeUsername } from '@shared/coop/netProtocol'
import { cleanSoulLinkMsg, type LinkTable, type SoulLinkMsg } from '@shared/soulLink'
import type { Transport } from './transport'
import { getRoom, isAlly, onRoom, others, teamMode } from './coopRoom'
import { getTransport, subscribe as subscribeNet } from './session'

interface Hooks {
  busy: () => boolean // combat, dialogue... : on attend pour appliquer
  show: (messages: string[], gameOver: boolean) => void
}

let hooks: Hooks | null = null
let mine: LinkTable = {}
let active = false
let pending: Record<string, LinkTable> = {} // tables reçues, pas encore données au processus principal
let lastSent = ''
let known = new Set<string>()

// Avec les équipes : liés seulement entre alliés.
const linkedPlayers = (): string[] => (teamMode() ? others().filter(isAlly) : others())

function sendTo(names: string[], reply = false): void {
  const t = getTransport()
  if (!t || !getRoom() || !active) return
  const msg: SoulLinkMsg = { type: 'soullink', table: mine, ...(reply ? { reply: true as const } : {}) }
  for (const p of names) void t.send(p, msg)
}

let running = false
export async function refreshSoulLink(): Promise<void> {
  if (running || !hooks || hooks.busy()) return
  running = true
  try {
    const give = pending
    pending = {}
    const r = await window.api.soulLinkSync(Object.keys(give).length > 0 ? give : null).catch(() => null)
    if (!r) {
      pending = { ...give, ...pending }
      return
    }
    active = r.active
    if (!active) return
    mine = r.table
    if (r.messages.length > 0 || r.gameOver) hooks?.show(r.messages, !!r.gameOver)
    if (!getRoom()) return
    const list = linkedPlayers()
    const fresh = list.filter((p) => !known.has(p))
    known = new Set(list)
    const key = JSON.stringify(mine)
    if (key !== lastSent) {
      lastSent = key
      sendTo(list, true)
    } else if (fresh.length > 0) sendTo(fresh, true)
  } finally {
    running = false
  }
}

let soon: ReturnType<typeof setTimeout> | null = null
const refreshSoon = (): void => {
  if (soon) clearTimeout(soon)
  soon = setTimeout(() => {
    soon = null
    void refreshSoulLink()
  }, 300)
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
    if (raw.type !== 'soullink' || !getRoom()) return
    const who = normalizeUsername(from)
    if (!linkedPlayers().includes(who)) return
    const m = cleanSoulLinkMsg(raw)
    if (!m) return
    pending[who] = m.table
    if (m.reply && active) sendTo([who])
    refreshSoon()
  })
}

let started = false
let timer: ReturnType<typeof setInterval> | null = null
// Lancé par l'écran de jeu (solo : la table reste locale). Relecture régulière : PC, seconde chance, arrivants.
export function startSoulLink(h: Hooks): () => void {
  hooks = h
  if (!started) {
    started = true
    bind()
    subscribeNet(bind)
    onRoom(refreshSoon)
  }
  void refreshSoulLink()
  timer ??= setInterval(() => void refreshSoulLink(), 3000)
  return () => {
    if (timer) clearInterval(timer)
    timer = null
    hooks = null
    mine = {}
    active = false
    lastSent = ''
    known = new Set()
  }
}
