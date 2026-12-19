// Bases secrètes d'Émeraude (hôte du renderer) : entrée, création, sortie, déménagement.
// Les scripts de la ROM (question « utiliser la capacité ? », « ici ? ») tournent tels quels ; ce fichier fournit leurs specials.
import type { DynamicWarp } from '@shared/dynamicWarp'
import type { SpecialCtx } from '@shared/scriptVm'
import type { TransitionRequest } from '@shared/transition'
import { tr } from '@shared/lang/tr'
import { ROAMER_API } from '@shared/postLeague'
import { baseMapIndex, EM_SB, isBaseMap, SB_API, SB_GROUP, spotOfClosed, spotOfOpen, VAR_INIT_SECRET_BASE, type SecretBaseSave } from '@shared/secretBase'

export interface SbDeps {
  silent: boolean
  here: () => { group: number; index: number } | undefined
  warp: (req: TransitionRequest) => Promise<void>
  saveDynamic: (w: DynamicWarp) => void
  dynamic: () => DynamicWarp | null
  setMetatile: (x: number, y: number, id: number, impassable: boolean) => void
  behaviorAt: (x: number, y: number) => number
  from: () => { group: number; index: number } | null
}

const api = (code: number, a = 0, b = 0): Promise<{ result: number; str?: Record<number, string> } | null> => window.api.daycareSpecial(code, a, b)

// Emplacement en cours (case de la ROM touchée par le joueur) : posé par l'hôte avant de lancer le script d'entrée
let cur: { x: number; y: number; id: number } | null = null
export const sbBegin = (x: number, y: number, id: number): void => {
  cur = { x, y, id }
}

export async function sbBase(): Promise<SecretBaseSave | null> {
  const id = (await api(SB_API.has))?.result ?? 0
  if (!id) return null
  const pos = (await api(SB_API.pos))?.result ?? 0
  const map = (await api(SB_API.map))?.result ?? 0
  return { id, x: pos & 0xffff, y: (pos >> 16) & 0xffff, group: map & 0xff, index: (map >> 8) & 0xff }
}

async function leaveTo(base: { group: number; index: number; x: number; y: number } | null, d: SbDeps): Promise<void> {
  const dyn = d.dynamic()
  const to = base
    ? { group: base.group, index: base.index, x: base.x, y: base.y + 1 } // devant l'emplacement
    : dyn && dyn.warpId === 255 ? { group: dyn.group, index: dyn.map, x: dyn.x, y: dyn.y } : null
  const back = to ?? (d.from() ? { group: d.from()!.group, index: d.from()!.index, x: -1, y: -1 } : null)
  if (!back) return
  if (back.x < 0) await d.warp({ kind: 'warp', group: back.group, index: back.index, warpId: 0, x: 0, y: 0 })
  else await d.warp({ kind: 'pos', group: back.group, index: back.index, x: back.x, y: back.y })
}

// Déménager : la base disparaît (décorations gardées), on ressort devant l'emplacement
export async function sbMoveOut(d: SbDeps): Promise<void> {
  const base = await sbBase()
  await api(SB_API.clear)
  await leaveTo(base, d)
}

// Entrer dans la base ouverte du joueur (on la retient comme sortie : la porte dynamique de la carte de base y revient).
export async function sbEnterOwned(vars: Record<number, number>, d: SbDeps): Promise<boolean> {
  const base = await sbBase()
  const here = d.here()
  if (!base || !here || !cur || cur.id !== base.id) return false
  vars[VAR_INIT_SECRET_BASE] = 1 // pas de question « ici ? » : c'est déjà ma base
  d.saveDynamic({ group: here.group, map: here.index, warpId: 255, x: cur.x, y: cur.y + 1 })
  await d.warp({ kind: 'warp', group: SB_GROUP, index: baseMapIndex(base.id), warpId: 0, x: 0, y: 0 })
  return true
}

// Entrer dans la base d'un ami : même porte, sortie retenue devant son emplacement (c'est aussi ce qui dit chez qui on est).
export async function sbEnterFriend(base: SecretBaseSave, vars: Record<number, number>, d: SbDeps): Promise<boolean> {
  vars[VAR_INIT_SECRET_BASE] = 1 // pas de question « ici ? »
  d.saveDynamic({ group: base.group, map: base.index, warpId: 255, x: base.x, y: base.y + 1 })
  await d.warp({ kind: 'warp', group: SB_GROUP, index: baseMapIndex(base.id), warpId: 0, x: 0, y: 0 })
  return true
}

