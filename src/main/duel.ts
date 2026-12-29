// Combat entre joueurs, côté main : mises lues/bloquées/réglées dans la sauvegarde, simulateur chez le proposeur.
import { isMegaKey } from '@shared/mega'
import { megaOn } from './megaState'
import { msg } from './gameLang'
import { ipcMain, type WebContents } from 'electron'
import { IPC } from '@shared/api'
import type { BattleAction, BattleView } from '@shared/battle'
import type { GameNames } from '@shared/names'
import type { SaveData, StoredMon } from '@shared/mon'
import { BOX_SIZE } from '@shared/pcStorage'
import { isCertifiable, logEvent } from '@shared/trust'
import {
  cleanRules,
  cleanStake,
  cleanTeam,
  escrowStake,
  itemToken,
  monToken,
  prepareDuelTeam,
  stakeError,
  stakeLabel,
  untoken,
  type DuelAssets,
  type DuelOutcome,
  type Side,
  type Stake
} from '@shared/coop/duel'
import { authorityAcked, authorityAnswer, authorityDecide, guestApply, recoverDuel } from '@shared/coop/reconcile'
import type { DuelJournal, DuelLocation, DuelRequest, DuelSettled, DuelUpdate } from '@shared/coop/duelProtocol'
import { commitSave, loadSave, writeSave } from './saveStore'
import { frenchView, loadGameNames } from './frNames'
import { buildBag, itemNumberOf } from './bagUse'
import { loadBattleTexts } from './battleTextStore'
import { GEN, gameDex, rulesGen, ULTRA_GEN } from './gameData'
import { adaptAbility } from './rulesAdapt'
import { ultraReady } from './saveStore'
import { teamProblems } from './teamLegal'
import { PvpSession } from './duelBattle'

const HM_FIRST = 339 // CS01..CS08 (objets 339 à 346) : jamais misées
const KEY_POCKET = 2 // poche « Objets rares » de la ROM

let session: PvpSession | null = null

// Vue de combat traduite avec MA ROM : noms d'attaques, et jetons {{mon:n}} / {{item:n}} -> noms du jeu.
export function localize(view: BattleView, names: GameNames | null): BattleView {
  const walk = (x: unknown): unknown =>
    typeof x === 'string' ? untoken(x, names)
    : Array.isArray(x) ? x.map(walk)
    : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, walk(v)]))
    : x
  return walk(frenchView(view, names)) as BattleView
}

async function assets(save: SaveData): Promise<DuelAssets> {
  const names = await loadGameNames()
  const label = (m: StoredMon): string => m.nickname || monToken(gameDex.species.get(m.species).num)
  const pc: DuelAssets['pc'] = []
  let used = 0
  for (const box of save.pc.boxes)
    for (const m of box) {
      if (!m) continue
      used++
      if (m.egg === undefined) pc.push({ uid: m.uid, name: label(m), level: m.level, dexNum: gameDex.species.get(m.species).num, shiny: m.shiny })
    }
  const items = buildBag(save, names)
    .filter((e) => e.pocket !== KEY_POCKET && !(e.num >= HM_FIRST && e.num < HM_FIRST + 8))
    .map((e) => ({ key: e.id, name: itemToken(itemNumberOf(e.id)), count: e.count }))
  return {
    money: save.money,
    pc,
    items,
    pcFree: save.pc.boxes.length * BOX_SIZE - used,
    team: save.party.filter((p) => p.egg === undefined && p.currentHp > 0).length,
    certifiable: isCertifiable(save)
  }
}

async function commit(location: DuelLocation | null): Promise<void> {
  const ok = location && [location.group, location.index, location.x, location.y].every(Number.isInteger)
  await commitSave(ok ? location : null)
}

// Équipe du proposeur ou de l'invité, revérifiée (espèces et attaques connues du simulateur).
function checkTeam(raw: unknown): StoredMon[] {
  return cleanTeam(raw)
    .filter((m) => gameDex.species.get(m.species).exists)
    .map((m) => ({ ...m, moves: m.moves.filter((mv) => gameDex.moves.get(mv).exists) }))
    .filter((m) => m.moves.length > 0)
}

const side = (v: unknown): Side | null => (v === 0 || v === 1 ? v : null)

