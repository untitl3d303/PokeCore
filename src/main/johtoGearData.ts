// Appareil de poche de Johto : habillage lu dans la ROM HeartGold (horloge, onglets, chiffres), répertoire et appels.
import { phoneFlag, type GearArt, type GearOpen } from '../shared/johtoGear'
import type { CallContext, JohtoCall } from '../shared/johtoCall'
import { johtoCallPick, johtoCallTalk, type CallWho } from './johtoCallTalk'
import type { NdsRom } from './nds/ndsRom'
import { canvas, cellImage, chars, drawScreen, palette, pngUrl, readScreen, type Img } from './nds/gen4/gen4UiGfx'
import { hgssPhone } from './nds/hgss/hgssPhone'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'
import { loadSave } from './saveStore'

const ARCHIVE = 'a/1/4/3'
const ALWAYS = [0, 1] // Maman et le Prof. Orme : donnés avec l'appareil et le premier monstre (supposé pour les anciennes parties)

const base64 = (i: Img): string => pngUrl(i).split(',')[1]

function screen(arc: Buffer[], map: number, tiles: number, pal: number, rows: number): Img {
  const out = canvas(256, rows)
  return drawScreen(out, readScreen(arc[map]), { chars: chars(arc[tiles]), pal: palette(arc[pal]) }, 0, 0, 32, rows / 8)
}

export function gearArt(rom: NdsRom): GearArt {
  const arc = rom.narc(ARCHIVE)
  if (arc.length !== 60) throw new Error(`archive inattendue : ${ARCHIVE}`)
  const cell = (i: number) => {
    const img = cellImage(arc[12], arc[6], palette(arc[0]), i)
    return { png: base64(img), w: img.width, h: img.height }
  }
  return {
    clock: base64(screen(arc, 42, 36, 24, 192)),
    tabs: base64(screen(arc, 54, 48, 30, 64)),
    digits: Array.from({ length: 11 }, (_, i) => cell(i)),
    days: Array.from({ length: 7 }, (_, i) => cell(11 + i))
  }
}

async function gearRom(): Promise<NdsRom | null> {
  return isJohto() ? platinumRom() : null
}

export async function johtoGearOpen(): Promise<GearOpen | null> {
  const rom = await gearRom()
  if (!rom) return null
  try {
    const flags = new Set((await loadSave()).story?.flags ?? [])
    const phone = hgssPhone(rom)
    const contacts = (phone?.contacts ?? []).filter((c) => ALWAYS.includes(c.id) || flags.has(phoneFlag(c.id))).map((c) => ({ id: c.id, name: c.name }))
    return { art: gearArt(rom), contacts }
  } catch (e) {
    console.error('Johto, appareil illisible :', e)
    return null
  }
}

async function caller(): Promise<CallWho> {
  const save = await loadSave()
  return { name: save.trainerName ?? '', girl: save.intro?.gender === 1 ? 1 : 0 }
}

export async function johtoGearCall(id: number, ctx: CallContext, incoming: boolean): Promise<JohtoCall | null> {
  const rom = await gearRom()
  if (!rom) return null
  try {
    return johtoCallTalk(rom, id, incoming, ctx, await caller())
  } catch (e) {
    console.error('Johto, appel illisible :', e)
    return null
  }
}

export async function johtoCallRing(ctx: CallContext, skip: number[]): Promise<number | null> {
  const rom = await gearRom()
  if (!rom) return null
  try {
    return johtoCallPick(rom, ctx, skip)
  } catch (e) {
    console.error('Johto, sonnerie illisible :', e)
    return null
  }
}
