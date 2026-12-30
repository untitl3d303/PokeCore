// Combat de l'Arène côté main. Chez chaque joueur : son équipe prête à envoyer (arena:wire).
// Chez l'hôte de l'arène seulement : équipes revérifiées avec les règles, puis simulateur (PvpSession)
// à la génération des règles ; chaque vue part vers le lanceur de l'hôte, qui la relaie au bon joueur.
import { ipcMain, type WebContents } from 'electron'
import { IPC } from '@shared/api'
import type { BattleAction } from '@shared/battle'
import type { StoredMon } from '@shared/mon'
import { formOf } from '@shared/unown'
import { cleanArenaRules, battleKind } from '@shared/arena/rules'
import { arenaBattleTeam, arenaFormat, cleanWire, isArenaSide, prepareArenaMon, type ArenaPreviewMon, type ArenaPreviewResult, type ArenaSide, type ArenaStartResult, type ArenaUpdate, type ArenaWireMon } from '@shared/arena/battle'
import { monToken, untoken } from '@shared/coop/duel'
import { gameDex } from './gameData'
import { loadGameNames } from './frNames'
import type { ArenaCheckReq } from '@shared/arena/team'
import { arenaProblems, gimmickItem } from './arenaLegal'
import { entriesOf } from './arenaTeams'
import { PvpSession } from './duelBattle'
import { forceDsSprites } from './nds/dsStore'

// Combats en cours chez l'hôte de l'arène, par id (plusieurs à la fois au 1er tour d'un tournoi à 8).
const sessions = new Map<string, PvpSession>()
const MAX_SESSIONS = 4
const ID_RE = /^[a-z0-9-]{4,40}$/

// Mon équipe, telle qu'elle part chez l'hôte (copie : rien ne bouge dans les sauvegardes).
async function wire(pick: unknown): Promise<ArenaWireMon[]> {
  const p = pick as ArenaCheckReq
  if (!p || (p.kind !== 'caught' && p.kind !== 'build')) return []
  const { entries } = await entriesOf(p)
  return entries.map((e) => ({ mon: structuredClone(e.mon), ...(e.ctx ? { ctx: e.ctx } : {}) }))
}

// Équipes revérifiées avec les règles (2, ou 4 en 2 contre 2 ; erreur si l'une est refusée).
async function checkedTeams(rawTeams: unknown, rules: ReturnType<typeof cleanArenaRules>): Promise<{ teams: StoredMon[][] } | { side: ArenaSide; error: string }> {
  const raw = Array.isArray(rawTeams) ? rawTeams : []
  const teams: StoredMon[][] = []
  const sides: ArenaSide[] = battleKind(rules) === 'multi' ? [0, 1, 2, 3] : [0, 1]
  for (const side of sides) {
    const entries = cleanWire(raw[side])
    const bad = await arenaProblems(entries, rules)
    if (bad.length > 0) return { side, error: `${bad[0].mon} : ${bad[0].why}` }
    teams.push(entries.map((e) => e.mon))
  }
  return { teams }
}

// Aperçu d'équipe (hôte) : équipes vérifiées, puis ce que chaque joueur voit (espèce, niveau du combat, Shiny, sexe).
export async function arenaPreview(req: { rules?: unknown; teams?: unknown }): Promise<ArenaPreviewResult> {
  const rules = cleanArenaRules(req.rules)
  const c = await checkedTeams(req.teams, rules)
  if ('error' in c) return { ok: false, side: c.side, error: c.error }
  const show = (m: StoredMon): ArenaPreviewMon => {
    const p = prepareArenaMon(m, rules)
    const num = gameDex.species.get(p.species).num
    return { name: p.nickname || monToken(num), dexNum: num, form: formOf(num, p), level: p.level, shiny: p.shiny, ...(p.gender === 'M' || p.gender === 'F' ? { gender: p.gender } : {}) }
  }
  return { ok: true, teams: c.teams.map((t) => t.map(show)) }
}

