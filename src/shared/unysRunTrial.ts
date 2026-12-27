// Scripts d'Unys, Trial House (commandes 486 à 501) et liste des espèces refusées par un règlement (431, 432).
import { tr } from './lang/tr'
import type { SinnohOp } from './sinnohRun/types'
import { UNYS_TRAINER } from './unysFlags'
import { PWT_ENGINE } from './unysPwt'
import { unysStageOp } from './unysRunStage'
import { commitUnys } from './unysState'
import { TRIAL, TRIAL_ASK, TRIAL_BATTLES, TRIAL_STATS, trialScore, UNYS_TRIAL } from './unysTrial'

const PARTY = 6
const TRIES = 30
const SINGLE_RULE = 20 // règlements a/1/0/6 : 20 solo, 21 duo
const LINES = 3 // phrases d'un dresseur
// parmi les textes 40 à 49 du script : « Résultat du test », « POINTS », puis les sept niveaux
const [TITLE, POINTS, RANKS] = [0, 1, 3]

export const unysTrialOp: SinnohOp = async (op, a, c) => {
  if (op !== 'u_trial') return null
  const { vars, host } = c
  // [commande, phrases des dresseurs, textes du résultat, noms d'espèces, ...paramètres]
  const [cmd, lines, texts, species, ...args] = a
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const get = (k: number): number => vars[k] ?? 0
  const ask = async (...q: number[]): Promise<number> => (await host.story?.(UNYS_TRIAL, q)) ?? 0
  const set = (out: number, v: number): true => {
    if (out >= 0x4000) vars[out] = v
    return true
  }
  const keep = (): Promise<number> => ask(TRIAL_ASK.keep, ...Array.from({ length: TRIAL.stats + TRIAL_STATS - TRIAL.mode }, (_, i) => [TRIAL.mode + i, get(TRIAL.mode + i)]).flat())
  const mode = get(TRIAL.mode)
  const count = mode === 1 ? 4 : 3
  switch (cmd) {
    case 105: { // [numéro, modèle, x, y, sens, ...modèle et apparence]
      const [id, model, x, y, dir, ...looks] = args
      const at = looks.findIndex((n, i) => i % 2 === 0 && n === value(model))
      return unysStageOp('u_new', [id, looks[at < 0 ? 1 : at + 1], x, y, dir], c)
    }
    case 431: { // [règlement, variable] : espèces attrapées refusées, leurs noms dans les emplacements
      const rule = value(args[0])
      await keep()
      const n = await ask(TRIAL_ASK.banned, rule, -1)
      for (let i = 0; i < n; i++) c.state.buffers[i] = c.textAt(species + (await ask(TRIAL_ASK.banned, rule, i)))
      return set(args[1], n)
    }
    case 432: { // [règlement, variable] : 0 l'équipe convient, 3 non
      const ok = await ask(TRIAL_ASK.can, value(args[0]) - SINGLE_RULE)
      if (!ok) await c.show(tr("Ton équipe n'a pas assez de {#Mon} autorisés, tous différents et sans le même objet.", "Your team doesn't have enough allowed, different {#Mon} without the same item."))
      return set(args[1], ok ? 0 : 3)
    }
    case 486: // une nouvelle épreuve : tout est remis à zéro, les résultats gardés restent
      for (const k of [TRIAL.fighting, TRIAL.trainer]) vars[k] = 0
      for (let i = 0; i < 4; i++) vars[TRIAL.slots + i] = 0
      for (let i = 0; i < TRIAL_STATS; i++) vars[TRIAL.stats + i] = 0
      vars[TRIAL.seed] = 1 + Math.floor(Math.random() * 60000)
      return true
    case 488: vars[TRIAL.mode] = value(args[0]) === 1 ? 1 : 0; return true
    case 489: { // [règlement, boîte, variable] : choix des monstres
      c.decision()
      const picks: number[] = []
      for (let i = 0; i < TRIES && picks.length < count; i++) {
        const at = (await host.ds?.('pickMon')) ?? PARTY
        if (at >= PARTY) break
        if (!picks.includes(at) && (await ask(TRIAL_ASK.allowed, mode, ...picks, at))) picks.push(at)
      }
      const full = picks.length === count
      for (let i = 0; i < 4; i++) vars[TRIAL.slots + i] = full && i < picks.length ? picks[i] + 1 : 0
      return set(args[2], full ? 1 : 0)
    }
    case 490: { // [combat, variable apparence]
      vars[TRIAL.trainer] = await ask(TRIAL_ASK.draw, Math.min(TRIAL_BATTLES - 1, value(args[0])), get(TRIAL.seed))
      return set(args[1], await ask(TRIAL_ASK.look, get(TRIAL.trainer)))
    }
    case 491: await c.show(c.textAt(lines + get(TRIAL.trainer) * LINES + value(args[0]))); return true
    case 492: {
      const trainer = get(TRIAL.trainer)
      const cls = await ask(TRIAL_ASK.cls, trainer)
      c.decision()
      vars[TRIAL.fighting] = 1
      await commitUnys(c)
      await keep()
      const won = host.trainerBattle ? await host.trainerBattle(UNYS_TRAINER + PWT_ENGINE + cls, undefined, true) : true
      vars[TRIAL.fighting] = 0
      for (let i = 0; i < TRIAL_STATS; i++) vars[TRIAL.stats + i] = await ask(TRIAL_ASK.stat, i)
      await keep()
      await c.show(c.textAt(lines + trainer * LINES + (won ? 2 : 1)))
      return true
    }
    case 494: vars[TRIAL.rank] = value(args[0]); return true
    case 495: return set(args[0], get(TRIAL.rank))
    case 496: return set(args[0], 0) // rien à télécharger ici
    case 497: { // [variable niveau, variable note]
      const { points, rank } = trialScore(Array.from({ length: TRIAL_STATS }, (_, i) => get(TRIAL.stats + i)))
      Object.assign(vars, { [TRIAL.points]: points, [TRIAL.rank]: rank, [TRIAL.valid]: 1, [TRIAL.double]: mode })
      for (let i = 0; i < 4; i++) vars[TRIAL.species + i] = i < count && get(TRIAL.slots + i) ? await ask(TRIAL_ASK.species, get(TRIAL.slots + i) - 1) : 0
      set(args[0], rank)
      return set(args[1], points)
    }
    case 498: return set(args[0], 0) // aucune épreuve téléchargée
    case 499: await commitUnys(c); await keep(); return true
    case 500: { // résultat : l'écran de la ROM (main/nds/gen5/gen5AwardScreen) ; sans lui, ses mots en message
      if (!get(TRIAL.valid)) return true
      const seen = await host.ds?.('unysaward', get(TRIAL.double), get(TRIAL.points), get(TRIAL.rank), ...Array.from({ length: 4 }, (_, i) => get(TRIAL.species + i)))
      if (seen) return true
      const team = Array.from({ length: 4 }, (_, i) => get(TRIAL.species + i)).filter((n) => n).map((n) => c.textAt(species + n))
      await c.show(`${c.textAt(texts + TITLE)} : ${c.textAt(texts + RANKS + get(TRIAL.rank))}\n${get(TRIAL.points)} ${c.textAt(texts + POINTS)}`)
      await c.show(team.join(', '))
      return true
    }
    case 501: return set(args[0], get(TRIAL.valid) ? 1 : 0)
  }
  return true // 487, 493 : rien à garder
}
