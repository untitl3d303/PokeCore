import { tr } from '@shared/lang/tr'
import { ipcMain } from 'electron'
import { IPC } from '@shared/api'
import type { SaveData, StoredMon } from '@shared/mon'
import { buryDead, wipeOutcome } from '@shared/nuzlocke'
import { addToPc, deposit, findFreeSlot, withdraw } from '@shared/pcStorage'
import { cleanTable, isDeadEntry, linkActions, partnersOf, type LinkAction, type LinkEntry, type LinkTable } from '@shared/soulLink'
import { loadSave, writeSave } from './saveStore'
import { loadGameNames, speciesName } from './frNames'
import { canFight, healRevived, rulesOf, soulState, stateOf } from './nuzlocke'

// Soul Link côté jeu : ma table de liens (lue dans la sauvegarde) et application de ce que font les autres joueurs.

export interface SoulLinkSync {
  active: boolean
  table: LinkTable // ma table, à envoyer aux autres
  messages: string[]
  gameOver?: boolean
}

type Where = { mon: StoredMon; party: number } | { mon: StoredMon; box: number; slot: number }
function findLinked(save: SaveData, zone: string): Where | null {
  const party = save.party.findIndex((m) => m.linkZone === zone)
  if (party >= 0) return { mon: save.party[party], party }
  for (let box = 0; box < save.pc.boxes.length; box++) {
    const slot = save.pc.boxes[box].findIndex((m) => m?.linkZone === zone)
    if (slot >= 0) return { mon: save.pc.boxes[box][slot] as StoredMon, box, slot }
  }
  return null
}

export function soulLinkOn(save: SaveData): boolean {
  return !!rulesOf(save).nz?.soulLink
}

// Met ma table à jour d'après la sauvegarde : nouvelles captures, passages équipe/PC, morts, relâchés, zones ratées.
export function scanMine(save: SaveData, nameOf: (m: StoredMon) => string, now: number): void {
  const s = soulState(save)
  const zones = new Set<string>()
  const dc = save.daycare ? [...save.daycare.mons, ...(save.daycare.route5 ? [save.daycare.route5] : [])].map((d) => d.mon) : []
  for (const m of [...save.party, ...save.pc.boxes.flat(), ...dc]) {
    if (!m?.linkZone) continue
    zones.add(m.linkZone)
    const loc = save.party.includes(m) ? 'party' : 'pc' // pension = hors équipe, comme le PC
    const e: LinkEntry = (s.mine[m.linkZone] ??= { label: m.metLocation ?? '', species: m.species, name: nameOf(m), loc, locAt: now })
    e.species = m.species // évolution
    e.name = nameOf(m)
    if (e.loc !== loc) {
      e.loc = loc
      e.locAt = now
    }
    if (m.dead && !isDeadEntry(e)) e.diedAt = now
    else if (!m.dead && isDeadEntry(e)) e.revivedAt = now // seconde chance
  }
  // relâché (mort sans cimetière, ou relâché du PC) : compte comme une mort pour le lien
  for (const [zone, e] of Object.entries(s.mine)) if (!e.failed && !zones.has(zone) && !isDeadEntry(e)) e.diedAt = now
  // 1re rencontre ratée : la capture liée des autres meurt
  for (const [zone, st] of Object.entries(save.nuzlocke?.zones ?? {})) {
    if (st === 'failed' && !s.mine[zone]) s.mine[zone] = { label: '', species: '', name: '', loc: 'pc', locAt: 0, diedAt: now, failed: true }
  }
}

const warned = new Set<string>() // échecs déjà signalés (équipe pleine...) : un seul message

