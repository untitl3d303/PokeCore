// Combat entre joueurs (PvP coop) : logique pure, sans réseau ni fichier.
// Proposition -> réglages + mises -> validations -> combat -> résultat (mises au gagnant).
// Le joueur qui propose est l'autorité : il règle, il fait tourner le simulateur, il annonce le gagnant.
import { tr } from '../lang/tr'
import type { StoredMon } from '../mon'
import { cleanForm, dropBadLetter } from '../unown'
import type { PcData } from '../pcStorage'
import { addToPc, findFreeSlot } from '../pcStorage'

export type Side = 0 | 1 // 0 = celui qui propose (autorité), 1 = l'invité

export interface DuelRules {
  levelCap: number | null // null = aucune limite ; sinon niveaux ramenés à ce niveau pour ce combat
  items: boolean // objets tenus autorisés
}
export const DEFAULT_RULES: DuelRules = { levelCap: null, items: true }

export type Stake =
  | { kind: 'none' }
  | { kind: 'mon'; uid: string; name: string; level: number; dexNum?: number; shiny?: boolean; mon?: StoredMon }
  | { kind: 'money'; amount: number }
  | { kind: 'item'; key: string; name: string; count: number }

export const NO_STAKE: Stake = { kind: 'none' }

// Ce qu'un joueur possède et peut miser (lu dans sa sauvegarde par le main).
export interface DuelAssets {
  money: number
  pc: { uid: string; name: string; level: number; dexNum?: number; shiny?: boolean }[]
  items: { key: string; name: string; count: number }[]
  pcFree: number // places libres du PC (pour recevoir un monstre gagné)
  team: number // monstre en état de se battre dans l'équipe
  certifiable: boolean // partie Classique sans triche (src/shared/trust.ts)
}

export type DuelPhase = 'proposed' | 'setup' | 'starting' | 'battle' | 'done' | 'cancelled'
export type DuelEndReason = 'ko' | 'forfeit' | 'disconnect'

export interface DuelState {
  id: string
  players: [string, string] // [celui qui propose, l'invité] (noms d'utilisateur)
  phase: DuelPhase
  rules: DuelRules
  stakes: [Stake, Stake]
  ready: [boolean, boolean]
  certifiable: [boolean, boolean]
  winner?: Side
  reason?: DuelEndReason
  cancelReason?: string
  auto?: boolean // PvP automatique (regards croisés) : acceptation, mises et validations faites tout seuls
}

export type DuelEvent =
  | { type: 'accept'; certifiable: boolean }
  | { type: 'decline' }
  | { type: 'rules'; rules: DuelRules }
  | { type: 'stake'; side: Side; stake: Stake }
  | { type: 'ready'; side: Side; ready: boolean }
  | { type: 'started' }
  | { type: 'end'; winner: Side | null; reason: DuelEndReason } // null = match nul
  | { type: 'cancel'; reason: string }

export function newDuel(id: string, proposer: string, guest: string, certifiable: boolean, auto = false): DuelState {
  return {
    ...(auto ? { auto: true } : {}),
    id,
    players: [proposer, guest],
    phase: 'proposed',
    rules: { ...DEFAULT_RULES },
    stakes: [NO_STAKE, NO_STAKE],
    ready: [false, false],
    certifiable: [certifiable, false]
  }
}

// Machine à états : renvoie le nouvel état, ou le même objet si l'événement n'a pas de sens maintenant.
export function duelReduce(s: DuelState, e: DuelEvent): DuelState {
  switch (e.type) {
    case 'accept':
      if (s.phase !== 'proposed') return s
      return { ...s, phase: 'setup', certifiable: [s.certifiable[0], e.certifiable] }
    case 'decline':
      if (s.phase !== 'proposed') return s
      return { ...s, phase: 'cancelled', cancelReason: 'refused' }
    case 'rules': {
      if (s.phase !== 'setup') return s
      const rules = cleanRules(e.rules)
      if (rules.levelCap === s.rules.levelCap && rules.items === s.rules.items) return s
      return { ...s, rules, ready: [false, false] } // un changement annule les validations
    }
    case 'stake': {
      if (s.phase !== 'setup') return s
      const stakes: [Stake, Stake] = [...s.stakes]
      stakes[e.side] = e.stake
      return { ...s, stakes, ready: [false, false] }
    }
    case 'ready': {
      if (s.phase !== 'setup' || s.ready[e.side] === e.ready) return s
      const ready: [boolean, boolean] = [...s.ready]
      ready[e.side] = e.ready
      return { ...s, ready, phase: ready[0] && ready[1] ? 'starting' : 'setup' }
    }
    case 'started':
      return s.phase === 'starting' ? { ...s, phase: 'battle' } : s
    case 'end':
      return s.phase === 'battle' ? { ...s, phase: 'done', winner: e.winner ?? undefined, reason: e.reason } : s
    case 'cancel':
      if (s.phase === 'battle' || s.phase === 'done' || s.phase === 'cancelled') return s
      return { ...s, phase: 'cancelled', cancelReason: e.reason }
  }
}

