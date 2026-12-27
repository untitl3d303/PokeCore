// Pointeaux ADN (objets 628 puis 629) : Kyurem prend la forme Blanche avec Reshiram ou Noire avec Zekrom, le dragon
// reste dans la partie et revient à la séparation. Trois attaques changent avec la forme.
import type { GameNames } from '@shared/names'
import type { SaveData, StoredMon } from '@shared/mon'
import { itemFromUnys } from '@shared/unysItems'
import { maxPpOf } from '@shared/itemUse'
import { tr } from '@shared/lang/tr'
import { computeStats } from './dex'
import { gameDex } from './gameData'
import { formSpecies } from './sinnohFoeMon'
import type { UseResult } from './bagUse'
import { msg } from './gameLang'

const [JOIN, SPLIT] = [628, 629]
const KYUREM = 646
/** Forme donnée par le partenaire (1 Blanche : Reshiram, 2 Noire : Zekrom). */
const PARTNERS: Record<number, number> = { 643: 1, 644: 2 }
// attaques de chaque forme, dans l'ordre : normale, Blanche, Noire
const MOVES = [['scaryface', 'glaciate'], ['fusionflare', 'iceburn'], ['fusionbolt', 'freezeshock']]

export const isUnysSplicer = (item: number): boolean => item === itemFromUnys(JOIN) || item === itemFromUnys(SPLIT)

const num = (m: StoredMon): number => gameDex.species.get(m.species).num
const formOfKyurem = (m: StoredMon): number => [0, 1, 2].find((f) => gameDex.species.get(formSpecies(KYUREM, f) ?? '').id === m.species) ?? 0

/** Nouvelle forme : espèce, talent, attaques propres à la forme (PP gardés dans le nouveau maximum) et PV. */
function reshape(mon: StoredMon, to: number): void {
  const from = formOfKyurem(mon)
  const before = computeStats(mon)?.hp ?? mon.currentHp
  const species = gameDex.species.get(formSpecies(KYUREM, to)!)
  mon.species = species.id
  mon.ability = species.abilities[0]
  mon.moves = mon.moves.map((id, i) => {
    const at = MOVES[from].indexOf(gameDex.moves.get(id).id)
    if (at < 0) return id
    const next = gameDex.moves.get(MOVES[to][at])
    if (mon.pp?.[i] !== undefined) mon.pp[i] = Math.min(mon.pp[i], maxPpOf(next.pp, mon.ppUps?.[i] ?? 0))
    return next.id
  })
  const after = computeStats(mon)?.hp ?? before
  if (mon.currentHp > 0) mon.currentHp = Math.max(1, Math.min(after, mon.currentHp + after - before))
}

function swapItem(save: SaveData, from: number, to: number): void {
  delete save.items[`item:${itemFromUnys(from)}`]
  save.items[`item:${itemFromUnys(to)}`] = 1
}

/** `pick` : rang du dragon dans la liste proposée (premier appel sans : la liste est renvoyée). */
export function useUnysSplicer(save: SaveData, item: number, slot: number, names: GameNames | null, pick?: number): UseResult {
  const no = { ok: false, message: msg().noEffect }
  const mon = save.party[slot]
  if (!mon || mon.egg !== undefined || num(mon) !== KYUREM) return no
  const label = (m: StoredMon): string => m.nickname || names?.species[num(m)] || gameDex.species.get(m.species).name

  if (item === itemFromUnys(SPLIT)) {
    if (!formOfKyurem(mon) || !save.unysFused) return no
    if (save.party.length >= 6) return { ok: false, message: tr("Il n'y a plus de place dans l'équipe.", 'There is no room left in your team.') }
    const back = save.unysFused
    reshape(mon, 0)
    save.party.push(back)
    delete save.unysFused
    swapItem(save, SPLIT, JOIN)
    return { ok: true, message: tr(`${label(mon)} et ${label(back)} se séparent.`, `${label(mon)} and ${label(back)} split apart.`) }
  }

  if (formOfKyurem(mon) || save.unysFused || mon.currentHp <= 0) return no
  const dragons = save.party.filter((m) => m.egg === undefined && PARTNERS[num(m)] && m.currentHp > 0)
  if (!dragons.length) return no
  if (pick === undefined) return { ok: false, message: '', forget: dragons.map(label), verb: tr('Fusionner avec', 'Fuse with') }
  const dragon = dragons[pick]
  if (!dragon) return no
  reshape(mon, PARTNERS[num(dragon)])
  save.party.splice(save.party.indexOf(dragon), 1)
  save.unysFused = dragon
  swapItem(save, JOIN, SPLIT)
  return { ok: true, message: tr(`${label(mon)} a fusionné avec ${label(dragon)} !`, `${label(mon)} fused with ${label(dragon)}!`) }
}
