// Panthéon coop : partage des 1res victoires sur la Ligue entre joueurs du salon, file des pop-ups à afficher.
import { useSyncExternalStore } from 'react'
import { normalizeUsername } from '@shared/coop/netProtocol'
import { cleanHofMsg, hofPopupFor, type HofEntry, type HofNetMsg, type HofPopup } from '@shared/coop/hallOfFame'
import { MAX_SPECIES } from '@shared/randomizer/options'
import type { Transport } from './transport'
import { getRoom, onRoom, others, teamMode } from './coopRoom'
import { getTransport, subscribe as subscribeNet } from './session'

let entries: Record<string, HofEntry> = {} // victoires connues (moi compris), clé = nom normalisé
let mine: HofEntry | null = null
let queue: HofPopup[] = []
const subs = new Set<() => void>()
const emit = (): void => subs.forEach((f) => f())

// Pop-up en tête de file (null = rien à montrer).
export function useHofPopup(): HofPopup | null {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => queue[0] ?? null
  )
}

export function closeHofPopup(): void {
  queue = queue.slice(1)
  emit()
}

function push(who: string): void {
  const room = getRoom()
  const p = hofPopupFor(who, entries, room?.teams, teamMode())
  if (!p) return
  queue = [...queue, p]
  emit()
}

function sendTo(names: string[], o: { live?: boolean; reply?: boolean } = {}): void {
  const t = getTransport()
  if (!t || !getRoom() || !mine) return
  const msg: HofNetMsg = { type: 'hof', entry: mine, ...(o.live ? { live: true } : {}), ...(o.reply ? { reply: true } : {}) }
  for (const p of names) void t.send(p, msg)
}

const meKey = (): string => normalizeUsername(getRoom()?.me ?? '')

// Ma victoire (lue dans la sauvegarde) envoyée aux nouveaux arrivants, pour compléter une équipe plus tard.
let known = new Set<string>()
async function refresh(): Promise<void> {
  if (!getRoom()) {
    known = new Set()
    mine = null // une autre sauvegarde peut suivre
    entries = {}
    return
  }
  mine ??= await window.api.hofGet().catch(() => null)
  if (mine) entries = { ...entries, [meKey()]: mine }
  const list = others()
  const fresh = list.filter((p) => !known.has(p))
  known = new Set(list)
  if (fresh.length > 0) sendTo(fresh, { reply: true })
}

// Fin du jeu (special GameClear) : 1re victoire gardée ; en coop, annoncée à tous ; pop-up chez moi aussi (après le générique).
// En solo aussi (gardée pour un futur salon), mais rien d'annoncé.
export async function recordLeagueWin(): Promise<void> {
  const room = getRoom()
  const player = room?.me || (await window.api.getTrainerCard().catch(() => null))?.name || 'Red'
  const team = await window.api.getTeam().catch(() => [])
  const mons = team
    .filter((m) => !m.egg)
    .slice(0, 6)
    .map((m) => ({ dex: m.dex <= MAX_SPECIES ? m.dex : 0, form: m.form, shiny: m.shiny, name: m.name, level: m.level }))
  const r = await window.api.hofRecord({ player, playSeconds: 0, at: 0, team: mons }).catch(() => null)
  if (!r?.first || !room) return
  mine = r.entry
  entries = { ...entries, [meKey()]: r.entry }
  sendTo(others(), { live: true })
  push(meKey())
}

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
    if (raw.type !== 'hof' || !getRoom()) return
    const who = normalizeUsername(from)
    if (!others().includes(who)) return
    const m = cleanHofMsg(raw)
    if (!m) return
    entries = { ...entries, [who]: m.entry }
    if (m.live) push(who)
    if (m.reply) sendTo([who])
  })
}

let started = false
// Lancé par le jeu (coop) : écoute du réseau et des changements de salon.
export function startHof(): void {
  if (started) return
  started = true
  bind()
  subscribeNet(bind)
  onRoom(() => void refresh())
  void refresh()
}
