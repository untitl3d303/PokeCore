// Fil séparé qui rend les musiques DS (lancé par nds/gen4/gen4SongRender.ts) : Platine, HeartGold et Blanc 2. La ROM
// reste ouverte d'une demande à l'autre ; les échantillons partent sans copie et ne sont pas gardés ici (le cache est
// côté principal).
import { parentPort } from 'worker_threads'
import type { SongReply, SongRequest } from './nds/gen4/gen4SongRender'
import { toPlatinePcm } from './nds/gen4/gen4SongPcm'
import { openGen4Sound } from './nds/gen4/gen4Sound'
import { openGen5Sound } from './nds/gen5/gen5Sound'
import { openGen4 } from './nds/hgss/hgssRom'
import { openNds, type NdsRom } from './nds/ndsRom'
import type { SongPcm } from './nds/sseqSong'

let open: { key: string; rom: NdsRom; render: (seq: number) => Promise<SongPcm | null> } | null = null
const reply = (r: SongReply, give: ArrayBuffer[] = []): void => parentPort?.postMessage(r, give)

function opener(path: string, unys: boolean): NonNullable<typeof open>['render'] & { rom: NdsRom } {
  const rom = unys ? openNds(path) : openGen4(path)
  if (unys) {
    const sound = openGen5Sound(rom) // son rendu découpe lui-même son travail en tranches
    return Object.assign((seq: number) => sound?.song(seq) ?? Promise.resolve(null), { rom })
  }
  const sound = openGen4Sound(rom)
  // pas sound.song : il garderait douze musiques en flottants
  return Object.assign(async (seq: number) => {
    const job = sound?.job(seq)
    if (!job) return null
    while (!job.run(256)) await new Promise((r) => setImmediate(r)) // une demande plus pressée passe entre deux
    return job.result()
  }, { rom })
}

parentPort?.on('message', async (m: SongRequest) => {
  try {
    const key = `${m.unys ? 5 : 4}|${m.romPath}`
    if (open?.key !== key) {
      open?.rom.close()
      open = null
      const render = opener(m.romPath, m.unys === true)
      open = { key, rom: render.rom, render }
    }
    const r = await open.render(m.seq)
    if (!r) return reply({ id: m.id, pcm: null })
    const pcm = toPlatinePcm(r)
    reply({ id: m.id, pcm }, [pcm.left.buffer as ArrayBuffer, pcm.right!.buffer as ArrayBuffer])
  } catch (e) {
    reply({ id: m.id, error: e instanceof Error ? e.message : String(e) })
  }
})
