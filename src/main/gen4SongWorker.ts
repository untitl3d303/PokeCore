// Fil séparé qui rend les musiques DS (lancé par nds/gen4/gen4SongRender.ts) : Platine, HeartGold et Blanc 2. La ROM
// reste ouverte d'une demande à l'autre ; les échantillons partent sans copie et ne sont pas gardés ici (le cache est
// côté principal).
import { parentPort } from 'worker_threads'
import type { PlatinePcm } from '../shared/gen4Songs'
import type { SongReply, SongRequest } from './nds/gen4/gen4SongRender'
import { toPlatinePcm } from './nds/gen4/gen4SongPcm'
import { openGen4Sound } from './nds/gen4/gen4Sound'
import { openGen5Sound } from './nds/gen5/gen5Sound'
import { openGen4 } from './nds/hgss/hgssRom'
import { openNds, type NdsRom } from './nds/ndsRom'
import type { SongJob } from './nds/sseqSong'

let open: { key: string; rom: NdsRom; job: (seq: number) => SongJob | null } | null = null
const reply = (r: SongReply, give: ArrayBuffer[] = []): void => parentPort?.postMessage(r, give)
const send = (pcm: PlatinePcm): ArrayBuffer[] => [pcm.left.buffer as ArrayBuffer, pcm.right.buffer as ArrayBuffer]

function opener(path: string, unys: boolean): Omit<NonNullable<typeof open>, 'key'> {
  const rom = unys ? openNds(path) : openGen4(path)
  const sound = unys ? openGen5Sound(rom) : openGen4Sound(rom)
  return { rom, job: (seq) => sound?.job(seq) ?? null } // pas sound.song : il garderait douze musiques en flottants
}

parentPort?.on('message', async (m: SongRequest) => {
  try {
    const key = `${m.unys ? 5 : 4}|${m.romPath}`
    if (open?.key !== key) {
      open?.rom.close()
      open = null
      open = { key, ...opener(m.romPath, m.unys === true) }
    }
    const job = open.job(m.seq)
    if (!job) return reply({ id: m.id, pcm: null })
    let early = !m.head
    while (!job.run(256)) {
      if (!early && job.seconds >= m.head!) {
        early = true
        const head = toPlatinePcm(job.head(m.head!))
        reply({ id: m.id, head }, send(head))
      }
      await new Promise((r) => setImmediate(r)) // une demande plus pressée passe entre deux
    }
    const pcm = toPlatinePcm(job.result()!)
    reply({ id: m.id, pcm }, send(pcm))
  } catch (e) {
    reply({ id: m.id, error: e instanceof Error ? e.message : String(e) })
  }
})
