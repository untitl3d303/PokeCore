// Scènes du Monde Distorsion et des Colonnes Lances : côté fenêtre.
import type { HostDeps, HostPart } from './types'

async function spearPillar(texts: string[], d: HostDeps): Promise<number> {
  const box = d.silent ? null : d.scene()?.game.canvas.parentElement
  if (!box) return 0
  try {
    const [data, { playSpear }] = await Promise.all([window.api.sinnohContest({ kind: 'spear' }), import('../spearDemoScreen')])
    const here = (): string => `${d.here()?.group}:${d.here()?.index}`
    return data ? await playSpear(data, texts, box, here, d.message) : 0
  } catch (e) {
    console.error('[Colonnes Lances]', e)
    return 0
  }
}

// effets du sommet des Colonnes Lances, posés sur la carte : lancés ici, attendus par 'dwfxwait'
async function spearFx(fx: number, origin: { x: number; z: number }, d: HostDeps): Promise<number> {
  const scene = d.silent ? null : d.scene()
  if (!scene) return 0
  try {
    const [data, { startSpearFx }] = await Promise.all([window.api.sinnohContest({ kind: 'spearFx', fx }), import('../spearFlightScreen')])
    if (data && d.scene() === scene) await startSpearFx(scene, data, origin)
  } catch (e) {
    console.error('[Colonnes Lances]', e)
  }
  return 0
}

export const dwScenesHost: HostPart = (op, args, d) => {
  if (op === 'dwfx') return spearFx(Number(args[0]), { x: Number(args[1]), z: Number(args[2]) }, d)
  if (op === 'dwfxwait') return import('../spearFlightScreen').then((m) => m.spearFxDone()).then(() => 0, () => 0)
  if (op === 'dwspear') return spearPillar(args.map(String), d)
  if (!op.startsWith('dwshadow') && op !== 'dwhold' && op !== 'dwlift') return null
  const dw = d.silent ? null : d.scene()?.distortion
  if (!dw) return 0
  const n = (i: number): number => Number(args[i])
  if (op === 'dwhold') dw.hold(n(0))
  else if (op === 'dwshadowend') dw.endShadow()
  else if (op === 'dwlift') return dw.lift(n(0), n(1), n(2), (n(3) * 1000) / 30).then(() => 0)
  else {
    const gone = dw.shadow(n(0))
    if (args[1]) return gone.then(() => (dw.endShadow(), 0))
  }
  return 0
}