async function handle(sender: WebContents, req: DuelRequest): Promise<unknown> {
  switch (req.op) {
    case 'assets':
      return assets(await loadSave())
    case 'check': {
      const save = await loadSave()
      const stake = cleanStake(req.stake)
      const error = stakeError(stake, await assets(save))
      if (error || stake.kind !== 'mon') return { error, stake }
      // la mise porte les données du monstre : le gagnant les recevra
      const mon = save.pc.boxes.flat().find((m) => m?.uid === stake.uid) ?? undefined
      return mon ? { error: null, stake: { ...stake, mon: { ...structuredClone(mon), trust: mon.trust } } } : { error: msg().notInPc, stake }
    }
    case 'team': {
      const save = await loadSave()
      const fit = save.party.filter((p) => p.egg === undefined && p.currentHp > 0)
      const team = prepareDuelTeam(fit, cleanRules(req.rules)) // surnoms du joueur seulement : les noms d'espèces restent des jetons
      return rulesGen() === ULTRA_GEN ? team.map((m) => ({ ...m, ultraRules: true, ...(megaOn() ? { megaRules: true } : {}) })) : team
    }
    case 'escrow': {
      const save = await loadSave()
      const extra = { side: side(req.side) ?? 1, theirStake: cleanStake(req.theirStake), certifiable: req.certifiable === true }
      const r = escrowStake(save, String(req.id), String(req.opponent), cleanStake(req.stake), Date.now(), extra)
      if ('error' in r) return r
      await writeSave(save)
      await commit(req.location) // comme un combat en Link : la partie est sauvegardée avant
      return r
    }
    case 'start': {
      session?.stop()
      const sent: [StoredMon[], StoredMon[]] = [checkTeam(req.teams?.[0]), checkTeam(req.teams?.[1])]
      // Ultra-Soleil seulement si les deux joueurs ont la règle ; sinon la règle des duels, et les talents suivent
      const ultra = ultraReady() && sent.every((t) => t.length > 0 && t.every((m) => (m as { ultraRules?: boolean }).ultraRules === true))
      const teams = sent.map((t) => t.map((m) => ((m as { ultraRules?: boolean }).ultraRules && !ultra ? { ...m, ability: adaptAbility(m.species, m.ability, GEN, ULTRA_GEN) } : m))) as typeof sent
      // Méga seulement si les deux joueurs ont les trois conditions ; sinon les gemmes ne sont pas tenues
      if (!ultra || !sent.every((t) => t.every((m) => (m as { megaRules?: boolean }).megaRules === true))) for (const m of teams.flat()) if (isMegaKey(m.heldItem)) m.heldItem = undefined
      if (teams[0].length === 0 || teams[1].length === 0) return { ok: false, error: msg().invalidTeam }
      // Anti-triche : équipe impossible + mise en jeu = combat annulé (mises rendues) ; sans mise, combat amical permis.
      const bad = await teamProblems([...teams[0], ...teams[1]], ultra ? { gen: ULTRA_GEN, hidden: true } : undefined)
      if (bad.length > 0 && req.staked !== false) return { ok: false, error: msg().cheatTeam(bad[0].mon, bad[0].why) }
      const names = await loadGameNames()
      const s: PvpSession = new PvpSession(
        [String(req.names?.[0] ?? 'J1').slice(0, 16), String(req.names?.[1] ?? 'J2').slice(0, 16)],
        (v, view) => {
          if (session === s && !sender.isDestroyed()) sender.send(IPC.duelUpdate, { kind: 'view', side: v === 0 ? 0 : 1, view: v === 0 ? localize(view, names) : view } satisfies DuelUpdate) // l'invité traduit avec sa ROM
        },
        (winner, reason) => {
          if (session === s && !sender.isDestroyed()) sender.send(IPC.duelUpdate, { kind: 'end', winner, reason } satisfies DuelUpdate)
        },
        ultra ? `gen${ULTRA_GEN}customgame@@@!Team Preview` : undefined
      )
      s.texts = [await loadBattleTexts(), null]
      session = s
      await s.start(teams)
      return { ok: true }
    }
    case 'act': {
      const v = side(req.side)
      const a = req.action as BattleAction
      if (v === null || !a || typeof a !== 'object') return
      if ((a.type === 'move' || a.type === 'switch') && !(Number.isInteger(a.index) && a.index >= 0 && a.index < 6)) return
      if (a.type === 'move' || a.type === 'switch' || a.type === 'run') session?.act(v, a)
      return
    }
    case 'forfeit': {
      const v = side(req.side)
      if (v !== null) session?.forfeit(v, req.reason === 'disconnect' ? 'disconnect' : 'forfeit')
      return
    }
    case 'localize':
      return req.view && typeof req.view === 'object' ? localize(req.view, await loadGameNames()) : null
    case 'stop':
      session?.stop()
      session = null
      return
    case 'decide': {
      // autorité : résultat de son simulateur (ou combat annulé), gardé pour l'invité jusqu'à son accusé
      const names = await loadGameNames()
      const save = await loadSave()
      const winner = side(req.winner)
      const p = save.duelPending?.id === req.id ? save.duelPending : null
      const opponent = p?.opponent ?? String(req.guest ?? '').slice(0, 16)
      const r = authorityDecide(save, String(req.id), String(req.guest ?? '').slice(0, 16), winner, req.reason ?? 'cancel', onWon(save, opponent, p?.certifiable))
      return settled(save, r, p?.theirStake ?? null, !!p && p.stake.kind !== 'none', req.location, names, winner === null && req.reason === 'ko')
    }
    case 'apply': {
      // invité : seul le résultat de l'autorité compte
      const names = await loadGameNames()
      const save = await loadSave()
      const p = save.duelPending?.id === req.id ? save.duelPending : null
      const r = guestApply(save, String(req.id), side(req.winner), onWon(save, p?.opponent ?? '', p?.certifiable))
      return settled(save, r, p?.theirStake ?? null, !!p && p.stake.kind !== 'none', req.location, names, req.draw === true)
    }
    case 'answer': {
      const save = await loadSave()
      const had = save.duelsDone?.includes(String(req.id))
      const out = authorityAnswer(save, String(req.id), String(req.guest ?? '').slice(0, 16))
      if (!had && out) {
        await writeSave(save)
        await commit(req.location)
      }
      return out
    }
    case 'acked': {
      const save = await loadSave()
      if (authorityAcked(save, String(req.id))) {
        await writeSave(save)
        await commit(req.location)
      }
      return null
    }
    case 'journal':
      return journal(await loadSave())
    case 'recover': {
      const names = await loadGameNames()
      const save = await loadSave()
      const p = save.duelPending
      const r = recoverDuel(save, typeof req.activeId === 'string' ? req.activeId : null)
      if (r === 'none' || !p) return { message: null }
      if (r === 'refunded') {
        await writeSave(save)
        await commit(req.location)
        return { message: untoken(msg().duelCut(p.opponent, p.stake.kind === 'none' ? null : stakeLabel(p.stake)), names) }
      }
      return { message: untoken(msg().duelWaiting(p.opponent, stakeLabel(p.stake)), names) }
    }
  }
  return null
}