// À l'arrivée sur une carte : l'entrée de la base du joueur reste ouverte ; dans une base, la sortie est toujours connue.
export async function sbOnMapEnter(width: number, attr: number[] | undefined, d: SbDeps, friends: SecretBaseSave[] = []): Promise<void> {
  const here = d.here()
  if (!here) return
  const base = await sbBase()
  if (isBaseMap(here.group, here.index)) {
    const dyn = d.dynamic()
    if (!dyn || dyn.group === SB_GROUP) {
      if (base) d.saveDynamic({ group: base.group, map: base.index, warpId: 255, x: base.x, y: base.y + 1 })
    }
    return
  }
  if (!attr) return
  for (const b of [...(base ? [base] : []), ...friends]) {
    if (b.group !== here.group || b.index !== here.index) continue
    const spot = spotOfClosed((attr[b.y * width + b.x] ?? 0) & 0x1ff)
    if (spot) d.setMetatile(b.x, b.y, spot.openBlock, true)
  }
}

export const isOpenSpotHere = (behavior: number): boolean => !!spotOfOpen(behavior)

// Specials de la ROM (index d'Émeraude)
export async function secretBaseHostSpecial(id: number, ctx: SpecialCtx | undefined, d: SbDeps): Promise<number> {
  const vars = ctx?.vars ?? {}
  switch (id) {
    case EM_SB.has:
      return (await api(SB_API.has))?.result ? 1 : 0
    case EM_SB.otherOwner:
      return 0
    case EM_SB.typeInFront: {
      // type de l'emplacement touché (grotte, arbre, buisson) selon le comportement de la case
      vars[0x8007] = cur ? (spotOfClosed(d.behaviorAt(cur.x, cur.y))?.type ?? spotOfOpen(d.behaviorAt(cur.x, cur.y))?.type ?? 0) : 0
      return 0
    }
    case EM_SB.setPlayer: {
      const here = d.here()
      if (!cur || !here) return 0
      await api(SB_API.set, cur.id | (here.group << 8) | (here.index << 16), cur.x | (cur.y << 16))
      const spot = spotOfClosed(d.behaviorAt(cur.x, cur.y))
      if (spot) d.setMetatile(cur.x, cur.y, spot.openBlock, true) // l'entrée s'ouvre (vigne, buisson écarté, grotte)
      return 0
    }
    case EM_SB.enter: {
      // fondu puis entrée : la carte d'ici est retenue comme sortie
      const here = d.here()
      if (d.silent || !cur || !here) return 0
      d.saveDynamic({ group: here.group, map: here.index, warpId: 255, x: cur.x, y: cur.y + 1 })
      await d.warp({ kind: 'warp', group: SB_GROUP, index: baseMapIndex(cur.id), warpId: 0, x: 0, y: 0 })
      return 0
    }
    case EM_SB.newlyCreated:
    case EM_SB.initDeco:
      return 0
    case EM_SB.clearLeave:
    case EM_SB.moveOut: {
      // « Non » à la première question, ou « Déménager » au PC : la base disparaît, les décorations restent possédées
      if (d.silent) return 0
      await sbMoveOut(d)
      return 0
    }
    case EM_SB.moveOutside: {
      // Déménager depuis l'emplacement : la base disparaît, l'entrée se referme si elle est ici
      const base = await sbBase()
      await api(SB_API.clear)
      const here = d.here()
      if (base && here && base.group === here.group && base.index === here.index) {
        const spot = spotOfClosed(d.behaviorAt(base.x, base.y))
        if (spot) d.setMetatile(base.x, base.y, spot.closedBlock, true)
      }
      return 0
    }
    case EM_SB.nearbyName: {
      // nom du lieu de la base actuelle ({STR_VAR_1})
      const base = await sbBase()
      if (base && ctx) ctx.buffers[0] = (await api(ROAMER_API.mapName, base.group, base.index))?.str?.[0] ?? tr('ici', 'here')
      return 0
    }
    default:
      return 0
  }
}
