// Scripts d'Unys, Métro de Combat : « u_sub » [commande, phrases, noms, neuf quais (groupe, carte, x, y), image du
// warp, sens, ...paramètres]. La série est dans les variables ; la partie répond aux tables et joue les combats.
import { tr } from './lang/tr'
import type { SinnohOp } from './sinnohRun/types'
import { UNYS_TRAINER } from './unysFlags'
import { PWT_ASK, PWT_ENGINE, UNYS_PWT } from './unysPwt'
import { UNYS_CUP } from './unysRunCup'
import { commitUnys } from './unysState'
import { clearBit, INTRO_BIT, isMulti, isSuper, MAX_COUNT, members, MODE, MODES, ROUNDS, SUB, SUB_ASK, subKeep, UNYS_SUB } from './unysSubway'

const PARTY = 6
const TRIES = 30
const MAX_POINTS = 9999
const HERO_LOOKS = [231, 240] // à pied : héros, héroïne (unysSheets)
const NO_SPOT = 4 // nombres par quai

export const unysSubwayOp: SinnohOp = async (op, args, c) => {
  if (op !== 'u_sub') return null
  const { vars, host } = c
  const [cmd, lines, , ...rest] = args
  const spots = rest.slice(0, MODES * NO_SPOT)
  const [frame, zoneMode, ...a] = rest.slice(MODES * NO_SPOT)
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const get = (k: number): number => vars[k] ?? 0
  const ask = async (...v: number[]): Promise<number> => (await host.story?.(UNYS_SUB, v)) ?? 0
  const keep = async (): Promise<void> => {
    await host.story?.(UNYS_PWT, [PWT_ASK.keep, ...subKeep(vars)])
  }
  const mode = get(SUB.mode)
  const stageOf = (m: number): number => Math.max(0, get(SUB.stage + m) - 1)
  const roll = (): number => Math.floor(Math.random() * 60000)
  /** Le quai de la façon en cours : où la partie reprendrait. */
  const home = (): void => spots.slice(get(SUB.mode) * NO_SPOT, (get(SUB.mode) + 1) * NO_SPOT).forEach((n, i) => (vars[SUB.home + i] = n))

  if (cmd === 1001) { // [reprise, façon]
    const resume = value(a[0])
    const m = resume ? mode : value(a[1])
    vars[SUB.mode] = m
    vars[SUB.fixed] = 0
    vars[SUB.winMax] = 0
    if (resume) vars[SUB.wins] = get(SUB.stage + m) ? stageOf(m) * ROUNDS + get(SUB.round) : 0
    else {
      for (const k of [SUB.saved, SUB.round, SUB.partner, SUB.won]) vars[k] = 0
      for (let i = 0; i < 4; i++) vars[SUB.slots + i] = 0
      for (let i = 0; i < ROUNDS * 2; i++) vars[SUB.trainers + i] = 0
      vars[SUB.seed] = 1 + roll()
      vars[SUB.wins] = get(SUB.stage + m) ? get(SUB.streak + m) : 0
    }
    return true
  }
  if (cmd === 432) { // [règlement, variable] : 0 l'équipe convient, 2 non
    const ok = await ask(SUB_ASK.check, value(a[0]))
    if (!ok) await c.show(tr('Il te manque des {#Mon} autorisés, tous différents et sans le même objet.', "You don't have enough allowed, different {#Mon} without the same item."))
    if (a[1] >= 0x4000) vars[a[1]] = ok ? 0 : 2
    return true
  }
  if (cmd !== 1003) return true // travail en mémoire ouvert ou fermé : rien chez nous

  const [tool, x, y, out] = [a[0], value(a[1]), value(a[2]), a[3]]
  const set = (v: number): true => {
    if (out >= 0x4000) vars[out] = v
    return true
  }
  const trainerAt = (side: number): number => get(SUB.trainers + (isMulti(mode) ? get(SUB.round) * 2 + side : get(SUB.round)))
  const say = async (line: number): Promise<void> => c.show(c.textAt(lines + line))
  const score = (cleared: boolean): void => {
    vars[SUB.car] = 0
    const wins = get(SUB.wins)
    vars[SUB.streak + mode] = wins
    vars[SUB.best + mode] = Math.max(get(SUB.best + mode), wins)
    vars[SUB.stage + mode] = cleared ? get(SUB.stage + mode) + 1 : 0
    vars[SUB.round] = 0
    vars[SUB.seed] = 1 + roll()
  }

  switch (tool) {
    case 0: return set(zoneMode)
    case 1: { // redémarrage du jeu : la partie est enregistrée, on se retrouve sur le quai
      vars[SUB.car] = 0
      await commitUnys(c)
      await keep()
      const at = (get(SUB.back) || zoneMode + 1) - 1
      const [group, map, px, py] = spots.slice(at * NO_SPOT, (at + 1) * NO_SPOT)
      await host.warp?.({ kind: 'warpstay', group, map, warpId: frame, x: px, y: py })
      return 'end'
    }
    case 2: for (const k of [SUB.saved, SUB.round, SUB.partner, SUB.car]) vars[k] = 0; return true
    case 3: return set(get(SUB.saved))
    case 4: vars[SUB.back] = 0; return true
    case 6: return set(Math.min(MAX_COUNT, get(SUB.streak + x)))
    case 7: vars[SUB.car] = 0; vars[SUB.round] = 0; vars[SUB.stage + mode] = 0; return set(mode)
    case 8: case 11: return set(get(SUB.round) + 1)
    case 12: return set(HERO_LOOKS[await ask(SUB_ASK.girl)])
    case 31: return set(HERO_LOOKS[1 - (await ask(SUB_ASK.girl))])
    case 14: { const bit = clearBit(x); return set(bit === null ? 1 : (get(SUB.flags) >> bit) & 1) }
    case 15: { const bit = clearBit(x); if (bit !== null) vars[SUB.flags] = get(SUB.flags) | (1 << bit); return true }
    case 16: return set((get(SUB.flags) >> INTRO_BIT) & 1)
    case 17: vars[SUB.flags] = get(SUB.flags) | (1 << INTRO_BIT); return true
    case 21: return set(mode)
    case 22: return set(isMulti(x) ? 1 : 0)
    case 25: return set(1)
    case 27: return set(1) // pas de train en ligne : rang de départ
    case 30: return set(stageOf(x))
    case 38: return set(get(SUB.stage + x) ? 1 : 0)
    case 44: return set((await host.yesNo()) ? 0 : 1) // comme la fenêtre oui / non du jeu : 0 = oui
    case 45: vars[SUB.back] = zoneMode + 1; return true
    case 111: { // records
      const labels = [tr('Simple', 'Single'), tr('Duo', 'Double'), 'Multi', '', '', tr('Super Simple', 'Super Single'), tr('Super Duo', 'Super Double'), 'Super Multi']
      for (const [i, label] of labels.entries())
        if (label) await c.show(tr(`${label} : série ${get(SUB.streak + i)}, record ${get(SUB.best + i)}.`, `${label}: streak ${get(SUB.streak + i)}, best ${get(SUB.best + i)}.`))
      await c.show(tr(`PCo : ${get(UNYS_CUP.points)}.`, `BP: ${get(UNYS_CUP.points)}.`))
      return true
    }
    case 300: { // choix des monstres
      c.decision()
      const picks: number[] = []
      for (let i = 0; i < TRIES && picks.length < members(mode); i++) {
        const at = (await host.ds?.('pickMon')) ?? PARTY
        if (at >= PARTY) break
        if (!picks.includes(at) && (await ask(SUB_ASK.allowed, mode, ...picks, at))) picks.push(at)
      }
      const full = picks.length === members(mode)
      for (let i = 0; i < 4; i++) vars[SUB.slots + i] = full && i < picks.length ? picks[i] + 1 : 0
      return true
    }
    case 301: return set(get(SUB.slots) ? 1 : 0)
    case 26: case 39: case 40: case 41: case 42: return set(await ask(SUB_ASK.passenger, x, tool)) // passagers
    case 303: if (get(SUB.round) >= ROUNDS) vars[SUB.winMax] = 1; return set(get(SUB.winMax))
    case 304: score(false); await keep(); return true // la rame d'après pose ses passagers d'après la série
    case 305: score(true); await keep(); return true
    case 306: case 321:
      if (tool === 321) vars[SUB.round] = 0
      vars[SUB.saved] = 1
      await keep()
      return true
    case 308: return set(await ask(SUB_ASK.look, trainerAt(x)))
    case 309: {
      const enemy = trainerAt(0)
      const cls = await ask(SUB_ASK.cls, enemy)
      c.decision()
      vars[SUB.fighting] = 1
      vars[SUB.won] = 0
      await commitUnys(c)
      await keep()
      const won = host.trainerBattle ? await host.trainerBattle(UNYS_TRAINER + PWT_ENGINE + cls, undefined, true) : true
      vars[SUB.fighting] = 0
      vars[SUB.won] = won ? 1 : 0
      await keep()
      await say(enemy * 3 + (won ? 2 : 1)) // sa réplique de fin (chez nous après le combat)
      return true
    }
    case 310: return set(mode)
    case 311: vars[SUB.fixed] = x; return true
    case 312: return set(get(SUB.fixed))
    case 313: {
      const gain = await ask(SUB_ASK.points, mode, stageOf(mode), get(SUB.fixed))
      vars[UNYS_CUP.points] = Math.min(MAX_POINTS, get(UNYS_CUP.points) + gain)
      return set(gain)
    }
    case 314: vars[SUB.partner] = x; return true
    case 315: return set(get(SUB.partner))
    case 316: { // les dresseurs de la série : sept, ou quatorze en Multi
      const stage = Math.floor(get(SUB.wins) / ROUNDS)
      const sides = isMulti(mode) ? 2 : 1
      const drawn: number[] = []
      for (let i = 0; i < ROUNDS * sides; i++) drawn.push(await ask(SUB_ASK.draw, mode, stage, Math.floor(i / sides), i % sides, get(SUB.seed), ...drawn))
      drawn.forEach((t, i) => (vars[SUB.trainers + i] = t))
      return true
    }
    case 317: return set(get(SUB.slots + x) - 1)
    case 320: case 352: await say(trainerAt(x) * 3); return true
    case 322: { // le quai de la façon : où le jeu reprendrait
      vars[SUB.back] = mode + 1
      home()
      return true
    }
    case 325: vars[SUB.mode] = mode === MODE.superMulti ? MODE.superFriendMulti : MODE.friendMulti; return true
    case 326: return set(isSuper(mode) ? 1 : 0)
    case 332: return set(get(SUB.won))
    case 333: vars[SUB.winMax] = 0; vars[SUB.fixed] = 0; return true
    case 334: home(); vars[SUB.car] = 1; await keep(); return true // dans une rame
    case 335: vars[SUB.partnerSeed] = 1 + roll(); return true
    case 339: return set(await ask(SUB_ASK.can, mode))
    case 341: return set(await ask(SUB_ASK.regulation, mode))
    case 342: return set(members(mode))
    case 349: vars[SUB.round] = 0; vars[SUB.stage + mode] = 0; return true
    case 351: return set(trainerAt(x))
    case 355: return set(1) // pas de vidéos de combat
    case 357: vars[SUB.round] = get(SUB.round) + 1; vars[SUB.wins] = Math.min(MAX_COUNT, get(SUB.wins) + 1); return set(get(SUB.wins))
    case 358: return set(Math.min(MAX_COUNT, get(SUB.wins)))
    case 359:
      if (!get(SUB.stage + mode)) {
        vars[SUB.stage + mode] = 1
        vars[SUB.round] = 0
        vars[SUB.wins] = 0
      }
      return true
    case 403: case 404: return set(2) // jouer avec un ami : pas ici, comme une annulation
    case 5: case 13: case 18: case 19: case 20: case 23: case 24: case 34: case 35: case 36: case 319: case 324: case 329: case 347: case 350: case 354:
      return true // décor et son ; 329 : les passagers sont posés avec la carte (main/unysPassengerRooms)
  }
  return set(0) // Wi-Fi, communication, vidéos : rien chez nous
}
