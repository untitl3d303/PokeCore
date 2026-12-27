// Parc de Méanville : un dresseur par saison et selon le héros (rang = saison × 2 + sexe). Leurs apparences et leurs numéros sont dans
// le code de la ROM, l'un derrière l'autre : retrouvés parce que l'apparence va avec la classe du dresseur.
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import { readGen5Events } from './gen5Events'
import { readGen5Zones } from './gen5Zones'
import { openScripts } from './unysScriptGame'

const FOES = 8
const SURE = 6 // certaines classes ne sont posées nulle part ailleurs : pas de quoi vérifier les huit
const [SINGLE, LAST] = [3000, 4000] // scripts des dresseurs

export interface SeasonFoe {
  look: number
  trainer: number
}

const known = new WeakMap<NdsRom, SeasonFoe[] | null>()

/** null : pas exactement une table de cette forme. */
export function seasonFoes(rom: NdsRom): SeasonFoe[] | null {
  let got = known.get(rom)
  if (got !== undefined) return got
  const { list } = openScripts(rom).trainers()
  const looks = new Map<number, Set<number>>() // classe -> apparences vues sur les cartes
  for (const z of readGen5Zones(rom))
    for (const n of readGen5Events(rom, z).npcs) {
      const t = n.script >= SINGLE && n.script < LAST ? list[n.script - SINGLE] : undefined
      if (t) looks.set(t.cls, (looks.get(t.cls) ?? new Set()).add(n.model))
    }
  const { main, overlays } = readGen5Modules(rom)
  const hits: SeasonFoe[][] = []
  for (const { data } of [main, ...overlays])
    for (let o = 0; o + FOES * 4 <= data.length; o += 2) {
      const foes: SeasonFoe[] = []
      for (let i = 0; i < FOES; i++) {
        const f = { look: data.readUInt16LE(o + i * 2), trainer: data.readUInt16LE(o + (FOES + i) * 2) }
        if (!f.look || !f.trainer || !list[f.trainer]?.party.length) break
        foes.push(f)
      }
      if (foes.length === FOES && foes.filter((f) => looks.get(list[f.trainer].cls)?.has(f.look)).length >= SURE) hits.push(foes)
    }
  known.set(rom, (got = hits.length === 1 ? hits[0] : null))
  return got
}
