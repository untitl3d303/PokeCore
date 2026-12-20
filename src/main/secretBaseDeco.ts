// Décorations des bases secrètes : inventaire (possédées, posées comprises) et pose, dans la sauvegarde.
import type { SpecialResult } from '@shared/daycare'
import { PERM, type DecorDef } from '@shared/decorations'
import { SB_API } from '@shared/secretBase'
import { readDecor } from './gbaDecor'
import { activeReader } from './romSpecials'
import { loadSave, writeSave } from './saveStore'

const MAX_EACH = 99

export async function decorCatalog(): Promise<DecorDef[]> {
  const r = await activeReader()
  return (r && readDecor(r)) || []
}

// Ajoute une décoration à l'inventaire (adddecoration, achats) : faux si le joueur en a déjà trop.
export async function giveDecor(id: number): Promise<boolean> {
  const save = await loadSave()
  const inv = (save.decorInv ??= {})
  if ((inv[id] ?? 0) >= MAX_EACH || id < 1) return false
  inv[id] = (inv[id] ?? 0) + 1
  await writeSave(save)
  return true
}

// Reste-t-il de la place pour cette décoration (CheckDecorationSpace) : moins de 99 exemplaires
export async function decorRoom(id: number): Promise<boolean> {
  return id >= 1 && ((await loadSave()).decorInv?.[id] ?? 0) < MAX_EACH
}

export async function hasDecor(id: number): Promise<boolean> {
  return ((await loadSave()).decorInv?.[id] ?? 0) > 0
}

// a, b : voir shared/secretBase. deco -> catalogue + inventaire + posées (JSON dans la 1re chaîne)
export async function decoApi(id: number, a: number, b: number): Promise<SpecialResult | null> {
  if (id === SB_API.deco) {
    const save = await loadSave()
    return { result: 1, str: { 0: JSON.stringify({ catalog: await decorCatalog(), inv: save.decorInv ?? {}, placed: save.secretBase?.deco ?? [], room: save.roomDeco?.deco ?? [], roomMap: save.roomDeco ? { group: save.roomDeco.group, index: save.roomDeco.index } : null }) } }
  }
  if (id === SB_API.stock) {
    // liste d'un marchand : numéros u16 jusqu'à 0, à l'adresse de la ROM donnée par le script
    const r = await activeReader()
    if (!r || !r.isPtr(a)) return { result: 0, str: { 0: '[]' } }
    const ids: number[] = []
    for (let o = r.off(a); ids.length < 40; o += 2) {
      const v = r.u16(o)
      if (v === 0) break
      ids.push(v)
    }
    return { result: 1, str: { 0: JSON.stringify(ids) } }
  }
  if (id === SB_API.buy) {
    const def = (await decorCatalog()).find((d) => d.id === a)
    if (!def) return { result: 0 }
    const save = await loadSave()
    if (save.money < def.price) return { result: 0 } // pas assez d'argent
    if ((save.decorInv?.[a] ?? 0) >= MAX_EACH) return { result: 2 } // déjà trop
    save.money -= def.price
    ;(save.decorInv ??= {})[a] = (save.decorInv[a] ?? 0) + 1
    await writeSave(save)
    return { result: 1 }
  }
  if (id === SB_API.put) {
    // pose : a = décoration, b = x | y << 16 (la carte a déjà vérifié la place)
    const save = await loadSave()
    const sb = save.secretBase
    if (!sb) return { result: 0 }
    const placed = sb.deco ?? []
    if ((save.decorInv?.[a] ?? 0) <= placed.filter((p) => p.id === a).length + (save.roomDeco?.deco.filter((p) => p.id === a).length ?? 0)) return { result: 0 } // le stock est partagé avec la chambre
    sb.deco = [...placed, { id: a, x: b & 0xffff, y: (b >> 16) & 0xffff }]
    await writeSave(save)
    return { result: 1 }
  }
  if (id === SB_API.take) {
    // retrait : a = x, b = y de l'ancre | numéro de la décoration << 16 (0 = n'importe laquelle : ancienne forme)
    const save = await loadSave()
    const sb = save.secretBase
    if (!sb?.deco) return { result: 0 }
    const before = sb.deco.length
    const deco = b >>> 16
    const y = b & 0xffff
    sb.deco = sb.deco.filter((p) => !(p.x === a && p.y === y && (deco === 0 || p.id === deco)))
    await writeSave(save)
    return { result: before - sb.deco.length }
  }
  if (id === SB_API.roomPut) {
    // pose dans la chambre : a = décoration | groupe << 8 | carte << 16, b = x | y << 16 (poupées et coussins seulement)
    const did = a & 0xff
    const group = (a >> 8) & 0xff
    const index = (a >> 16) & 0xff
    const def = (await decorCatalog()).find((d) => d.id === did)
    if (!def || def.perm !== PERM.sprite) return { result: 0 }
    const save = await loadSave()
    const room = save.roomDeco && save.roomDeco.group === group && save.roomDeco.index === index ? save.roomDeco : { group, index, deco: [] }
    const used = (save.secretBase?.deco ?? []).filter((p) => p.id === did).length + room.deco.filter((p) => p.id === did).length
    if ((save.decorInv?.[did] ?? 0) <= used) return { result: 0 }
    room.deco = [...room.deco, { id: did, x: b & 0xffff, y: (b >> 16) & 0xffff }]
    save.roomDeco = room
    await writeSave(save)
    return { result: 1 }
  }
  if (id === SB_API.roomTake) {
    // retrait dans la chambre : a = x, b = y | numéro << 16
    const save = await loadSave()
    const room = save.roomDeco
    if (!room) return { result: 0 }
    const before = room.deco.length
    const did = b >>> 16
    const y = b & 0xffff
    room.deco = room.deco.filter((p) => !(p.x === a && p.y === y && (did === 0 || p.id === did)))
    await writeSave(save)
    return { result: before - room.deco.length }
  }
  return null
}
