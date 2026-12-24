// Bases secrètes entre amis (coop Émeraude) : j'envoie la mienne (emplacement et décorations), je garde celles des autres.
import { normalizeUsername } from '@shared/coop/netProtocol'
import { cleanSbMsg, type FriendBases, type SbNetMsg } from '@shared/coop/secretBases'
import type { SecretBaseSave } from '@shared/secretBase'
import type { SbOwner } from '@shared/secretBaseBattle'
import type { Transport } from './transport'
import { getRoom, onRoom, others } from './coopRoom'
import { getTransport, subscribe as subscribeNet } from './session'
import { getCoop } from './coopSync'

let bases: FriendBases = {}
export const friendBases = (): FriendBases => bases
let owners: Record<string, SbOwner> = {} // équipes reçues avec les bases
export const friendOwner = (name: string): SbOwner | null => owners[name] ?? null

// Base où je me trouve : nom du propriétaire ('' = la mienne ou aucune). Deux bases de même forme sont la même carte :
// les amis ne se voient que s'ils sont chez la même personne.
let ownerHere = ''
export const baseOwnerHere = (): string => ownerHere
export function setBaseOwnerHere(name: string | null): void {
  const me = normalizeUsername(getRoom()?.me ?? '')
  const next = name === '' ? me : (name ?? '')
  if (next === ownerHere) return
  ownerHere = next
  const c = getCoop()
  if (c?.local) c.setLocal({ ...c.local, base: next || undefined })
}

type Mine = { base: SecretBaseSave | null; owner?: SbOwner }
let readMine: () => Promise<Mine> = () => Promise.resolve({ base: null })
const read = (): Promise<Mine> => readMine().catch((): Mine => ({ base: null }))
let lastSent = ''
let known = new Set<string>()

async function sendTo(names: string[], o: { reply?: boolean } = {}): Promise<void> {
  const t = getTransport()
  if (!t || !getRoom() || names.length === 0) return
  const msg: SbNetMsg = { type: 'sbase', ...(await read()), ...(o.reply ? { reply: true } : {}) }
  for (const p of names) void t.send(p, msg)
}

// Après un changement possible (création, déménagement, décoration) : envoyée seulement si elle a changé.
export async function announceBase(): Promise<void> {
  if (!getRoom()) return
  const key = JSON.stringify(await read())
  if (key === lastSent) return
  lastSent = key
  await sendTo(others())
}

function refresh(): void {
  if (!getRoom()) {
    known = new Set()
    bases = {}
    owners = {}
    lastSent = ''
    ownerHere = ''
    return
  }
  const list = others()
  bases = Object.fromEntries(Object.entries(bases).filter(([n]) => list.includes(n)))
  const fresh = list.filter((p) => !known.has(p))
  known = new Set(list)
  void sendTo(fresh, { reply: true })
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
    if (raw.type !== 'sbase' || !getRoom()) return
    const who = normalizeUsername(from)
    if (!others().includes(who)) return
    const m = cleanSbMsg(raw)
    if (!m) return
    const { [who]: _old, ...rest } = bases
    bases = m.base ? { ...rest, [who]: m.base } : rest
    if (m.owner) owners[who] = m.owner
    else delete owners[who]
    if (m.reply) void sendTo([who])
  })
}

let started = false
// Lancé par le jeu (coop, Émeraude) ; `mine` lit ma base dans la sauvegarde.
export function startSecretBases(mine: () => Promise<Mine>): void {
  readMine = mine
  if (started) return
  started = true
  bind()
  subscribeNet(bind)
  onRoom(refresh)
  refresh()
}
