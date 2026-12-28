// Attaques de terrain, vélo, mécanismes des arènes et des cartes : ce que la fenêtre fait pour les scripts de Sinnoh.
import type { HostPart } from './types'

export const fieldHost: HostPart = (op, args, d) => {
  const f = d.field
  if (!f) return null
  switch (op) {
    case 'fieldUse': f.used(Number(args[0])); return 0
    case 'fieldMove': return d.silent ? 0 : f.band(Number(args[0])).then(() => 0)
    case 'flash': f.flash(); return 0
    case 'flashOn': return f.flashOn() ? 1 : 0
    case 'defog': f.defog(); return 0
    case 'onBike': return f.onBike() ? 1 : 0
    case 'gym': return Promise.resolve(f.gym(Number(args[0]), Number(args[1]))).then(() => 0)
    case 'setBike': f.setBike(Number(args[0]) !== 0); return 0
  }
  return null
}
