// Sceaux côté jeu : commandes des scripts (compter, donner), éditeur du PC et étal du marché.
import { SEAL_COUNT, SEAL_MAX, CAPSULES, CAPSULE_SEALS, emptySeals, giveSeal, inCapsule, pruneSeals, sealTotal, sealsOf, uniqueSeals, wornSeals, type SealAsk, type SealArt, type SealBought, type SealEdit, type SealSave, type SealStall } from '@shared/sinnohSeals'
import type { SaveData } from '@shared/mon'
import { gameDex } from './gameData'
import { loadGameNames, speciesName } from './frNames'
import { loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { gen7Icon, isGen7Num } from './n3ds/stills'
import { dsMonIcon } from './nds/dsSprites'
import { isSinnoh } from './sinnohPlay'
import { readGen4Seals, sealImages } from './nds/gen4/gen4Seals'
import { sealPuffs } from './nds/gen4/gen4SealFx'
import type { PlacedSeal } from '@shared/sinnohSeals'
import type { SealPuff } from '@shared/sinnohSealPuffs'

/** Commandes « story » des scripts ; null = pas un sujet d'ici. La partie est modifiée sur place. */
export function sealService(op: string, a: number[], save: SaveData): number | Promise<number> | null {
  if (!op.startsWith('seal')) return null
  if (op === 'sealnameindex') return platinumRom().then((rom) => (rom ? readGen4Seals(rom).kinds[a[0]]?.name ?? 0 : 0))
  const s = sealsOf(save)
  if (op === 'sealcount') return a[0] >= 1 && a[0] <= SEAL_COUNT ? sealTotal(s, a[0]) : 0
  if (op === 'sealunique') return uniqueSeals(s)
  let out = 0
  if (op === 'sealgive') out = giveSeal(s, a[0], a[1]) ? 1 : 0
  else if (op === 'sealrandom') { // HeartGold : un sceau au hasard (ni lettres à partir de « ? »), autre que ceux de `a`
    const open = Array.from({ length: 77 }, (_, i) => i + 1).filter((n) => !a.includes(n) && sealTotal(s, n) < SEAL_MAX)
    out = open[Math.floor(Math.random() * open.length)] ?? 0
    if (out) giveSeal(s, out, 1)
  } else return null
  save.seals = s
  return out
}

/** Capsule de chaque {#Mon} de l'équipe qui en porte une (les autres : envoi ordinaire). */
export function wornByUid(save: SaveData): Record<string, PlacedSeal[]> {
  return Object.fromEntries(save.party.map((m) => [m.uid, wornSeals(save, m.uid)]).filter(([, s]) => s.length))
}

/** Sauvegarde venue de l'éditeur : acceptée si aucun sceau n'est apparu ni disparu. */
export function mergeSeals(save: SaveData, next: SealSave): boolean {
  const was = sealsOf(save)
  if (next?.capsules?.length !== CAPSULES || next.capsules.some((c) => c.length > CAPSULE_SEALS)) return false
  for (let n = 0; n <= SEAL_COUNT; n++) if ((next.owned[n] ?? 0) < 0 || sealTotal(next, n) !== sealTotal(was, n)) return false
  if (next.capsules.some((c) => c.some((p) => !(p.seal >= 1 && p.seal <= SEAL_COUNT)))) return false
  const out: SealSave = { ...emptySeals(), owned: next.owned, capsules: next.capsules.map((c) => c.map((p) => ({ seal: p.seal, ...inCapsule(p.x, p.y) }))) }
  const taken = new Set<number>()
  for (const [uid, at] of Object.entries(next.worn)) {
    if (!out.capsules[at]?.length || taken.has(at)) continue
    out.worn[uid] = at
    taken.add(at)
  }
  save.seals = out
  pruneSeals(save)
  return true
}

async function art(): Promise<SealArt | null> {
  const rom = isSinnoh() ? await platinumRom() : null
  if (!rom) return null
  const d = readGen4Seals(rom)
  return { ...sealImages(rom), names: d.names, texts: d.texts }
}

export async function sealScreen(ask: SealAsk): Promise<SealEdit | SealStall | SealBought | SealPuff[] | boolean | null> {
  try {
    const rom = isSinnoh() ? await platinumRom() : null
    if (!rom || !ask) return null
    if (ask.kind === 'effect') return sealPuffs(rom, ask.seals)
    const save = await loadSave()
    if (ask.kind === 'save') {
      if (!mergeSeals(save, ask.seals)) return false
      await writeSave(save)
      return true
    }
    const data = readGen4Seals(rom)
    if (ask.kind === 'edit') {
      const names = await loadGameNames()
      const team = save.party.filter((m) => m.egg === undefined).map((m) => ({ uid: m.uid, name: m.nickname ?? speciesName(names, m.species) ?? m.species, icon: isGen7Num(gameDex.species.get(m.species).num) ? (gen7Icon(gameDex.species.get(m.species).num) ?? '') : dsMonIcon(rom, gameDex.species.get(m.species).num) }))
      return { art: (await art())!, seals: sealsOf(save), team }
    }
    const stall = data.stalls[ask.day] ?? data.stalls[0]
    const s = sealsOf(save)
    if (ask.kind === 'stall') return { art: (await art())!, items: stall.map((seal) => ({ seal, price: data.kinds[seal].price, have: sealTotal(s, seal) })), money: save.money }
    if (!stall.includes(ask.seal) || !(ask.qty >= 1)) return null
    const cost = data.kinds[ask.seal].price * ask.qty
    if (cost > save.money) return { ok: false, why: 'money' }
    if (!giveSeal(s, ask.seal, ask.qty)) return { ok: false, why: 'full' }
    save.money -= cost
    save.seals = s
    await writeSave(save)
    return { ok: true, money: save.money, have: sealTotal(s, ask.seal) }
  } catch (e) {
    console.error('[sceaux]', e)
    return null
  }
}
