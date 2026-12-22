// Specials de Rouge Feu / Vert Feuille joués par l'hôte : Îles Écume, téléporteur de Léo, lumières, diplôme,
// secousse d'écran, fossiles du musée.
import { capWait } from '@shared/scriptGuards'
import {
  cableSteps, FORCE_SURF, housingSteps, KANTO_HOST_SPECIALS, LEAGUE_LIGHT, SEAFOAM_DUMP, SHOW_DIPLOMA,
  TELEPORT_CABLE, TELEPORT_HOUSING, type DiplomaPage, type TileStep
} from '@shared/kantoSpecials'
import type { SpecialCtx } from '@shared/scriptVm'
import { FOSSIL_CLOSE, FOSSIL_OPEN, fossilPlace, SHAKE_SCREEN, type FossilPic } from '@shared/kantoServices'
import { shakeParams } from '@shared/hoennScenes'
import type MapScene from './MapScene'

export interface KantoDeps {
  silent: boolean
  scene: () => MapScene | null
  setMetatile: (x: number, y: number, id: number) => void // bloc solide posé sur la carte
  startLight: (flags: Set<number> | undefined) => void
  diploma: (page: DiplomaPage) => Promise<void>
  fanfare: (song: number) => void
  fossil: (pic: FossilPic | null) => void // null = image fermée
}

export const isKantoHostSpecial = (id: number): boolean => KANTO_HOST_SPECIALS.includes(id)

// Animation de blocs autour du joueur : sans attente (comme la tâche du jeu), abandonnée si la carte change.
function animate(d: KantoDeps, steps: TileStep[]): void {
  const sc = d.scene()
  const pos = sc?.getTile()
  if (!sc || !pos) return
  for (const s of steps)
    window.setTimeout(() => {
      if (d.scene() === sc) for (const t of s.tiles) d.setMetatile(pos.x + t.dx, pos.y + t.dy, t.id)
    }, (s.frame * 1000) / 60)
}

export async function kantoHostSpecial(id: number, ctx: SpecialCtx | undefined, d: KantoDeps): Promise<number> {
  if (id === LEAGUE_LIGHT) d.startLight(ctx?.flags) // aussi en silence : le script de la carte la lance à l'arrivée
  if (d.silent) return 0
  if (id === FORCE_SURF) d.scene()?.forceSurf()
  if (id === SEAFOAM_DUMP) await capWait(d.scene()?.dismountNorth(), 5000, 'seafoam')
  if (id === TELEPORT_HOUSING) animate(d, housingSteps(ctx?.vars[0x8004] ?? 0))
  if (id === TELEPORT_CABLE) animate(d, cableSteps())
  if (id === FOSSIL_OPEN) {
    const r = await window.api.daycareSpecial(FOSSIL_OPEN, ctx?.vars[0x8004] ?? 0, 0)
    const png = r?.str?.[0]
    if (png) d.fossil({ png, ...fossilPlace(ctx?.vars[0x8005] ?? 10, ctx?.vars[0x8006] ?? 3) })
  }
  if (id === FOSSIL_CLOSE) d.fossil(null)
  if (id === SHAKE_SCREEN) {
    const p = shakeParams(ctx?.vars[0x8004] ?? 0, ctx?.vars[0x8005] ?? 0, ctx?.vars[0x8006] ?? 8, ctx?.vars[0x8007] ?? 3)
    await capWait(d.scene()?.shakeScreen(p.ms, p.intensity), 5000, 'shake')
  }
  if (id === SHOW_DIPLOMA) {
    const r = await window.api.daycareSpecial(SHOW_DIPLOMA, 0, 0)
    const page = r?.str?.[0]
    if (page) {
      const data = JSON.parse(page) as DiplomaPage
      if (data.fanfare) d.fanfare(data.fanfare)
      await capWait(d.diploma(data), 65000, 'diploma')
    }
  }
  return 0
}
