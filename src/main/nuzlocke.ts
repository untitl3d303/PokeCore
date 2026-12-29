import { tr } from '@shared/lang/tr'
import { readFile } from 'fs/promises'
import { join } from 'path'
import type { BattleResult, PartyResult } from '@shared/battle'
import type { SaveData, StoredMon } from '@shared/mon'
import { addToPc, PARTY_MAX } from '@shared/pcStorage'
import {
  ballRefusal, ballsLeftToBuy, buryDead, checkEncounter, cleanNuzlocke, cleanNuzlockeState, LEGENDARIES, settleEncounter, wipeOutcome,
  type EncounterCheck, type NuzlockeRules, type NuzlockeState
} from '@shared/nuzlocke'
import { isPermadeath, nuzlockeOf } from '@shared/rules'
import { setCandyMode } from '@shared/trust'
import { ITEM_EFFECTS, itemNumber, RARE_CANDY_ITEM, REPEL_STEPS, SACRED_ASH } from '@shared/itemUse'
import { getRun } from './runStore'
import { activeLockedRules } from './saveStore'
import { homeGen, learnsBy, modernLastGen, modernRules, regionDex } from './gameData'
import { activeRom } from './romStore'
import { cacheDirFor } from './mapCache'
import { getMapLabels, getMapZones } from './mapLabels'
import { isSinnoh } from './sinnohPlay'
import { BALLS } from './storyOps'
import { EXTRA_BALLS } from '@shared/balls'
import { computeStats } from './dex'
import { sysIds } from '@shared/gameProfile'
import { loadGameNames, speciesName } from './frNames'
import type { BattleSession } from './battle'
import { cleanSoulLinkSave, zoneBlocked, type SoulLinkSave } from '@shared/soulLink'

// Côté jeu du Nuzlocke et du Mode K.O. : règles actives, 1re rencontre par zone, morts, interdictions.

export interface ActiveRules {
  permadeath: boolean // un monstre K.O. meurt
  nz: NuzlockeRules | null // règles du Nuzlocke (null = pas de Nuzlocke)
  koMode: boolean // case « Mode K.O. » : un mort est perdu à jamais (jamais au PC), équipe morte = fin de la run
}

// Règles figées dans la sauvegarde (début de partie), sinon celles du menu (run.json).
export function rulesOf(save: (Pick<SaveData, 'lockedRules'> & { gameMode?: SaveData['gameMode'] }) | null | undefined): ActiveRules {
  const l = save?.lockedRules
  if (l) {
    const nz = l.nuzlocke ? cleanNuzlocke(l.nuzlocke) : null
    if (nz && save?.gameMode === 'soullink') nz.soulLink = true // ancien mode Soul Link
    return { permadeath: !!l.permadeath, koMode: !!l.koMode, nz }
  }
  const r = getRun()
  return { permadeath: isPermadeath(r), koMode: r.permadeath, nz: nuzlockeOf(r) }
}

// Règles de la partie ouverte, sans lire la sauvegarde (pour les fonctions synchrones : évolutions...).
export function currentRules(): ActiveRules {
  return rulesOf({ lockedRules: activeLockedRules() })
}

// Soul Link : tables de liens (les miennes et celles des autres joueurs).
export function soulState(save: SaveData): SoulLinkSave {
  save.soulLink = cleanSoulLinkSave(save.soulLink)
  return save.soulLink
}

export function stateOf(save: SaveData, nz: NuzlockeRules | null): NuzlockeState {
  save.nuzlocke = cleanNuzlockeState(save.nuzlocke, nz)
  return save.nuzlocke
}

// Famille d'évolution = espèce de base (Pichu pour Raichu).
export function familyOf(species: string): string {
  let sp = regionDex.species.get(species)
  for (let i = 0; i < 4 && sp.prevo; i++) {
    const p = regionDex.species.get(sp.prevo)
    if (!p.exists || p.gen > (modernRules() ? modernLastGen() : homeGen())) break
    sp = p
  }
  return sp.id || species
}

let byNum: Map<number, string> | null = null
function speciesByNum(n: number): string | undefined {
  if (!byNum) {
    byNum = new Map()
    for (const s of regionDex.species.all()) if (!s.forme && s.num > 0 && !byNum.has(s.num)) byNum.set(s.num, s.id)
  }
  return byNum.get(n)
}

function ownedFamilies(save: SaveData): Set<string> {
  const out = new Set<string>()
  for (const n of save.dex.caught) {
    const id = speciesByNum(n)
    if (id) out.add(familyOf(id))
  }
  return out
}

const isBall = (key: string): boolean => (BALLS.includes(key) && key !== 'safariball') || key in EXTRA_BALLS
const hasBalls = (save: SaveData): boolean => Object.keys(save.items).some((k) => isBall(k) && (save.items[k] ?? 0) > 0)

