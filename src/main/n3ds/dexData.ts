// Le {#Dex} d'Ultra-Soleil : index des formes, textes, fiches, évolutions, Méga, icônes.
import type { DexEntry7, DexEvolution7, DexForm7, DexIcons7, DexSheet7 } from '../../shared/n3ds/dex'
import { evolutionText } from '../../shared/n3ds/dexEvo'
import { parseFlim } from '../../shared/n3ds/flim'
import { tr } from '../../shared/lang/tr'
import { openGarc } from './garc'
import { buildIndex, PERSONAL, readPersonal, type MonEntry } from './monIndex'
import type { Rom3ds } from './rom'
import { cleanText, gameTexts } from './dexText'
import { DEX_ORDER, EVOLUTIONS, ICONS, MEGAS, iconOf, readAlolaNumbers, readEvolutions, readIconTable, readMegas } from './dexTables'

export const TYPE_KEYS = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark', 'Fairy']
const PRIMAL_ORBS: Record<number, number> = { 382: 535, 383: 534 }

export interface Dex7 {
  index: MonEntry[]
  entries: DexEntry7[]
  sheet(species: number): DexSheet7
}

export function buildDex(rom: Rom3ds, lang: 'fr' | 'en'): Dex7 {
  const index = buildIndex(rom)
  const text = gameTexts(rom, lang)
  const personalGarc = openGarc(rom, PERSONAL)
  const evolutions = openGarc(rom, EVOLUTIONS)
  const megas = openGarc(rom, MEGAS)
  const species = text('species').length - 1
  const icons = readIconTable(rom.code(), species)
  const alolaSize = text('ultraMoon').slice(1, species + 1).filter((t) => t).length
  const alola = readAlolaNumbers(openGarc(rom, DEX_ORDER), alolaSize)

  /** numéro de fiche d'une forme : les fiches des formes suivent celles des espèces */
  const entryOf = (s: number, form: number): number => {
    const base = readPersonal(personalGarc.get(s))
    return form && base.formStats && form < base.forms ? base.formStats + form - 1 : s
  }
  // ligne des noms de formes (et des descriptions) : les formes autres que la base suivent les espèces, puis une ligne vide
  const formLine: number[] = []
  for (let s = 1, line = species + 2; s <= species; s++) {
    formLine[s] = line
    line += readPersonal(personalGarc.get(s)).forms - 1
  }
  const lineOf = (e: MonEntry): number => (e.form ? formLine[e.species] + e.form - 1 : e.species)

  const speciesName = (s: number): string => text('species')[s] ?? ''
  const entries: DexEntry7[] = index.map((e, i) => {
    const p = readPersonal(personalGarc.get(entryOf(e.species, e.form)))
    const types = [...new Set(p.types)]
    return {
      index: i,
      species: e.species,
      form: e.form,
      female: e.female,
      kind: e.kind,
      name: speciesName(e.species),
      formName: cleanText(text('formNames')[lineOf(e)] ?? ''),
      types: types.map((t) => TYPE_KEYS[t]),
      typeNames: types.map((t) => text('types')[t]),
      icon: iconOf(icons, e.species, e.form, e.female)
    }
  })

  const requirement = (e: MonEntry): string => {
    if (e.kind === 'primal') {
      const orb = PRIMAL_ORBS[e.species]
      return orb ? tr(`Primo-Résurgence : ${text('itemNames')[orb]}`, `Primal Reversion: ${text('itemNames')[orb]}`) : ''
    }
    const m = readMegas(megas, e.species).find((x) => x.form === e.form)
    if (!m) return ''
    // méthode 2 (Rayquaza) : la table ne nomme pas la capacité ; c'est la 620, comme dans les règles (supposé)
    if (m.method === 2) return tr(`Méga-Évolution en connaissant ${text('moveNames')[620]}`, `Mega Evolution knowing ${text('moveNames')[620]}`)
    return tr(`Méga-Gemme : ${text('itemNames')[m.item]}`, `Mega Stone: ${text('itemNames')[m.item]}`)
  }

  const form = (i: number): DexForm7 => {
    const e = index[i]
    const p = personalGarc.get(entryOf(e.species, e.form))
    const data = readPersonal(p)
    const [hp, atk, def, spe, spa, spd] = data.stats
    const slots = [p[0x18], p[0x19], p[0x1a]]
    const abilities = slots
      .map((a, slot) => ({ a, hidden: slot === 2 }))
      .filter((x, k) => x.a && slots.indexOf(x.a) === k)
      .map((x) => ({ name: text('abilityNames')[x.a], text: cleanText(text('abilityTexts')[x.a] ?? ''), hidden: x.hidden }))
    const own = (bank: 'ultraMoon' | 'ultraSun'): string => cleanText(text(bank)[lineOf(e)] ?? '')
    const base = (bank: 'ultraMoon' | 'ultraSun'): string => cleanText(text(bank)[e.species] ?? '')
    const inherited = e.form > 0 && !own('ultraMoon') && !!base('ultraMoon')
    return {
      ...entries[i],
      stats: [hp, atk, def, spa, spd, spe],
      abilities,
      heightCm: data.heightCm,
      weightHg: data.weightHg,
      ultraMoon: own('ultraMoon') || base('ultraMoon'),
      ultraSun: own('ultraSun') || base('ultraSun'),
      inherited,
      requirement: requirement(e)
    }
  }

  // toute la table d'évolution, une fois : qui devient qui
  let all: DexEvolution7[] | null = null
  const allEvolutions = (): DexEvolution7[] => {
    if (all) return all
    const out: DexEvolution7[] = []
    const seen = new Set<string>()
    for (const e of index) {
      if (e.female && e.form === 0) continue
      const entry = entryOf(e.species, e.form)
      if (e.form && entry === e.species) continue
      for (const r of readEvolutions(evolutions, entry)) {
        if (!r.species || r.species > species) continue
        const toForm = r.form < 0 ? e.form : r.form
        const how = evolutionText(r.method, {
          item: text('itemNames')[r.argument] ?? '',
          move: text('moveNames')[r.argument] ?? '',
          species: speciesName(r.argument),
          type: text('types')[r.argument] ?? '',
          level: r.level,
          argument: r.argument
        })
        const key = [e.species, e.form, r.species, toForm, how].join()
        if (!seen.has(key)) out.push({ fromSpecies: e.species, fromForm: e.form, toSpecies: r.species, toForm, how })
        seen.add(key)
      }
    }
    return (all = out)
  }

  /** la famille d'une espèce : de proche en proche dans les deux sens */
  const family = (s: number): DexEvolution7[] => {
    const members = new Set([s])
    for (let grew = true; grew; ) {
      grew = false
      for (const e of allEvolutions()) {
        if (members.has(e.fromSpecies) === members.has(e.toSpecies)) continue
        members.add(e.fromSpecies).add(e.toSpecies)
        grew = true
      }
    }
    return allEvolutions().filter((e) => members.has(e.fromSpecies))
  }

  return {
    index,
    entries,
    sheet(s) {
      const mine = index.map((e, i) => (e.species === s ? i : -1)).filter((i) => i >= 0)
      if (!mine.length) throw new Error(`espèce ${s} inconnue`)
      return {
        species: s,
        name: speciesName(s),
        category: cleanText(text('categories')[s] ?? ''),
        alola: alola.get(s) ?? null,
        forms: mine.map(form),
        evolutions: family(s)
      }
    }
  }
}

/** toutes les icônes d'espèces à la suite (64 x 32) */
export function loadIcons(rom: Rom3ds): DexIcons7 {
  const garc = openGarc(rom, ICONS)
  const width = 64
  const height = 32
  const rgba = new Uint8Array(width * height * 4 * garc.count)
  for (let i = 0; i < garc.count; i++) {
    const f = parseFlim(garc.get(i))
    for (let y = 0; y < Math.min(height, f.height); y++) rgba.set(f.rgba.subarray(y * f.width * 4, y * f.width * 4 + Math.min(width, f.width) * 4), (i * height + y) * width * 4)
  }
  return { width, height, count: garc.count, rgba }
}

