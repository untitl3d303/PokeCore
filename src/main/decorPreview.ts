// Aperçu des réglages de décor demandé par la fenêtre : dessiné depuis la ROM DS du joueur, hors de la partie.
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { SINNOH_PLAYABLE } from '@shared/sinnohGate'
import { sharpOptions, type DecorPreview, type SharpImages } from '@shared/sharpDecor'
import { cacheDirFor } from './mapCache'
import { getDecorPreview } from './nds/gen4/sinnohSharp'
import { listRoms, romPathOf } from './romStore'

export const bytes = (b: Uint8Array | null): Uint8Array | null => b && new Uint8Array(b)

/** Images copiées pour la fenêtre. */
export const sharpBytes = (p: SharpImages<Uint8Array>): SharpImages => ({
  png: bytes(p.png)!,
  top: bytes(p.top),
  motion: p.motion.map((m) => ({ ...m, png: bytes(m.png)!, top: bytes(m.top) })),
  ms: p.ms
})

/** null : pas de ROM DS jouable, ou dessin impossible. */
export async function decorPreview(options: unknown): Promise<DecorPreview | null> {
  try {
    const roms = await listRoms()
    const region = JOHTO_PLAYABLE && roms.johto ? 'johto' : SINNOH_PLAYABLE && roms.sinnoh ? 'sinnoh' : null
    const info = region && roms[region]
    const path = region && (await romPathOf(region))
    if (!info || !path) return null
    const out = await getDecorPreview(path, cacheDirFor(info.sha1), sharpOptions(options))
    return out && { under: bytes(out.under)!, scale: out.scale, pieces: out.pieces.map((p) => ({ ...sharpBytes(p), x: p.x, y: p.y })) }
  } catch (e) {
    console.error('aperçu du décor :', e)
    return null
  }
}
