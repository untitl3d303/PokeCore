// Effets apparus après la 5e génération (champs, Toile Gluante, Voile Aurore, changements de forme) : phrases à nous,
// avec les noms de la ROM. Seulement sous les règles d'Ultra-Soleil ; undefined = la ligne n'est pas de celles-là.
import { tr } from '@shared/lang/tr'
import { rulesGen, ULTRA_GEN } from './gameData'

const FIELD = new Set(['Electric Terrain', 'Grassy Terrain', 'Misty Terrain', 'Psychic Terrain'])
const SIDE = new Set(['Sticky Web', 'Aurora Veil'])

const plain = (s: string | undefined): string => (s ?? '').replace(/^(move|ability|item): /, '')

export function ultraLine(parts: string[], who: (tag: string) => string): string | undefined {
  if (rulesGen() !== ULTRA_GEN) return undefined
  const kind = parts[1]
  // phrases à nous
  if (kind === '-mega') return tr(`L'énergie de la Méga-Gemme réagit : ${who(parts[2] ?? '')} méga-évolue !`, `The Mega Stone reacts: ${who(parts[2] ?? '')} Mega Evolves!`)
  const on = kind === '-fieldstart' || kind === '-sidestart'
  const end = kind === '-fieldend' || kind === '-sideend'
  if (on || end) {
    const field = kind.startsWith('-field')
    const name = plain(parts[field ? 2 : 3])
    if (!(field ? FIELD : SIDE).has(name)) return undefined
    const camp = field ? '' : parts[2]?.startsWith('p1') ? tr(' (ton camp)', ' (your side)') : tr(' (camp adverse)', ' (opposing side)')
    return on ? tr(`[[${name}]] prend effet !${camp}`, `[[${name}]] took effect!${camp}`) : tr(`[[${name}]] prend fin.${camp}`, `[[${name}]] ended.${camp}`)
  }
  if (kind === 'detailschange' || kind === '-formechange') {
    // avant une Méga-Évolution : rien, la phrase vient juste après
    if (parts[3]?.includes('-Mega')) return ''
    const name = who(parts[2] ?? '')
    return tr(`${name} change de forme !`, `${name} changed form!`)
  }
  return undefined
}
