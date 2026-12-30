// Équipes de l'Arène côté main : monstres capturés (PC général, lecture seule), équipes « build » de l'éditeur
// (arenaTeams.json), listes de l'éditeur (espèces, attaques apprenables, talents, objets, natures) et vérification.
import { mkdir, readFile, writeFile } from 'fs/promises'
import { join } from 'path'
import { Dex } from '@pkmn/dex'
import { letterFromName, UNOWN_NUM } from '@shared/unown'
import { tr } from '@shared/lang/tr'
import type { StoredMon } from '@shared/mon'
import type { GameNames } from '@shared/names'
import { TYPE_FR } from '@shared/team'
import { legitProblems } from '@shared/arena/legit'
import { cleanArenaRules, ruleGen, type ArenaRules } from '@shared/arena/rules'
import { cleanSet, cleanTeams, type ArenaBuildTeam, type ArenaCatalog, type ArenaCaughtMon, type ArenaCheck, type ArenaCheckReq, type ArenaLearn, type ArenaSet, type ArenaTeamMon } from '@shared/arena/team'
import { LAST_GEN } from './gameData'
import { arenaProblems, gimmickItem, type ArenaEntry } from './arenaLegal'
import { gen7Path } from './n3ds/gen7Data'
import { syncUltra } from './ultraSync'
import { arenaVault } from './saveStore'
import { learnable } from './teamLegal'
import { ownSavesDir } from './twin/playerDir'

const OFF_GAME = new Set(['CAP', 'LGPE', 'Custom', 'Pokestar', 'Gigantamax', 'Future', 'Past', 'Unobtainable'])
const BANNED_TIERS = new Set(['Uber', '(Uber)', 'AG'])
// Ordre des natures dans le jeu (celui des textes de la ROM DS).
const NATURE_ORDER = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky']
const dexFor = (rules: ArenaRules): ReturnType<typeof Dex.forGen> => Dex.forGen(Math.min(LAST_GEN, ruleGen(rules)))

// Nom affiché d'une espèce : nom de la ROM (+ forme en anglais), sinon celui du simulateur.
function spName(names: GameNames | null, species: string): string {
  const sp = Dex.species.get(species)
  const base = names?.species[sp.num]
  return base ? (sp.forme ? `${base}-${sp.forme}` : base) : sp.name
}
const monName = (m: StoredMon, names: GameNames | null): string => m.nickname || spName(names, m.species)

// ---------- Équipes « build » (éditeur) ----------
const teamsFile = (): string => join(ownSavesDir(), 'arenaTeams.json')

export async function arenaTeamsGet(): Promise<ArenaBuildTeam[]> {
  try {
    return cleanTeams((JSON.parse(await readFile(teamsFile(), 'utf-8')) as { teams?: unknown }).teams)
  } catch {
    return [] // absent ou illisible
  }
}

export async function arenaTeamsSet(teams: unknown): Promise<void> {
  await mkdir(ownSavesDir(), { recursive: true })
  await writeFile(teamsFile(), JSON.stringify({ teams: cleanTeams(teams) }), 'utf-8')
}

function setToMon(s: ArenaSet, i: number): StoredMon {
  const sp = Dex.species.get(s.species)
  const gender = s.gender ?? ((sp.gender as 'M' | 'F' | 'N' | undefined) || 'M')
  const letter = sp.num === UNOWN_NUM ? letterFromName(s.species.split('-')[1]) : undefined
  return { letter, uid: `arena-${i}`, species: sp.exists ? sp.name : s.species, nickname: s.name, level: s.level, exp: 0, nature: s.nature, ability: s.ability, ivs: { ...s.ivs }, evs: { ...s.evs }, moves: [...s.moves], shiny: !!s.shiny, gender, ball: 'pokeball', originGame: 'arena', originTrainer: '', caughtAt: 0, heldItem: s.item, currentHp: 1 }
}

// ---------- Monstres capturés (PC général) ----------
export async function arenaCaught(names: GameNames | null): Promise<ArenaCaughtMon[]> {
  const { entries, ctx } = await arenaVault()
  const out: ArenaCaughtMon[] = []
  for (const { mon, slotId, trainerName } of entries) {
    const sp = Dex.species.get(mon.species)
    if (!sp.exists || mon.egg !== undefined) continue
    const live = ctx.get(slotId)
    out.push({ uid: mon.uid, name: monName(mon, names), species: spName(names, mon.species), dex: sp.num, gen: sp.gen, level: mon.level, shiny: mon.shiny, trainer: trainerName, orphan: !live, dead: !!(mon.dead || mon.hmOnly), legit: legitProblems(mon, live) })
  }
  return out.sort((a, b) => a.dex - b.dex || b.level - a.level)
}

