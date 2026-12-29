// Tour de Combat à deux joueurs, processus principal : vérification des équipes, tirage des adversaires et « réplique » du combat.
// Chaque joueur fait tourner le même simulateur (même graine, mêmes choix) : rien d'autre que les choix ne passe par le réseau.
// Comme partout dans la Tour, des COPIES des monstres : l'équipe du joueur ne change jamais.
import { adaptAbility } from './rulesAdapt'
import type { BattleAction, BattleView } from '@shared/battle'
import type { BattleTexts } from '@shared/battleTexts'
import { MODE_LINK, type LinkCheck, type LinkRequest, type LinkUpdate } from '@shared/towerLink'
import { LINK_MONS, cleanAction, type LinkReady } from '@shared/coop/towerLinkNet'
import { cleanTeam } from '@shared/coop/duel'
import type { AiData } from '@shared/battleAiData'
import { LVL_50, streakOf, towerOf, type FrontierData } from '@shared/frontier'
import { multiFoes, multiOpponents } from '@shared/towerMulti'
import type { TentData, TentState } from '@shared/battleTent'
import type { StoredMon } from '@shared/mon'
import { BANNED_NATIONAL } from '@shared/palace'
import { GEN, gameDex, holdGameRules, ULTRA_GEN } from './gameData'
import { linkFingerprint } from './towerLinkMark'
import { PvpSession } from './duelBattle'
import { scaled } from './frontierTower'
import { trainerMons } from './frontierMulti'
import { autoChoice, type AutoChoice } from './towerLinkAi'

export interface LinkDeps {
  state: () => Promise<TentState>
  store: (s: TentState) => Promise<void>
  data: () => Promise<{ d: TentData; f: FrontierData } | null>
  gender: () => Promise<0 | 1>
  localize: (view: BattleView) => Promise<BattleView>
  texts?: () => Promise<BattleTexts | null> // phrases de combat de MA ROM
  emit: (u: LinkUpdate) => void
  ai?: () => Promise<AiData | null> // scripts d'IA des dresseurs de la ROM (adversaires)
  rng?: () => number
}

const lvlOf = (s: TentState): 0 | 1 => (s.lvlMode === 1 ? 1 : 0)

// Équipe d'un ami (coopération : attaques rares ou du mode Random admises) : 2 monstres d'espèces, attaques, talents et objets qui existent,
// valeurs dans les bornes du jeu, admis à la Tour, ni espèce ni objet en double. Ramenée au niveau du défi.
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const
function withinBounds(m: StoredMon): boolean {
  if (STATS.some((k) => m.ivs[k] < 0 || m.ivs[k] > 31 || m.evs[k] < 0 || m.evs[k] > 255) || STATS.reduce((n, k) => n + m.evs[k], 0) > 510) return false
  if (m.moves.some((x) => !gameDex.moves.get(x).exists) || !gameDex.abilities.get(m.ability).exists || !gameDex.natures.get(m.nature).exists) return false
  const rom = m.heldItem ? /^item:(\d{1,3})$/.exec(m.heldItem) : null // objets de la ROM, sinon ceux du simulateur
  return !m.heldItem || (rom ? Number(rom[1]) >= 1 && Number(rom[1]) <= 376 : gameDex.items.get(m.heldItem).exists)
}

export async function checkLinkTeam(raw: unknown, lvl: number): Promise<StoredMon[] | null> {
  const t = cleanTeam(raw)
  if (t.length !== LINK_MONS || !Array.isArray(raw) || raw.length !== LINK_MONS) return null
  const species = t.map((m) => gameDex.species.get(m.species))
  if (species.some((s) => !s.exists || BANNED_NATIONAL.includes(s.num))) return null
  if (new Set(species.map((s) => s.num)).size !== t.length) return null
  const items = t.map((m) => m.heldItem).filter(Boolean)
  if (new Set(items).size !== items.length) return null
  if (t.some((m) => !withinBounds(m))) return null
  return t.map((m, i) => scaled(m, lvl, `tent-${i}`))
}

