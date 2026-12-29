// Équipes de 7e génération : vérification de légalité et équipe prête à jouer pour chaque espèce.
// Non vérifié : les combinaisons d'attaques réservées à une distribution.
import type { Set7, StatKey7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import { abilitiesOf, allSpecies7, choosable, dex7, legalMoves7, megaStones, type Species7 } from './battle7Data'

export const STATS7: StatKey7[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe']
export const DEFAULT_LEVEL7 = 50

const list = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')

/** Met une forme Méga/Primo choisie sous sa forme de base avec son objet, et pose l'objet imposé. */
export function normalizeSet(set: Set7): Set7 {
  const s = dex7.species.get(set.species)
  if (!s.exists) return set
  let out: Set7 = { ...set, species: s.id }
  if (s.isMega || s.isPrimal) {
    out = { ...out, species: dex7.species.get(s.baseSpecies).id, ability: undefined, item: s.requiredItem ? dex7.items.get(s.requiredItem).id : out.item }
    if (s.requiredMove) out.moves = [dex7.moves.get(s.requiredMove).id, ...out.moves.filter((m) => dex7.moves.get(m).name !== s.requiredMove)].slice(0, 4)
  } else if (s.requiredItem) out.item = dex7.items.get(s.requiredItem).id
  return out
}

/** Problèmes d'un membre d'équipe (vide = permis). */
export function setProblems(raw: Set7): string[] {
  if (!raw || typeof raw.species !== 'string' || !list(raw.moves)) return [tr('Membre illisible.', 'Unreadable member.')]
  const set = normalizeSet(raw)
  const s = dex7.species.get(set.species)
  if (!choosable(s)) return [tr(`Espèce inconnue : ${raw.species}.`, `Unknown species: ${raw.species}.`)]
  const bad = (fr: string, en: string): string => tr(`${s.name} : ${fr}.`, `${s.name}: ${en}.`)
  const out: string[] = []
  const moves = set.moves.map((m) => dex7.moves.get(m).id)
  if (moves.length < 1 || moves.length > 4) out.push(bad('1 à 4 attaques', '1 to 4 moves'))
  if (new Set(moves).size !== moves.length) out.push(bad('attaque en double', 'duplicate move'))
  const legal = legalMoves7(s.id)
  for (const m of set.moves) if (!legal.includes(dex7.moves.get(m).id)) out.push(bad(`ne peut pas apprendre ${m}`, `cannot learn ${m}`))
  if (set.ability && !abilitiesOf(s.id).includes(dex7.abilities.get(set.ability).id)) out.push(bad('talent impossible', 'impossible ability'))
  if (set.item) {
    const item = dex7.items.get(set.item)
    if (!item.exists || item.isNonstandard || item.gen > 7) out.push(bad('objet inconnu', 'unknown item'))
  }
  if (set.nature && !dex7.natures.get(set.nature).exists) out.push(bad('nature inconnue', 'unknown nature'))
  const int = (v: unknown, lo: number, hi: number): boolean => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi
  if (set.level !== undefined && !int(set.level, 1, 100)) out.push(bad('niveau de 1 à 100', 'level 1 to 100'))
  const evs = STATS7.map((k) => set.evs?.[k] ?? 0)
  if (evs.some((v) => !int(v, 0, 252)) || evs.reduce((a, b) => a + b, 0) > 510) out.push(bad('points d’effort invalides', 'invalid EVs'))
  if (STATS7.some((k) => !int(set.ivs?.[k] ?? 31, 0, 31))) out.push(bad('valeurs individuelles invalides', 'invalid IVs'))
  return out
}

export function teamProblems(team: unknown): string[] {
  if (!Array.isArray(team) || team.length < 1 || team.length > 6) return [tr('Une équipe compte 1 à 6 membres.', 'A team has 1 to 6 members.')]
  return (team as Set7[]).flatMap(setProblems)
}

// Attaques qu'un choix automatique évite : tour perdu, sacrifice ou condition rarement remplie.
const AVOID = new Set(['explosion', 'selfdestruct', 'memento', 'finalgambit', 'healingwish', 'lunardance', 'focuspunch', 'dreameater', 'lastresort', 'snore', 'synchronoise', 'belch', 'fling', 'naturalgift', 'spitup', 'swallow', 'counter', 'mirrorcoat', 'metalburst', 'bide', 'futuresight', 'doomdesire', 'skyattack', 'solarbeam', 'solarblade', 'skullbash', 'razorwind', 'icebeat', 'freezeshock', 'iceburn', 'hyperbeam', 'gigaimpact', 'frenzyplant', 'blastburn', 'hydrocannon', 'rockwrecker', 'roaroftime', 'prismaticlaser', 'eternabeam', 'fakeout', 'firstimpression', 'steelroller'])
const SUPPORT = ['swordsdance', 'dragondance', 'nastyplot', 'calmmind', 'quiverdance', 'shellsmash', 'bulkup', 'shiftgear', 'recover', 'roost', 'softboiled', 'slackoff', 'synthesis', 'moonlight', 'morningsun', 'milkdrink', 'shoreup', 'spore', 'sleeppowder', 'willowisp', 'thunderwave', 'toxic', 'stealthrock', 'leechseed', 'substitute', 'protect']

function pickMoves(s: Species7, physical: boolean): string[] {
  const scored = legalMoves7(s.id)
    .map((id) => dex7.moves.get(id))
    .filter((m) => m.category !== 'Status' && !AVOID.has(m.id) && m.basePower > 1)
    .map((m) => {
      const hits = Array.isArray(m.multihit) ? 3 : (m.multihit ?? 1)
      let v = m.basePower * hits * (m.accuracy === true ? 1 : m.accuracy / 100)
      if ((m.category === 'Physical') !== physical) v *= 0.55
      if (s.types.includes(m.type)) v *= 1.5
      if (m.self?.boosts || m.recoil || m.mindBlownRecoil) v *= 0.85
      if (m.flags.charge || m.flags.recharge) v *= 0.4
      return { m, v }
    })
    .sort((a, b) => b.v - a.v || a.m.id.localeCompare(b.m.id))
  const out: string[] = []
  const types = new Set<string>()
  const support = SUPPORT.find((id) => legalMoves7(s.id).includes(id))
  const wanted = support ? 3 : 4
  for (const { m } of scored) {
    if (out.length >= wanted) break
    if (!types.has(m.type)) {
      out.push(m.id)
      types.add(m.type)
    }
  }
  if (support) out.push(support)
  for (const { m } of scored) if (out.length < 4 && !out.includes(m.id)) out.push(m.id)
  for (const id of legalMoves7(s.id)) if (out.length < 4 && !out.includes(id)) out.push(id) // Zarbi, Chenipan...
  return out
}

/** Membre prêt à jouer pour une espèce (ou une forme Méga). `mega` : lui donner sa Méga-Gemme. */
export function readySet(species: string, level = DEFAULT_LEVEL7, mega = false): Set7 | null {
  const picked = dex7.species.get(species)
  const s = picked.isMega || picked.isPrimal ? dex7.species.get(picked.baseSpecies) : picked
  if (!picked.exists || !choosable(s)) return null
  const stone = picked.isMega || picked.isPrimal ? picked.requiredItem : mega ? megaStones(s.id)[0] : undefined
  const after = picked.isMega ? picked : stone ? dex7.species.get(dex7.items.get(stone).megaStone?.[s.name] ?? s.name) : s
  const physical = after.baseStats.atk >= after.baseStats.spa
  const fast = after.baseStats.spe >= 80
  const abilities = abilitiesOf(s.id)
  const set: Set7 = {
    species: s.id,
    level,
    moves: pickMoves(after, physical),
    ability: abilities[0],
    item: (stone && dex7.items.get(stone).id) || (s.requiredItem ? dex7.items.get(s.requiredItem).id : s.nfe ? 'eviolite' : fast ? 'lifeorb' : 'leftovers'),
    nature: physical ? (fast ? 'jolly' : 'adamant') : fast ? 'timid' : 'modest',
    evs: { [physical ? 'atk' : 'spa']: 252, [fast ? 'spe' : 'hp']: 252, spd: 4 }
  }
  if (s.id === 'rayquaza' && mega) set.moves = ['dragonascent', ...set.moves.filter((m) => m !== 'dragonascent')].slice(0, 4)
  return set
}

export const speciesIds7 = (): string[] => allSpecies7().map((s) => s.id)
