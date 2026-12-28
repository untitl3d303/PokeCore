// Parc de l'Amitié (Platine) et Parc des Amis (HeartGold) : passage depuis une autre partie, puis l'épreuve. Commandes des scripts, pas, écran de choix.
import { tr } from '@shared/lang/tr'
import { sinnohZone } from '@shared/sinnoh'
import { PARK_BALLS, parkPick, parkScore, parkSteps, speciesArea, tileArea, type ParkSpecies } from '@shared/sinnohPark'
import type { SinnohParkAsk, SinnohParkView } from '@shared/sinnohParkAsk'
import { ROM_BASE } from '@shared/scriptIr'
import type { SafariData } from '@shared/safariData'
import type { SafariStatus } from '@shared/api'
import { addToPc } from '@shared/pcStorage'
import { encTypeOf } from '@shared/wild'
import type { SaveData, StoredMon } from '@shared/mon'
import { activeSlot, listSlots, loadSave, parkMirror, trainerCard, writeSave } from './saveStore'
import { parkIo, parkRecover } from './sinnohParkStore'
import { depositPark, parkRefusal, returnPark, type ParkRefusal } from './sinnohParkTransfer'
import { withShared } from './twin/shared'
import { loadGameNames, speciesName } from './frNames'
import { gameDex } from './gameData'
import { getMapData } from './mapData'
import { isJohto, isSinnoh } from './sinnohPlay'
import { platinumRom } from './sinnohData'
import { readParkTable } from './nds/gen4/gen4Park'
import { sinnohScripts } from './nds/gen4/sinnohScripts'

// la carte de l'épreuve : D10R0101 à Johto, le Parc de l'Amitié à Sinnoh
export const parkZone = (): number => (isJohto() ? 109 : 251)

const here = (): boolean => isSinnoh()
const show = (save: SaveData): boolean => !!save.park && save.park.done === undefined
let target: string | null = null // créature sortie des herbes, en attente du combat

const table = async (): Promise<ParkSpecies[] | null> => {
  const rom = await platinumRom()
  return rom ? readParkTable(rom) : null
}
const entry = (t: ParkSpecies[], m: StoredMon): ParkSpecies | undefined => t[gameDex.species.get(m.species).num - 1]
const seconds = async (): Promise<number> => (await trainerCard()).playSeconds

/** La créature à combattre sur cette carte (null = pas de rencontre du parc en attente). */
export async function parkFoe(group: number, index: number): Promise<StoredMon | null> {
  if (!here() || sinnohZone(group, index) !== parkZone() || !target) return null
  const save = await loadSave()
  return (show(save) && save.parkWaiting?.find((m) => m.uid === target && !save.park!.order.includes(m.uid))) || null
}

/** Prise : notée dans l'épreuve seulement ; la créature reste en attente au parc jusqu'au rangement. */
export async function parkCaught(uid: string): Promise<void> {
  target = null
  const save = await loadSave()
  if (!show(save) || save.park!.order.includes(uid)) return
  save.park!.order.push(uid)
  await writeSave(save)
}

/** Un pas : vrai = une rencontre commence. Hors du parc, une épreuve restée ouverte est abandonnée. */
export async function parkStep(save: SaveData, pos?: { map: number; x: number; y: number; group?: number }, rng: () => number = Math.random): Promise<{ water: boolean } | null> {
  if (!here() || !show(save) || !pos || pos.group === undefined) return null
  if (sinnohZone(pos.group, pos.map) !== parkZone()) {
    delete save.park
    target = null
    await writeSave(save)
    return null
  }
  const state = save.park!
  if (--state.steps > 0) return writeSave(save).then(() => null)
  state.steps = parkSteps(rng)
  await writeSave(save)
  const map = await getMapData(isJohto() ? 'johto' : 'sinnoh', pos.group, pos.map)
  const terrain = map.status === 'ok' ? encTypeOf(map.map.wildAttr?.[pos.y * map.map.width + pos.x]) : 0
  const t = terrain === 1 || terrain === 2 ? await table() : null
  if (!t) return null
  const left = (save.parkWaiting ?? []).filter((m) => !state.order.includes(m.uid)).flatMap((m) => {
    const e = entry(t, m)
    return e ? [{ uid: m.uid, area: speciesArea(e), rarity: e.rarity }] : []
  })
  target = parkPick(left, tileArea(pos.x, pos.y, terrain === 2), rng)
  return target ? { water: terrain === 2 } : null
}

export function parkHud(save: SaveData): SafariStatus | undefined {
  if (!here() || !show(save)) return undefined
  const balls = PARK_BALLS - save.park!.order.length
  return { balls, steps: -1, label: tr(`Parc Balls : ${balls}`, `Park Balls: ${balls}`), quit: tr('Abandonner', 'Retire') }
}

/** Scripts de la carte : 3 = tout est pris, 4 = abandonner par le menu. */
export async function parkScripts(): Promise<SafariData | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const zs = sinnohScripts(rom, parkZone(), [3, 4])
  const [done, retire] = [zs.entry(3) - ROM_BASE, zs.entry(4) - ROM_BASE]
  return { ir: zs.ir, texts: {}, scripts: { timeUp: retire, retire, outInBattle: done, outAfterCatch: done } }
}

export async function parkGet(): Promise<{ status: SafariStatus; data: SafariData | null } | null> {
  const status = parkHud(await loadSave())
  return status ? { status, data: await parkScripts() } : null
}

