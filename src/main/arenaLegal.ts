// Équipe de l'Arène : vérifiée par l'hôte avant le combat (et affichée au joueur pendant qu'il la prépare).
// Générations cochées, monstre possible à la génération des règles, légitimité, bans de compétition, clauses.
import { Dex, toID } from '@pkmn/dex'
import { tr } from '@shared/lang/tr'
import { isMegaKey } from '@shared/mega'
import type { StoredMon } from '@shared/mon'
import { showdownItem } from '@shared/heldItems'
import { legitProblems, type LegitContext } from '@shared/arena/legit'
import { ruleGen, type ArenaRules } from '@shared/arena/rules'
import { LAST_GEN } from './gameData'
import { monProblems, type TeamProblem } from './teamLegal'

export interface ArenaEntry {
  mon: StoredMon
  ctx?: LegitContext // partie d'où vient le monstre (absent : PC général ou éditeur)
}

// Bans de compétition (Smogon, catégorie OU) : espèces de la catégorie Uber de la génération des règles,
// plus quelques objets et talents interdits à part.
const BANNED_TIERS = new Set(['Uber', '(Uber)', 'AG'])
const BANNED_ITEMS: Record<number, string[]> = { 4: ['souldew'], 5: ['souldew'] }
const BANNED_ABILITIES: Record<number, string[]> = { 5: ['moody', 'shadowtag'] }
const EVASION_MOVES = ['doubleteam', 'minimize']
const OHKO_MOVES = ['fissure', 'guillotine', 'horndrill', 'sheercold']

/** méga-gemme, orbe Primo ou cristal Z : jamais en Arène */
export function gimmickItem(key: string | undefined): boolean {
  if (!key) return false
  if (isMegaKey(key)) return true
  const it = Dex.forGen(7).items.get(showdownItem(key))
  return it.exists && (!!it.megaStone || !!it.zMove || it.id === 'redorb' || it.id === 'blueorb')
}

const nameOf = (m: StoredMon): string => m.nickname || Dex.species.get(m.species).name

// Objet tenu en identifiant Showdown (jeton ROM « item:N » converti) ; '' = aucun.
const itemId = (m: StoredMon): string => (m.heldItem ? toID(showdownItem(m.heldItem)) : '')

// Problèmes d'un seul monstre (vide = accepté).
export async function arenaMonProblems(e: ArenaEntry, rules: ArenaRules): Promise<string[]> {
  const m = e.mon
  if (m.egg !== undefined) return [tr('œuf', 'egg')]
  if (m.dead || m.hmOnly) return [tr('ne peut pas combattre', 'cannot battle')]
  const gen = ruleGen(rules)
  const dex = Dex.forGen(Math.min(LAST_GEN, gen))
  const sp = dex.species.get(m.species)
  const why: string[] = []
  if (sp.exists && !rules.gens.includes(sp.gen)) why.push(tr(`génération ${sp.gen} non autorisée`, `generation ${sp.gen} not allowed`))
  why.push(...(await monProblems(m, { gen, hidden: rules.source === 'build' })))
  if (rules.source === 'caught' && rules.legitOnly) why.push(...legitProblems(m, e.ctx))
  if (rules.banlist && sp.exists) {
    if (BANNED_TIERS.has(sp.tier)) why.push(tr(`banni en compétition (${sp.tier})`, `banned in competition (${sp.tier})`))
    const item = itemId(m)
    if (rules.items && item && BANNED_ITEMS[gen]?.includes(item)) why.push(tr(`objet banni (${dex.items.get(item).name})`, `banned item (${dex.items.get(item).name})`))
    if (BANNED_ABILITIES[gen]?.includes(toID(m.ability))) why.push(tr(`talent banni (${m.ability})`, `banned ability (${m.ability})`))
  }
  const moves = m.moves.map((mv) => toID(mv))
  if (rules.clauses.evasion && moves.some((mv) => EVASION_MOVES.includes(mv))) why.push(tr('clause Évasion (Reflet, Lilliput)', 'Evasion Clause (Double Team, Minimize)'))
  if (rules.clauses.ohko && moves.some((mv) => OHKO_MOVES.includes(mv))) why.push(tr('clause K.O. en un coup', 'OHKO Clause'))
  return why
}

// Problèmes de toute l'équipe (vide = équipe acceptée). Les règles « tout le monde au niveau 50/100 »
// et « sans objets » sont appliquées au moment du combat, pas refusées ici.
export async function arenaProblems(team: ArenaEntry[], rules: ArenaRules): Promise<TeamProblem[]> {
  const out: TeamProblem[] = []
  const teamLabel = tr('Équipe', 'Team')
  if (team.length === 0) out.push({ mon: teamLabel, why: tr('vide', 'empty') })
  if (team.length > rules.teamSize) out.push({ mon: teamLabel, why: tr(`${team.length} monstres (${rules.teamSize} au plus)`, `${team.length} monsters (${rules.teamSize} at most)`) })
  for (const e of team) {
    const why = await arenaMonProblems(e, rules)
    if (why.length > 0) out.push({ mon: nameOf(e.mon), why: why.join(', ') })
  }
  const gen = Math.min(LAST_GEN, ruleGen(rules))
  if (rules.clauses.species) {
    const seen = new Map<number, string>()
    for (const { mon } of team) {
      const num = Dex.forGen(gen).species.get(mon.species).num
      const first = seen.get(num)
      if (first !== undefined) out.push({ mon: nameOf(mon), why: tr(`clause Espèce (même espèce que ${first})`, `Species Clause (same species as ${first})`) })
      else seen.set(num, nameOf(mon))
    }
  }
  if (rules.clauses.item && rules.items) {
    const seen = new Map<string, string>()
    for (const { mon } of team) {
      const item = itemId(mon)
      if (!item) continue
      const first = seen.get(item)
      if (first !== undefined) out.push({ mon: nameOf(mon), why: tr(`clause Objet (même objet que ${first})`, `Item Clause (same item as ${first})`) })
      else seen.set(item, nameOf(mon))
    }
  }
  if (rules.banlist && gen === 5) {
    const has = (a: string): boolean => team.some(({ mon }) => toID(mon.ability) === a)
    if (has('drizzle') && has('swiftswim')) out.push({ mon: teamLabel, why: tr('Crachin + Glissade interdits ensemble', 'Drizzle + Swift Swim banned together') })
  }
  return out
}
