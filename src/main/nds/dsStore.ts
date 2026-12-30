// ROM DS du joueur : chemin retenu (dsrom.json), ouverte une seule fois, lue à la demande.
// Rien n'est copié sur le disque : images, noms et cris sont relus dans la ROM puis gardés en mémoire.
import { app } from 'electron'
import { mkdir, readFile, stat, writeFile } from 'fs/promises'
import { dirname, join } from 'path'
import { tr } from '@shared/lang/tr'
import { dsTitle, type DsCry, type DsRomView, type SpriteSource } from '@shared/dsRom'
import { battleChoice, type BattleChoice } from '@shared/battleStyle'
import { isUnys } from '../sinnohPlay'
import { openCries, type Cries } from './cry'
import { readNdsNames, type NdsNames } from './ndsNames'
import { openNds, type NdsRom } from './ndsRom'
import { readNdsSpecies, type NdsSpecies } from './ndsSpecies'

interface Stored {
  path?: string
  code?: string
  size?: number
  mtimeMs?: number
  sprites?: SpriteSource
  battle?: BattleChoice // style des combats ; absent : déduit de sprites (shared/battleStyle)
  defaults?: number // version des réglages par défaut déjà appliqués (1 = sprites Blanc 2, version 0.5)
}

// Version 0.5 : tout le monde passe une fois aux sprites Blanc 2 (le joueur peut revenir en arrière ensuite).
const DEFAULTS = 1

const file = (): string => join(app.getPath('userData'), 'dsrom.json')
let stored: Stored | null = null
let open: { path: string; rom: NdsRom; names?: NdsNames | null; species?: NdsSpecies[] | null; cries?: Cries | null } | null = null

async function load(): Promise<Stored> {
  if (!stored) {
    try {
      stored = JSON.parse(await readFile(file(), 'utf-8')) as Stored
    } catch {
      stored = {}
    }
    if ((stored.defaults ?? 0) < DEFAULTS) {
      try {
        await save({ ...stored, sprites: 'ds', defaults: DEFAULTS })
      } catch {
        stored = { ...stored, sprites: 'ds', defaults: DEFAULTS }
      }
    }
  }
  return stored
}

async function save(s: Stored): Promise<void> {
  stored = s
  await mkdir(dirname(file()), { recursive: true })
  await writeFile(file(), JSON.stringify(s, null, 2), 'utf-8')
}

function closeRom(): void {
  open?.rom.close()
  open = null
}

// Mode 2J scindé : l'autre partie a changé dsrom.json, tout est relu à la prochaine demande.
export function rereadDs(): void {
  closeRom()
  stored = null
}

// La ROM retenue est-elle toujours là et identique (taille et date) ?
async function intact(s: Stored): Promise<boolean> {
  if (!s.path) return false
  try {
    const st = await stat(s.path)
    return st.isFile() && st.size === s.size && st.mtimeMs === s.mtimeMs
  } catch {
    return false
  }
}

async function current(): Promise<NonNullable<typeof open> | null> {
  const s = await load()
  if (open && open.path === s.path) return open
  if (!s.path || !(await intact(s))) return null
  try {
    closeRom()
    open = { path: s.path, rom: openNds(s.path) }
    return open
  } catch {
    return null
  }
}

export async function dsRom(): Promise<NdsRom | null> {
  return (await current())?.rom ?? null
}

// Lecture gardée en mémoire ; null si la ROM manque ou si la lecture échoue (une seule tentative).
async function part<K extends 'names' | 'species' | 'cries', T>(key: K, read: (r: NdsRom) => T): Promise<T | null> {
  const o = await current()
  if (!o) return null
  if (o[key] === undefined) {
    try {
      Object.assign(o, { [key]: read(o.rom) })
    } catch (e) {
      console.error(`ROM DS, ${key} :`, e)
      Object.assign(o, { [key]: null })
    }
  }
  return o[key] as T | null
}

export const dsNames = (): Promise<NdsNames | null> => part('names', readNdsNames)
export const dsSpecies = (): Promise<NdsSpecies[] | null> => part('species', readNdsSpecies)

