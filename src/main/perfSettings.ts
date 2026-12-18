import { app } from 'electron'
import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { chromiumSwitches, DEFAULT_PERF, effectiveGpu, nextFallback, normalizePerf, type PerfSettings, type PerfStatus } from '@shared/perf'

// Moteur graphique et vsync : lus AVANT app.whenReady (Chromium ne les accepte qu'au démarrage), changés = redémarrage.
const file = (): string => join(app.getPath('userData'), 'perf.json')

export function loadPerf(): PerfSettings {
  try {
    return normalizePerf(JSON.parse(readFileSync(file(), 'utf-8')), process.platform)
  } catch {
    return DEFAULT_PERF
  }
}

function save(s: PerfSettings): void {
  try {
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(file(), JSON.stringify(s), 'utf-8')
  } catch {
    // non sauvegardé : valable jusqu'à la fermeture
  }
}

const startup = loadPerf() // réglages réellement actifs pendant cette exécution

export function applyPerfAtStartup(): void {
  if (effectiveGpu(startup) === 'off') app.disableHardwareAcceleration()
  for (const [k, v] of chromiumSwitches(startup)) app.commandLine.appendSwitch(k, v)

  // Mode « auto » : si la carte graphique plante dans les 20 premières secondes, on retient un mode plus sûr et on relance une fois.
  const t0 = Date.now()
  let relaunching = false
  app.on('child-process-gone', (_e, d) => {
    if (d.type !== 'GPU' || d.reason === 'clean-exit' || relaunching) return
    const cur = loadPerf()
    if (cur.gpu !== 'auto') return
    const next = nextFallback(cur.autoFallback)
    if (!next) return
    save({ ...cur, autoFallback: next })
    if (Date.now() - t0 < 20000) {
      relaunching = true
      app.relaunch()
      app.exit(0)
    }
  })
}

export const perfStatus = (): PerfStatus => ({
  saved: loadPerf(),
  active: startup,
  platform: process.platform,
  webgl: String((app.getGPUFeatureStatus() as unknown as Record<string, string>).webgl ?? '?'),
  webgl2: String((app.getGPUFeatureStatus() as unknown as Record<string, string>).webgl2 ?? '?')
})

export function setPerf(raw: unknown): PerfStatus {
  const s = normalizePerf(raw, process.platform)
  // choisir un mode à la main efface le repli automatique ; revenir en auto repart de zéro
  save({ ...s, autoFallback: null })
  return perfStatus()
}

export function relaunchApp(): void {
  app.relaunch()
  app.exit(0)
}
