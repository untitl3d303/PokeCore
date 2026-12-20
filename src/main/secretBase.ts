// Bases secrètes (Émeraude) : la base du joueur dans la sauvegarde (champ optionnel, anciennes parties intactes).
import type { SpecialResult } from '@shared/daycare'
import { SB_API, type SecretBaseSave } from '@shared/secretBase'
import { loadSave, writeSave } from './saveStore'
import { SHOW_KINDS } from '@shared/secretBaseFx'
import { decoApi } from './secretBaseDeco'
import { showText } from './gbaSbShow'
import { activeReader } from './romSpecials'

// a, b : voir shared/secretBase (set : a = base | groupe << 8 | carte << 16, b = x | y << 16)
export async function secretBaseApi(id: number, a: number, b: number): Promise<SpecialResult | null> {
  if (id === SB_API.has) return { result: (await loadSave()).secretBase?.id ?? 0 }
  if (id === SB_API.pos) {
    const sb = (await loadSave()).secretBase
    return { result: sb ? sb.x | (sb.y << 16) : 0 }
  }
  if (id === SB_API.map) {
    const sb = (await loadSave()).secretBase
    return { result: sb ? sb.group | (sb.index << 8) : 0 }
  }
  if (id === SB_API.set) {
    const save = await loadSave()
    const base: SecretBaseSave = { id: a & 0xff, group: (a >> 8) & 0xff, index: (a >> 16) & 0xff, x: b & 0xffff, y: (b >> 16) & 0xffff }
    if (base.id === 0) return { result: 0 }
    save.secretBase = { ...base, deco: save.secretBase?.id === base.id ? save.secretBase.deco : undefined }
    await writeSave(save)
    return { result: 1 }
  }
  if (id === SB_API.clear) {
    const save = await loadSave()
    if (save.secretBase) {
      delete save.secretBase // les décorations restent dans l'inventaire : jamais rien de perdu
      await writeSave(save)
    }
    return { result: 1 }
  }
  if (id === SB_API.show) {
    // texte d'une télévision ou d'un trophée (a = rang dans SHOW_KINDS) ; absent = rien à afficher
    const r = await activeReader()
    const text = r ? showText(r, SHOW_KINDS[a]) : null
    return { result: text ? 1 : 0, str: { 0: text ?? '' } }
  }
  return decoApi(id, a, b)
}