// Le combat ne compte (plus tard, en ligne) que si les deux parties sont Classique sans triche.
export function duelCertifiable(s: DuelState): boolean {
  return s.certifiable[0] && s.certifiable[1]
}

export function cleanRules(raw: unknown): DuelRules {
  const r = (raw ?? {}) as Partial<DuelRules>
  const cap = Number(r.levelCap)
  return {
    levelCap: r.levelCap === null || r.levelCap === undefined || !Number.isFinite(cap) ? null : Math.max(1, Math.min(100, Math.round(cap))),
    items: r.items !== false
  }
}

// --- Mises ---

export function stakeLabel(s: Stake): string {
  switch (s.kind) {
    case 'none':
      return tr('Rien', 'Nothing')
    case 'mon':
      return `${s.name} N.${s.level}`
    case 'money':
      return `${s.amount} ₽`
    case 'item':
      return `${s.name} ×${s.count}`
  }
}

// Mise reçue du réseau : on ne garde que des champs propres (sinon « rien »).
export function cleanStake(raw: unknown): Stake {
  const r = (raw ?? {}) as Record<string, unknown>
  const int = (v: unknown, min: number, max: number): number | null => (Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : null)
  const str = (v: unknown, max = 40): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null)
  if (r.kind === 'money') {
    const amount = int(r.amount, 1, 999999)
    return amount ? { kind: 'money', amount } : NO_STAKE
  }
  if (r.kind === 'item') {
    const key = str(r.key)
    const count = int(r.count, 1, 999)
    return key && count ? { kind: 'item', key, name: str(r.name) ?? key, count } : NO_STAKE
  }
  if (r.kind === 'mon') {
    const uid = str(r.uid, 80)
    const level = int(r.level, 1, 100)
    if (!uid || !level) return NO_STAKE
    const mon = r.mon && typeof r.mon === 'object' && cleanTeam([r.mon]).length === 1 ? (r.mon as StoredMon) : undefined
    if (mon && mon.uid !== uid) return NO_STAKE
    return {
      kind: 'mon',
      uid,
      name: str(r.name) ?? '?',
      level,
      dexNum: int(r.dexNum, 0, 2000) ?? undefined,
      shiny: r.shiny === true,
      ...(mon ? { mon } : {})
    }
  }
  return NO_STAKE
}

// Le joueur possède-t-il sa mise ? Renvoie le message d'erreur, ou null si c'est bon.
export function stakeError(s: Stake, a: DuelAssets): string | null {
  switch (s.kind) {
    case 'none':
      return null
    case 'money':
      if (!Number.isInteger(s.amount) || s.amount <= 0) return tr('Somme invalide.', 'Invalid amount.')
      return s.amount > a.money ? tr(`Tu n'as que ${a.money} ₽.`, `You only have ${a.money} ₽.`) : null
    case 'item': {
      const have = a.items.find((i) => i.key === s.key)?.count ?? 0
      if (!Number.isInteger(s.count) || s.count <= 0) return tr('Quantité invalide.', 'Invalid quantity.')
      return have < s.count ? (have === 0 ? tr("Tu n'as pas cet objet.", "You don't have this item.") : tr(`Tu n'en as que ${have}.`, `You only have ${have}.`)) : null
    }
    case 'mon':
      return a.pc.some((m) => m.uid === s.uid) ? null : tr("Ce {#Mon} n'est pas dans ton PC.", "This {#Mon} isn't in your PC.")
  }
}

