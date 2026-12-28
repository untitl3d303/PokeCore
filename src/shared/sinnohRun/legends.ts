// Instructions des scripts de légendaires (préfixe « ds »).
import { todayNumber } from '../dailyFlags'
import { sinnohFlag } from '../sinnohFlags'
import { tr } from '../lang/tr'
import type { SinnohOp } from './types'

export const GAME_CLEAR_FLAG = 0x964 // drapeau « Ligue vaincue » lu par les scripts
export const DAILY_FLAG = 0xab0
const PORT_OAK_GONE = 0x251 // Prof. Chen absent du port d'Oliville : la Ligue le fait venir, sa scène le retire
const DAY = 0x7fe0 // variable : dernier jour où un drapeau du jour a été lu
const CLEAR = 0x50101 // SINNOH_CLEAR (./story)
const TABLET = 20 // nom gravé, gardé à côté des textes à trous
const TITANS = [377, 378, 379]
const DOTS = [0x4001, 0x4002, 0x4003, 0x4004, 0x4005, 0x4006, 0x4007] // une variable par dalle de la salle
const ALL_DOTS = 260

export const EVENT_PARCEL = (): string => tr('Un colis est arrivé : quatre objets rares sont dans le Sac.', 'A parcel arrived: four rare items are in your Bag.')

export const legendsOp: SinnohOp = async (op, a, c) => {
  const value = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  const game = async (name: string, ...args: number[]): Promise<number> => (await c.host.story?.(name, args)) ?? 0
  const cleared = c.flags.has(CLEAR)
  // objets d'évènement : donnés une fois, après la Ligue
  const gifts = async (): Promise<void> => {
    if (!cleared || !(await game('sinnohgifts'))) return
    await c.show(EVENT_PARCEL())
  }
  switch (op) {
    case 'dsgameclear':
      if (cleared) {
        c.flags.add(sinnohFlag(GAME_CLEAR_FLAG))
        await gifts()
      }
      return true
    case 'dsdaily': {
      const today = c.host.today?.() ?? todayNumber() // même jour que main/johtoDaily
      if (c.vars[DAY] !== today) c.flags.delete(a[0])
      c.vars[DAY] = today
      return true
    }
    // Dex national : accordé par la Ligue ; à Johto, par le Prof. Chen au port, qui s'en va ensuite (son drapeau reste)
    case 'dsnatdex': c.vars[a[0]] = cleared && (!a[1] || c.flags.has(sinnohFlag(PORT_OAK_GONE))) ? 1 : 0; return true
    case 'dsevent': c.vars[a[0]] = cleared ? 1 : 0; return true // évènement distribué : ouvert par la Ligue
    case 'dspreview': {
      const species = value(a[0])
      c.host.monPic?.(species)
      await game('sinnohmarkseen', species)
      return true
    }
    case 'dspreviewend': c.host.monPic?.(0); return true
    case 'dsroamfree': await game('sinnohroamfree', a[0]); return true
    case 'dshasregis': {
      let all = 1
      for (const s of TITANS) if (!(await game('sinnohhas', s))) all = 0
      c.vars[a[0]] = all
      return true
    }
    case 'dsregidot': {
      const mask = (c.vars[a[0]] ?? 0) | DOTS.reduce((m, v, i) => (c.vars[v] ? m | (1 << i) : m), 0)
      c.vars[a[0]] = mask >= (1 << DOTS.length) - 1 ? ALL_DOTS : mask
      return true
    }
    case 'dsholds': c.vars[a[1]] = await game('sinnohholds', value(a[0])); return true
    case 'dshasseen': c.vars[a[1]] = await game('sinnohhasseen', value(a[0])); return true
    case 'dscountspecies': c.vars[a[0]] = await game('sinnohcount', value(a[1])); return true
    case 'dsfindspecies': c.vars[a[0]] = await game('sinnohfind', value(a[1])); return true
    case 'dsformsowned': { // chaleur, lavage, froid, hélice, tonte
      const bits = await game('sinnohformsowned')
      a.forEach((dest, i) => (c.vars[dest] = (bits >> (i + 1)) & 1))
      return true
    }
    case 'dsformcount': {
      const r = await game('sinnohformcount')
      c.vars[a[0]] = r >> 8
      c.vars[a[1]] = r & 255
      return true
    }
    case 'dsform': c.vars[a[1]] = await game('sinnohform', value(a[0])); return true
    case 'dssetform': c.decision(); await game('sinnohsetform', value(a[0]), value(a[1]), value(a[2])); return true
    case 'dstablet': { // nom gravé sur la tablette : 1 = annulé
      c.decision()
      c.vars[a[0]] = (await c.host.ds?.('tabletName', c.state.buffers, TABLET)) ?? 0
      return true
    }
    case 'dstabletname': c.state.buffers[a[0]] = c.state.buffers[TABLET] || ((await c.host.name?.('species', 492)) ?? '...'); return true
  }
  return null
}