// Applique une action imposée par un lien ; rend le message à montrer ('' = rien).
function apply(save: SaveData, a: LinkAction, nameOf: (m: StoredMon) => string): string {
  const s = soulState(save)
  const mine = s.mine[a.zone]
  const w = findLinked(save, a.zone)
  const who = a.cause.who
  const theirs = a.cause.entry.name
  if (a.kind === 'die') {
    mine.diedAt = a.at
    if (!w || w.mon.dead) return ''
    const { koMode, nz } = rulesOf(save)
    const toPc = !koMode && !!nz && (nz.keepDeadInPc || stateOf(save, nz).revivesLeft > 0)
    const name = nameOf(w.mon)
    if ('party' in w) buryDead(save.party, new Set([w.mon.uid]), save.items, (m) => toPc && addToPc(save.pc, m))
    else if (toPc) {
      if (w.mon.heldItem) save.items[w.mon.heldItem] = (save.items[w.mon.heldItem] ?? 0) + 1
      w.mon.heldItem = undefined
      w.mon.currentHp = 0
      w.mon.status = undefined
      w.mon.dead = true
    } else {
      if (w.mon.heldItem) save.items[w.mon.heldItem] = (save.items[w.mon.heldItem] ?? 0) + 1
      save.pc.boxes[w.box][w.slot] = null
    }
    const rest = toPc ? tr(' Il repose au PC.', ' It rests in the PC.') : ''
    return a.cause.entry.failed
      ? tr(`Soul Link : ${who} n'a rien capturé à ${mine.label || a.cause.entry.label}, ${name} meurt.${rest}`, `Soul Link: ${who} caught nothing at ${mine.label || a.cause.entry.label}, ${name} dies.${rest}`)
      : tr(`Soul Link : ${theirs} de ${who} est mort, ${name} meurt aussi.${rest}`, `Soul Link: ${who}'s ${theirs} died, ${name} dies too.${rest}`)
  }
  if (a.kind === 'revive') {
    mine.revivedAt = a.at
    if (!w || !w.mon.dead || !('box' in w)) return ''
    delete w.mon.dead
    healRevived(save, w.box, w.slot)
    return tr(`Soul Link : ${theirs} de ${who} a eu une seconde chance, ${nameOf(w.mon)} revit aussi (au PC).`, `Soul Link: ${who}'s ${theirs} got a second chance, ${nameOf(w.mon)} lives again too (in the PC).`)
  }
  // déplacement équipe <-> PC
  if (!w || w.mon.dead) {
    mine.loc = a.loc
    mine.locAt = a.at
    return ''
  }
  const name = nameOf(w.mon)
  let r: { ok: true } | { ok: false; reason: string }
  if (a.loc === 'pc' && 'party' in w) {
    const free = findFreeSlot(save.pc)
    r = free ? deposit(save, w.party, free.box, free.slot) : { ok: false, reason: tr('Le PC est plein.', 'The PC is full.') }
  } else if (a.loc === 'party' && 'box' in w) r = withdraw(save, w.box, w.slot)
  else r = { ok: true }
  if (r.ok) {
    mine.loc = a.loc
    mine.locAt = a.at
    return a.loc === 'pc'
      ? tr(`Soul Link : ${who} a rangé ${theirs} au PC, ${name} y va aussi.`, `Soul Link: ${who} put ${theirs} in the PC, ${name} goes there too.`)
      : tr(`Soul Link : ${who} a repris ${theirs} dans son équipe, ${name} rejoint la tienne.`, `Soul Link: ${who} took ${theirs} into their party, ${name} joins yours.`)
  }
  const key = `${a.zone}:${a.at}`
  if (warned.has(key)) return ''
  warned.add(key)
  return tr(`Soul Link : ${name} devrait suivre ${theirs} de ${who} (${a.loc === 'pc' ? 'au PC' : 'dans l’équipe'}), mais : ${r.reason}`, `Soul Link: ${name} should follow ${who}'s ${theirs} (${a.loc === 'pc' ? 'to the PC' : 'into the party'}), but: ${r.reason}`)
}

// Reçoit les tables des autres joueurs (null = juste relire), applique les liens, rend ma table.
export async function syncSoulLink(partners: Record<string, unknown> | null): Promise<SoulLinkSync> {
  const save = await loadSave()
  if (!soulLinkOn(save)) return { active: false, table: {}, messages: [] }
  const s = soulState(save)
  if (partners && typeof partners === 'object') {
    for (const [who, t] of Object.entries(partners).slice(0, 8)) s.partners[who.slice(0, 40)] = cleanTable(t)
  }
  const names = await loadGameNames()
  const nameOf = (m: StoredMon): string => m.nickname || speciesName(names, m.species) || m.species
  const now = Date.now()
  const before = JSON.stringify(s)
  scanMine(save, nameOf, now)
  const messages: string[] = []
  let deaths = false
  for (const a of linkActions(s)) {
    const msg = apply(save, a, nameOf)
    if (msg) messages.push(msg)
    if (a.kind === 'die') deaths = true
  }
  scanMine(save, nameOf, now)
  let gameOver = false
  if (deaths) {
    const { nz } = rulesOf(save)
    const fighters = save.party.filter((m) => canFight(m, nz)).length
    const pcAlive = save.pc.boxes.flat().filter((m) => m && !m.dead && m.egg === undefined).length
    const out = wipeOutcome(fighters, pcAlive, nz)
    if (out === 'gameover' && save.nuzlocke) {
      save.nuzlocke.gameOver = true
      gameOver = true
    } else if (out === 'empty') messages.push(tr('Ton équipe est vide : retire un {#Mon} vivant du PC.', 'Your party is empty: withdraw a living {#Mon} from the PC.'))
  }
  if (messages.length > 0 || gameOver || JSON.stringify(save.soulLink) !== before) await writeSave(save)
  return { active: true, table: s.mine, messages, ...(gameOver ? { gameOver } : {}) }
}

// Texte « lié à » d'un monstre (équipe et PC) ; undefined = pas lié.
export function linkLabel(save: SaveData, mon: StoredMon): string | undefined {
  if (!mon.linkZone || !save.soulLink) return undefined
  const ps = partnersOf(save.soulLink, mon.linkZone)
  if (ps.length === 0) return tr('Soul Link : lien en attente', 'Soul Link: link pending')
  const list = ps.map((p) => (p.entry.failed ? tr(`rien (${p.who})`, `nothing (${p.who})`) : tr(`${p.entry.name} de ${p.who}`, `${p.who}'s ${p.entry.name}`)))
  return tr(`Soul Link : lié à ${list.join(', ')}`, `Soul Link: linked to ${list.join(', ')}`)
}

export function registerSoulLinkIpc(): void {
  ipcMain.handle(IPC.soulLinkSync, async (_e, partners: unknown) => syncSoulLink(partners && typeof partners === 'object' ? (partners as Record<string, unknown>) : null))
}
