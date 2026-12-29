// Instructions propres aux scripts de Sinnoh (préfixe « ds »), jouées par runScript. Les emplacements {DS0}..{DS7} du texte
// sont remplis par le script avant le message.
import type { VmHost } from './scriptVm'
import { extraOp } from './sinnohRun'
import type { UnysState } from './unysState'
import { SINNOH_BADGE, SINNOH_TRAINER } from './sinnohFlags'

export interface DsState {
  buffers: string[]
  menu: { dest: number; cancelable: boolean; values: number[]; labels: string[]; base?: number } | null
  result?: number // issue du dernier combat, comme la DS : 1 gagné, 4 capturé, 5 fuite
  engaged?: number // drapeau levé le temps d'un combat (Platine), à rabaisser après une défaite
  berryPatch?: number // plant de baies à qui l'on parle
  berryPick?: number // objet (DS) choisi dans le Sac pour le plant
  unys?: UnysState // scripts d'Unys (shared/unysRun)
}

export const newDsState = (): DsState => ({ buffers: [], menu: null })

export const fillDs = (text: string, s: DsState): string => text.replace(/\{DS(\d+)\}/g, (_m, n: string) => s.buffers[Number(n)] ?? '...')

export interface DsContext {
  vars: Record<number, number>
  host: VmHost
  state: DsState
  flags: Set<number>
  textAt: (ptr: number) => string
  decision: () => void
  show: (text: string) => Promise<void>
  warp?: (w: Parameters<NonNullable<VmHost['warp']>>[0]) => Promise<void> // garde les drapeaux du script à travers le changement de carte
}

const RESULT = 0x800d
const MENU_CANCEL = 0xfffe // valeur rendue par le jeu quand on sort d'un menu avec B
// direction du moteur (1 bas, 2 haut, 3 gauche, 4 droite) -> direction DS (0 haut, 1 bas, 2 gauche, 3 droite)
const DS_DIR = [1, 1, 0, 2, 3]

// Heure du jour comme la DS : 0 matin, 1 jour, 2 soir, 3 nuit, 4 nuit profonde
export const dsTimeOfDay = (hour: number): number => (hour < 4 ? 4 : hour < 10 ? 0 : hour < 17 ? 1 : hour < 20 ? 2 : 3)

// 'end' : le script s'arrête là (combat de dresseur perdu)
export async function runDsOp(op: string, a: number[], c: DsContext): Promise<boolean | 'end'> {
  const { vars, host, state } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const extra = await extraOp(op, a, c)
  if (extra !== null) return extra
  const lost = (): 'end' => {
    if (state.engaged) c.flags.delete(state.engaged)
    return 'end'
  }
  switch (op) {
    case 'dsbuffer': state.buffers[a[0]] = c.textAt(a[1]); return true
    case 'dsnumber': state.buffers[a[0]] = String(value(a[1])); return true
    case 'dspartyname': state.buffers[a[0]] = (await host.name?.('partymon', value(a[1]))) ?? '...'; return true
    case 'dssign': await host.ds?.('sign', a[0], a[1], vars[0x800f] ?? 0); return true // le message suivant est un panneau
    case 'dsmsg': await c.show(c.textAt(a[1] + value(a[0]))); return true // numéro du message dans une variable
    case 'dsyesno': // la DS rend 0 pour oui, 1 pour non
      c.decision()
      vars[a[0]] = (await host.yesNo()) ? 0 : 1
      return true
    case 'dsengaged': state.engaged = a[0]; return true
    case 'dsbattle': { // un ou deux adversaires ; la défaite arrête le script (retour au Centre par l'hôte)
      const first = value(a[0])
      const other = value(a[1])
      c.decision()
      const second = other && other !== first ? SINNOH_TRAINER + other : undefined
      const won = host.trainerBattle ? await host.trainerBattle(SINNOH_TRAINER + first, second) : true
      state.result = 1
      // Ligue (a[2] : 1 Conseil 4, 2 Maître) : le hall repart de zéro après une défaite, et après la victoire sur le Maître
      if (a[2] && (!won || a[2] === 2)) for (const f of a.slice(3)) if (f > 0) c.flags.add(f); else c.flags.delete(-f)
      return won ? true : lost()
    }
    case 'dswild': { // monstre fixe : numéro national, niveau, légendaire
      c.decision()
      const r = host.wildBattle ? await host.wildBattle(value(a[0]), value(a[1]), 0, a[2] === 1) : 4
      state.result = r === 1 ? 1 : r === 7 ? 4 : 5
      return r === 2 ? lost() : true // 2 = perdu : le script s'arrête, comme pour un dresseur
    }
    case 'dsflag': vars[a[0]] = c.flags.has(a[1]) ? 1 : 0; return true
    case 'dsresult': vars[a[0]] = state.result ?? 1; return true
    case 'dsbadge': vars[a[1]] = c.flags.has(SINNOH_BADGE + value(a[0])) ? 1 : 0; return true
    case 'dsbadges': vars[a[0]] = [0, 1, 2, 3, 4, 5, 6, 7].filter((n) => c.flags.has(SINNOH_BADGE + n)).length; return true
    case 'dstime': vars[a[0]] = dsTimeOfDay(new Date().getHours()); return true
    case 'dsrandom': vars[a[0]] = Math.floor(Math.random() * Math.max(1, value(a[1]))); return true
    case 'dslift': return true // plateforme élévatrice : la scène la pose à l'étage du joueur (shared/dsLift)
    case 'dsfacing': vars[a[0]] = DS_DIR[host.facing?.() ?? 1] ?? 1; return true
    case 'dspartysize': vars[a[0]] = (await host.story?.('getpartysize', [])) ?? 1; return true
    case 'dspartymove': vars[a[0]] = (await host.story?.('checkpartymove', [value(a[1])])) ?? 6; return true
    case 'dsmenu': state.menu = { dest: a[0], cancelable: a[1] !== 0, values: [], labels: [] }; return true
    case 'dsentry':
      state.menu?.values.push(value(a[0]))
      state.menu?.labels.push(fillDs(c.textAt(a[1]), state).replace(/\n+/g, ' '))
      return true
    case 'dsshow': {
      const m = state.menu
      state.menu = null
      if (!m || !host.choose) { vars[m?.dest ?? RESULT] = MENU_CANCEL; return true }
      c.decision()
      const i = await host.choose(m.labels, m.cancelable)
      vars[m.dest] = i < 0 ? MENU_CANCEL : m.values[i] ?? MENU_CANCEL
      return true
    }
  }
  return false
}
