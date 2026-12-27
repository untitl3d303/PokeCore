// Scripts d'Unys, tournoi mondial : l'instruction « u_pwt » [commande, module, noms, phrases, noms des tournois,
// espèces, ...paramètres]. Le tournoi de l'histoire reste joué par unysRunCup ; les autres passent par la partie.
import type { SinnohOp } from './sinnohRun/types'
import { UNYS_RESERVED, UNYS_TRAINER, unysVar } from './unysFlags'
import { PLAYER, PWT, PWT_ASK, PWT_COUNTS, cupVars, PWT_DRIFTVEIL_FIRST, PWT_ENGINE, PWT_MATCH_SCRIPT, pwtCleared, pwtListed, pwtOpponentSeat, RECORDS, RENTAL, UNYS_PWT } from './unysPwt'
import { UNYS_CUP, unysCupOp } from './unysRunCup'
import { commitUnys } from './unysState'

const PARTY = 6
const TRIES = 30
const PLAYER_PORTRAIT = 20
const MAX_POINTS = 9999
const STORY_RULES = 37 // règlement du tournoi de l'histoire (vérifié : trois monstres, niveau 25)
const STORY_CANT = 60 // « Vous ne remplissez pas les conditions de participation »
const STORY_PRIZE = 1 // vérifié : table des tournois de la ROM
const DRIFT = 18 // compteur de victoires du tournoi de Port Yoneuve

