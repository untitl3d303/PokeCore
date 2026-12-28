// Studio photo et album côté jeu : ce qui entre dans la partie et les images montrées à la fenêtre.
// Les accessoires ne sont pas consommés par une photo (supposé).
import { ALBUM_MAX, photoDay, STUDIO_LIMIT, type DsShot, type PhotoAnswers, type PhotoAsk, type ShotView, type StudioOpen } from '@shared/dsPhoto'
import type { SaveData, StoredMon } from '@shared/mon'
import { sinnohZone } from '@shared/sinnoh'
import { inBox, MON_X, MON_Y, type Piece } from '@shared/sinnohContestVisualShow'
import { ACCESSORY_COUNT, accessoryCount, BACKDROP_COUNT, canFitAccessory, hasBackdrop } from '@shared/sinnohFashion'
import { tr } from '@shared/lang/tr'
import { loadGameNames, speciesName } from './frNames'
import { gameDex } from './gameData'
import { creatureYOffset } from './nds/gen4/gen4Creatures'
import { findFashionBanks } from './nds/gen4/gen4ContestShop'
import { backdropPortrait, dressWithBackdrop, visualArt } from './nds/gen4/gen4ContestVisualGfx'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { readGen4Names, TEXT_ARCHIVE } from './nds/gen4/gen4Names'
import { readGen4Text } from './nds/gen4/gen4Text'
import type { NdsRom } from './nds/ndsRom'
import { overlayCount, readOverlay } from './nds/ndsOverlay'
import { loadSave, writeSave } from './saveStore'
import { platinumRom } from './sinnohData'
import { sinnohBattleSprites } from './sinnohMonImage'
import { isSinnoh, sinnohGirl } from './sinnohPlay'

/** Commandes « story » des scripts ; null = pas un sujet d'ici. */
export function dsPhotoService(op: string, a: number[], save: SaveData): number | null {
  if (!op.startsWith('photo')) return null
  if (op === 'photohas') return a[0] === 0 && save.dsPhotos?.portrait ? 1 : 0 // seul le premier cadre est le nôtre
  if (op === 'photocount') return save.dsPhotos?.album?.length ?? 0
  if (op === 'photoalbumfull') return (save.dsPhotos?.album?.length ?? 0) >= ALBUM_MAX ? 1 : 0
  if (op === 'photochance') return Math.floor(Math.random() * 101) <= Math.min(100, a[0]) ? 1 : 0 // supposé : décompilation
  if (op === 'photobackfull') return freeBackdrops(save).length ? 0 : 1
  if (op === 'photoback') {
    const free = freeBackdrops(save)
    return free.length ? free[Math.floor(Math.random() * free.length)] : 0 // le script le donne ensuite
  }
  return null
}

// Fonds que l'employé du studio de HeartGold peut offrir : les premiers seulement (supposé : décompilation)
const STUDIO_BACKDROPS = 14
const freeBackdrops = (save: SaveData): number[] => Array.from({ length: STUDIO_BACKDROPS }, (_, id) => id).filter((id) => !hasBackdrop(save.sinnohFashion, id))

const GIFTS = 39 // taille de la liste des accessoires offerts (supposé : décompilation)

/** La liste des accessoires offerts, reconnue à sa forme : GIFTS numéros croissants non consécutifs, calés
 * sur 4 octets et suivis d'un remplissage. Une seule correspondance, sinon null. */
export function findGiftAccessories(code: Buffer): number[] | null {
  const found: number[][] = []
  for (let at = 0; at + GIFTS < code.length; at += 4) {
    let k = 1
    while (k < GIFTS && code[at + k] > code[at + k - 1]) k++
    const last = code[at + GIFTS - 1]
    if (k === GIFTS && last < ACCESSORY_COUNT && last - code[at] >= GIFTS && code[at + GIFTS] <= last) found.push([...code.subarray(at, at + GIFTS)])
  }
  return found.length === 1 ? found[0] : null
}

