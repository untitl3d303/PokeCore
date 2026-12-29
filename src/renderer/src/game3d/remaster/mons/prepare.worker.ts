import { prepare } from './prepare'
import type { PrepareRequest } from './types'

const self_ = self as unknown as { onmessage: (e: MessageEvent<PrepareRequest>) => void; postMessage(m: unknown): void }

self_.onmessage = (e) => {
  try {
    self_.postMessage({ id: e.data.id, result: prepare(e.data) })
  } catch (error) {
    self_.postMessage({ id: e.data.id, error: String(error instanceof Error ? error.stack : error) })
  }
}
