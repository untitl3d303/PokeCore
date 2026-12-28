// Fouille du Souterrain côté principal : points dans les murs, partie en cours, gains rangés dans la sauvegarde.
import { sysIds } from '@shared/gameProfile'
import type { SaveData } from '@shared/mon'
import { sinnohZone } from '@shared/sinnoh'
import { itemFromDs } from '../shared/sinnohItems'
import { isUnderZone } from '../shared/sinnohUnder'
import { DIG_W, hit, isSphere, newBoard, sphereSize, uncovered, wallSpots, type DigBoard, type DigStart, type DigStep, type UnderRadar, type UnderReply, type UnderRequest } from '../shared/sinnohUnderDig'
import { digArt, digItemImage } from './nds/gen4/gen4UnderDigArt'
import { digData } from './nds/gen4/gen4UnderDigData'
import { underTalk } from './nds/gen4/gen4UnderPeople'
import { armTraps, bury, isArmed, retrieve, sphereBag, springTrap, vendorTalk } from './sinnohUnderLife'
import { newTraps } from '../shared/sinnohUnderLife'
import { readTiles } from './nds/gen4/gen4Maps'
import { underBlock, underMatrix } from './nds/gen4/gen4UnderMap'
import type { NdsRom } from './nds/ndsRom'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'
import { loadSave, writeSave } from './saveStore'

const PHRASES = { sphere: 69, item: 17, ask: 19, ping: 62, collapse: 63, done: 64, full: 65, tutorial: 85 }
const SPHERE_SLOTS = 40
const MAX_STACK = 999
const rand = (n: number): number => (n > 0 ? Math.floor(Math.random() * n) : 0)

let game: DigBoard | null = null // la fouille ouverte ; perdue si le jeu se ferme

/** Points d'un bloc, tirés à la première visite d'une descente. */
function spotsOf(rom: NdsRom, save: SaveData, zone: number): number[] | null {
  const m = underMatrix(rom)
  const block = m && underBlock(m, zone)
  if (!block) return null
  const all = ((save.sinnohUnder ??= {}).walls ??= {})
  if (all[zone]) return all[zone]
  const blocked = readTiles(rom, block.land).map((t) => t.blocked)
  const spots = wallSpots(blocked, rand)
  ;(save.sinnohUnder.traps ??= {})[zone] = newTraps(blocked, spots, rand)
  armTraps(zone, save.sinnohUnder.traps[zone])
  return (all[zone] = spots)
}

async function radar(rom: NdsRom, save: SaveData, zone: number, x: number, y: number): Promise<UnderRadar | null> {
  const spots = spotsOf(rom, save, zone)
  if (!spots) return null
  await writeSave(save)
  const d = digData(rom)
  const art = digArt(rom)
  const talk = vendorTalk(rom, zone, x, y) ?? (await retrieve(rom, save, zone, x, y))
  const free = x >= 0 && !readTiles(rom, underBlock(underMatrix(rom)!, zone)!.land)[y * 32 + x]?.blocked
  if (free && !talk) return null // sol vide : rien
  const glints = (save.sinnohUnder?.buried ?? []).filter((b) => b.zone === zone).map((b) => b.cell)
  return { talk: talk ?? undefined, spots: [...spots, ...glints].map((c) => ({ x: c % 32, y: Math.floor(c / 32) })), question: d.text(PHRASES.ask), ping: d.text(PHRASES.ping, { count: spots.length }), sparkle: art.anims[8] ?? [], sound: art.sounds.shine }
}