const lists = new WeakMap<NdsRom, number[]>()

/** Liste lue dans le module 2 de HeartGold ; introuvable : tous les accessoires (le joueur a payé). */
export function giftAccessories(rom: NdsRom): number[] {
  let list = lists.get(rom)
  if (!list) {
    list = safe(() => (overlayCount(rom) > 2 ? findGiftAccessories(readOverlay(rom, 2)) : null), null) ?? Array.from({ length: ACCESSORY_COUNT }, (_, id) => id)
    lists.set(rom, list)
  }
  return list
}

/** Commandes « story » du cadeau qui lisent la ROM. */
export async function dsPhotoGiftService(op: string, _a: number[], save: SaveData): Promise<number | null> {
  if (op !== 'photofull' && op !== 'photoacc') return null
  const rom = await platinumRom()
  const list = rom ? giftAccessories(rom) : []
  // Coffret Mode plein : plus aucun des accessoires offerts ne peut entrer
  if (op === 'photofull') return list.some((id) => canFitAccessory(save.sinnohFashion, id, 1)) ? 0 : 1
  return list.length ? list[Math.floor(Math.random() * list.length)] : 0
}

const safe = <T>(make: () => T, other: T): T => {
  try {
    return make()
  } catch (e) {
    console.error('[photo]', e)
    return other
  }
}

function fashionNames(rom: NdsRom): { accessories: string[]; backdrops: string[] } {
  return safe(() => {
    const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
    const at = findFashionBanks(banks)
    return { accessories: banks[at.accessories] ?? [], backdrops: banks[at.backdrops] ?? [] }
  }, { accessories: [], backdrops: [] })
}

const nameOf = async (mon: StoredMon): Promise<string> => mon.nickname ?? speciesName(await loadGameNames().catch(() => null), mon.species) ?? mon.species
const front = async (dex: number, shiny: boolean): Promise<string> => (await sinnohBattleSprites(dex, shiny).catch(() => null))?.front ?? ''
const yOffset = (rom: NdsRom, dex: number): number => safe(() => creatureYOffset(rom, dex) ?? 0, 0)

async function studio(rom: NdsRom, save: SaveData, slot: number): Promise<StudioOpen | null> {
  const mon = save.party[slot]
  if (!mon || mon.egg !== undefined) return null
  const names = fashionNames(rom)
  const box = save.sinnohFashion
  const owned = Array.from({ length: ACCESSORY_COUNT }, (_, id) => ({ id, count: accessoryCount(box, id), name: names.accessories[id] ?? '' })).filter((x) => x.count > 0)
  const dex = gameDex.species.get(mon.species).num
  const name = await nameOf(mon)
  return {
    setup: { type: 0, rank: 0 },
    art: visualArt(rom, owned.map((x) => x.id)),
    mons: [{ dex, shiny: !!mon.shiny, name, front: await front(dex, !!mon.shiny) }],
    yOffsets: [yOffset(rom, dex)],
    owned,
    limit: STUDIO_LIMIT,
    seconds: 0,
    theme: 0,
    labels: { theme: '', themeName: '', done: tr('Prendre la photo ?', 'Take the photo?'), quit: tr('Sortir', 'Leave'), contest: name },
    intro: [],
    backdrops: Array.from({ length: BACKDROP_COUNT }, (_, id) => id).filter((id) => hasBackdrop(box, id)).map((id) => ({ id, name: names.backdrops[id] ?? `${id + 1}`, dress: dressWithBackdrop(rom, id) }))
  }
}

/** Vrai si tout ce qui est posé est possédé, en bon nombre, dans le cadre. */
function allowed(items: unknown, save: SaveData): items is Piece[] {
  if (!Array.isArray(items) || items.length > STUDIO_LIMIT) return false
  const used = new Map<number, number>()
  return (items as Partial<Piece>[]).every((p) => {
    if (!p || !Number.isInteger(p.id) || !inBox(p.x as number, p.y as number)) return false
    used.set(p.id!, (used.get(p.id!) ?? 0) + 1)
    return used.get(p.id!)! <= accessoryCount(save.sinnohFashion, p.id!)
  })
}

