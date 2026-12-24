// Instructions « ds » de ops/extras : questions sur l'équipe, mots choisis, tailles, journal, essaims, télé.
import type { DsState } from '../sinnohOps'
import type { SinnohOp } from './types'

/** Questions posées à la partie (service « sinnohx », main/sinnohExtras). */
export const ASK = {
  natureSlot: 0, nature: 1, level: 2, evTotal: 3, hiddenPower: 4, outsider: 5, combee: 6, repeated: 7, fateful: 8, seen: 9, caught: 10,
  localDone: 11, nationalDone: 12, hasSeen: 13, randomSeen: 14, type1: 15, type2: 16, markSeen: 17, species: 18, sizeFactor: 19, sizeMm: 20, swarm: 21, honeyStatus: 22, honeyPut: 23, honeyTake: 24
} as const

export const SINNOH_SWARM = 0x50102 // drapeau : essaims signalés

// Variables gardées avec la partie, hors de celles du jeu
export const SIZE_RECORD_VAR = 0x5f00
export const PRESS_VAR = 0x5f01
const DEFAULT_FACTOR = 0x8200
const BASEMENT = 121 // entrée « -1 » de la banque des menus ; le rez-de-chaussée est à 116
const GROUND = 116
const RESULT_CANCEL = 0

const typed = new WeakMap<DsState, string[]>()
const today = (): number => Math.floor(Date.now() / 86400000)

export const extrasOp: SinnohOp = async (op, a, c) => {
  const { vars, state } = c
  const value = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const ask = async (code: number, ...args: number[]): Promise<number> => (await c.host.story?.('sinnohx', [code, ...args])) ?? 0
  const host = async (name: string, ...args: unknown[]): Promise<number> => (await c.host.ds?.(name, ...args)) ?? 0
  const size = async (slotInt: number, slotFrac: number, species: number, factor: number): Promise<number> => {
    const mm = await ask(ASK.sizeMm, species, factor)
    state.buffers[slotInt] = String(Math.floor(mm / 10))
    state.buffers[slotFrac] = String(mm % 10)
    return mm
  }
  switch (op) {
    case 'dsask': vars[a[0]] = await ask(a[1], ...a.slice(2).map(value)); return true
    case 'dsfloor': state.buffers[a[0]] = c.textAt(a[2] + (a[1] === 0 ? BASEMENT : GROUND + a[1] - 1)); return true
    case 'dsfrombank': await c.show(c.textAt(a[0] + value(a[1]))); return true
    case 'dsword': { // [résultat, mot, second mot] : le joueur écrit le mot ; rien d'écrit = annulé
      c.decision()
      let words = typed.get(state)
      if (!words) typed.set(state, (words = []))
      for (const dest of a.slice(1)) {
        const before = words.length
        await host('word', words)
        if (words.length === before) {
          vars[a[0]] = RESULT_CANCEL
          return true
        }
        vars[dest] = words.length
      }
      vars[a[0]] = 1
      return true
    }
    case 'dsbufword': state.buffers[value(a[0])] = typed.get(state)?.[value(a[1]) - 1] ?? '...'; return true
    case 'dssizemon': await size(value(a[0]), value(a[1]), await ask(ASK.species, value(a[2])), await ask(ASK.sizeFactor, value(a[2]))); return true
    case 'dssizerec': await size(value(a[0]), value(a[1]), value(a[2]), vars[SIZE_RECORD_VAR] ?? DEFAULT_FACTOR); return true
    case 'dssizecmp': { // 1 plus petit, 2 pareil, 3 plus grand que le record
      const species = await ask(ASK.species, value(a[1]))
      const mine = await ask(ASK.sizeMm, species, await ask(ASK.sizeFactor, value(a[1])))
      const record = await ask(ASK.sizeMm, species, vars[SIZE_RECORD_VAR] ?? DEFAULT_FACTOR)
      vars[a[0]] = mine === record ? 2 : mine > record ? 3 : 1
      return true
    }
    case 'dssizekeep': vars[SIZE_RECORD_VAR] = value(a[0]) < 0 || a[0] < 0 ? DEFAULT_FACTOR : await ask(ASK.sizeFactor, value(a[0])); return true
    case 'dspress': // journal : 1 = fixer le délai (jours), 0 = jours restants
      if (a[0] === 1) vars[PRESS_VAR] = today() + value(a[1])
      else vars[a[1]] = Math.max(0, (vars[PRESS_VAR] ?? 0) - today())
      return true
    case 'dsswarm': { // [lieu, espèce] : l'essaim du jour, rendu en lieu * 1000 + espèce
      const r = await ask(ASK.swarm)
      vars[a[0]] = Math.floor(r / 1000)
      vars[a[1]] = r % 1000
      return true
    }
    case 'dshasreminder': vars[a[0]] = await host('hasReminder', value(a[1])); return true
    case 'dsdaylevel': vars[a[0]] = 2 + ((today() * 37) % 99); return true
    case 'dshoney': vars[a[1]] = await ask(ASK.honeyStatus, a[0]); return true // [zone, réponse]
    case 'dshoneyput': await ask(ASK.honeyPut, a[0]); return true
    case 'dshoneyfight': { // le monstre attiré : espèce * 1000 + niveau
      c.decision()
      const r = await ask(ASK.honeyTake, a[0])
      const end = r && c.host.wildBattle ? await c.host.wildBattle(Math.floor(r / 1000), r % 1000, 0, false) : 4
      state.result = end === 1 ? 1 : end === 7 ? 4 : 5
      return end === 2 ? 'end' : true
    }
    case 'dssave': vars[a[0]] = await host('save'); return true // 0 = non enregistrée
    case 'dspc': await host('pc'); return true
    case 'dssub': vars[a[0]] = Math.max(0, (vars[a[0]] ?? 0) - value(a[1])); return true
    case 'dsentryvar':
      state.menu?.values.push(value(a[1]))
      state.menu?.labels.push(c.textAt(a[2] + value(a[0])).replace(/\n+/g, ' '))
      return true
  }
  return null
}