const HMS = ['cut', 'fly', 'surf', 'strength', 'flash', 'rocksmash', 'waterfall', 'dive']
async function learnsHm(species: string): Promise<boolean> {
  return (await Promise.all(HMS.map((m) => learnsBy(species, m, 'M')))).includes(true)
}

// Peut-il combattre ? (ni oeuf, ni mort, ni capturé par l'exception CS, ni légendaire interdit)
export function canFight(m: StoredMon, nz: NuzlockeRules | null = currentRules().nz): boolean {
  return m.egg === undefined && !m.dead && !m.hmOnly && !(nz?.noLegendaries && LEGENDARIES.has(m.species))
}

// --- Zones : section de carte (nom « Rencontré à »), ou carte seule avec la clause des sous-zones ---
let zoneMemo: { sha1: string; sec: Map<string, number>; names: Record<string, string> } | null = null
async function zoneOf(group: number, index: number, perMap: boolean): Promise<{ key: string; label: string }> {
  const rom = await activeRom()
  if (rom && zoneMemo?.sha1 !== rom.sha1) {
    const dir = cacheDirFor(rom.sha1)
    const read = async <T,>(n: string): Promise<T | null> => {
      try {
        return JSON.parse(await readFile(join(dir, n), 'utf-8')) as T
      } catch {
        return null
      }
    }
    const idx = await read<{ maps: { group: number; index: number; mapsec: number }[] }>('index.json')
    zoneMemo = { sha1: rom.sha1, sec: new Map((idx?.maps ?? []).map((m) => [`${m.group}-${m.index}`, m.mapsec])), names: (await read<Record<string, string>>('mapnames.json')) ?? {} }
  }
  const k = `${group}-${index}`
  // Sinnoh : les lieux viennent de la ROM DS (les cartes de la ROM GBA ont d'autres numéros).
  const sec = isSinnoh() ? (await getMapZones())[k] : zoneMemo?.sec.get(k)
  const secName = isSinnoh() ? (await getMapLabels())[k] : sec === undefined ? undefined : zoneMemo?.names[String(sec)]
  if (perMap || sec === undefined) return { key: `map:${k}`, label: (await getMapLabels())[k] ?? secName ?? tr(`Carte ${k}`, `Map ${k}`) }
  return { key: `sec:${sec}`, label: secName ?? tr(`Lieu ${sec}`, `Area ${sec}`) }
}

// --- Combat en cours ---
type Kind = 'wild' | 'forced' | 'safari'
let ctx: { zone: string; check: EncounterCheck | null; kind: Kind; species: string; family: string; partyFull: boolean } | null = null

// Début d'un combat sauvage : zone de rencontre notée sur le monstre, règle de la 1re rencontre calculée.
// Renvoie la phrase à montrer au début du combat ('' = rien).
export async function nzWildStart(save: SaveData, group: number, index: number, foe: StoredMon, kind: Kind): Promise<string> {
  const { nz } = rulesOf(save)
  ctx = null
  const z = await zoneOf(group, index, nz?.pinwheelClause ?? false)
  foe.metLocation = z.label
  if (!nz) return ''
  const family = familyOf(foe.species)
  const check =
    kind === 'wild' || kind === 'safari' // Parc Safari : 1re rencontre aussi (une seule zone, ou une par carte avec les sous-zones)
      ? checkEncounter(stateOf(save, nz), nz, {
          zone: z.key,
          family,
          shiny: foe.shiny,
          hasBalls: kind === 'safari' || hasBalls(save), // Safari Balls fournies à l'entrée
          ownedFamilies: ownedFamilies(save),
          learnsHm: nz.hmException ? await learnsHm(foe.species) : false
        })
      : null
  // Soul Link : la capture liée d'un autre joueur dans cette zone est déjà perdue -> la mienne mourrait aussitôt
  const lost = nz.soulLink && check?.counts && check.canCatch ? zoneBlocked(soulState(save), z.key) : null
  if (check && lost) {
    check.canCatch = false
    check.reason = lost.entry.failed
      ? tr(`Soul Link : ${lost.who} n'a rien capturé ici, capture interdite.`, `Soul Link: ${lost.who} caught nothing here, catching is forbidden.`)
      : tr(`Soul Link : ${lost.entry.name} de ${lost.who} (lié à cette zone) est mort, capture interdite.`, `Soul Link: ${lost.who}'s ${lost.entry.name} (linked to this area) is dead, catching is forbidden.`)
  }
  ctx = { zone: z.key, check, kind, species: foe.species, family, partyFull: save.party.length >= PARTY_MAX }
  return check?.reason ? tr(`Nuzlocke : ${check.reason}`, `Nuzlocke: ${check.reason}`) : ''
}