/** Commandes des scripts (hall et parc). */
export async function sinnohParkService(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (!op.startsWith('sinnohpark')) return null
  if (!here()) return 0
  const waiting = save.parkWaiting ?? []
  switch (op) {
    case 'sinnohparkcount': return waiting.length
    case 'sinnohparkstart':
      target = null
      save.park = { order: [], steps: parkSteps(Math.random), start: await seconds() }
      break
    case 'sinnohparkend':
      target = null
      if (show(save)) save.park!.done = Math.max(0, (await seconds()) - save.park!.start)
      break
    case 'sinnohparkpoints': { // a = [0 prises, 1 temps, 2 types, 3 total]
      const t = await table()
      if (!t || !save.park) return 0
      const types = save.park.order.flatMap((uid) => {
        const m = waiting.find((x) => x.uid === uid)
        return m ? [[...gameDex.species.get(m.species).types] as string[]] : []
      })
      return parkScore(waiting.map((m) => entry(t, m)?.points ?? 0), types, save.park.done ?? 0)[a[0]] ?? 0
    }
    case 'sinnohparkmove': { // rangées au PC, dans la même écriture que leur retrait de l'attente
      const left = waiting.filter((m) => !addToPc(save.pc, m))
      for (const m of waiting) {
        if (left.includes(m)) continue
        const num = gameDex.species.get(m.species).num
        for (const list of [save.dex.seen, save.dex.caught]) if (!list.includes(num)) list.push(num)
      }
      save.parkWaiting = left // jamais retiré : [] veut dire vide (voir writeSave)
      delete save.park
      break
    }
    default: return null
  }
  await writeSave(save)
  return 0
}

const REFUSAL: Record<ParkRefusal, () => string> = {
  count: () => tr('Il y a six places au parc.', 'The park holds six.'),
  missing: () => tr('Introuvable. Enregistre d’abord cette partie (menu Sauvegarder).', 'Not found. Save this game first.'),
  game: () => tr('Seules les parties Rouge Feu et Émeraude peuvent envoyer.', 'Only FireRed and Emerald games can send.'),
  rules: () => tr('Réservé aux parties Classique sans Nuzlocke, K.O. ni hasard.', 'Plain Classic games only.'),
  egg: () => tr('Un œuf ne peut pas passer.', 'An egg cannot be moved.'),
  item: () => tr('Retire d’abord son objet.', 'Take its item first.'),
  move: () => tr('Il connaît une capacité de terrain (CS).', 'It knows a field move (HM).'),
  duplicate: () => tr('Il est déjà dans cette partie.', 'Already in this game.'),
  empty: () => tr('La partie d’origine doit garder quelqu’un dans son équipe.', 'The other game must keep someone in its team.')
}

async function view(error?: ParkRefusal | 'busy' | null): Promise<SinnohParkView> {
  const save = await loadSave()
  const names = await loadGameNames()
  const label = (m: StoredMon): string => `${m.nickname ?? speciesName(names, m.species) ?? m.species} N.${m.level}`
  const slots = await listSlots(names)
  const io = parkIo(parkMirror)
  const sources: SinnohParkView['sources'] = []
  for (const s of slots) {
    if (s.id === activeSlot() || (s.region !== 'kanto' && s.region !== 'hoenn') || s.busy) continue
    const d = await io.read(s.id).catch(() => null)
    if (!d) continue
    const mons = [...d.party, ...d.pc.boxes.flat().filter((m): m is StoredMon => m !== null)]
    const game = s.region === 'hoenn' ? tr('Émeraude', 'Emerald') : tr('Rouge Feu', 'FireRed')
    sources.push({ id: s.id, label: `${game} - ${s.trainerName}`, mons: mons.map((m) => {
      const why = parkRefusal(m)
      return { uid: m.uid, label: label(m), why: why ? REFUSAL[why]() : undefined }
    }) })
  }
  const waiting = (save.parkWaiting ?? []).map((m) => ({ uid: m.uid, label: label(m), home: slots.some((s) => s.id === save.parkFrom?.[m.uid] && !s.busy) }))
  const message = error === 'busy' ? tr('L’épreuve est en cours ou la partie est ouverte ailleurs.', 'The show is running or the game is open elsewhere.') : error ? REFUSAL[error]() : undefined
  return { waiting, sources, free: Math.max(0, PARK_BALLS - waiting.length), error: message }
}

/** Écran de choix : liste, dépôt, retour. Tout passe sous le verrou commun aux deux parties. */
export async function sinnohParkScreen(ask: SinnohParkAsk): Promise<SinnohParkView | null> {
  if (!here()) return null
  const active = activeSlot()
  if (ask?.op === 'list' || !active) return view()
  const error = await withShared('palpark', async (): Promise<ParkRefusal | 'busy' | null> => {
    await parkRecover(parkMirror)
    const io = parkIo(parkMirror)
    const save = await loadSave()
    if (show(save)) return 'busy'
    const open = (await listSlots(null)).filter((s) => s.busy).map((s) => s.id)
    try {
      if (ask.op === 'deposit') {
        if (open.includes(String(ask.from))) return 'busy'
        if (String(ask.from) === active || !Array.isArray(ask.uids)) return 'missing'
        // la partie en mémoire compte aussi : ce qu'elle a déjà ne passe pas une 2e fois
        if (ask.uids.length + (save.parkWaiting?.length ?? 0) > PARK_BALLS) return 'count'
        return await depositPark(io, String(ask.from), active, ask.uids.map(String))
      }
      const uid = String(ask.uid)
      if (!save.parkWaiting?.some((m) => m.uid === uid) || open.includes(save.parkFrom?.[uid] ?? '')) return 'missing'
      return await returnPark(io, active, uid)
    } catch (e) {
      console.error('Parc : passage interrompu', e)
      await parkRecover(parkMirror)
      return 'missing'
    }
  })
  return view(error)
}
