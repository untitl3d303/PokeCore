// Monstres au-delà de 386 : quelle ROM DS les fournit ? La ROM Blanc 2 (jusqu'à 649) ou, à défaut, Platine (jusqu'à 493).
// Noms et fiches : Blanc 2, sinon Platine. Images et cris 387-493 : selon le réglage du joueur,
// « plus ancienne génération » préfère Platine (leur première génération). 1-386 : comme avant.
import { NATIONAL_COUNT } from '@shared/dexOrder'
import type { DsCry } from '@shared/dsRom'
import { MAX_SPECIES } from '@shared/randomizer/options'
import { platinumRom } from '../sinnohData'
import { GEN7_FIRST, gen7Path } from '../n3ds/gen7Data'
import { cry7 } from '../n3ds/soundIpc'
import { openCries, type Cries } from './cry'
import { isUnys } from '../sinnohPlay'
import { dsCry, dsKey, dsNames, dsRom, dsSpecies, spriteSource } from './dsStore'
import { readGen4DexTexts, type Gen4DexTexts } from './gen4/gen4Dex'
import { readGen4Species } from './gen4/gen4Species'
import type { NdsNames } from './ndsNames'
import type { NdsRom } from './ndsRom'
import type { NdsSpecies } from './ndsSpecies'

const PLATINUM_LAST = 493
const PLATINUM_CRIES = 'data/sound/pl_sound_data.sdat'

interface Part {
  id: number
  texts?: Gen4DexTexts | null
  species?: NdsSpecies[] | null
  cries?: Cries | null
}
const parts = new WeakMap<NdsRom, Part>()
let opened = 0
function partOf(rom: NdsRom): Part {
  let p = parts.get(rom)
  if (!p) parts.set(rom, (p = { id: ++opened }))
  return p
}

// Lecture gardée en mémoire ; null si elle échoue (une seule tentative).
function read<K extends 'texts' | 'species' | 'cries'>(rom: NdsRom, key: K, f: () => NonNullable<Part[K]>): NonNullable<Part[K]> | null {
  const p = partOf(rom)
  if (p[key] === undefined) {
    try {
      Object.assign(p, { [key]: f() })
    } catch (e) {
      console.error(`ROM Platine, ${key} :`, e)
      Object.assign(p, { [key]: null })
    }
  }
  return (p[key] ?? null) as NonNullable<Part[K]> | null
}

const textsOf = (rom: NdsRom): Gen4DexTexts | null => read(rom, 'texts', () => readGen4DexTexts(rom))

export async function anyNames(): Promise<NdsNames | null> {
  const ds = await dsNames()
  if (ds) return ds
  const rom = await platinumRom()
  return rom ? textsOf(rom) : null
}

export async function anySpecies(): Promise<NdsSpecies[] | null> {
  const ds = await dsSpecies()
  if (ds) return ds
  const rom = await platinumRom()
  if (!rom) return null
  const texts = textsOf(rom)
  return read(rom, 'species', () => readGen4Species(rom, texts ?? { heights: [], weights: [] }))
}

// Change quand l'une des deux ROM DS change : à mettre dans la clé des mémoires.
export async function anyKey(): Promise<string> {
  if (isUnys()) return `${await dsKey()}|` // Unys ne lit rien de Platine
  const rom = await platinumRom()
  return `${await dsKey()}|${rom ? partOf(rom).id : ''}`
}

/** ROM DS qui fournit les images de ce monstre ; null = images de la GBA. */
export async function monImageRom(num: number): Promise<NdsRom | null> {
  if (num < 1 || num > MAX_SPECIES || num >= GEN7_FIRST) return null // 650 et plus : modèles d'Ultra-Soleil (n3ds/stills)
  const source = await spriteSource()
  if (num <= NATIONAL_COUNT) return source === 'ds' ? dsRom() : null
  if (num > PLATINUM_LAST) return dsRom()
  if (source === 'ds') return (await dsRom()) ?? platinumRom()
  return (await platinumRom()) ?? dsRom()
}

/** Cri d'un monstre récent ; null = silence. */
export async function anyCry(num: number): Promise<DsCry | null> {
  if (num >= GEN7_FIRST) return gen7Path() ? cry7(num) : null // générations 6 et 7 : Ultra-Soleil (650 à 721 seulement)
  if (num <= NATIONAL_COUNT || num > PLATINUM_LAST) return dsCry(num)
  const rom = await monImageRom(num)
  if (!rom || rom === (await dsRom())) return dsCry(num)
  return read(rom, 'cries', () => openCries(rom, PLATINUM_CRIES))?.cry(num) ?? null
}
