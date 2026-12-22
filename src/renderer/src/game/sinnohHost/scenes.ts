// Mise en scène : cartes, personnages, caméra, apparences : ce que la fenêtre fait pour les scripts de Sinnoh.
import { sinnohZone } from '@shared/sinnoh'
import type { Direction } from '@shared/maps'
import type MapScene from '../MapScene'
import type { HostPart } from './types'

let before: MapScene | null = null // scène quittée par le changement de carte du script

export const scenesHost: HostPart = (op, args, d) => {
  if (op === 'prevzone') {
    const from = d.from?.()
    return from ? sinnohZone(from.group, from.index) : 0
  }
  if (op === 'floorsabove') return d.ground?.() ? 1 : 0
  if (op === 'prewarp') {
    before = d.scene()
    if (!d.silent) before?.setScriptHold(true) // levé à la fin du script (GameView)
    return 0
  }
  // Monde Distorsion : 2 = dalle ou ascenseur du même étage ; 1 = départ vers un autre étage
  if (op === 'dw') {
    if (d.silent || args[0] !== 2) return 0
    return (d.scene()?.distortion?.ride(args[1] as number, args[2] as number) ?? Promise.resolve()).then(() => 0)
  }
  if (op !== 'arrive') return null
  if (d.silent) return 0
  return arrive(d.scene, args[0] as Direction)
}

// Le script continue sur la nouvelle carte : attendre qu'elle soit là, y bloquer le joueur jusqu'à la fin du script.
async function arrive(scene: () => MapScene | null, dir: Direction): Promise<number> {
  for (let i = 0; i < 500; i++) {
    const s = scene()
    if (s && s !== before && s.isReady()) {
      s.turnObject(255, dir)
      return 1
    }
    if (s && s === before && !s.isWarping()) return 0 // changement de carte refusé
    await new Promise((done) => setTimeout(done, 20))
  }
  return 0
}
