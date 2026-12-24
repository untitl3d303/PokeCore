// Fil séparé qui dessine le décor de Sinnoh (lancé par nds/gen4/sinnohImages.ts). La ROM reste ouverte et les
// modèles restent en mémoire d'une demande à l'autre. Le décor fixe passe tout de suite ; ce qui bouge se calcule
// bloc par bloc entre les demandes, la plus récente d'abord.
import { parentPort } from 'worker_threads'
import { composeMoving, composeZone, type SinnohMoving } from './nds/gen4/gen4Compose'
import type { SinnohReply, SinnohRequest } from './nds/gen4/sinnohImages'
import type { NdsRom } from './nds/ndsRom'
import { openGen4 } from './nds/hgss/hgssRom'
import { SEABREAK_DIR, seabreakRom } from './nds/gen4/sinnohSeabreak'

let open: { path: string; rom: NdsRom } | null = null
const jobs: { id: number; steps: Generator<undefined, SinnohMoving> }[] = []

// route 224 ouverte : le dossier demandé le dit, la ROM servie change avec lui
const romFor = (rom: NdsRom, cacheDir: string): NdsRom => (cacheDir.endsWith(SEABREAK_DIR) ? seabreakRom(rom) : rom)
const reply = (r: SinnohReply): void => parentPort?.postMessage(r)
const failed = (id: number, e: unknown): void => reply({ id, error: e instanceof Error ? e.message : String(e) })

function step(): void {
  const job = jobs[jobs.length - 1]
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

parentPort?.on('message', (m: SinnohRequest) => {
  try {
    if (open?.path !== m.romPath) {
      for (const j of jobs.splice(0)) failed(j.id, 'ROM changée')
      open?.rom.close()
      open = null
      open = { path: m.romPath, rom: openGen4(m.romPath) }
    }
    if (!m.moving) return reply({ id: m.id, images: composeZone(romFor(open.rom, m.cacheDir), m.cacheDir, m.zone) })
    jobs.push({ id: m.id, steps: composeMoving(romFor(open.rom, m.cacheDir), m.cacheDir, m.zone) })
    if (jobs.length === 1) setImmediate(step)
  } catch (e) {
    failed(m.id, e)
  }
})
