// Dons des champions d'arène : le Méga-Bracelet au 3e badge, puis une gemme au choix par badge.
import { Dex } from '@pkmn/dex'
import { countBadges } from '@shared/coop/levelCap'
import { BRACELET_ITEM, BRACELET_KEY, giftsDue, megaKey } from '@shared/mega'
import type { MegaAfter, MegaOffer, MegaStoneChoice } from '@shared/megaApi'
import type { SaveData, StoredMon } from '@shared/mon'
import { LEGENDARY_MEGAS, megaRom, type MegaEntry } from './megaRom'

export const badgesOf = (save: Pick<SaveData, 'story' | 'region'>): number => countBadges((f) => save.story.flags.includes(f), save.region)

const ownedMons = (save: SaveData): StoredMon[] => [...save.party, ...save.pc.boxes.flat()].filter((m): m is StoredMon => !!m && m.egg === undefined)

/** numéros de la lignée : avant et après évolution */
export function family(species: string): number[] {
  const gen = Dex.forGen(7)
  let s = gen.species.get(species)
  while (s.prevo) s = gen.species.get(s.prevo)
  const out: number[] = []
  const walk = (name: string): void => {
    const x = gen.species.get(name)
    out.push(x.num)
    x.evos?.forEach(walk)
  }
  walk(s.name)
  return out
}

/** Gemmes proposées : celles des monstres de l'équipe, puis du PC, puis de ceux attrapés ; à défaut toutes. */
export function stoneChoices(save: SaveData, megas: MegaEntry[]): MegaEntry[] {
  const held = new Set(ownedMons(save).map((m) => m.heldItem))
  const free = megas.filter((m) => m.item && !LEGENDARY_MEGAS.includes(m.species) && !save.items[megaKey(m.item)] && !held.has(megaKey(m.item)))
  const out: MegaEntry[] = []
  const take = (nums: number[]): void => {
    for (const n of nums) for (const m of free) if (m.species === n && !out.includes(m)) out.push(m)
  }
  take(save.party.filter((m) => m.egg === undefined).flatMap((m) => family(m.species)))
  take(ownedMons(save).flatMap((m) => family(m.species)))
  if (out.length < 3) take(save.dex.caught)
  return out.length > 0 ? out : free
}

function offer(save: SaveData, bracelet: boolean): MegaOffer | null {
  const rom = megaRom()
  if (!rom) return null
  const due = giftsDue(badgesOf(save), save.megaGifts, !!save.items[BRACELET_KEY])
  const choices: MegaStoneChoice[] = due.stones ? stoneChoices(save, rom.megas).map((m) => ({ key: megaKey(m.item), name: rom.name(m.item), desc: rom.desc(m.item) })) : []
  const stones = choices.length ? due.stones : 0
  return bracelet || stones ? { bracelet, braceletName: rom.name(BRACELET_ITEM), stones, choices } : null
}

/**
 * Après un script. Le don vient quand un badge vient d'être gagné, ou quand le joueur reparle à un champion qui en a
 * déjà donné un. `on` : les trois conditions. Le champion est retenu même bouton éteint.
 */
export function afterScript(save: SaveData, req: MegaAfter, on: boolean): { offer: MegaOffer | null; changed: boolean } {
  const badges = badgesOf(save)
  const talk = req.talk ? `${save.region ?? 'kanto'}:${req.talk.group}:${req.talk.index}:${req.talk.object}` : null
  const rose = req.before >= 0 && badges > req.before
  let changed = false
  const state = (save.megaGifts ??= { stones: 0 })
  if (rose && talk && !state.leaders?.includes(talk)) {
    state.leaders = [...(state.leaders ?? []), talk]
    changed = true
  }
  if (!on || !(rose || (talk && state.leaders?.includes(talk)))) return { offer: null, changed }
  const due = giftsDue(badges, state, !!save.items[BRACELET_KEY])
  if (due.bracelet) {
    save.items[BRACELET_KEY] = 1
    state.bracelet = true
    changed = true
  }
  return { offer: offer(save, due.bracelet), changed }
}

/** La gemme choisie entre dans le Sac ; rend ce qui reste dû. */
export function takeStone(save: SaveData, key: string, on: boolean): MegaOffer | null {
  if (!on) return null
  const now = offer(save, false)
  if (!now?.choices.some((c) => c.key === key)) return null
  save.items[key] = (save.items[key] ?? 0) + 1
  const state = (save.megaGifts ??= { stones: 0 })
  state.stones++
  return offer(save, false)
}
