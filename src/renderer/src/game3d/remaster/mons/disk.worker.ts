// Compression et relecture des fichiers gardés, hors du fil de l'écran.
import { open, seal, type Sharp } from './diskFile'

export type DiskRequest =
  | { id: number; kind: 'open'; bytes: Uint8Array }
  | { id: number; kind: 'image'; name: string; image: Sharp[string] }
  | { id: number; kind: 'seal'; prep: Uint8Array }

const self_ = self as unknown as { onmessage: (e: MessageEvent<DiskRequest>) => void; postMessage(m: unknown, transfer?: ArrayBuffer[]): void }
const gathered = new Map<number, Sharp>()

self_.onmessage = async (e) => {
  const m = e.data
  if (m.kind === 'image') {
    const images = gathered.get(m.id) ?? {}
    images[m.name] = m.image
    gathered.set(m.id, images)
    return
  }
  try {
    if (m.kind === 'open') {
      const buffers: ArrayBuffer[] = []
      const kept = await open(m.bytes, buffers)
      self_.postMessage({ id: m.id, kept }, buffers)
    } else {
      const images = gathered.get(m.id) ?? {}
      gathered.delete(m.id)
      const bytes = await seal(m.prep, images)
      self_.postMessage({ id: m.id, bytes }, [bytes.buffer as ArrayBuffer])
    }
  } catch (error) {
    self_.postMessage({ id: m.id, error: String(error) })
  }
}