export const unysPwtOp: SinnohOp = async (op, args, c) => {
  if (op !== 'u_pwt') return null
  const { vars, host, flags } = c
  const [cmd, , names, lines, party, species, ...a] = args
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const get = (k: number): number => vars[k] ?? 0
  const send = async (...v: number[]): Promise<number> => (await host.story?.(UNYS_PWT, v)) ?? 0
  const keep = (): Promise<number> => send(PWT_ASK.keep, ...cupVars(vars))
  const ask = async (...v: number[]): Promise<number> => {
    if (v[0] === PWT_ASK.species || v[0] === PWT_ASK.left) await keep() // réponses tirées de la partie
    return send(...v)
  }
  const tournament = get(UNYS_CUP.tournament)
  const story = tournament === PWT_DRIFTVEIL_FIRST
  const style = get(UNYS_CUP.style)
  const type = get(UNYS_CUP.type)
  const setup = [tournament, style, type]
  const round = get(UNYS_CUP.round) - 2
  const seats = (): number[] => Array.from({ length: 8 }, (_, i) => get(PWT.seats + i))
  const opponent = (): number => seats()[pwtOpponentSeat(seats(), get(PWT.results), Math.min(2, Math.max(0, round)))] ?? 0
  const counts = (): number[] => Array.from({ length: RECORDS }, (_, i) => get(PWT.records + i) + (i === DRIFT ? get(UNYS_CUP.wins) : 0))
  const count = PWT_COUNTS[style] ?? PWT_COUNTS[0]
  const old = (name: string, ...v: number[]): Promise<boolean | null | 'end'> => unysCupOp(name, v, c) as Promise<boolean | null | 'end'>
  const clearSwaps = (): void => { for (let k = 0; k < 4; k++) vars[PWT.swaps + k] = 0 }

  /** Classe et nom de l'adversaire du tour, pour le grand écran. a : [_, _, ...trois noms, ...trois classes] (histoire). */
  const foe = async (none: boolean, a: number[]): Promise<{ cls: number; name: string }> => {
    if (story) {
      const k = Math.min(2, Math.max(0, round))
      return { cls: a[5 + k] ?? 0, name: c.textAt(a[2 + k] ?? a[2]) }
    }
    const at = opponent()
    return { cls: none ? 0 : await ask(PWT_ASK.cls, at), name: c.textAt(names + at) }
  }
  const speak = async (line: number, rival: number): Promise<void> => {
    c.state.buffers[1] = c.textAt(rival)
    await c.show(c.textAt(lines + (await ask(PWT_ASK.line, tournament, opponent())) + line))
  }

  const fight = async (dest: number): Promise<boolean | 'end'> => {
    if (round < 0 || round > 2) return 'end'
    if (get(PWT.won) > round) { // gagné avant que la partie soit quittée
      vars[dest] = 1
      return true
    }
    if (get(PWT.lost) === round + 1) { // perdu avant que la partie soit quittée
      vars[dest] = 0
      return true
    }
    vars[UNYS_RESERVED] = PWT_MATCH_SCRIPT
    if (story) {
      const got = await old('u_cupFight', dest, ...a.slice(1))
      if (got === 'end') return 'end'
    } else {
      const enemy = opponent()
      const cls = await ask(PWT_ASK.cls, enemy)
      c.decision()
      vars[UNYS_CUP.fighting] = round + 1
      await commitUnys(c)
      await keep()
      const won = host.trainerBattle ? await host.trainerBattle(UNYS_TRAINER + PWT_ENGINE + cls, undefined, true) : true
      vars[UNYS_CUP.fighting] = 0
      vars[dest] = won ? 1 : 0
      if (won && enemy < 64) vars[PWT.beaten + (enemy >> 4)] = get(PWT.beaten + (enemy >> 4)) | (1 << (enemy & 15))
      if (won) vars[PWT.left + round] = await ask(PWT_ASK.left)
    }
    if (vars[dest]) vars[PWT.won] = round + 1
    else vars[PWT.lost] = round + 1
    await keep()
    return true
  }

  const pick = async (dest: number): Promise<void> => {
    c.decision()
    const rental = RENTAL.includes(tournament)
    const picks: number[] = []
    if (rental) {
      const labels: string[] = []
      for (let i = 0; i < PARTY; i++) labels.push(c.textAt(species + (await ask(PWT_ASK.species, 4, i))))
      // lots prêtés : ils remplacent l'équipe, on les choisit dans un menu
      while (picks.length < count && host.choose) {
        const left = labels.map((_, i) => i).filter((i) => !picks.includes(i))
        const i = await host.choose(left.map((k) => labels[k]), true)
        if (i < 0) break
        picks.push(left[i])
      }
    } else {
      for (let i = 0; i < TRIES && picks.length < count; i++) {
        const at = (await host.ds?.('pickMon')) ?? PARTY
        if (at >= PARTY) break
        if (!picks.includes(at) && (await ask(PWT_ASK.allowed, ...setup, ...picks, at))) picks.push(at)
      }
    }
    const full = picks.length === count
    for (let i = 0; i < PARTY; i++) vars[PWT.picks + i] = full && i < picks.length ? picks[i] + 1 : 0
    vars[dest] = full ? 1 : 0
  }

  switch (cmd) {
    case 1000: {
      await old('u_cupNew')
      for (const k of [PWT.won, PWT.lost, PWT.paid, PWT.rental, PWT.left, PWT.left + 1, PWT.left + 2]) vars[k] = 0
      clearSwaps()
      vars[PWT.seed] = 1 + Math.floor(Math.random() * 60000)
      return true
    }
    case 1001: await old('u_cupEnd'); return true
    case 1005: { // [] : le tableau des huit (celui de l'histoire est fixe)
      if (story || !tournament) return true
      const beaten = [0, 1, 2, 3].map((i) => get(PWT.beaten + i))
      for (let i = 0; i <= 8; i++) vars[i < 8 ? PWT.seats + i : PWT.results] = await ask(PWT_ASK.seat, i, tournament, type, get(PWT.seed), ...beaten)
      if (!seats().includes(PLAYER)) return 'end'
      return true
    }
    case 1006: { // [tournoi, variable]
      const [t, dest] = [value(a[0]), a[1]]
      const category = get(UNYS_CUP.category)
      vars[dest] = t === PWT_DRIFTVEIL_FIRST
        ? (category & 1 && !counts()[DRIFT] ? 1 : 0)
        : await ask(PWT_ASK.open, t, category, pwtCleared(flags) ? 1 : 0, ...counts())
      return true
    }
    case 1007: vars[a[1]] = await ask(PWT_ASK.would, tournament, value(a[0]), pwtCleared(flags) ? 1 : 0, type, ...counts()); return true
    case 1017: {
      if (story) vars[UNYS_CUP.wins] = get(UNYS_CUP.wins) + 1
      else {
        const at = PWT.records + (await ask(PWT_ASK.record, tournament, type))
        vars[at] = get(at) + 1
      }
      return true
    }
    case 1050: { // [variable, titre, total, puis compteur et nom de chaque ligne] : palmarès, en phrases
      const wins = counts().map((n) => Math.min(MAX_POINTS, n))
      const rows: string[] = []
      for (let i = 3; i + 1 < a.length; i += 2) {
        const [record, name] = [a[i], a[i + 1]]
        if (pwtListed(record, wins, pwtCleared(flags))) rows.push(`${c.textAt(name)} : ${wins[record]}`)
      }
      await c.show(`${c.textAt(a[1])}\n${c.textAt(a[2])} ${Math.min(MAX_POINTS, wins.reduce((s, n) => s + n, 0))}`)
      for (let i = 0; i < rows.length; i += 2) await c.show(rows.slice(i, i + 2).join('\n'))
      vars[a[0]] = 0
      return true
    }
    case 1018: vars[a[2]] = await ask(PWT_ASK.wins, value(a[0]), value(a[1]), ...counts()); return true
    case 1019: { // [variable] : monstres debout au dernier tour joué, 255 si tous
      const n = get(PWT.left + Math.min(2, Math.max(0, round)))
      vars[a[0]] = n === count ? 0xff : n
      return true
    }
    case 1020: {
      const bp = get(PWT.paid) ? 0 : story ? STORY_PRIZE : await ask(PWT_ASK.points, tournament, style, get(PWT.left), get(PWT.left + 1), get(PWT.left + 2))
      vars[PWT.paid] = 1
      vars[UNYS_CUP.points] = Math.min(MAX_POINTS, get(UNYS_CUP.points) + bp)
      vars[a[0]] = bp
      return true
    }
    case 1024: vars[a[0]] = count; return true
    case 1031: // nouvel échange du Mix
      clearSwaps()
      vars[PWT.swaps] = 1 + Math.floor(Math.random() * count)
      return true
    case 1032: { // [quelle place] : au hasard, différente de la première du même camp
      const k = value(a[0])
      const other = k === 1 || k === 3 ? get(PWT.swaps + k - 1) - 1 : -1
      const free = Array.from({ length: count }, (_, i) => i).filter((i) => i !== other)
      vars[PWT.swaps + k] = 1 + free[Math.floor(Math.random() * free.length)]
      return true
    }
    case 1033: vars[PWT.swaps + value(a[0])] = 1 + value(a[1]); return true
    case 1034: c.state.buffers[a[0]] = c.textAt(species + (await ask(PWT_ASK.species, value(a[1]), Math.max(0, get(PWT.swaps + value(a[1])) - 1)))); return true
    case 1035: { // les monstres de l'adversaire dans le menu ouvert par le script
      const taken = [get(PWT.swaps + 2) - 1, get(PWT.swaps + 3) - 1]
      for (let i = 0; i < count; i++) {
        c.state.menu?.values.push(taken.includes(i) ? count : i)
        c.state.menu?.labels.push(c.textAt(species + (await ask(PWT_ASK.species, 2, i))))
      }
      return true
    }
    case 1038: vars[PWT.rental] = value(a[0]); return true
    case 1040: // [variable, ...apparences de l'histoire]
      if (story) await old('u_cupFoe', ...a)
      else vars[a[0]] = await ask(PWT_ASK.look, opponent())
      return true
    case 1041: case 1043: { // [phrase, rival, ...phrases de l'histoire]
      const [line, rival, ...told] = a
      if (story) await old('u_cupSay', rival, ...told)
      else await speak(value(line), rival)
      return true
    }
    case 1042: return fight(a[0])
    case 1044: { // [emplacement, tournoi, texte de l'histoire]
      const t = value(a[1])
      c.state.buffers[a[0]] = c.textAt(t === PWT_DRIFTVEIL_FIRST ? a[2] : party + (await ask(PWT_ASK.name, t)))
      return true
    }
    case 1045: // [emplacement, rival, ...noms de l'histoire]
      if (story) await old('u_cupName', ...a)
      else c.state.buffers[a[0]] = c.textAt(names + opponent())
      return true
    case 1046: // [variable] : 0 on peut choisir, 3 aucune équipe valable
      if (story) await old('u_cupEnter', a[0])
      else vars[a[0]] = await ask(PWT_ASK.check, ...setup)
      return true
    case 1048:
      if (story) await old('u_cupPick', a[0])
      else await pick(a[0])
      return true
    case 1052: case 1060: { // [mode, rival, ...noms puis classes de l'histoire]
      const mode = value(a[0])
      const { cls, name } = await foe(mode >= 3, a)
      if (await host.ds?.('unysstadium', cmd, mode, 0, cls, name)) return true
      await host.ds?.('unysstade', mode, cls, name) // sans 3D : l'écran à plat
      return true
    }
    case 1053: { // [place, rival, ...noms puis classes de l'histoire, côté] : entrée d'un combattant
      const at = value(a[0])
      const side = value(a[8] ?? 0)
      if (await host.ds?.('unysstadium', cmd, at, side, 0, '')) return true
      const { cls, name } = await foe(false, a)
      await host.ds?.('unysstade', at === PLAYER_PORTRAIT ? 1 : 2, cls, name)
      return true
    }
    case 1047: { // [tours joués] : le tableau des huit
      const played = value(a[0])
      await host.ds?.('unysboard', played, story ? 1 : 0, get(PWT.won), get(PWT.results), ...(story ? [] : seats()))
      return true
    }
    case 1054: case 1055: case 1056: // entrée en scène, lumières, foule
      await host.ds?.('unysstadium', cmd, value(a[0] ?? 0), value(a[1] ?? 0), 0, '')
      return true
    case 1057: vars[a[0]] = story ? STORY_RULES : await ask(PWT_ASK.regulation, tournament, style); return true
    case 1058: vars[a[0]] = story ? STORY_CANT : await ask(PWT_ASK.message, tournament, style); return true
  }
  return null
}
