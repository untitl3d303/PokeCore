// Fil de dessin du décor net (plusieurs à la fois, lancés par nds/gen4/sinnohSharp.ts), à part de celui des cartes.
import { parentPort } from 'worker_threads'
import { composePreview } from './nds/gen4/gen4Preview'
import { composeRelief, composeSharp } from './nds/gen4/gen4SharpCache'
import type { SharpReply, SharpRequest } from './nds/gen4/sinnohSharp'
import type { NdsRom } from './nds/ndsRom'
import { openGen4 } from './nds/hgss/hgssRom'
import { variantRom } from './nds/hgss/hgssAntenna'

let open: { path: string; rom: NdsRom } | null = null
const reply = (r: SharpReply): void => parentPort?.postMessage(r)

parentPort?.on('message', (m: SharpRequest) => {
  try {
    if (open?.path !== m.romPath) {
      open?.rom.close()
      open = null
      open = { path: m.romPath, rom: openGen4(m.romPath) }
    }
    const rom = variantRom(open.rom, m.cacheDir)
    reply({ id: m.id, piece: m.preview ? composePreview(rom, m.cacheDir, m.options) : (m.relief ? composeRelief : composeSharp)(rom, m.cacheDir, m.zone, m.at, m.options) })
  } catch (e) {
    reply({ id: m.id, error: e instanceof Error ? e.message : String(e) })
  }
})