export function createTowerLink(deps: LinkDeps) {
  const rng = deps.rng ?? Math.random
  let session: PvpSession | null = null
  let me: 0 | 2 = 0
  let views: BattleView[] = []
  let queues: BattleAction[][] = []
  let since: number[] = []
  let auto = new Set<number>()
  let viewSeq = 0
  let ai: AiData | null = null
  let aims: (AutoChoice['aim'] | undefined)[] = []
  let relay = false

  const mine = async (s: TentState): Promise<LinkReady | null> =>
    s.own?.length === LINK_MONS ? { lvl: lvlOf(s), gender: await deps.gender(), team: s.own.map((m, i) => scaled(m, lvlOf(s), `tent-${i}`)) } : null

  const prompted = (p: number): boolean => {
    const v = views[p]
    return !!v && !v.result && !v.waiting && (v.moves.length > 0 || v.mustSwitch || !!v.targetPrompt)
  }

  // Choix en attente, puis ordinateur : un à la fois, après chaque vue.
  function pump(s: PvpSession): void {
    if (session !== s || s.done) return
    for (let p = 0; p < 4; p++) {
      if (!prompted(p)) continue
      const next = queues[p].shift()
      if (next) return apply(s, p, next)
      if (auto.has(p) && computer(s, p)) return
    }
  }
  // L'ordinateur joue un choix à la place `p` (noté dans le journal avant d'être joué).
  function computer(s: PvpSession, p: number): boolean {
    const c = autoChoice(s, p, views[p], ai, rng, aims[p])
    if (!c) return false
    aims[p] = c.aim
    deps.emit({ kind: 'log', entry: { p, a: c.action } })
    apply(s, p, c.action)
    return true
  }
  function apply(s: PvpSession, p: number, a: BattleAction): void {
    since[p] = 0
    s.act(p, a)
    setImmediate(() => pump(s))
  }

  async function start(req: Extract<LinkRequest, { op: 'start' }>): Promise<boolean> {
    await new Promise((r) => setImmediate(r)) // jamais détruire un simulateur depuis son propre appel
    session?.stop()
    session = null
    // règle du jeu (3e génération) sur les deux écrans : un talent pris sous Ultra-Soleil revient à sa place d'origine
    const teams = (Array.isArray(req.teams) ? req.teams : []).slice(0, 4).map((t) => cleanTeam(t).map((m) => ({ ...m, ability: adaptAbility(m.species, m.ability, GEN, ULTRA_GEN) })))
    if (teams.length !== 4 || teams.some((t) => t.length !== LINK_MONS || t.some((m) => !gameDex.species.get(m.species).exists))) return false
    me = req.me === 2 ? 2 : 0
    views = []
    queues = [[], [], [], []]
    since = [0, 0, 0, 0]
    auto = new Set(req.auto)
    aims = []
    relay = false
    holdGameRules(true) // Tour : règle du jeu, IA comprise
    ai = (await deps.ai?.()) ?? null
    const g = req.g
    let marks = 0
    // les deux adversaires portent leur nom (lu dans la ROM), les joueurs leur nom de salon
    const names = req.names.slice(0, 4).map((n) => String(n).slice(0, 16))
    const [state, data] = [await deps.state(), await deps.data()]
    for (const [p, k] of [[1, 0], [3, 1]]) names[p] = data?.f.trainers[state.trainerIds[state.battleNum * 2 + k]]?.name ?? names[p]
    const s: PvpSession = new PvpSession(
      names,
      (p, view) => {
        if (session !== s) return
        views[p] = view
        if (!prompted(p)) since[p] = 0
        else since[p] ||= Date.now()
        if (p === me) {
          const n = ++viewSeq
          void deps.localize(view).then((v) => n === viewSeq && session === s && deps.emit({ kind: 'view', view: v }))
        }
        if (relay && p === 2 - me) deps.emit({ kind: 'mate', view })
        setImmediate(() => pump(s))
      },
      (winner) => {
        if (session === s && s.sim) deps.emit({ kind: 'mark', g, i: marks++, h: linkFingerprint(s.sim), won: winner === 0 })
      },
      `gen3multicustomgame`,
      'multi'
    )
    s.seed = req.seed.slice(0, 4)
    // une empreinte à chaque demande du simulateur : le même point sur les deux écrans
    s.onSim = (battle) => {
      const ask = battle.makeRequest.bind(battle)
      battle.makeRequest = (type) => {
        if (session === s) deps.emit({ kind: 'mark', g, i: marks++, h: linkFingerprint(battle) })
        ask(type)
      }
    }
    s.texts[me] = (await deps.texts?.()) ?? null
    session = s
    await s.start(teams)
    return true
  }

  return async function handle(req: LinkRequest): Promise<unknown> {
    switch (req.op) {
      case 'ready':
        return mine(await deps.state())
      case 'plan': {
        const s = await deps.state()
        const own = await mine(s)
        const data = await deps.data()
        if (!own || !data) return { ok: false, code: 5, n: 0 } satisfies LinkCheck
        if (req.mate.lvl !== own.lvl) return { ok: false, code: 11, n: 0 } satisfies LinkCheck
        const theirs = await checkLinkTeam(req.mate.team, own.lvl)
        if (!theirs) return { ok: false, code: 5, n: 0 } satisfies LinkCheck
        const num = (m: StoredMon): number => gameDex.species.get(m.species).num
        const same = theirs.filter((m) => own.team.some((o) => num(o) === num(m))).length
        if (same > 0) return { ok: false, code: 11, n: same } satisfies LinkCheck
        const trainerIds = multiOpponents(data.f, -1, streakOf(towerOf(s), MODE_LINK, own.lvl), rng)
        return { ok: true, plan: { lvl: own.lvl, trainerIds, team: own.team, gender: own.gender } } satisfies LinkCheck
      }
      case 'link': {
        const s = await deps.state()
        const theirs = await checkLinkTeam(req.authority ? req.mate.team : req.plan.team, req.plan.lvl)
        if (!s.own || !theirs || req.plan.lvl !== lvlOf(s)) return false
        const t = towerOf(s)
        t.orphan = false
        t.link = { name: String(req.name).slice(0, 16), gender: req.authority ? req.mate.gender : req.plan.gender, team: theirs, authority: req.authority }
        s.trainerIds = [...req.plan.trainerIds]
        await deps.store(s)
        return true
      }
      case 'num':
        return (await deps.state()).battleNum
      case 'build': {
        const s = await deps.state()
        const data = await deps.data()
        const link = towerOf(s).link
        const own = await mine(s)
        const a = s.trainerIds[s.battleNum * 2]
        const b = s.trainerIds[s.battleNum * 2 + 1]
        if (!data || !link || !own || !data.f.trainers[a] || !data.f.trainers[b]) return null
        const lvl = lvlOf(s)
        const level = lvl === LVL_50 ? 50 : Math.max(60, ...own.team.map((m) => m.level), ...link.team.map((m) => m.level))
        const foes = multiFoes(data.f, a, b, lvl, rng)
        const foeA = trainerMons(data.f, a, foes.slice(0, 2), level, 'foe-a')
        const foeB = trainerMons(data.f, b, foes.slice(2), level, 'foe-b')
        const [first, second] = link.authority ? [own.team, link.team] : [link.team, own.team]
        return [first, foeA, second, foeB]
      }
      case 'start':
        return start(req)
      case 'act': {
        const a = cleanAction(req.action)
        const p = req.player
        if (!session || !a || !Number.isInteger(p) || p < 0 || p > 3) return false
        if (req.live && (queues[p].length > 0 || (a.type !== 'run' && !prompted(p)))) return false
        if (a.type === 'run') {
          session.act(p, a) // abandon : sans attendre son tour
          return true
        }
        queues[p].push(a)
        pump(session)
        return true
      }
      case 'auto':
        auto = new Set(req.players.filter((p) => p >= 0 && p <= 3))
        if (session) pump(session)
        return true
      case 'stale': {
        const s = session
        if (!s) return false
        for (const p of [0, 2]) {
          if (!prompted(p) || !since[p] || Date.now() - since[p] < req.limit) continue
          if (computer(s, p)) return true
        }
        return false
      }
      case 'orphan': {
        const s = await deps.state()
        towerOf(s).orphan = true
        await deps.store(s)
        return true
      }
      case 'relay':
        relay = true
        if (session && views[2 - me]) deps.emit({ kind: 'mate', view: views[2 - me] })
        return true
      case 'localize':
        return deps.localize(req.view)
      case 'awake':
        return true // réglage de la fenêtre : towerLinkIpc
      case 'stop':
        holdGameRules(false)
        session?.stop()
        session = null
        return true
    }
  }
}
