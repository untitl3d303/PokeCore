// Parc de l'Amitié : passage de créatures d'une partie Rouge Feu ou Émeraude vers une partie Platine ou HeartGold du même joueur.
// Règle : jamais dans les deux parties, jamais nulle part.
// Ordre : journal, retrait de l'origine, ajout à l'arrivée, journal effacé ; `recoverPark` finit un passage coupé.
import { toID } from '@pkmn/dex'
import type { SaveData, StoredMon } from '@shared/mon'
import { addToPc } from '@shared/pcStorage'

export type ParkSave = SaveData
// back : retour du parc vers la partie d'origine (sinon dépôt)
export interface ParkJournal { from: string; to: string; mons: StoredMon[]; back?: boolean }

export interface ParkIo {
  readJournal(): Promise<ParkJournal | null>
  writeJournal(journal: ParkJournal | null): Promise<void>
  /** null : le fichier n'existe pas. Un fichier illisible doit lever une erreur, jamais rendre null. */
  read(id: string): Promise<ParkSave | null>
  write(id: string, save: ParkSave): Promise<void>
}

export const PARK_MAX = 6
const HIDDEN_MOVES = new Set(['cut', 'fly', 'surf', 'strength', 'flash', 'rocksmash', 'waterfall', 'dive'])

export type ParkRefusal = 'count' | 'missing' | 'game' | 'rules' | 'egg' | 'item' | 'move' | 'duplicate' | 'empty'

export const boxed = (d: ParkSave): StoredMon[] => d.pc.boxes.flat().filter((m): m is StoredMon => m !== null)
export const ownedUids = (d: ParkSave): Set<string> =>
  new Set([...d.party, ...boxed(d), ...(d.daycare?.mons.map((s) => s.mon) ?? []), ...(d.parkWaiting ?? [])].map((m) => m.uid))

/** Même prudence des deux côtés : partie Classique sans règle spéciale ni hasard. */
const plainRules = (d: ParkSave): boolean =>
  (d.gameMode ?? 'classic') === 'classic' && !d.random && !d.lockedRules?.nuzlocke && !d.lockedRules?.permadeath && !d.lockedRules?.koMode

/** Ce qui empêche une créature de partir (comme sur la console : ni oeuf ni capacité de terrain ; objet à retirer d'abord). */
export function parkRefusal(m: StoredMon): ParkRefusal | null {
  if (m.egg !== undefined) return 'egg'
  if (m.heldItem) return 'item' // les numéros d'objets ne sont pas les mêmes d'un jeu à l'autre
  if (m.moves.some((mv) => HIDDEN_MOVES.has(toID(mv)))) return 'move'
  return null
}

function without(d: ParkSave, uids: Set<string>): ParkSave {
  const out = structuredClone(d)
  out.party = out.party.filter((m) => !uids.has(m.uid))
  out.pc.boxes = out.pc.boxes.map((box) => box.map((m) => (m && uids.has(m.uid) ? null : m)))
  return out
}

function withWaiting(d: ParkSave, mons: StoredMon[], from?: string): ParkSave {
  const have = ownedUids(d)
  const added = mons.filter((m) => !have.has(m.uid))
  const parkFrom = from ? { ...d.parkFrom, ...Object.fromEntries(added.map((m) => [m.uid, from])) } : d.parkFrom
  return { ...d, parkWaiting: [...(d.parkWaiting ?? []), ...added], parkFrom }
}

// Retour chez soi : équipe s'il y a de la place, sinon PC ; PC plein : elles attendent dans le fichier.
function withBack(d: ParkSave, mons: StoredMon[]): ParkSave {
  const out = structuredClone(d)
  const have = ownedUids(out)
  for (const m of mons.filter((x) => !have.has(x.uid))) {
    if (out.party.length < 6) out.party.push(m)
    else if (!addToPc(out.pc, m)) (out.parkWaiting ??= []).push(m)
  }
  return out
}

/** Termine un passage interrompu. À appeler avant d'ouvrir une partie et avant tout nouveau passage. */
export async function recoverPark(io: ParkIo): Promise<void> {
  const journal = await io.readJournal()
  if (!journal) return
  const [from, to] = [await io.read(journal.from), await io.read(journal.to)]
  // encore à l'origine : le retrait n'a pas eu lieu, rien à faire pour elle
  const still = from ? ownedUids(from) : new Set<string>()
  const lost = journal.mons.filter((m) => !still.has(m.uid))
  if (lost.length) {
    if (to) await io.write(journal.to, journal.back ? withBack(to, lost) : withWaiting(to, lost, journal.from))
    // arrivée supprimée entre-temps : rendues à la partie de départ
    else if (from) await io.write(journal.from, journal.back ? withWaiting(from, lost, journal.to) : withBack(from, lost))
    else return // les deux fichiers ont disparu : le journal reste, il les garde
  }
  await io.writeJournal(null)
}

/** Dépose des créatures. Rend la raison du refus, ou null quand c'est fait. */
export async function depositPark(io: ParkIo, fromId: string, toId: string, uids: string[]): Promise<ParkRefusal | null> {
  await recoverPark(io)
  if (await io.readJournal()) return 'missing' // un passage reste à finir
  const wanted = new Set(uids)
  if (!wanted.size || wanted.size !== uids.length || wanted.size > PARK_MAX) return 'count'
  const [from, to] = [await io.read(fromId), await io.read(toId)]
  if (!from || !to) return 'missing'
  if ((from.region !== undefined && from.region !== 'kanto' && from.region !== 'hoenn') || (to.region !== 'sinnoh' && to.region !== 'johto')) return 'game'
  if (!plainRules(from) || !plainRules(to)) return 'rules'
  if ((to.parkWaiting?.length ?? 0) + wanted.size > PARK_MAX) return 'count'
  const mons = [...from.party, ...boxed(from)].filter((m) => wanted.has(m.uid))
  if (mons.length !== wanted.size) return 'missing'
  for (const m of mons) {
    const why = parkRefusal(m)
    if (why) return why
  }
  const have = ownedUids(to)
  if (mons.some((m) => have.has(m.uid))) return 'duplicate'
  const left = without(from, wanted)
  if (!left.party.some((m) => m.egg === undefined)) return 'empty' // il reste toujours quelqu'un dans l'équipe
  const moved = structuredClone(mons)
  if (from.tainted) for (const m of moved) if (m.trust) m.trust.status = 'uncertified'
  await io.writeJournal({ from: fromId, to: toId, mons: moved })
  await io.write(fromId, left)
  await io.write(toId, withWaiting(to, moved, fromId))
  await io.writeJournal(null)
  return null
}

/** Rend une créature qui attend au parc à sa partie d'origine (tant que l'épreuve n'est pas en cours). */
export async function returnPark(io: ParkIo, parkId: string, uid: string): Promise<ParkRefusal | null> {
  await recoverPark(io)
  if (await io.readJournal()) return 'missing'
  const park = await io.read(parkId)
  const mon = park?.parkWaiting?.find((m) => m.uid === uid)
  const homeId = park?.parkFrom?.[uid]
  if (!park || !mon || !homeId) return 'missing'
  const home = await io.read(homeId)
  if (!home) return 'missing' // partie d'origine supprimée : la créature reste au parc
  await io.writeJournal({ from: parkId, to: homeId, mons: [mon], back: true })
  await io.write(parkId, { ...park, parkWaiting: park.parkWaiting!.filter((m) => m.uid !== uid) })
  await io.write(homeId, withBack(home, [mon]))
  await io.writeJournal(null)
  return null
}
