// Scripts : hall des Concours de Platine. La partie et le classement sont côté jeu, les écrans côté fenêtre.
// Sans hôte pour choisir, l'inscription répond « annulé ».
import { CONTEST_ONGOING_VAR, CONTEST_STAGE_HIDDEN, HALL_ASKS, type ContestReply } from '../sinnohContestGame'
import { SINNOH_CLEAR } from './story'
import type { SinnohOp } from './types'

const PICKED = 0x90010 // {#Mon} choisi (place + 1), hors des variables du jeu
const NO_SLOT = 0xff

export const contestHallOp: SinnohOp = async (op, a, c) => {
  if (!op.startsWith('dsct')) return null
  const { vars } = c
  const num = (v: number): number => (v >= 0x4000 ? vars[v] ?? 0 : v)
  const ask = async (name: string, values: number[], reply: ContestReply = {}): Promise<number> => (await c.host.ds?.('contest', name, values, reply)) ?? 0
  switch (op) {
    case 'dsctpick': // a = [rang, catégorie]
      c.decision()
      vars[PICKED] = await ask('pick', [num(a[0]), num(a[1])])
      return true
    case 'dsctpicked':
      vars[a[0]] = vars[PICKED] > 0 ? vars[PICKED] - 1 : NO_SLOT
      vars[a[1]] = 0 // pas de détour par le Résumé
      return true
    case 'dsctname': { // a = [demande, emplacement, valeurs]
      const reply: ContestReply = {}
      await ask(HALL_ASKS[a[0]], a.slice(2).map(num), reply)
      c.state.buffers[a[1]] = reply.text ?? '...'
      return true
    }
  }
  const name = HALL_ASKS[a[0]]
  const ins = a.slice(2, 2 + a[1]).map(num)
  const outs = a.slice(2 + a[1])
  if (name === 'gfx') ins.push(c.host.gender?.() ?? 0)
  if (name === 'new') ins.push(c.flags.has(SINNOH_CLEAR) ? 1 : 0)
  const reply: ContestReply = {}
  if (name === 'run') c.decision()
  const done = await ask(name, ins, reply)
  outs.forEach((v, i) => (vars[v] = reply.values?.[i] ?? 0))
  // drapeau de maître : posé dans l'état du script, c'est lui qui est enregistré à la fin
  if (name === 'end' && reply.values?.[0]) c.flags.add(reply.values[0])
  // abandon ou panne : ni remise des prix ni ruban, retour devant le comptoir
  if (name === 'run' && !done && c.host.ds) {
    const at: ContestReply = {}
    await ask('lobby', [], at)
    await ask('abort', [])
    // la ville et le hall comme après un concours
    vars[CONTEST_ONGOING_VAR] = 0
    for (const flag of CONTEST_STAGE_HIDDEN) c.flags.add(flag)
    const [group, map, x, y] = at.values ?? []
    if (group !== undefined) await c.host.warp?.({ kind: 'warpstay', group, map, warpId: 255, x, y })
    c.host.release()
    return 'end'
  }
  return true
}
