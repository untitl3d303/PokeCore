// Hall des Concours demandé par un script : choix du {#Mon}, épreuves, résultats ; le reste passe au jeu.
import type { ContestReply, PickRow } from '@shared/sinnohContestGame'
import { playContest } from '../sinnohContestPlay'
import type { HostDeps, HostPart } from './types'

const script = (op: string, args: number[] = []): Promise<ContestReply | null> => window.api.sinnohContest({ kind: 'script', op, args }).catch(() => null)

/** Place choisie + 1 ; 0 = personne. */
async function pick(rank: number, type: number, d: HostDeps): Promise<number> {
  if (d.silent) return 0
  const reply = await script('list', [rank, type])
  const rows: PickRow[] = reply?.text ? JSON.parse(reply.text) : []
  if (!rows.length) return 0
  for (;;) {
    const row = rows[await d.choose(rows.map((r) => r.label), true)]
    if (!row) return 0
    if (row.ok) return row.slot + 1
    await d.message(row.refusal)
  }
}

async function contest(name: string, values: number[], out: ContestReply, d: HostDeps): Promise<number> {
  if (name === 'pick') return pick(values[0], values[1], d)
  const scene = d.silent ? null : d.scene()
  if (name === 'run') return scene?.isReady() && (await playContest(scene, d.here())) ? 1 : 0
  if (name === 'flash') {
    scene?.cameras.main.flash(160)
    return 1
  }
  Object.assign(out, await script(name, values))
  return 1
}

export const sinnohContestHost: HostPart = (op, args, d) => (op === 'contest' ? contest(args[0] as string, args[1] as number[], args[2] as ContestReply, d) : null)
