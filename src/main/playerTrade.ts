import { tr } from '@shared/lang/tr'
import type { SaveData, StoredMon } from '@shared/mon'
import type { GameNames } from '@shared/names'
import type { TradeJournalView, TradeOffer, TradeOpRequest, TradeResult } from '@shared/coop/tradeProtocol'
import { isAble } from '@shared/coop/tradeState'
import { tradeAbort, tradeAcked, tradeApply, tradeCommit, tradePrepare } from '@shared/coop/reconcile'
import { logEvent } from '@shared/trust'
import { dropBadLetter, letterOf, UNOWN_NUM } from '@shared/unown'
import { gameDex } from './gameData'
import { computeStats } from './dex'
import { teamMonView } from './teamView'
import { tradeEvolution } from './evolve'

// Échange de monstre entre joueurs coop, côté sauvegarde (déroulé réseau : @shared/coop/tradeState ; journal : reconcile.ts).

const tradeEvos = new Set<string>() // monstre reçus qui peuvent évoluer par échange (consommé par evoDo)

// L'évolution demandée par l'écran d'évolution vient-elle d'un échange ? (une seule fois par monstre reçu)
export function consumeTradeEvo(uid: string): boolean {
  return tradeEvos.delete(uid)
}

// Mon équipe telle que proposée dans la fenêtre d'échange.
export function tradeOffers(save: SaveData, names: GameNames | null): TradeOffer[] {
  const out: TradeOffer[] = []
  for (const mon of save.party) {
    const v = teamMonView(mon, names)
    if (!v) continue
    out.push({ uid: mon.uid, name: v.name, dex: v.dex, level: mon.level, shiny: mon.shiny, gender: mon.gender, egg: mon.egg !== undefined, able: isAble(mon), mon: JSON.parse(JSON.stringify(mon)) })
  }
  return out
}

const num = (v: unknown, lo: number, hi: number): boolean => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi
const statsOk = (s: unknown, hi: number): boolean =>
  !!s && typeof s === 'object' && ['hp', 'atk', 'def', 'spa', 'spd', 'spe'].every((k) => num((s as Record<string, unknown>)[k], 0, hi))

// monstre reçu du réseau : forme vérifiée, PV bornés ; null s'il est invalide.
export function cleanIncoming(raw: StoredMon): StoredMon | null {
  if (!raw || typeof raw !== 'object') return null
  const mon = JSON.parse(JSON.stringify(raw)) as StoredMon
  if (typeof mon.uid !== 'string' || !mon.uid || typeof mon.species !== 'string' || !gameDex.species.get(mon.species).exists) return null
  if (!Number.isInteger(mon.level) || mon.level < 1 || mon.level > 100 || !num(mon.exp, 0, 2e6)) return null
  if (!Array.isArray(mon.moves) || mon.moves.length < 1 || mon.moves.length > 4 || !mon.moves.every((m) => typeof m === 'string' && gameDex.moves.get(m).exists)) return null
  if (!statsOk(mon.ivs, 31) || !statsOk(mon.evs, 255) || typeof mon.nature !== 'string' || typeof mon.ability !== 'string') return null
  const stats = computeStats(mon)
  if (!stats) return null
  mon.currentHp = Math.max(0, Math.min(stats.hp, Math.floor(Number(mon.currentHp) || 0)))
  if (mon.egg !== undefined && !num(mon.egg, 0, 255)) return null
  dropBadLetter(mon)
  return mon
}