async function dress(rom: NdsRom, save: SaveData, ask: Extract<PhotoAsk, { kind: 'dress' }>): Promise<true | null> {
  const mon = save.party[ask.slot]
  if (!mon || mon.egg !== undefined || !allowed(ask.items, save)) return null
  const dex = gameDex.species.get(mon.species).num
  const off = yOffset(rom, dex)
  const backdrop = ask.backdrop !== undefined && hasBackdrop(save.sinnohFashion, ask.backdrop) ? ask.backdrop : undefined
  ;(save.dsPhotos ??= {}).portrait = {
    dex,
    shiny: !!mon.shiny,
    name: await nameOf(mon),
    trainer: save.trainerName,
    items: ask.items.map((p) => ({ id: p.id, x: Math.round(p.x - MON_X), y: Math.round(p.y - MON_Y - off) })),
    backdrop,
    date: photoDay(new Date())
  }
  await writeSave(save)
  return true
}

const view = async (shot: DsShot): Promise<ShotView> => ({ ...shot, team: await Promise.all(shot.team.map(async (m) => ({ ...m, front: await front(m.dex, m.shiny) }))) })

async function take(rom: NdsRom, save: SaveData, id: number, map: { group: number; index: number } | null): Promise<ShotView | null> {
  const album = ((save.dsPhotos ??= {}).album ??= [])
  if (album.length >= ALBUM_MAX) return null
  const mons = save.party.filter((m) => m.egg === undefined)
  const team = await Promise.all(mons.map(async (m) => ({ dex: gameDex.species.get(m.species).num, shiny: !!m.shiny, name: await nameOf(m) })))
  const zone = map ? sinnohZone(map.group, map.index) : undefined
  const place = zone === undefined ? '' : safe(() => readGen4Names(rom).places[readZoneHeaders(rom)[zone]?.place] ?? '', '')
  const follower = mons.findIndex((m) => m.currentHp > 0)
  const shot: DsShot = { id, date: photoDay(new Date()), zone, place, girl: sinnohGirl(), team, follower: follower < 0 ? undefined : follower }
  album.push(shot)
  await writeSave(save)
  return view(shot)
}

/** Demandes de la fenêtre ; null = impossible (le script reçoit « annulé »). */
export async function dsPhotoScreen(ask: PhotoAsk): Promise<PhotoAnswers[PhotoAsk['kind']] | null> {
  try {
    const rom = isSinnoh() ? await platinumRom() : null
    if (!rom || !ask) return null
    const save = await loadSave()
    if (ask.kind === 'studio') return await studio(rom, save, ask.slot)
    if (ask.kind === 'dress') return await dress(rom, save, ask)
    if (ask.kind === 'shot') return await take(rom, save, ask.id, ask.map)
    if (ask.kind === 'album') return await Promise.all((save.dsPhotos?.album ?? []).map(view))
    const portrait = save.dsPhotos?.portrait
    if (!portrait) return null
    if (ask.kind === 'title') {
      portrait.title = String(ask.title).slice(0, 24)
      await writeSave(save)
      return true
    }
    const art = visualArt(rom, portrait.items.map((p) => p.id))
    return {
      ...portrait,
      front: await front(portrait.dex, portrait.shiny),
      yOffset: yOffset(rom, portrait.dex),
      backdropName: portrait.backdrop === undefined ? '' : (fashionNames(rom).backdrops[portrait.backdrop] ?? ''),
      background: (portrait.backdrop !== undefined && backdropPortrait(rom, portrait.backdrop)) || art.top,
      framed: portrait.backdrop !== undefined && !!backdropPortrait(rom, portrait.backdrop),
      accessories: art.accessories
    }
  } catch (e) {
    console.error('[photo]', e)
    return null
  }
}