// Objet interdit (combat ou sac) : raison, ou null si permis.
export function itemRefusal(key: string, r: ActiveRules): string | null {
  const n = itemNumber(key)
  if (n === null) return null
  const eff = ITEM_EFFECTS[n]
  if (r.permadeath && eff?.revive) return tr('Un {#Mon} K.O. est mort : impossible de le ranimer.', 'A fainted {#Mon} is dead: it cannot be revived.')
  if (r.nz?.noHealItems && (eff || n === SACRED_ASH)) return tr('Objets de soin interdits par le Nuzlocke.', 'Healing items are banned by the Nuzlocke.')
  if (r.nz?.noRepel && n in REPEL_STEPS) return tr('Repousses interdits par le Nuzlocke.', 'Repels are banned by the Nuzlocke.')
  return null
}

export function nzBagRefusal(save: SaveData, key: string): string | null {
  return itemRefusal(key, rulesOf(save))
}

// Branche les règles sur le combat (balles, objets, Multi Exp, mode Set). wild = faux pour un dresseur.
export function nzSession(session: BattleSession, save: SaveData, wild: boolean): void {
  const r = rulesOf(save)
  if (!wild) ctx = null
  const c = ctx
  session.noExpShare = !!r.nz?.noExpShare
  session.setMode = !!r.nz?.setMode
  const st = r.nz ? stateOf(save, r.nz) : null
  session.rule = (kind, key) => {
    if (kind === 'item') return itemRefusal(key, r)
    if (!r.nz || !c || !st) return null
    if (c.check && !c.check.canCatch) return c.check.reason || tr('Capture interdite par le Nuzlocke.', 'Catching is banned by the Nuzlocke.')
    return ballRefusal(st, r.nz, { ball: key, species: c.species, family: c.family, partyFull: c.partyFull })
  }
}

// Parc Safari : refus de lancer une Safari Ball (1re rencontre, légendaires, équipe pleine...). null = permis.
export function nzSafariRule(save: SaveData): () => string | null {
  const r = rulesOf(save)
  const c = ctx
  const st = r.nz ? stateOf(save, r.nz) : null
  return () => {
    if (!r.nz || !c || !st) return null
    if (c.check && !c.check.canCatch) return c.check.reason || tr('Capture interdite par le Nuzlocke.', 'Catching is banned by the Nuzlocke.')
    return ballRefusal(st, r.nz, { ball: 'safariball', species: c.species, family: c.family, partyFull: c.partyFull })
  }
}

// --- Fin du combat : zone, capture, morts ---
export interface NzNotice {
  messages: string[]
  nickname?: { uid: string; name: string; species: string }
  gameOver?: boolean
}
let notice: NzNotice = { messages: [] }

export function takeNotice(): NzNotice {
  const n = notice
  notice = { messages: [] }
  return n
}

function removeMon(save: SaveData, mon: StoredMon): void {
  const i = save.party.indexOf(mon)
  if (i >= 0) save.party.splice(i, 1)
  for (const box of save.pc.boxes) {
    const j = box.indexOf(mon)
    if (j >= 0) box[j] = null
  }
  if (mon.heldItem) save.items[mon.heldItem] = (save.items[mon.heldItem] ?? 0) + 1
}

// Avant de recevoir l'encyclopédie (drapeau du jeu), on ne peut ni perdre ni voir mourir un monstre, quel que soit le mode.
export const hasDex = (save: Pick<SaveData, 'story' | 'region'>): boolean => save.story.flags.includes(sysIds(save.region).dexGet)

