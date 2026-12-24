// Commandes d'histoire propres à un lieu : instructions « ds » jouées par runScript.
import { SINNOH_BADGE, SINNOH_TRAINER, sinnohFlag, sinnohVar } from '../sinnohFlags'
import { legendsOp } from './legends'
import { ownedWatchApps, watchAppFlag } from '../sinnohWatchApps'
import type { SinnohOp } from './types'
import { takeDsBpDue } from './sinnohFrontierOp'

// réponses gardées entre deux commandes (hors des variables du jeu)
const PICKED = 0x90001
const MOVE = 0x90002
const TRADE = 0x90003
export const STARTER_VAR = sinnohVar(0x4030) // numéro national du premier monstre choisi
export const SINNOH_STARTERS: readonly number[] = [387, 390, 393] // Plante, Feu, Eau
export const DS_SYS = { shoes: 0, dex: 1, poketch: 2, clear: 3 }
export const SINNOH_POKETCH = SINNOH_BADGE + 0x100
// drapeau du script de Féli-Cité : la montre a été donnée (les anciennes parties ont pu perdre le précédent)
export const SINNOH_POKETCH_GIVEN = sinnohFlag(0xf3)
export const hasSinnohWatch = (flags: readonly number[]): boolean => flags.includes(SINNOH_POKETCH) || flags.includes(SINNOH_POKETCH_GIVEN)
export const SINNOH_CLEAR = SINNOH_BADGE + 0x101 // Ligue vaincue

/** Départ du joueur (0), du rival (1, avantage sur le joueur) ou du partenaire (2, le troisième). */
export function starterFor(player: number, who: number): number {
  const i = Math.max(0, SINNOH_STARTERS.indexOf(player))
  return SINNOH_STARTERS[(i + who) % SINNOH_STARTERS.length]
}