export async function dsCry(num: number): Promise<DsCry | null> {
  return (await part('cries', openCries))?.cry(num) ?? null
}

// Change quand la ROM DS change : à mettre dans la clé des mémoires qui mélangent les deux ROM.
export async function dsKey(): Promise<string> {
  return (await current())?.path ?? ''
}

// Arène : terrain, sprites et anims Blanc 2 imposés le temps du combat, quel que soit le réglage du joueur.
let arenaForced = false
export const arenaSprites = (): boolean => arenaForced
/** génération la plus haute cochée dans l'Arène du combat en cours ; null hors Arène */
export const arenaGen = (): number | null => (arenaForced ? arenaTop : null)
let arenaTop = 0
export function forceDsSprites(on: boolean, gens?: unknown): void {
  arenaForced = on === true
  arenaTop = Array.isArray(gens) ? Math.max(0, ...gens.filter((g): g is number => Number.isInteger(g))) : 0
}

/** le réglage retenu, tel quel */
export async function spriteChoice(): Promise<SpriteSource> {
  const s = (await load()).sprites
  return s === 'oldest' || s === 'usum' ? s : 'ds'
}

// Images hors 3D : « oldest » ou « ds » seulement.
export async function spriteSource(): Promise<'oldest' | 'ds'> {
  if (arenaForced || isUnys()) return 'ds' // Unys : la ROM de la partie est Blanc 2
  const choice = await spriteChoice()
  if (choice === 'usum') return (await current()) ? 'ds' : 'oldest'
  return choice
}

/** style des combats choisi par le joueur */
export async function battleSetting(): Promise<BattleChoice> {
  return battleChoice(await load())
}

// Choisir ne touche pas au réglage des images hors combat (sprites).
export async function setBattleSetting(v: unknown): Promise<void> {
  await save({ ...(await load()), battle: battleChoice({ battle: v }) })
}

export async function dsView(): Promise<DsRomView> {
  const s = await load()
  const sprites = await spriteChoice() // réglage du joueur (pas le forçage de l'Arène)
  if (!s.path) return { status: 'none', sprites }
  return { status: (await current()) ? 'ok' : 'missing', title: dsTitle(s.code ?? '') ?? undefined, code: s.code, path: s.path, sprites }
}

export async function setSpriteSource(v: unknown): Promise<DsRomView> {
  await save({ ...(await load()), sprites: v === 'ds' || v === 'usum' ? v : 'oldest' })
  return dsView()
}

// Le contenu est-il bien celui d'une ROM DS gérée (noms et fiches lisibles, pas seulement l'en-tête) ? Ne retient rien.
export function checkDs(path: string): { ok: true; code: string; title: string } | { ok: false; message: string } {
  const bad = { ok: false as const, message: tr('Cette ROM DS n’est pas gérée : il faut la version Blanche 2 ou Noire 2.', 'This DS ROM is not supported: White Version 2 or Black Version 2 is needed.') }
  let rom: NdsRom
  try {
    rom = openNds(path)
  } catch {
    return bad
  }
  const { code } = rom
  const title = dsTitle(code)
  let readable = false
  try {
    readable = title !== null && readNdsNames(rom).species.length >= 650 && readNdsSpecies(rom).length >= 650
  } catch {
    // contenu illisible : refusé ci-dessous
  }
  rom.close()
  if (!title) return bad
  if (!readable) return { ok: false, message: tr('ROM DS illisible ou abîmée.', 'Unreadable or damaged DS ROM.') }
  return { ok: true, code, title }
}

// Vérifie le fichier choisi et le retient.
export async function importDs(path: string): Promise<{ ok: true; title: string } | { ok: false; message: string }> {
  const checked = checkDs(path)
  if (!checked.ok) return checked
  const { code, title } = checked
  const st = await stat(path)
  closeRom()
  await save({ ...(await load()), path, code, size: st.size, mtimeMs: st.mtimeMs })
  return { ok: true, title }
}

export async function removeDs(): Promise<DsRomView> {
  closeRom()
  const { sprites, defaults, battle } = await load()
  await save({ sprites, defaults, battle })
  return dsView()
}