async function open(rom: NdsRom, save: SaveData, zone: number, x: number, y: number): Promise<DigStart | null> {
  const spots = spotsOf(rom, save, zone)
  const at = y * 32 + x
  if (!spots?.includes(at)) return null
  const d = digData(rom)
  const art = digArt(rom) // avant de retirer le point : une image illisible ne le consomme pas
  const under = (save.sinnohUnder ??= {})
  save.trainerId ??= rand(65536)
  const first = !under.mined
  game = newBoard(d.records, { first, odd: save.trainerId % 2 === 1, national: !!save.story?.flags.includes(sysIds(save.region).nationalDex), plates: new Set(under.plates ?? []) }, rand)
  const items = game.objects.map((o) => ({ png: digItemImage(rom, d.records[o.rec]), x: o.x * 16, y: 32 + o.y * 16 }))
  under.walls![zone] = spots.filter((c) => c !== at)
  await writeSave(save)
  return { art, items, dirt: [...game.dirt], wall: game.wall, intro: first ? [d.text(PHRASES.tutorial)] : [d.text(PHRASES.ping, { count: game.treasures })] }
}

/** Range les trésors dégagés ; renvoie les phrases à dire. */
function collect(rom: NdsRom, save: SaveData, board: DigBoard): string[] {
  const d = digData(rom)
  const under = (save.sinnohUnder ??= {})
  under.mined = true
  return uncovered(board).map((k) => {
    const id = d.records[board.objects[k].rec].id
    if (isSphere(id)) {
      const spheres = (under.spheres ??= [])
      if (spheres.length >= SPHERE_SLOTS) return d.text(PHRASES.full)
      const size = sphereSize(id, board.wall, rand)
      spheres.push([id, size])
      return d.text(PHRASES.sphere, { item: d.name(id), size })
    }
    const item = itemFromDs(d.itemOf(id))
    const key = `item:${item}`
    if (!item || (save.items[key] ?? 0) >= MAX_STACK) return d.text(PHRASES.full)
    save.items[key] = (save.items[key] ?? 0) + 1
    if (id >= 44 && !under.plates?.includes(id)) (under.plates ??= []).push(id)
    return d.text(PHRASES.item, { item: d.name(id) })
  })
}

async function strike(rom: NdsRom, x: number, y: number, hammer: boolean): Promise<DigStep | null> {
  const board = game
  if (!board || !Number.isInteger(x) || !Number.isInteger(y) || x >= DIG_W) return null
  const before = new Set(uncovered(board))
  const res = hit(board, x, y, !!hammer)
  if (!res) return null
  const messages: string[] = []
  if (res.end) {
    game = null
    const d = digData(rom)
    const save = await loadSave()
    messages.push(d.text(res.end === 'all' ? PHRASES.done : PHRASES.collapse), ...collect(rom, save, board))
    await writeSave(save)
  }
  return { dirt: [...board.dirt], wall: board.wall, rock: res.rock, item: res.item, shine: uncovered(board).filter((k) => !before.has(k)), end: res.end, messages }
}

export async function underDig(req: UnderRequest): Promise<UnderReply> {
  try {
    const rom = isJohto() ? null : await platinumRom()
    if (!rom) return null
    if (req.op === 'hit') return await strike(rom, req.x, req.y, req.hammer)
    if (req.op === 'bag') return sphereBag(rom, await loadSave())
    const zone = sinnohZone(req.group, req.index)
    if (!isUnderZone(zone)) return null
    if (req.op === 'step') {
      if (!isArmed(zone)) {
        // arrivée sur un bloc : points et pièges tirés une fois par descente
        const save = await loadSave()
        spotsOf(rom, save, zone)
        const state = (save.sinnohUnder ??= {})
        armTraps(zone, state.traps?.[zone] ?? [])
        const hello = !state.roark
        state.roark = true
        await writeSave(save)
        if (hello) return { lines: [underTalk(rom, 91, save.trainerName)] } // première descente : Pierrick
      }
      return await springTrap(rom, loadSave, zone, req.x, req.y)
    }
    const save = await loadSave()
    if (req.op === 'bury') return { lines: await bury(rom, save, zone, req.slot, req.x, req.y) }
    return req.op === 'radar' ? await radar(rom, save, zone, req.x, req.y) : await open(rom, save, zone, req.x, req.y)
  } catch (e) {
    console.error('Souterrain, fouille :', e)
    return null
  }
}