// Appelé à l'enregistrement du résultat (avant le soin de défaite). captured est déjà rangé dans la sauvegarde.
export async function nzSettle(save: SaveData, _result: BattleResult, results: PartyResult[], captured?: StoredMon): Promise<void> {
  const c = ctx
  ctx = null
  const { permadeath, koMode, nz } = rulesOf(save)
  if (!permadeath && !nz) return
  const st = stateOf(save, nz)
  const names = await loadGameNames()
  const nameOf = (m: StoredMon): string => m.nickname || speciesName(names, m.species) || m.species
  if (nz) {
    if (c?.check) {
      settleEncounter(st, c.zone, c.check, !!captured)
      if (c.check.counts && !captured) notice.messages.push(tr('Nuzlocke : la 1re rencontre de cette zone est passée, plus de capture ici.', 'Nuzlocke: the first encounter in this area is over, no more catching here.'))
    }
    if (captured) {
      if (c?.check?.hm) captured.hmOnly = true
      if (nz.soulLink && c?.check?.counts) captured.linkZone = c.zone // Soul Link : lié aux captures des autres dans cette zone
      if (nz.monotype && !st.speciesLock) st.speciesLock = familyOf(captured.species)
      if (nz.releaseStarter && !st.starterReleased && c?.kind === 'wild' && hasDex(save)) {
        st.starterReleased = true
        const all = [...save.party, ...save.pc.boxes.flat()].filter((m): m is StoredMon => !!m && m !== captured && m.egg === undefined)
        const starter = all.sort((a, b) => a.caughtAt - b.caughtAt)[0]
        if (starter) {
          removeMon(save, starter)
          notice.messages.push(tr(`Nuzlocke : ${nameOf(starter)}, ton premier {#Mon}, a été relâché.`, `Nuzlocke: ${nameOf(starter)}, your first {#Mon}, was released.`))
        }
      }
      if (nz.nicknames) notice.nickname = { uid: captured.uid, name: speciesName(names, captured.species) ?? captured.species, species: speciesName(names, captured.species) ?? captured.species }
    }
  }
  if (!permadeath || !hasDex(save)) return // avant le {#Dex} : aucun mort, quel que soit le mode
  const dead = new Set(results.filter((x) => x.hp <= 0).map((x) => x.uid))
  if (dead.size === 0) return
  // Mode K.O. : perdu à tout jamais (jamais au PC) ; Nuzlocke seul : cimetière au PC si la règle ou des secondes chances le demandent
  const toPc = !koMode && !!nz && (nz.keepDeadInPc || st.revivesLeft > 0)
  const gone = buryDead(save.party, dead, save.items, (m) => toPc && addToPc(save.pc, m))
  for (const m of gone) notice.messages.push(tr(`${nameOf(m)} est mort${toPc ? ' : il repose au PC.' : '.'}`, `${nameOf(m)} died${toPc ? ': it rests in the PC.' : '.'}`))
  if (gone.length === 0) return
  const fighters = save.party.filter((m) => canFight(m, nz)).length
  const pcAlive = save.pc.boxes.flat().filter((m) => m && !m.dead && m.egg === undefined).length
  // Mode K.O. : équipe entièrement morte = défaite = fin de la run (même avec des monstres au PC)
  const out = koMode && fighters === 0 ? 'gameover' : wipeOutcome(fighters, pcAlive, nz)
  if (out === 'gameover') {
    st.gameOver = true
    notice.gameOver = true
  } else if (out === 'empty') notice.messages.push(tr('Ton équipe est vide : retire un {#Mon} vivant du PC.', 'Your party is empty: withdraw a living {#Mon} from the PC.'))
}

// Seconde chance utilisée au PC : PV au maximum.
export function healRevived(save: SaveData, box: number, slot: number): void {
  const mon = save.pc.boxes[box]?.[slot]
  if (mon) mon.currentHp = computeStats(mon)?.hp ?? mon.currentHp
}

// --- Boutique : limite d'achat de Balls ---
export function nzBuyRefusal(save: SaveData, key: string, qty: number): string | null {
  const nz = rulesOf(save).nz
  if (!nz || nz.ballLimit <= 0 || !isBall(key)) return null
  const left = ballsLeftToBuy(stateOf(save, nz), nz)
  if (qty <= left) return null
  return left === 0 ? tr('Limite de {#Ball}s atteinte (Nuzlocke).', '{#Ball} limit reached (Nuzlocke).') : tr(`Nuzlocke : tu ne peux plus acheter que ${left} {#Ball}(s).`, `Nuzlocke: you can only buy ${left} more {#Ball}(s).`)
}
export function nzNoteBuy(save: SaveData, key: string, qty: number): void {
  const nz = rulesOf(save).nz
  if (nz && nz.ballLimit > 0 && isBall(key)) stateOf(save, nz).ballsBought += qty
}

// Mode Super Bonbon : les Super Bonbons ne s'usent pas (infinis) et ne se revendent pas.
export function infiniteCandy(save: SaveData, key: string): boolean {
  return !!rulesOf(save).nz?.rareCandies && key === `item:${RARE_CANDY_ITEM}`
}
// Les monstres nés dans une partie en mode Super Bonbon sont marqués (pas légitimes en Arène).
setCandyMode((save) => !!rulesOf(save as SaveData).nz?.rareCandies)
export function nzSellRefusal(save: SaveData, key: string): string | null {
  return infiniteCandy(save, key) ? tr('Mode Super Bonbon : ils ne se revendent pas.', 'Rare Candy mode: they cannot be sold.') : null
}

// Ce que le jeu (renderer) doit savoir pour ses menus.
export function nzStatus(save: SaveData): { active: boolean; permadeath: boolean; noCenters: boolean; noFly: boolean; gameOver: boolean; revivesLeft: number } {
  const { permadeath, nz } = rulesOf(save)
  return { active: !!nz, permadeath, noCenters: !!nz?.noCenters, noFly: !!nz?.noFly, gameOver: !!save.nuzlocke?.gameOver, revivesLeft: save.nuzlocke?.revivesLeft ?? 0 }
}