// ---------- Listes de l'éditeur ----------
export function arenaCatalog(rulesIn: unknown, names: GameNames | null): ArenaCatalog {
  const rules = cleanArenaRules(rulesIn)
  const dex = dexFor(rules)
  const species = dex.species
    .all()
    .filter((sp) => sp.exists && sp.num > 0 && !sp.battleOnly && !sp.forme.includes('Totem') && !OFF_GAME.has(sp.isNonstandard ?? '') && rules.gens.includes(sp.gen))
    .filter((sp) => !rules.banlist || !BANNED_TIERS.has(sp.tier))
    .map((sp) => ({ id: sp.name, name: spName(names, sp.name), num: sp.num }))
    .sort((a, b) => a.num - b.num || a.id.localeCompare(b.id))
  const items = rules.items
    ? dex.items
        .all()
        .filter((it) => it.exists && !OFF_GAME.has(it.isNonstandard ?? '') && !gimmickItem(it.name))
        .map((it) => ({ id: it.name, name: names?.dsItems?.[it.num] || it.name })) // nom de la ROM Blanc 2 (mêmes numéros)
        .sort((a, b) => a.name.localeCompare(b.name))
    : []
  const natures = dex.natures
    .all()
    .map((n) => ({ id: n.name, name: names?.dsNatures?.[NATURE_ORDER.indexOf(n.name)] || n.name, plus: n.plus ?? null, minus: n.minus ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return { gen: dex.gen, species, items, natures }
}

export async function arenaLearn(species: string, rulesIn: unknown, names: GameNames | null): Promise<ArenaLearn> {
  const rules = cleanArenaRules(rulesIn)
  const dex = dexFor(rules)
  const sp = dex.species.get(String(species))
  if (!sp.exists) return { moves: [], abilities: [], genders: ['N'] }
  const can = await learnable(sp.name, dex.gen)
  const moves = dex.moves
    .all()
    .filter((mv) => mv.exists && !OFF_GAME.has(mv.isNonstandard ?? '') && (can === 'any' || can.has(mv.id)))
    .filter((mv) => !(rules.clauses.evasion && ['doubleteam', 'minimize'].includes(mv.id)) && !(rules.clauses.ohko && mv.ohko))
    .filter((mv) => !(mv.id === 'hiddenpower' && mv.type === 'Normal')) // Puissance Cachée : seulement les versions typées
    .map((mv) => {
      const name = names?.moves[mv.num] || mv.name
      // Une seule Puissance Cachée dans la ROM : on y ajoute le type de la version choisie (le combat prend ce type)
      const shown = mv.id === 'hiddenpower' && names?.moves[mv.num] ? `${name} ${TYPE_FR[mv.type.toLowerCase()] ?? mv.type}` : name
      return { id: mv.name, name: shown, type: mv.type, power: mv.basePower, cat: mv.category }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
  const abilities = [sp.abilities[0], sp.abilities[1], dex.gen >= 5 ? sp.abilities.H : undefined]
    .filter(Boolean)
    .map((a) => ({ id: String(a), name: names?.dsAbilities?.[dex.abilities.get(String(a)).num] || String(a) }))
  const genders: ('M' | 'F' | 'N')[] = sp.gender ? [sp.gender as 'M' | 'F' | 'N'] : ['M', 'F']
  return { moves, abilities, genders }
}

// ---------- Vérification de l'équipe choisie ----------
export async function entriesOf(pick: ArenaCheckReq): Promise<{ entries: ArenaEntry[]; missing: number }> {
  if (pick.kind === 'sets') return { entries: pick.sets.map((s, i) => ({ mon: setToMon(s, i) })), missing: 0 }
  if (pick.kind === 'build') {
    const team = (await arenaTeamsGet()).find((t) => t.id === pick.teamId)
    return { entries: (team?.sets ?? []).map((s, i) => ({ mon: setToMon(s, i) })), missing: team ? 0 : 1 }
  }
  const { entries, ctx } = await arenaVault()
  const out: ArenaEntry[] = []
  let missing = 0
  for (const uid of pick.uids.slice(0, 6)) {
    const e = entries.find((x) => x.mon.uid === uid)
    if (e) out.push({ mon: e.mon, ctx: ctx.get(e.slotId) })
    else missing++
  }
  return { entries: out, missing }
}

function cleanPick(v: unknown): ArenaCheckReq | null {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {}
  if (o.kind === 'sets' && Array.isArray(o.sets)) return { kind: 'sets', sets: o.sets.slice(0, 6).map(cleanSet) }
  if (o.kind === 'build' && typeof o.teamId === 'string') return { kind: 'build', teamId: o.teamId }
  if (o.kind === 'caught' && Array.isArray(o.uids)) return { kind: 'caught', uids: o.uids.filter((u): u is string => typeof u === 'string') }
  return null
}

export async function arenaCheck(pickIn: unknown, rulesIn: unknown, names: GameNames | null): Promise<ArenaCheck> {
  const rules = cleanArenaRules(rulesIn)
  const pick = cleanPick(pickIn)
  if (!pick) return { mons: [], problems: [{ mon: tr('Équipe', 'Team'), why: tr('aucune', 'none') }] }
  if (pick.kind !== 'sets' && pick.kind !== rules.source) return { mons: [], problems: [{ mon: tr('Équipe', 'Team'), why: rules.source === 'build' ? tr('cette arène veut des équipes de l’éditeur', 'this arena wants editor teams') : tr('cette arène veut des monstres capturés', 'this arena wants caught monsters') }] }
  const { entries, missing } = await entriesOf(pick)
  const problems = await arenaProblems(entries, rules)
  if (missing > 0) problems.unshift({ mon: tr('Équipe', 'Team'), why: tr(`${missing} introuvable(s) (relâché ou supprimé)`, `${missing} not found (released or deleted)`) })
  if (rules.gens.some((g) => g > 5)) {
    await syncUltra()
    if (!gen7Path()) problems.unshift({ mon: tr('Équipe', 'Team'), why: tr('la 6e et la 7e génération demandent la ROM Ultra-Soleil ou Ultra-Lune', 'generations 6 and 7 need the Ultra Sun or Ultra Moon ROM') })
  }
  const mons: ArenaTeamMon[] = entries.map(({ mon }) => {
    const sp = Dex.species.get(mon.species)
    return { name: monName(mon, names), dex: sp.num, level: mon.level, shiny: mon.shiny, ...(sp.forme && sp.num !== UNOWN_NUM ? { forme: sp.id } : {}), ...(mon.gender === 'F' ? { female: true } : {}) }
  })
  return { mons, problems }
}

