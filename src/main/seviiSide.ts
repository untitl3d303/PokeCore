// Specials des Îles Sevii qui lisent la sauvegarde ou la ROM (voir shared/seviiSide).
import type { SpecialResult } from '@shared/daycare'
import { internalOf } from '@shared/dexOrder'
import { leadIndex } from '@shared/partySpecials'
import { blTargets, romLiterals } from '@shared/romScan'
import { CAPE_BRINK_MOVE, LORELEI_DOLLS, RESORT_SAMPLE, ULTIMATE, VAR_RESORT_MON, VAR_RESORT_REWARD, VAR_RESORT_STEPS, resortDraw } from '@shared/seviiSide'
import type { Reader } from './gbaMaps'
import { activeReader, specialFunc } from './romSpecials'
import { loadGameNames, speciesName } from './frNames'
import { gameDex } from './gameData'
import { loadSave } from './saveStore'

// Table des 6 belles récompenses : citée par la fonction du special ou l'une de ses sous-fonctions (6 numéros d'objets u16).
export function readResortRewards(r: Reader): number[] {
  const fn = specialFunc(r, RESORT_SAMPLE)
  if (fn === null) return []
  for (const f of [fn, ...blTargets(r.rom, fn, 0x80)]) {
    for (const lit of romLiterals(r.rom, f, 40)) {
      if (lit & 1 || !r.isPtr(lit)) continue
      const items = Array.from({ length: 6 }, (_, i) => r.u16(r.off(lit) + i * 2))
      if (items.every((n) => n > 0 && n < 375) && new Set(items).size === 6) return items
    }
  }
  return []
}

// v8004 = monstre déjà demandé (VAR_0x4036) pour la Résidence Superbe.
export async function seviiSideSpecial(id: number, v8004: number): Promise<SpecialResult | null> {
  if (id !== CAPE_BRINK_MOVE && id !== RESORT_SAMPLE && id !== LORELEI_DOLLS) return null
  const save = await loadSave()
  if (id === LORELEI_DOLLS) return { result: save.hofClears ?? (save.hallOfFame ? 1 : 0) }
  const names = await loadGameNames()
  if (id === CAPE_BRINK_MOVE) {
    const slot = leadIndex(save.party)
    const lead = save.party[slot]
    const u = lead && lead.egg === undefined ? ULTIMATE.find((x) => x.species === gameDex.species.get(lead.species).num) : undefined
    if (!lead || !u || (lead.friendship ?? 70) < 255) return { result: 0 }
    const move = gameDex.moves.all().find((m) => m.num === u.move)
    return { result: 1, vars: { 0x8005: u.tutor, 0x8006: lead.moves.length, 0x8007: slot }, str: { 1: names?.moves[u.move] || move?.name || '' } }
  }
  const order = names?.dexOrder
  const nameOf = (internal: number): string => {
    const sp = gameDex.species.all().find((s) => s.num > 0 && !s.forme && internalOf(order, s.num) === internal)
    return sp ? speciesName(names, sp.id) || sp.name : ''
  }
  if (v8004 > 0 && v8004 !== 0xffff) return { result: 0, str: { 0: nameOf(v8004) } }
  const r = await activeReader()
  const seen = save.dex.seen.filter((n) => n > 0 && n <= 386).map((n) => internalOf(order, n)).filter((n) => n > 0)
  const draw = resortDraw(seen, r ? readResortRewards(r) : [], Math.random)
  return { result: 0, vars: { [VAR_RESORT_MON]: draw.mon, [VAR_RESORT_REWARD]: draw.reward, [VAR_RESORT_STEPS]: 0 }, str: { 0: nameOf(draw.mon) } }
}
