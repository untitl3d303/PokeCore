// Fil à part pour les calculs lourds des terrains refaits : images de détail, semis, rochers.
import { JOBS, type Job } from './jobs'

self.onmessage = (e: MessageEvent<{ id: number; job: Job; args: unknown[] }>): void => {
  const { id, job, args } = e.data
  try {
    const result = (JOBS[job] as (...a: unknown[]) => unknown)(...args)
    self.postMessage({ id, result })
  } catch (error) {
    self.postMessage({ id, error: String(error) })
  }
}
