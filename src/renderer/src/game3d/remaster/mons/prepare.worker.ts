import { pack } from './pack'
import { prepare } from './prepare'
import type { PrepareRequest } from './types'

const self_ = self as unknown as { onmessage: (e: MessageEvent<PrepareRequest>) => void; postMessage(m: unknown, transfer?: ArrayBuffer[]): void }

self_.onmessage = (e) => {
  try {
    const result = prepare(e.data)
    // mis en bloc ici, tel que calculé : rien à recopier sur le fil de l'écran pour le garder
    const kept = e.data.keep ? pack(result) : undefined
    self_.postMessage({ id: e.data.id, result, kept }, kept ? [kept.buffer as ArrayBuffer] : [])
  } catch (error) {
    self_.postMessage({ id: e.data.id, error: String(error instanceof Error ? error.stack : error) })
  }
}
