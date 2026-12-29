// Fil à part pour le lissage des surfaces : l'écran n'attend jamais.
import { smooth, type SmoothPart } from './subdivide'

const self_ = self as unknown as { onmessage: (e: MessageEvent) => void; postMessage(m: unknown, transfer: Transferable[]): void }

self_.onmessage = (e: MessageEvent<{ id: number; parts: SmoothPart[] }>) => {
  const { id, parts } = e.data
  try {
    const result = smooth(parts)
    const buffers = new Set<ArrayBufferLike>()
    for (const p of result.parts) for (const a of Object.values(p)) if (a) buffers.add((a as Float32Array).buffer)
    self_.postMessage({ id, result }, [...buffers] as ArrayBuffer[])
  } catch (error) {
    self_.postMessage({ id, error: String(error) }, [])
  }
}