export async function arenaBattleStart(sender: WebContents, req: { id?: unknown; names?: unknown; rules?: unknown; teams?: unknown; orders?: unknown }): Promise<ArenaStartResult> {
  const id = typeof req.id === 'string' && ID_RE.test(req.id) ? req.id : ''
  if (!id) return { ok: false, side: null, error: 'id' }
  sessions.get(id)?.stop()
  sessions.delete(id)
  if (sessions.size >= MAX_SESSIONS) return { ok: false, side: null, error: 'max' }
  const rules = cleanArenaRules(req.rules)
  const kind = battleKind(rules)
  const names = (Array.isArray(req.names) ? req.names : []).map((n) => String(n ?? '').slice(0, 16))
  const c = await checkedTeams(req.teams, rules)
  if ('error' in c) return { ok: false, side: c.side, error: c.error }
  const orders = Array.isArray(req.orders) ? req.orders : []
  const teams = c.teams.map((t, side) => arenaBattleTeam(t, rules, orders[side]))
  const s: PvpSession = new PvpSession(
    teams.map((_, i) => names[i] || `J${i + 1}`),
    (side, view) => {
      if (sessions.get(id) === s && !sender.isDestroyed()) sender.send(IPC.arenaUpdate, { id, kind: 'view', side: side as ArenaSide, view } satisfies ArenaUpdate)
    },
    (winner, reason) => {
      if (sessions.get(id) === s && !sender.isDestroyed()) sender.send(IPC.arenaUpdate, { id, kind: 'end', winner, reason } satisfies ArenaUpdate)
    },
    arenaFormat(rules, kind),
    kind
  )
  sessions.set(id, s)
  s.noMega = true // Arène : jamais de Méga, de capacité Z ni de Primo
  for (const m of teams.flat()) if (gimmickItem(m.heldItem)) m.heldItem = undefined
  await s.start(teams)
  return { ok: true }
}

const sideOf = (v: unknown): ArenaSide | null => (isArenaSide(v) ? v : null)

export function registerArenaBattleIpc(): void {
  ipcMain.handle(IPC.arenaWire, (_e, pick: unknown) => wire(pick))
  ipcMain.handle(IPC.arenaPreview, (_e, req: unknown) => arenaPreview(req && typeof req === 'object' ? (req as Record<string, unknown>) : {}))
  ipcMain.handle(IPC.arenaNames, async (_e, list: unknown) => {
    const names = await loadGameNames()
    return (Array.isArray(list) ? list.slice(0, 12) : []).map((s) => untoken(String(s ?? ''), names))
  })
  ipcMain.handle(IPC.arenaStart, (e, req: unknown) => arenaBattleStart(e.sender, req && typeof req === 'object' ? (req as Record<string, unknown>) : {}))
  ipcMain.handle(IPC.arenaAct, (_e, id: unknown, side: unknown, a: BattleAction) => {
    const session = sessions.get(String(id))
    const v = sideOf(side)
    if (v === null || !a || typeof a !== 'object') return
    if ((a.type === 'move' || a.type === 'switch') && !(Number.isInteger(a.index) && a.index >= 0 && a.index < 6)) return
    if (a.type === 'target' && !(Number.isInteger(a.index) && a.index >= -1 && a.index < 4)) return
    if (a.type === 'move' || a.type === 'switch' || a.type === 'run' || a.type === 'target') session?.act(v, a)
  })
  ipcMain.handle(IPC.arenaForfeit, (_e, id: unknown, side: unknown, reason: unknown) => {
    const v = sideOf(side)
    if (v !== null) sessions.get(String(id))?.forfeit(v, reason === 'disconnect' ? 'disconnect' : 'forfeit')
  })
  // id absent : tous les combats (arène fermée)
  ipcMain.handle(IPC.arenaStop, (_e, id: unknown) => {
    for (const [k, s] of sessions)
      if (id === undefined || id === null || k === id) {
        s.stop()
        sessions.delete(k)
      }
  })
  ipcMain.handle(IPC.arenaForceDs, (_e, on: unknown, gens: unknown) => forceDsSprites(on === true, gens))
}
