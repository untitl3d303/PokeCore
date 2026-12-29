// Boîte à Poffins de Platine côté jeu : commandes des scripts (don, places), fenêtre de la boîte, manger.
import { GEN3_NATURES } from './daycare'
import { conditionsOf } from '@shared/pokeblock'
import type { SaveData, StoredMon } from '@shared/mon'
import { eatPoffin, makePoffin, addPoffins, POFFIN_MAX, type Flavors, type Poffin } from '@shared/sinnohPoffin'
import { POFFIN_CASE_ITEM, type PoffinAsk, type PoffinData, type PoffinFed, type PoffinMon } from '@shared/sinnohPoffinBox'
import { BERRY_COUNT, FIRST_BERRY_DS } from '@shared/sinnohBerries'
import { itemFromDs } from '@shared/sinnohItems'
import { START_FRIENDSHIP } from './evolve'
import { gameDex } from './gameData'
import { loadGameNames, speciesName } from './frNames'
import { loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { sinnohBattleSprites } from './sinnohMonImage'
import { isJohto, isSinnoh } from './sinnohPlay'
import { gen7Icon, isGen7Num } from './n3ds/stills'
import { dsMonIcon } from './nds/dsSprites'
import { poffinArt, poffinTexts } from './nds/gen4/gen4PoffinGfx'
import type { NdsRom } from './nds/ndsRom'
import { poffinCook } from './sinnohPoffinCook'
import type { CookDone, CookOpen } from '@shared/sinnohPoffinBox'

const platinum = async (): Promise<NdsRom | null> => (isSinnoh() && !isJohto() ? platinumRom() : null)
const boxOf = (save: SaveData): Poffin[] => (save.sinnohPoffins ??= [])

const hasBerry = (save: SaveData): boolean =>
  Array.from({ length: BERRY_COUNT }, (_, i) => `item:${itemFromDs(FIRST_BERRY_DS + i)}`).some((k) => (save.items[k] ?? 0) > 0)

/** Commandes « story » des scripts ; null = pas un sujet d'ici. */
export async function poffinService(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (!op.startsWith('poffin')) return null
  if (!(await platinum())) return 0
  const size = save.sinnohPoffins?.length ?? 0
  if (op === 'poffincheck') return !hasBerry(save) ? 1 : size >= POFFIN_MAX ? 2 : 0
  if (op === 'poffinroom') return size < POFFIN_MAX ? 1 : 0
  if (op === 'poffinfree') return POFFIN_MAX - size
  if (op !== 'poffingive') return null
  // cinq saveurs (épicé, sec, sucré, amer, acide) puis le lissé
  const p = makePoffin(a.slice(0, 5) as Flavors, a[5], Math.random)
  if (!addPoffins(boxOf(save), p, 1)) return 0
  await writeSave(save)
  return 1
}

async function team(rom: NdsRom, save: SaveData): Promise<PoffinMon[]> {
  const names = await loadGameNames()
  return Promise.all(
    save.party
      .filter((m) => m.egg === undefined)
      .map(async (m) => {
        const num = gameDex.species.get(m.species).num
        const front = (await sinnohBattleSprites(num, !!m.shiny).catch(() => null))?.front ?? null
        return { uid: m.uid, name: m.nickname ?? speciesName(names, m.species) ?? m.species, icon: isGen7Num(num) ? (gen7Icon(num) ?? '') : dsMonIcon(rom, num), front, cond: conditionsOf(m) }
      })
  )
}

/** Un {#Mon} mange le Poffin n° `at` : partie modifiée sur place ; `changes` = null si refusé. */
export function feed(box: Poffin[], mon: StoredMon, at: number): { refused: boolean; taste: number; up: boolean[] } | null {
  const p = box[at]
  if (!p || mon.egg !== undefined) return null
  const out = eatPoffin(conditionsOf(mon), mon.friendship ?? START_FRIENDSHIP, Math.max(0, GEN3_NATURES.indexOf(mon.nature)), p)
  const up = Object.values(out.changes).map((v) => v > 0)
  if (out.refused) return { refused: true, taste: out.taste, up }
  mon.cond = out.conditions
  mon.friendship = out.friendship
  box.splice(at, 1)
  return { refused: false, taste: out.taste, up }
}

export async function poffinScreen(ask: PoffinAsk): Promise<PoffinData | PoffinFed | Poffin[] | CookOpen | CookDone | boolean | null> {
  try {
    const rom = await platinum()
    if (!rom || !ask) return null
    if (ask.kind === 'cookOpen' || ask.kind === 'cookStart' || ask.kind === 'cookEnd') return await poffinCook(rom, ask)
    const save = await loadSave()
    if ((save.items[`item:${POFFIN_CASE_ITEM}`] ?? 0) < 1) return null
    const box = boxOf(save)
    if (ask.kind === 'open') return { art: poffinArt(rom), box, team: await team(rom, save) }
    if (ask.kind === 'trash') {
      if (!box[ask.at]) return null
      box.splice(ask.at, 1)
      await writeSave(save)
      return box
    }
    const mon = save.party.find((m) => m.uid === ask.uid)
    if (!mon) return null
    const done = feed(box, mon, ask.at)
    if (!done) return null
    const mons = await team(rom, save)
    const name = mons.find((m) => m.uid === mon.uid)?.name ?? ''
    const t = poffinTexts(rom)
    const lines = done.refused ? [t.refused] : [t.eaten[done.taste + 1].replace('{m}', name), ...t.up.filter((_, i) => done.up[i])]
    if (!done.refused) {
      if (lines.length === 1) lines.push(t.nothing)
      await writeSave(save)
    }
    return { refused: done.refused, lines, box, team: mons }
  } catch (e) {
    console.error('[Poffins]', e)
    return null
  }
}