export const storyOp: SinnohOp = async (op, a, c) => {
  const value = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  const host = async (name: string, ...args: unknown[]): Promise<number> => (await c.host.ds?.(name, ...args)) ?? 0
  const game = async (name: string, args: number[]): Promise<number> => (await c.host.story?.(name, args)) ?? 0
  // drapeaux qui dépendent de la ROM d'appui (dex, chaussures) : la fenêtre les connaît
  const sysFlag = async (code: number): Promise<number> =>
    code === DS_SYS.poketch ? SINNOH_POKETCH : code === DS_SYS.clear ? SINNOH_CLEAR : host('sysFlag', code)
  const setFlag = (flag: number): void => {
    c.flags.add(flag)
    c.host.flagChanged?.(flag, true)
  }
  switch (op) {
    // applications de la montre : installées par script, ou déjà acquises d'après l'histoire
    case 'dsappgive': setFlag(watchAppFlag(value(a[0]))); return true
    case 'dsapphas': c.vars[a[1]] = ownedWatchApps([...c.flags], c.vars).includes(value(a[0])) ? 1 : 0; return true
    case 'dscheck': c.vars[a[1]] = c.flags.has(await sysFlag(a[0])) ? 1 : 0; return true
    case 'dssys': setFlag(await sysFlag(a[0])); return true
    case 'dschoose':
      c.decision()
      c.vars[a[0]] = await host('starter')
      return true
    case 'dsstartername': c.state.buffers[a[0]] = (await c.host.name?.('species', starterFor(c.vars[STARTER_VAR] ?? 0, a[1]))) ?? '...'; return true
    case 'dsadd': c.vars[a[0]] = (c.vars[a[0]] ?? 0) + value(a[1]); return true
    case 'dsfloorsabove': c.vars[a[0]] = await host('floorsabove'); return true
    case 'dsgive': { // la DS rend 1 quand le monstre est arrivé (équipe ou PC)
      c.decision()
      const r = await game('givemon', [value(a[0]), value(a[1]), value(a[2])])
      c.vars[a[3]] = r === 2 ? 0 : 1
      return true
    }
    case 'dsegg': c.decision(); await game('giveegg', [value(a[0])]); return true
    case 'dspickmon': c.decision(); c.vars[PICKED] = await host('pickMon'); return true
    case 'dspicked': c.vars[a[0]] = c.vars[PICKED] ?? 255; return true
    case 'dsalive': c.vars[a[0]] = await game('sinnohalive', [value(a[1])]); return true
    case 'dsfriend': c.vars[a[0]] = await game('sinnohfriend', [value(a[1])]); return true
    case 'dsbefriend': await game('sinnohbefriend', [value(a[0]), value(a[1])]); return true
    case 'dsmovecount': case 'dsmoveat': case 'dshasmove': {
      const slot = value(op === 'dshasmove' ? a[2] : a[1])
      const moves: number[] = []
      for (let i = 0; i < 4; i++) moves.push(await game('partymoveat', [slot, i]))
      c.vars[a[0]] = op === 'dsmovecount' ? moves.filter((m) => m > 0).length : op === 'dsmoveat' ? moves[value(a[2])] ?? 0 : moves.includes(value(a[1])) ? 1 : 0
      return true
    }
    case 'dspickmove': c.decision(); c.vars[MOVE] = await host('pickMove', value(a[0])); return true
    case 'dspickedmove': c.vars[a[0]] = c.vars[MOVE] ?? 255; return true
    case 'dsforget': await game('sinnohforget', [value(a[0]), value(a[1])]); return true
    case 'dsremind': c.decision(); c.vars[MOVE] = await host('remind', value(a[0])); return true
    case 'dsreminded': c.vars[a[0]] = c.vars[MOVE] ?? 255; return true
    case 'dstradeinit': c.vars[TRADE] = a[0]; return true
    case 'dstradeinfo': case 'dstradewant': c.vars[a[0]] = await game('sinnohtradeinfo', [c.vars[TRADE] ?? 0, op === 'dstradewant' ? 1 : 0]); return true
    case 'dstrade': c.decision(); await game('sinnohtrade', [c.vars[TRADE] ?? 0, value(a[0])]); return true
    case 'dstutorcan': c.vars[a[2]] = (await game('sinnohtutorat', [value(a[0]), value(a[1]), 0])) ? 1 : 0; return true
    case 'dstutorpick': c.decision(); c.vars[a[2]] = await host('tutorPick', value(a[0]), value(a[1])); return true
    case 'dstutorafford': c.vars[a[1]] = await game('sinnohtutorafford', [value(a[0])]); return true
    case 'dstutorpay': await game('sinnohtutorpay', [value(a[0])]); return true
    case 'dstutorforget': c.decision(); c.vars[MOVE] = await host('tutorForget', value(a[0])); return true
    case 'dstutorslot': c.vars[a[0]] = c.vars[MOVE] ?? 4; return true
    case 'dssetmove': {
      const due = takeDsBpDue() // maître payé en PCo : points et attaque ensemble
      if (due) await c.host.ds?.('frontier', 'teach', value(a[0]), value(a[1]), value(a[2]), due)
      else await game('sinnohsetmove', [value(a[0]), value(a[1]), value(a[2])])
      return true
    }
    case 'dsteach': c.decision(); c.vars[MOVE] = await host('teach', value(a[0]), value(a[1])); return true
    case 'dsdaynames': await host('daycare', 181, 0, c.state.buffers, [[0, 0], [1, 1]]); return true
    case 'dsdaystate': c.vars[a[0]] = await host('daycare', 182, 0); return true
    case 'dsdayhasegg': c.vars[a[0]] = (await host('daycare', 182, 0)) === 1 ? 1 : 0; return true
    case 'dsdaycompat': c.vars[a[0]] = await game('sinnohdaycompat', []); return true
    case 'dsdayreject': await host('daycare', 183, 0); return true
    case 'dsdayegg': c.decision(); await host('daycare', 184, 0); return true
    case 'dsdayresult': c.vars[a[0]] = c.vars[PICKED] ?? 255; c.vars[a[1]] = 0; return true
    case 'dsdaystore': c.decision(); await host('daycare', 187, value(a[0])); return true
    case 'dsdayname': c.vars[a[2]] = await host('daycare', 186, value(a[1]), c.state.buffers, [[0, a[0]]]); return true
    case 'dsdayprice': c.vars[a[0]] = await host('daycare', 191, value(a[1]), c.state.buffers, [[0, 0], [1, 1]]); return true
    case 'dsdaylevels': c.vars[a[0]] = await host('daycare', 190, value(a[1]), c.state.buffers, [[0, 0], [1, 1]]); return true
    case 'dsdaytake': c.decision(); c.vars[a[0]] = await host('daycare', 192, value(a[1]), c.state.buffers, [[0, 0]]); return true
    case 'dsdaymenu': { // surnom et niveau pour l'entrée du menu de retrait (a[3] = place)
      await host('daycare', 181, 0, c.state.buffers, [[value(a[3]), a[0]]])
      c.state.buffers[a[1]] = String(await game('sinnohdaylevel', [value(a[3])]))
      c.state.buffers[a[2]] = ''
      return true
    }
    case 'dsboxmons': c.vars[a[0]] = await game('sinnohboxmons', []); return true
    case 'dssafari': c.decision(); await host('safari', a[0]); return true
    case 'dsdemo': c.decision(); await host('demo'); return true
    case 'dsnickname': await host('nickname', value(a[0])); return true
    case 'dstwoalive': c.vars[a[0]] = (await game('sinnohalive', [])) >= 2 ? 1 : 0; return true
    case 'dsnotcaught': c.vars[a[0]] = c.state.result === 4 ? 0 : 1; return true
    case 'dshour': c.vars[a[0]] = new Date().getHours(); return true
    case 'dsweekday': c.vars[a[0]] = new Date().getDay(); return true // 0 = dimanche
    case 'dsfirstmon': c.vars[a[0]] = await game('sinnohfirst', []); return true
    case 'dshasspecies': c.vars[a[0]] = await game('sinnohhas', [value(a[1])]); return true
    case 'dsdexseen': c.vars[a[0]] = await game('sinnohseen', []); return true
    case 'dsmonspecies': c.vars[a[1]] = await game('sinnohspecies', [value(a[0])]); return true
    case 'dsfirstbattle': // premier combat contre le rival : une défaite ne renvoie nulle part, le script soigne l'équipe
      c.decision()
      await host('firstBattle', SINNOH_TRAINER + value(a[0]))
      c.state.result = 1
      return true
    case 'dstag': { // combat à deux aux côtés d'un personnage, contre deux dresseurs
      c.decision()
      await game('sinnohally', [value(a[0])])
      const won = c.host.trainerBattle ? await c.host.trainerBattle(SINNOH_TRAINER + value(a[1]), SINNOH_TRAINER + value(a[2])) : true
      c.state.result = 1
      return won ? true : 'end'
    }
    case 'dsclear':
      setFlag(SINNOH_CLEAR)
      await legendsOp('dsgameclear', [], c) // drapeau des scripts et objets d'évènement
      await c.host.ending?.()
      return true
  }
  return null
}
