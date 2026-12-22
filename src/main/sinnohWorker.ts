// Fil séparé qui dessine le décor de Sinnoh (lancé par nds/gen4/sinnohImages.ts). La ROM reste ouverte et les
// modèles restent en mémoire d'une demande à l'autre.
import { parentPort } from 'worker_threads'
import { composeZone } from './nds/gen4/gen4Compose'
import type { SinnohReply, SinnohRequest } from './nds/gen4/sinnohImages'
import { openNds, type NdsRom } from './nds/ndsRom'

let open: { path: string; rom: NdsRom } | null = null

parentPort?.on('message', (m: SinnohRequest) => {
  let reply: SinnohReply
  try {
    if (open?.path !== m.romPath) {
      open?.rom.close()
      open = null
      open = { path: m.romPath, rom: openNds(m.romPath) }
    }
    reply = { id: m.id, images: composeZone(open.rom, m.cacheDir, m.zone) }
  } catch (e) {
    reply = { id: m.id, error: e instanceof Error ? e.message : String(e) }
  }
  parentPort?.postMessage(reply)
})
