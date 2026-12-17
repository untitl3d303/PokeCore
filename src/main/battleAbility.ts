// Messages des talents en combat (Statik, Intimidation, Absorb Volt, Lévitation...), à partir des lignes du simulateur Showdown.
// Texte de la ROM (table des textes de combat, battle-text.json) si le cache l'a, sinon le texte de l'appli (shared/lang/battleMsg).
import { fillAbilityText, type AbilityMsgKey, type BattleTexts } from '@shared/battleTexts'
import type { BattleMsg } from '@shared/lang/battleMsg'
import { gameDex } from './gameData'
import { ModernTrail } from './battleModern'

type Who = (tag: string) => string

// Nom d'un talent : celui de la ROM (table des noms, même numéro que Showdown en 3e génération), sinon celui de Showdown.
export function abilityName(showdown: string, rom?: BattleTexts | null): string {
  const a = gameDex.abilities.get(showdown)
  return (a.exists && rom?.abilityNames?.[a.num]) || a.name || showdown
}

const fromOf = (parts: string[]): string => parts.find((p) => p.startsWith('[from] ability: '))?.slice('[from] ability: '.length) ?? ''
const ofOf = (parts: string[]): string => parts.find((p) => p.startsWith('[of] '))?.slice('[of] '.length) ?? ''

// Talent qui empêche un statut ou une gêne (ligne « -immune ... [from] ability: X »)
const IMMUNE: Record<string, AbilityMsgKey> = {
  'Wonder Guard': 'ineffective',
  Soundproof: 'blocks',
  Insomnia: 'awake',
  'Vital Spirit': 'awake',
  Limber: 'noPar',
  Immunity: 'noPsn',
  'Water Veil': 'noBurn',
  'Own Tempo': 'noConfusion',
  Oblivious: 'noLove',
  Levitate: 'levitate',
  Sturdy: 'protectedBy',
  'Volt Absorb': 'useless',
  'Water Absorb': 'useless',
  'Flash Fire': 'useless',
  'Sap Sipper': 'useless',
  'Dry Skin': 'useless',
  'Storm Drain': 'useless',
  'Motor Drive': 'useless',
  'Lightning Rod': 'useless'
}
const ACTIVATE: Record<string, AbilityMsgKey> = { 'Suction Cups': 'anchors', 'Sticky Hold': 'stickyHold', 'Lightning Rod': 'tookAttack', Sturdy: 'protectedBy' }
const WEATHER: Record<string, AbilityMsgKey> = { RainDance: 'rain', Sandstorm: 'sand', SunnyDay: 'sun' }

// Suit les lignes d'un combat : certaines phrases dépendent de la ligne d'avant (Intimidation puis baisse d'ATTAQUE...).
export class AbilityTrail {
  lastMove = '' // dernière attaque lancée (nom Showdown)
  private pending: { ability: string; holder: string } | null = null // « -ability X Intimidate|boost » : la stat suit
  private modern = new ModernTrail() // phrases des générations 4 et 5 (battleModern)
  private flash = '' // Torche vient de s'activer sur ce monstre : la ligne « -immune » qui suit est muette

  // string = message du talent ; null = ligne de talent sans message ; undefined = pas une ligne de talent
  line(parts: string[], who: Who, m: BattleMsg, rom?: BattleTexts | null): string | null | undefined {
    const kind = parts[1]
    const pending = this.pending
    if (!(pending && (kind === '-unboost' || kind === '-boost' || kind === '-fail'))) this.pending = null
    const flash = this.flash
    this.flash = ''
    if (kind === 'move') this.lastMove = parts[3] ?? ''
    const tag = parts[2] ?? ''
    const say = (key: AbilityMsgKey, ability: string, holder: string, target = '', more: { move?: string; x?: string } = {}): string =>
      fillAbilityText(rom?.abilityMsg?.[key] || m.abilityMsg[key], { ability: abilityName(ability, rom), holder: holder ? who(holder) : '', target: target ? who(target) : '', ...more })
    const move = (): string => (this.lastMove ? `[[${this.lastMove}]]` : '')
    const from = fromOf(parts)
    const mod = this.modern.line(parts, who, m, (a) => abilityName(a, rom))
    if (mod !== undefined) return mod
    switch (kind) {
      case '-ability': {
        const ab = parts[3] ?? ''
        if (from === 'Trace') return say('traced', ab, tag, ofOf(parts))
        if (parts[4] === 'boost') this.pending = { ability: ab, holder: tag }
        return null
      }
      case '-unboost':
        if (pending?.ability === 'Intimidate') return say('intimidate', 'Intimidate', pending.holder, tag)
        break
      case '-boost':
        if (pending?.ability === 'Speed Boost') {
          this.pending = null
          return say('speedBoost', 'Speed Boost', tag)
        }
        break
      case '-fail':
        if (!from || parts[3] !== 'unboost') break
        if (pending?.ability === 'Intimidate') return say('blockedIntimidate', from, tag, pending.holder, { x: abilityName('Intimidate', rom) })
        if (parts[4] && !parts[4].startsWith('[')) return say('noLoss', from, tag, '', { x: m.stats[parts[4] as keyof BattleMsg['stats']] ?? parts[4] })
        return say('noStatLoss', from, tag)
      case '-weather':
        if (from && WEATHER[parts[2] ?? '']) return say(WEATHER[parts[2]], from, ofOf(parts))
        break
      case '-heal':
        if (from === 'Rain Dish') return say('rainDish', from, tag)
        if (from === 'Volt Absorb' || from === 'Water Absorb') return say('absorbHeal', from, tag)
        break
      case '-immune': {
        if (!from || !IMMUNE[from]) break
        if (from === 'Flash Fire' && flash === tag) return null
        return say(IMMUNE[from], from, tag, '', { move: move() })
      }
      case '-start':
        if (parts[3] === 'ability: Flash Fire') {
          this.flash = tag
          return say('flashFire', 'Flash Fire', tag)
        }
        if (parts[3] === 'typechange' && from === 'Color Change') {
          const t = parts[4] ?? ''
          return say('colorChange', from, tag, '', { x: m.typeName(t) })
        }
        break
      case '-activate': {
        const ab = (parts[3] ?? '').replace(/^ability: /, '')
        if (ACTIVATE[ab]) return say(ACTIVATE[ab], ab, tag, '', { move: move() })
        if (ab === 'Shed Skin') return null // la guérison suit (« -curestatus »)
        break
      }
      case 'cant':
        if (parts[3] === 'ability: Truant') return say('loafing', 'Truant', tag)
        if (parts[3] === 'ability: Damp') return say('damp', 'Damp', tag, ofOf(parts), { move: `[[${parts[4] ?? ''}]]` })
        break
      case '-damage':
        if (from === 'Liquid Ooze') return say('liquidOoze', from, ofOf(parts), tag)
        break
    }
    return undefined
  }
}