// monstre gagné : journal du monstre, dex ; combat non certifiable -> le monstre gagné non plus.
function onWon(save: SaveData, opponent: string, certifiable: boolean | undefined): (mon: StoredMon) => void {
  return (mon) => {
    logEvent(mon, 'trade', `gagné en combat contre ${opponent}`)
    if (!certifiable && mon.trust) mon.trust.status = 'uncertified'
    const num = gameDex.species.get(mon.species).num
    if (num > 0 && !save.dex.seen.includes(num)) save.dex.seen.push(num)
    if (num > 0 && !save.dex.caught.includes(num)) save.dex.caught.push(num)
  }
}

async function settled(
  save: SaveData,
  r: { done: boolean; outcome: DuelOutcome; lost?: string },
  their: Stake | null,
  staked: boolean,
  location: DuelLocation | null,
  names: GameNames | null,
  draw = false
): Promise<DuelSettled> {
  if (!r.done) return { done: false, message: null }
  await writeSave(save)
  await commit(location)
  const message =
    draw && r.outcome === 'refund' ? (staked ? msg().duelDrawStake : msg().duelDraw)
    : r.outcome === 'refund' ? (staked ? msg().duelRefundStake : msg().duelRefund)
    : r.outcome === 'win' ? (their && their.kind !== 'none' ? msg().duelWonStake(stakeLabel(their)) : msg().duelWon)
    : msg().duelLost
  return { done: true, message: untoken(r.lost ? `${message} ${r.lost}` : message, names) }
}

function journal(save: SaveData): DuelJournal {
  const p = save.duelPending
  return { pending: p ? { id: p.id, opponent: p.opponent, side: p.side ?? null } : null, outbox: save.duelOutbox ?? [] }
}

export function registerDuelIpc(): void {
  ipcMain.handle(IPC.duelCall, (event, req: DuelRequest) => (req && typeof req === 'object' ? handle(event.sender, req) : null))
}
