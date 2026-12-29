// Index espèce -> formes -> modèle, tiré des tables de la ROM (table des modèles, fiches d'espèce, textes).
// @pkmn/dex ne sert qu'à donner à chaque forme son identifiant de combat.
import { Dex } from '@pkmn/dex'
import { openGarc } from './garc'
import { parseGameText } from './gameText'
import type { Rom3ds } from './rom'

export const MODELS = 'a/0/9/4'
export const PERSONAL = 'a/0/1/7'
const TEXT_EN = 'a/0/3/2'
const TEXT_FR = 'a/0/3/3'
const SPECIES_NAMES = 60
const FORM_NAMES = 119
/** fichiers par modèle : modèle, textures, chromatique, textures en plus, mouvements (combat, soin, terrain), 2 autres */
export const PER_MODEL = 9

export type FormKind = 'base' | 'female' | 'mega' | 'primal' | 'ultra' | 'alola' | 'other'

export interface MonEntry {
  species: number
  /** numéro de forme des fiches (0 = base) */
  form: number
  female: boolean
  /** numéro de modèle ; ses fichiers : 1 + model * 9 et les huit suivants */
  model: number
  /**
   * modèle à charger : `model`, sauf si son emplacement est vide dans la ROM (dominants, tailles de Pitrouille,
   * Zygarde en Rassemblement...) ; alors la forme précédente de mêmes caractéristiques, sinon la base (supposé)
   */
  shown: number
  /** modèle de la forme de base : ses mouvements complètent ceux qui manquent */
  base: number
  nameFr: string
  nameEn: string
  formFr: string
  formEn: string
  kind: FormKind
  /** identifiant @pkmn (« charizardmegax »), null si aucun ne correspond */
  id: string | null
}

export interface Personal {
  /** PV, Attaque, Défense, Vitesse, Atq. Spé., Déf. Spé. */
  stats: number[]
  types: number[]
  formStats: number
  forms: number
  heightCm: number
  weightHg: number
}

const TYPES = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark', 'Fairy']

export function readPersonal(b: Buffer): Personal {
  return { stats: [...b.subarray(0, 6)], types: [b[6], b[7]], formStats: b.readUInt16LE(0x1c), forms: b[0x20], heightCm: b.readUInt16LE(0x24), weightHg: b.readUInt16LE(0x26) }
}

const plain = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, '')

interface Candidate {
  id: string
  forme: string
  /** nom de la forme de base (« Meadow ») */
  baseForme: string
  stats: number[]
  types: string[]
  kg: number
}

function candidates(): Map<number, Candidate[]> {
  const out = new Map<number, Candidate[]>()
  for (const s of Dex.forGen(7).species.all()) {
    if (s.num < 1 || s.num > 807 || s.isNonstandard === 'CAP' || s.isNonstandard === 'Future') continue
    const b = s.baseStats
    const list = out.get(s.num) ?? []
    list.push({ id: s.id, forme: s.forme, baseForme: s.baseForme ?? '', stats: [b.hp, b.atk, b.def, b.spe, b.spa, b.spd], types: [...s.types], kg: s.weightkg })
    out.set(s.num, list)
  }
  return out
}

/** la forme de @pkmn qui ressemble le plus : mots du nom, puis caractéristiques, types et poids */
function pick(list: Candidate[], p: Personal, formEn: string, form: number, female: boolean, used: Set<string>): string | null {
  const base = list.find((c) => c.forme === '') ?? list[0]
  if (!base) return null
  const words = plain(formEn)
  const types = [...new Set(p.types.map((t) => TYPES[t]))].join()
  let best = base
  let score = -1
  for (const c of list) {
    const tokens = (c.forme || c.baseForme).split('-').map(plain).filter(Boolean)
    let s = 0
    if (c.stats.join() === p.stats.join()) s += 8
    if (c.types.join() === types) s += 4
    const sameWeight = Math.abs(c.kg * 10 - p.weightHg) < 1
    if (sameWeight) s += 2
    // les formes des dominants n'ont pas de nom dans le jeu : seul leur poids les distingue
    else if (tokens.includes('totem')) s -= 40
    if (used.has(c.id)) s -= 1
    // chaque mot de la forme @pkmn retrouvé dans le nom du jeu, ou l'inverse
    const named = tokens.filter((t) => (t.length === 1 ? words.endsWith(t) || words === t : words.includes(t))).length
    if (tokens.length && named === tokens.length) s += 20 + named
    if (female && c.forme === 'F') s += 30
    if (!female && c.forme === 'F' && form === 0) s -= 30
    if (form === 0 && c === base) s += 3
    if (s > score) {
      score = s
      best = c
    }
  }
  return best.id
}