// Même uid que l'un des miens (deux sauvegardes nées de la même) : nouveau uid, le reste ne bouge pas (dresseur d'origine...).
function freshUid(save: SaveData, mon: StoredMon, except: string | null): void {
  const taken = new Set([...save.party.map((m) => m.uid), ...save.pc.boxes.flat().map((m) => m?.uid)])
  if (except) taken.delete(except)
  // lettre figée avant de changer l'uid (ancienne sauvegarde : elle en est déduite)
  if (taken.has(mon.uid) && gameDex.species.get(mon.species).num === UNOWN_NUM) mon.letter = letterOf(mon)
  if (taken.has(mon.uid)) mon.uid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

const monName = (m: StoredMon, names: GameNames | null): string => teamMonView(m, names)?.name ?? m.species

export function journalView(save: SaveData, names: GameNames | null): TradeJournalView {
  return {
    pending: (save.tradesPending ?? []).map((r) => ({ tx: r.tx, peer: r.peer, role: r.role, giveName: monName(r.give, names), getName: monName(r.get, names) })),
    done: save.tradesDone ?? []
  }
}

// Le monstre reçu arrive dans ma sauvegarde : journal du monstre, dex, évolution par échange.
function received(save: SaveData, gave: StoredMon, got: StoredMon, partner: string, names: GameNames | null): TradeResult {
  logEvent(gave, 'trade', `donné à ${partner}`)
  logEvent(got, 'trade', `reçu de ${partner}`)
  got.tradedIn = true // dex Shiny : un Shiny reçu ne compte pas
  if (got.egg === undefined) {
    const n = gameDex.species.get(got.species).num
    for (const list of [save.dex.seen, save.dex.caught]) if (!list.includes(n)) list.push(n)
    if (n === UNOWN_NUM) save.dex.unownSeen ??= letterOf(got)
  }
  const evo = got.egg === undefined ? tradeEvolution(got, names) : null
  if (evo) tradeEvos.add(got.uid)
  return { ok: true, message: tr(`${monName(gave, names)} part chez ${partner}. Tu reçois ${monName(got, names)} !`, `${monName(gave, names)} goes to ${partner}. You receive ${monName(got, names)}!`), ...(evo ? { evo } : {}) }
}

// Une étape de l'échange dans la sauvegarde (logique : @shared/coop/reconcile). true dans changed = à écrire sur le disque.
export function tradeOp(save: SaveData, req: TradeOpRequest, names: GameNames | null): TradeResult & { changed: boolean } {
  const fail = (message: string): TradeResult & { changed: boolean } => ({ ok: false, message, changed: false })
  switch (req.op) {
    case 'journal':
      return { ok: true, message: '', changed: false }
    case 'prepare':
    case 'commit': {
      const got = cleanIncoming(req.get)
      if (!got) return fail(tr('{#Mon} reçu invalide.', 'Invalid {#Mon} received.'))
      const t = { tx: String(req.tx), id: String(req.id), peer: String(req.peer).slice(0, 16), give: String(req.give), get: got }
      if (req.op === 'prepare') {
        const r = tradePrepare(save, t)
        return r.ok ? { ok: true, message: '', changed: true } : fail(r.error)
      }
      freshUid(save, got, t.give)
      const r = tradeCommit(save, t)
      if (!r.ok) return fail(r.error)
      return { ...received(save, r.record.give, r.record.get, r.record.peer, names), changed: true }
    }
    case 'apply': {
      const rec = save.tradesPending?.find((r) => r.tx === req.tx && r.role === 'follower')
      if (rec) freshUid(save, rec.get, null)
      const r = tradeApply(save, String(req.tx))
      if (!r.ok) return fail(r.error)
      return { ...received(save, r.record.give, r.record.get, r.record.peer, names), changed: true }
    }
    case 'abort': {
      const r = tradeAbort(save, String(req.tx))
      return r.ok ? { ok: true, message: tr(`Échange avec ${r.record.peer} annulé : ${monName(r.record.give, names)} revient dans ton équipe.`, `Trade with ${r.record.peer} cancelled: ${monName(r.record.give, names)} is back in your party.`), changed: true } : fail(r.error)
    }
    case 'ack':
      return tradeAcked(save, String(req.tx)) ? { ok: true, message: '', changed: true } : fail('')
  }
  return fail('')
}