// Avant de valider : mise possédée, une équipe pour se battre, et de la place si on gagne un monstre.
export function readyError(st: DuelState, side: Side, a: DuelAssets): string | null {
  if (a.team === 0) return tr("Tu n'as aucun {#Mon} en état de se battre.", 'You have no {#Mon} able to battle.')
  const own = stakeError(st.stakes[side], a)
  if (own) return own
  const other = st.stakes[side === 0 ? 1 : 0]
  const freed = st.stakes[side].kind === 'mon' ? 1 : 0
  if (other.kind === 'mon' && a.pcFree + freed < 1) return tr('Ton PC est plein : libère une place pour pouvoir gagner un {#Mon}.', 'Your PC is full: free a spot to be able to win a {#Mon}.')
  return null
}

// --- Équipes ---

const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const

// Équipe reçue du réseau : seulement des monstres bien formés (le simulateur refuserait le reste).
export function cleanTeam(raw: unknown): StoredMon[] {
  if (!Array.isArray(raw)) return []
  const ok = (m: Record<string, unknown>): boolean => {
    const stats = (x: unknown): boolean => !!x && typeof x === 'object' && STAT_KEYS.every((k) => Number.isInteger((x as Record<string, unknown>)[k]))
    return (
      typeof m.uid === 'string' && m.uid.length > 0 && m.uid.length <= 80 &&
      typeof m.species === 'string' && m.species.length > 0 && m.species.length <= 40 &&
      Number.isInteger(m.level) && (m.level as number) >= 1 && (m.level as number) <= 100 &&
      Array.isArray(m.moves) && m.moves.length >= 1 && m.moves.length <= 4 && m.moves.every((x) => typeof x === 'string') &&
      typeof m.nature === 'string' && typeof m.ability === 'string' &&
      stats(m.ivs) && stats(m.evs) && m.egg === undefined
    )
  }
  const out = raw.filter((m) => m && typeof m === 'object' && ok(m as Record<string, unknown>)).slice(0, 6) as StoredMon[]
  out.forEach(dropBadLetter)
  return out
}

// Équipe pour ce combat seulement (la sauvegarde n'est pas touchée) : sans oeufs, soignée,
// niveaux plafonnés si une limite est choisie, objets tenus retirés s'ils sont interdits.
export function prepareDuelTeam(party: StoredMon[], rules: DuelRules): StoredMon[] {
  return party
    .filter((p) => p.egg === undefined)
    .slice(0, 6)
    .map((p) => {
      const m: StoredMon = structuredClone(p)
      if (rules.levelCap !== null && m.level > rules.levelCap) m.level = rules.levelCap
      m.currentHp = 9999 // ramené aux PV max par le simulateur
      delete m.status
      delete m.pp // PP pleins
      if (!rules.items) delete m.heldItem
      delete m.trust // la fiche ne part pas sur le réseau
      return m
    })
}

// --- Règlement (dans la sauvegarde de chaque joueur) ---

// Mise bloquée au début du combat : retirée de la sauvegarde, rendue si on gagne (ou si le combat est annulé).
export interface DuelEscrow {
  id: string
  opponent: string
  stake: Stake
  at: number
  side?: Side // 0 = j'étais l'autorité (absent : ancienne sauvegarde)
  theirStake?: Stake // mise de l'autre (reçue si je gagne, même après un redémarrage)
  certifiable?: boolean
}

export interface DuelSave {
  money: number
  items: Record<string, number>
  pc: PcData
  duelPending?: DuelEscrow
  duelsDone?: string[]
}

const DONE_KEEP = 50

function findInPc(pc: PcData, uid: string): { box: number; slot: number } | null {
  for (let b = 0; b < pc.boxes.length; b++) {
    const s = pc.boxes[b].findIndex((m) => m?.uid === uid)
    if (s >= 0) return { box: b, slot: s }
  }
  return null
}

