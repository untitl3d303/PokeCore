// Début de l'histoire : départ, Prof. Orme, rival, Pokématos, Dex, chaussures.
// Instructions « jo... » de Johto jouées par runScript (écrites par nds/hgss/ops/start).
import { JOHTO_STARTERS, johtoStarterFor } from '../johtoStarters'
import { HERO_LOOKS } from '../sinnohLooks'
import type { SinnohOp } from './types'

export const johtoStartOp: SinnohOp = async (op, a, c) => {
  const num = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  const host = async (name: string): Promise<number> => (await c.host.ds?.(name)) ?? 0
  switch (op) {
    case 'jostarter': { // choix au labo : le monstre est donné tout de suite ; 0 = on en avait déjà un
      c.decision()
      const chosen = await host('johtoStarter')
      if (chosen) c.vars[a[0]] = chosen
      return true
    }
    // le script note l'espèce reçue : on garde le départ d'origine (le Random la change), le rival en dépend
    case 'jostarterkeep':
      if (!JOHTO_STARTERS.includes(c.vars[a[1]] ?? 0)) c.vars[a[1]] = num(a[0])
      return true
    case 'jostartername': // emplacement, banque des espèces, variable, qui
      c.state.buffers[a[0]] = c.textAt(a[1] + johtoStarterFor(c.vars[a[2]] ?? 0, a[3]))
      return true
    case 'jonamerival':
      c.decision()
      c.vars[a[0]] = await host('johtoNameRival')
      return true
    case 'jofriendsprite': c.vars[a[0]] = HERO_LOOKS[c.host.gender?.() === 1 ? 0 : 1]; return true
  }
  return null
}
