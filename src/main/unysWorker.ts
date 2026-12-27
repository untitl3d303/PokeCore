// Fil séparé qui dessine le décor d'Unys (lancé par nds/gen5/unysImages.ts). La ROM reste ouverte d'une demande à
// l'autre. Le décor fixe passe tout de suite ; ce qui bouge se calcule morceau par morceau entre les demandes.
import { parentPort } from 'worker_threads'
import type { SinnohMoving } from './nds/gen4/gen4Compose'
import { composeUnys } from './nds/gen5/gen5Compose'
import { answerField } from './nds/gen5/gen5FieldPack'
import { composeGen5Moving } from './nds/gen5/gen5Moving'
import type { UnysReply, UnysRequest } from './nds/gen5/unysImages'
import { openNds, type NdsRom } from './nds/ndsRom'

let open: { path: string; rom: NdsRom } | null = null
const reply = (r: UnysReply): void => parentPort?.postMessage(r)

const jobs: { id: number; steps: Generator<undefined, SinnohMoving> }[] = []
const failed = (id: number, e: unknown): void => reply({ id, error: e instanceof Error ? e.message : String(e) })

function step(): void {
  const job = jobs[jobs.length - 1] // la demande la plus récente d'abord
  if (!job) return
  try {
    const r = job.steps.next()
    if (r.done) {
      jobs.splice(jobs.indexOf(job), 1)
      reply({ id: job.id, moving: r.value })
    }
  } catch (e) {
    jobs.splice(jobs.indexOf(job), 1)
    failed(job.id, e)
  }
  if (jobs.length) setImmediate(step)
}

parentPort?.on('message', (m: UnysRequest) => {
  try {
    if (open?.path !== m.romPath) {
      for (const j of jobs.splice(0)) failed(j.id, 'ROM changée')
      open?.rom.close()
      open = null
      open = { path: m.romPath, rom: openNds(m.romPath) }
    }
    if (m.kind === 'fixed') return reply({ id: m.id, images: composeUnys(open.rom, m.cacheDir, m.zone, m.season, m.events) })
    if (m.kind === 'field') return reply({ id: m.id, field: answerField(open.rom, m.zone, m.season, m.events, m.blocks ?? null, m.have ?? []) })
    jobs.push({ id: m.id, steps: composeGen5Moving(open.rom, m.cacheDir, m.zone, m.season, m.events) })
    if (jobs.length === 1) setImmediate(step)
  } catch (e) {
    failed(m.id, e)
  }
})
