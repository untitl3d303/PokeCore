// Appareil de poche de Johto : habillage lu dans la ROM HeartGold (horloge, onglets, chiffres), répertoire et appels.
import { phoneFlag, type GearArt, type GearCall, type GearOpen } from '../shared/johtoGear'
import type { NdsRom } from './nds/ndsRom'
import { canvas, cellImage, chars, drawScreen, palette, pngUrl, readScreen, type Img } from './nds/gen4/gen4UiGfx'
import { hgssPhone, phonePortrait, type PhoneContact } from './nds/hgss/hgssPhone'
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

// Réplique d'un appel passé depuis le répertoire : un salut de sa banque (le choix selon l'histoire n'est pas fait).
function greeting(lines: string[], contact: PhoneContact, girl: number): string {
  const fixed: Record<number, number> = { 0: 7, 1: 1 + girl, 2: 3 }
  const at = fixed[contact.id]
  if (at !== undefined && lines[at]) return lines[at]
  return lines.slice(1).find((l) => !/\{(?!10[13]:)\d+:/.test(l)) ?? lines[1] ?? ''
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

export async function johtoGearCall(id: number): Promise<GearCall | null> {
  const rom = await gearRom()
  if (!rom) return null
  try {
    const phone = hgssPhone(rom)
    const contact = phone?.contacts.find((c) => c.id === id)
    if (!phone || !contact) return null
    const save = await loadSave()
    const girl = save.intro?.gender === 1 ? 1 : 0
    const text = greeting(phone.lines(contact.bank), contact, girl)
      .replace(/\{103:[^}]*\}/g, save.trainerName ?? '')
      .replace(/\{101:[^}]*\}/g, save.trainerName ?? '')
      .replace(/\{[^}]*\}/g, '')
    return { name: contact.name, art: phonePortrait(rom, contact), pages: text.split(/[\r\f]+/).map((p) => p.trim()).filter(Boolean) }
  } catch (e) {
    console.error('Johto, appel illisible :', e)
    return null
  }
}
