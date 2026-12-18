// Coffret à blocs : liste, détail, jeter, donner à un monstre (conditions dans la sauvegarde). Règles : shared/pokeblock.ts.
import { tr } from '@shared/lang/tr'
import type { SaveData, StoredMon } from '@shared/mon'
import { BLOCK_MAX, COLOR_COUNT, blockFeel, blockLevel, conditionsOf, giveBlock, type Pokeblock } from '@shared/pokeblock'
import { POKEBLOCK_CASE_KEY, type BlockCaseView, type BlockGiveResult, type BlockLine, type BlockMonLine } from '@shared/pokeblockCase'
import { NATURE_ORDER } from '@shared/safariEm'
import { itemLabel } from './bagUse'
import { gameDex } from './gameData'
import { loadGameNames, speciesName } from './frNames'
import { extractPokeblock, type PokeblockRom } from './gbaPokeblock'
import { activeReader } from './romSpecials'
import { loadSave, writeSave } from './saveStore'

const romOf = async (): Promise<PokeblockRom | null> => {
  const r = await activeReader()
  return r ? extractPokeblock(r) : null
}

// « Son sang-froid » -> « Sang-froid » : les textes français de la ROM sont des groupes « Son / Sa ... »
const bare = (s: string): string => {
  const t = s.replace(/^(son|sa|ses)\s+/i, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
export const natureIndex = (nature: string): number => Math.max(0, NATURE_ORDER.findIndex((n) => n.toLowerCase() === nature.toLowerCase()))

export function blockLine(b: Pokeblock, rom: PokeblockRom): BlockLine {
  return {
    color: b.color,
    name: rom.colors[Math.max(1, Math.min(COLOR_COUNT, b.color)) - 1],
    level: blockLevel(b),
    feel: blockFeel(b),
    flavors: b.flavors.flatMap((value, i) => (value > 0 ? [{ name: rom.flavors[i], value }] : []))
  }
}

export function buildBlockCase(save: SaveData, rom: PokeblockRom, names: Parameters<typeof speciesName>[0]): BlockCaseView {
  const party: BlockMonLine[] = save.party.map((m: StoredMon) => ({
    uid: m.uid,
    name: m.egg !== undefined ? tr('Oeuf', 'Egg') : (m.nickname ?? speciesName(names, m.species) ?? gameDex.species.get(m.species).name),
    level: m.level,
    dex: gameDex.species.get(m.species).num,
    shiny: m.shiny,
    egg: m.egg !== undefined,
    cond: conditionsOf(m)
  }))
  return { title: itemLabel(POKEBLOCK_CASE_KEY, names), blocks: (save.pokeblocks ?? []).map((b) => blockLine(b, rom)), max: BLOCK_MAX, conditions: rom.conditions.map(bare), party }
}

export async function blockCaseView(): Promise<BlockCaseView | null> {
  const rom = await romOf()
  if (!rom) return null
  return buildBlockCase(await loadSave(), rom, await loadGameNames())
}

// Jeter le bloc `slot`
export async function tossBlock(slot: number): Promise<BlockCaseView | null> {
  const save = await loadSave()
  if (!save.pokeblocks?.[slot]) return blockCaseView()
  save.pokeblocks.splice(slot, 1)
  await writeSave(save)
  return blockCaseView()
}

// Donner le bloc `slot` au monstre `uid` : conditions et lustre, ou refus si le lustre est plein (le bloc n'est pas perdu)
export function giveBlockTo(save: SaveData, slot: number, uid: string, rom: PokeblockRom, names: Parameters<typeof speciesName>[0]): BlockGiveResult {
  const block = save.pokeblocks?.[slot]
  const mon = save.party.find((m) => m.uid === uid)
  if (!block || !mon || mon.egg !== undefined) return { ok: false, message: tr('Impossible.', 'Cannot do that.') }
  const name = mon.nickname ?? speciesName(names, mon.species) ?? gameDex.species.get(mon.species).name
  const res = giveBlock(conditionsOf(mon), natureIndex(mon.nature), block)
  if (res.refused) return { ok: false, message: tr(`${name} n'en mangera plus.`, `${name} won't eat anymore.`) }
  mon.cond = res.conditions
  save.pokeblocks!.splice(slot, 1)
  const color = rom.colors[Math.max(1, Math.min(COLOR_COUNT, block.color)) - 1]
  const verb = res.gain === 0 ? tr('a mangé', 'ate') : res.gain > 0 ? tr('a mangé avec plaisir', 'happily ate') : tr('a mangé avec dégoût', 'disdainfully ate')
  return { ok: true, message: `${name} ${verb} ${color}.`, changes: res.changes }
}

export async function blockGive(slot: number, uid: string): Promise<BlockGiveResult> {
  const rom = await romOf()
  if (!rom) return { ok: false, message: '' }
  const save = await loadSave()
  const names = await loadGameNames()
  const res = giveBlockTo(save, slot, uid, rom, names)
  if (res.ok) await writeSave(save)
  return { ...res, view: buildBlockCase(save, rom, names) }
}