/**
 * Formes que ni le nom ni les fiches ne distinguent. Arceus et Silvallié : forme = numéro de type (prouvé par les noms
 * « Type : X » de Silvallié, supposé pour Arceus) ; l'ordre des modules de Genesect, et les formes 1 d'Amphinobi et
 * de Rocabot, sont supposés.
 */
function fixedId(species: number, form: number): string | null {
  if (!form) return null
  if (species === 493 || species === 773) return plain((species === 493 ? 'arceus' : 'silvally') + TYPES[form])
  if (species === 649) return 'genesect' + ['douse', 'shock', 'burn', 'chill'][form - 1]
  if (species === 658 && form === 1) return 'greninjabond'
  if (species === 744 && form === 1) return 'rockruffdusk'
  return null
}

function kindOf(formEn: string, form: number, female: boolean): FormKind {
  if (female) return 'female'
  if (/^Mega /.test(formEn)) return 'mega'
  if (/Primal/.test(formEn)) return 'primal'
  if (/^Ultra /.test(formEn)) return 'ultra'
  if (/Alola Form/.test(formEn)) return 'alola'
  return form === 0 ? 'base' : 'other'
}

export function buildIndex(rom: Rom3ds): MonEntry[] {
  const models = openGarc(rom, MODELS)
  const table = models.get(0)
  const personal = openGarc(rom, PERSONAL)
  const text = (path: string, file: number): string[] => parseGameText(openGarc(rom, path).get(file))
  const namesEn = text(TEXT_EN, SPECIES_NAMES)
  const namesFr = text(TEXT_FR, SPECIES_NAMES)
  const formsEn = text(TEXT_EN, FORM_NAMES)
  const formsFr = text(TEXT_FR, FORM_NAMES)
  const dex = candidates()
  const species = namesEn.length - 1
  const out: MonEntry[] = []
  // noms des formes autres que la base : à la suite, dans l'ordre des espèces, après les 808 noms de base et une ligne vide
  let line = namesEn.length + 1
  for (let s = 1; s <= species; s++) {
    const first = table.readUInt16LE((s - 1) * 4)
    const count = table[(s - 1) * 4 + 2]
    const flags = table[(s - 1) * 4 + 3]
    const base = readPersonal(personal.get(s))
    const female = (flags & 2) !== 0
    let model = first
    const used = new Set<string>()
    const filled: { model: number; key: string }[] = []
    const push = (form: number, isFemale: boolean): void => {
      const p = form && base.formStats ? readPersonal(personal.get(base.formStats + form - 1)) : base
      const at = form ? line + form - 1 : s
      const formEn = formsEn[at] ?? ''
      const id = fixedId(s, form) ?? pick(dex.get(s) ?? [], p, formEn, form, isFemale, used)
      if (id) used.add(id)
      const key = p.stats.join() + p.types.join()
      const sub = models.subs(1 + model * PER_MODEL)[0]
      // un emplacement vide ne contient que les ombrages communs : quelques centaines d'octets une fois décompressé
      const empty = !sub || rom.read(sub.offset, 4).readUIntLE(1, 3) < 1024
      const shown = empty ? ([...filled].reverse().find((x) => x.key === key)?.model ?? first) : model
      if (!empty) filled.push({ model, key })
      out.push({ species: s, form, female: isFemale, model: model++, shown, base: first, nameEn: namesEn[s], nameFr: namesFr[s], formEn, formFr: formsFr[at] ?? '', kind: kindOf(formEn, form, isFemale), id })
    }
    push(0, false)
    // femelle : un modèle en plus juste après la base ; quand le compte est celui des formes, la femelle EST la forme 1
    const extraFemale = female && count > base.forms
    if (extraFemale) push(0, true)
    for (let f = 1; model < first + count; f++) push(f, female && !extraFemale && f === 1)
    line += base.forms - 1
  }
  return out
}
