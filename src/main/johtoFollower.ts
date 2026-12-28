// Créature qui suit à Johto : son dessin de terrain (espèce, sexe, forme, chromatique lus dans la partie) et sa
// réaction quand on lui parle. Réaction SIMPLIFIÉE : une phrase d'humeur de la ROM tirée d'après ses PV et son
// état ; le jeu choisit les siennes avec une table de conditions (lieu, météo, amitié...) non reprise ici.
import { gameDex } from './gameData'
import { computeStats } from './dex'
import { loadGameNames } from './frNames'
import { loadSave } from './saveStore'
import { listRoms, romPathOf } from './romStore'
import { platinumRom } from './sinnohData'
import { isJohto } from './sinnohPlay'
import { JOHTO_PLAYABLE } from '../shared/johtoGate'
import { ARCHIVES } from './nds/gen4/gen4Maps'
import { readGen4Text } from './nds/gen4/gen4Text'
import { hgssArt } from './nds/hgss/hgssArt'
import { isHgss, openGen4 } from './nds/hgss/hgssRom'
import type { NdsRom } from './nds/ndsRom'
import { followerSheet, type FollowerWho } from './nds/hgss/hgssFollower'
import { FORM_IDS } from '../shared/monLook'
import type { StoredMon } from '../shared/mon'
import { letterOf, UNOWN_NUM } from '../shared/unown'
import type { PetTalk, PetView, PetWho } from '../shared/johtoFollower'

// Formes que le jeu range à part dans l'équipe : rang = numéro de forme.
const TYPES = ['', 'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel', '???', 'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark']
const FORMS: Record<number, string[]> = {
  ...FORM_IDS,
  386: ['deoxys', 'deoxysattack', 'deoxysdefense', 'deoxysspeed'],
  479: ['rotom', 'rotomheat', 'rotomwash', 'rotomfrost', 'rotomfan', 'rotommow'],
  487: ['giratina', 'giratinaorigin'],
  492: ['shaymin', 'shayminsky'],
  493: TYPES.map((t) => 'arceus' + t)
}

export function petLook(m: Pick<StoredMon, 'species' | 'gender' | 'shiny'> & Partial<Pick<StoredMon, 'uid' | 'letter'>>): FollowerWho {
  const sp = gameDex.species.get(m.species)
  const id = m.species.toLowerCase().replace(/[^a-z0-9?]/g, '')
  const form = sp.num === UNOWN_NUM ? letterOf({ ...m, uid: m.uid ?? '' }) : (FORMS[sp.num]?.indexOf(id) ?? 0)
  return { dex: sp.num, female: m.gender === 'F', shiny: m.shiny, form: Math.max(0, form) }
}

// Hors Johto, HeartGold est ouverte à part et gardée : la ROM de la partie (Platine) n'est pas refermée.
let beside: { path: string; rom: NdsRom } | null = null

async function heartGold(): Promise<NdsRom | null> {
  if (isJohto()) return platinumRom() // la ROM de la partie
  if (!JOHTO_PLAYABLE) return null
  try {
    const path = await romPathOf('johto')
    if (path && beside?.path === path) return beside.rom
    if (!path || !(await listRoms()).johto) return null
    const rom = openGen4(path)
    beside?.rom.close()
    beside = { path, rom: isHgss(rom) ? hgssArt(rom) : rom }
    return beside.rom
  } catch (e) {
    console.error('Créature qui suit, ROM HeartGold illisible :', e)
    return null
  }
}

/** Dessin de terrain ; à Johto pour la partie, ailleurs quand le réglage « Suivi » le demande. */
export async function johtoFollower(who: PetWho): Promise<PetView | null> {
  const rom = await heartGold()
  if (!rom) return null
  const mon = who.uid ? (await loadSave()).party.find((m) => m.uid === who.uid) : undefined
  if (mon?.egg !== undefined) return null
  const look = mon ? petLook(mon) : who.dex ? { dex: who.dex, form: who.form, female: who.female, shiny: who.shiny } : null
  if (!look || look.dex < 1 || look.dex > 493) return null
  try {
    const sheet = followerSheet(rom, look)
    return sheet && { dex: look.dex, sheet, big: sheet.big }
  } catch (e) {
    console.error('Johto, dessin de la créature qui suit illisible :', e)
    return null
  }
}

// Humeurs : numéros de phrases dans la banque des réactions (mêmes rangs dans toutes les langues).
const MOODS = {
  happy: [6, 7, 12, 18, 19, 20, 22, 23, 24, 29, 48, 50, 52, 53, 54, 55, 58, 59, 60, 62, 65, 115, 119, 120],
  weak: [15, 34, 47, 51]
}
const NAME = '{101:0,0}'
const banks = new WeakMap<NdsRom, string[] | null>()

/** Banque des réactions : la seule de 500 à 1000 phrases où toutes les humeurs parlent de la créature. */
export function petLines(rom: NdsRom): string[] | null {
  let lines = banks.get(rom)
  if (lines !== undefined) return lines
  const all = [...MOODS.happy, ...MOODS.weak]
  const found = rom.narc(ARCHIVES.text).flatMap((b) => {
    const count = b.readUInt16LE(0)
    if (count < 500 || count > 1000) return []
    const t = readGen4Text(b)
    return all.every((i) => t[i]?.includes(NAME)) ? [t] : []
  })
  banks.set(rom, (lines = found.length === 1 ? found[0] : null))
  return lines
}

export async function johtoFollowerTalk(uid: string): Promise<PetTalk | null> {
  if (!isJohto()) return null
  const rom = await platinumRom()
  const mon = (await loadSave()).party.find((m) => m.uid === uid)
  if (!rom || !mon || mon.egg !== undefined) return null
  const max = computeStats(mon)?.hp ?? mon.currentHp
  const weak = !!mon.status || mon.currentHp * 4 < max
  const list = weak ? MOODS.weak : MOODS.happy
  const names = await loadGameNames()
  const sp = gameDex.species.get(mon.species)
  const name = mon.nickname ?? (names?.species[sp.num] || sp.name)
  const line = petLines(rom)?.[list[Math.floor(Math.random() * list.length)]]
  return { text: line?.split(NAME).join(name) ?? null, emote: weak ? 'question' : 'smile' }
}