// Bloque la mise. Renvoie l'erreur, ou null (la mise renvoyée porte alors les données du monstre).
export function escrowStake(
  save: DuelSave,
  id: string,
  opponent: string,
  stake: Stake,
  now = Date.now(),
  extra: Pick<DuelEscrow, 'side' | 'theirStake' | 'certifiable'> = {}
): { error: string } | { stake: Stake } {
  if (save.duelsDone?.includes(id)) return { error: tr('Combat déjà terminé.', 'Battle already finished.') }
  if (save.duelPending) {
    if (save.duelPending.id === id) return { stake: save.duelPending.stake } // déjà bloquée (double appel)
    return { error: tr('Un autre combat est en cours de règlement.', 'Another battle is being settled.') }
  }
  let held: Stake = stake
  if (stake.kind === 'money') {
    if (!Number.isInteger(stake.amount) || stake.amount <= 0 || stake.amount > save.money) return { error: tr("Tu n'as plus cette somme.", "You no longer have that amount.") }
    save.money -= stake.amount
  } else if (stake.kind === 'item') {
    const have = save.items[stake.key] ?? 0
    if (!Number.isInteger(stake.count) || stake.count <= 0 || have < stake.count) return { error: tr("Tu n'as plus cet objet.", "You no longer have that item.") }
    save.items[stake.key] = have - stake.count
    if (save.items[stake.key] <= 0) delete save.items[stake.key]
  } else if (stake.kind === 'mon') {
    const at = findInPc(save.pc, stake.uid)
    if (!at) return { error: tr("Ce {#Mon} n'est plus dans ton PC.", "This {#Mon} is no longer in your PC.") }
    const mon = save.pc.boxes[at.box][at.slot]!
    save.pc.boxes[at.box][at.slot] = null
    held = { ...stake, mon }
  }
  save.duelPending = { id, opponent, stake: held, at: now, ...extra }
  return { stake: held }
}

function give(save: DuelSave, s: Stake, onMon?: (m: StoredMon) => void): boolean {
  if (s.kind === 'money') save.money += s.amount
  else if (s.kind === 'item') save.items[s.key] = (save.items[s.key] ?? 0) + s.count
  else if (s.kind === 'mon') {
    if (!s.mon) return false
    const mon = structuredClone(s.mon)
    onMon?.(mon)
    if (!findFreeSlot(save.pc)) return false
    addToPc(save.pc, mon)
  }
  return true
}

export type DuelOutcome = 'win' | 'lose' | 'refund'

// Règle le combat une seule fois (id gardé) : gagné = ma mise revient + celle de l'autre ;
// perdu = ma mise est partie ; annulé = ma mise revient. Renvoie false si déjà réglé.
export function settleDuel(
  save: DuelSave,
  id: string,
  outcome: DuelOutcome,
  theirStake: Stake | null,
  onReceivedMon?: (m: StoredMon) => void
): { done: boolean; lost?: string } {
  if (save.duelsDone?.includes(id)) return { done: false }
  const p = save.duelPending?.id === id ? save.duelPending : null
  let lost: string | undefined
  if (outcome !== 'lose' && p) if (!give(save, p.stake)) lost = tr('Ta mise n’a pas pu revenir (PC plein).', 'Your stake could not be returned (PC full).')
  if (outcome === 'win' && theirStake && !give(save, theirStake, onReceivedMon)) lost = tr('Le {#Mon} gagné n’a pas de place (PC plein).', 'The won {#Mon} has no room (PC full).')
  if (p) delete save.duelPending
  save.duelsDone = [...(save.duelsDone ?? []), id].slice(-DONE_KEEP)
  return { done: true, lost }
}

// --- Noms : rien de la ROM ne part sur le réseau ---
// Les noms d'espèces et d'objets voyagent sous forme de jetons, chacun les traduit avec SA ROM.
export const monToken = (num: number): string => `{{mon:${num}}}`
export const itemToken = (num: number): string => `{{item:${num}}}`
const TOKEN_RE = /\{\{(mon|item):(\d+)\}\}/g

export function untoken(text: string, names: { species: string[]; items?: string[] } | null): string {
  return text.replace(TOKEN_RE, (_all, kind: string, n: string) => {
    const i = Number(n)
    if (kind === 'mon') return names?.species[i] || tr(`{#MON} n°${i}`, `{#MON} #${i}`)
    return names?.items?.[i] || tr(`Objet n°${i}`, `Item #${i}`)
  })
}
