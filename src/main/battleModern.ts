// Messages des attaques et talents des générations 4 et 5 (Piège de Roc, Vent Arrière, Distorsion, Rebond, Intrépidité...)
// à partir des lignes du simulateur ; les phrases sont dans shared/lang/battleMsgModern. Appelé par AbilityTrail (battleAbility).
import type { BattleMsg } from '@shared/lang/battleMsg'
import { fillModern, type ModernKey } from '@shared/lang/battleMsgModern'
import { gameDex } from './gameData'

type Who = (tag: string) => string

const plain = (s: string | undefined): string => (s ?? '').replace(/^(move|ability|item): /, '')
const fromOf = (parts: string[]): string => plain(parts.find((p) => p.startsWith('[from] '))?.slice(7))
const fromRaw = (parts: string[]): string => parts.find((p) => p.startsWith('[from] '))?.slice(7) ?? ''
const ofOf = (parts: string[]): string => parts.find((p) => p.startsWith('[of] '))?.slice(5) ?? ''

const SIDE_KEY: Record<string, ModernKey> = {
  'Stealth Rock': 'rocks', 'Toxic Spikes': 'toxicSpikes', Spikes: 'spikes', Tailwind: 'tailwind', 'Lucky Chant': 'luckyChant',
  Safeguard: 'safeguard', Mist: 'mist', Reflect: 'reflect', 'Light Screen': 'lightScreen'
}
const SIDE_END: Record<string, ModernKey> = { Tailwind: 'tailwindEnd', 'Lucky Chant': 'luckyChantEnd', Safeguard: 'safeguardEnd', Mist: 'mistEnd', Reflect: 'reflectEnd', 'Light Screen': 'lightScreenEnd' }
const FIELD: Record<string, [ModernKey, ModernKey | null]> = {
  Gravity: ['gravity', 'gravityEnd'], 'Trick Room': ['trickRoom', 'trickRoomEnd'], 'Wonder Room': ['wonderRoom', 'wonderRoomEnd'], 'Magic Room': ['magicRoom', 'magicRoomEnd'],
  'Water Sport': ['waterSport', null], 'Mud Sport': ['mudSport', null]
}
const WEATHER: Record<string, [ModernKey, ModernKey, ModernKey]> = {
  RainDance: ['rainStart', 'rainUp', 'rainEnd'], Sandstorm: ['sandStart', 'sandUp', 'sandEnd'], SunnyDay: ['sunStart', 'sunUp', 'sunEnd'], Hail: ['hailStart', 'hailUp', 'hailEnd']
}
const HURT: Record<string, ModernKey> = {
  Sandstorm: 'sandHurt', Hail: 'hailHurt', 'Stealth Rock': 'rocksHurt', Spikes: 'spikesHurt', Recoil: 'recoil', confusion: 'confusionHurt', Curse: 'curseHurt', 'Leech Seed': 'leechSeedHurt'
}
const START: Record<string, ModernKey> = {
  'Aqua Ring': 'aquaRing', 'Magnet Rise': 'magnetRise', Embargo: 'embargo', 'Heal Block': 'healBlock', 'Power Trick': 'powerTrick', Telekinesis: 'telekinesis', Autotomize: 'autotomize',
  'Miracle Eye': 'identified', Foresight: 'identified', 'Smack Down': 'smackDown', Taunt: 'taunt', Encore: 'encore', Substitute: 'substitute', Yawn: 'yawn', Charge: 'charge', Ingrain: 'ingrain',
  Imprison: 'imprison', Bide: 'bide', Attract: 'attract', 'Future Sight': 'futureSight', 'Water Sport': 'waterSport', 'Mud Sport': 'mudSport', 'Slow Start': 'slowStart', confusion: 'confused'
}
const END: Record<string, ModernKey> = {
  confusion: 'confusedEnd', 'Magnet Rise': 'magnetRiseEnd', Embargo: 'embargoEnd', 'Heal Block': 'healBlockEnd', 'Power Trick': 'powerTrickEnd', Telekinesis: 'telekinesisEnd', Taunt: 'tauntEnd',
  Encore: 'encoreEnd', Substitute: 'substituteEnd', Uproar: 'uproarEnd', Bide: 'bideEnd', Attract: 'attractEnd', 'Slow Start': 'slowStartEnd', Disable: 'disableEnd', Stockpile: 'stockpileEnd',
  'Future Sight': 'futureHit', Illusion: 'illusionEnd', 'Sky Drop': 'skyDropEnd'
}
const PREPARE: Record<string, ModernKey> = {
  Bounce: 'prepBounce', 'Shadow Force': 'prepShadowForce', 'Sky Drop': 'prepSkyDrop', 'Solar Beam': 'prepSolar', 'Razor Wind': 'prepRazorWind', 'Sky Attack': 'prepSkyAttack',
  'Skull Bash': 'prepSkullBash', Dig: 'prepDig', Dive: 'prepDive', Fly: 'prepFly', 'Freeze Shock': 'prepFreezeShock', 'Ice Burn': 'prepIceBurn'
}
const ACTIVATE: Record<string, ModernKey> = {
  confusion: 'confusedAct', Substitute: 'substituteHit', Protect: 'protect', Detect: 'protect', Endure: 'endure', 'Guard Split': 'guardSplit', 'Power Split': 'powerSplit', 'Skill Swap': 'skillSwap',
  Safeguard: 'safeguardBlock', 'Heal Bell': 'healBell', 'Destiny Bond': 'destiny', trapped: 'trapped'
}
const TRAPS = new Set(['Bind', 'Wrap', 'Clamp', 'Fire Spin', 'Whirlpool', 'Sand Tomb', 'Magma Storm', 'Infestation'])
const SINGLE: Record<string, ModernKey | null> = {
  Protect: 'protect', Detect: 'protect', Endure: null, Roost: null, 'Quick Guard': 'quickGuard', 'Wide Guard': 'wideGuard', Snatch: 'snatchReady', 'Magic Coat': 'magicCoat', 'Focus Punch': 'focusPunch'
}
const ANNOUNCE: Record<string, ModernKey> = { 'Mold Breaker': 'moldBreaker', Teravolt: 'teravolt', Turboblaze: 'turboblaze', Unnerve: 'unnerve', Anticipation: 'anticipation' }
const SWAP: Record<string, ModernKey> = { 'Power Swap': 'swapPower', 'Guard Swap': 'swapGuard', 'Heart Swap': 'swapHeart' }
const TRAIL_HEAL = new Set(['Rain Dish', 'Volt Absorb', 'Water Absorb'])
const GAINED = new Set(['Worry Seed', 'Simple Beam', 'Entrainment', 'Role Play', 'Skill Swap'])
const SKIP = new Set(['Intimidate', 'Speed Boost', 'Trace'])

// Suit les lignes du simulateur pour les phrases des générations 4 et 5 ; undefined = ce n'est pas une ligne pour lui.
export class ModernTrail {
  private weather = '' // météo en cours (pour le message de fin)
  private pending: { ability: string; holder: string } | null = null // « -ability X boost » : la stat qui monte suit

  line(parts: string[], who: Who, m: BattleMsg, an: (ability: string) => string): string | null | undefined {
    const kind = parts[1] ?? ''
    const pending = this.pending
    if (kind !== '-boost' && kind !== '-unboost') this.pending = null // la stat doit suivre tout de suite
    const tag = parts[2] ?? ''
    const silent = parts.includes('[silent]')
    const name = plain(parts[3])
    const mark = (n: string): string => `[[${n}]]`
    const say = (key: ModernKey, v: { holder?: string; target?: string; ability?: string; move?: string; x?: string; side?: string } = {}): string => fillModern(m.modern[key], v)
    const holder = /^p[12][a-c]: /.test(tag) ? who(tag) : '' // les étiquettes d'équipe (« p1: Nom ») ne sont pas des monstres
    const side = tag.startsWith('p1') ? m.modern.sideOwn : m.modern.sideFoe
    const maybe = (key: ModernKey | undefined | null, v = {}): string | null | undefined => (silent ? null : key ? say(key, v) : undefined)
    switch (kind) {
      case '-sidestart':
        return SIDE_KEY[name] ? say(SIDE_KEY[name], { side }) : undefined
      case '-sideend':
        if (name === 'Toxic Spikes') return ofOf(parts) ? say('toxicSpikesGone', { holder: who(ofOf(parts)) }) : null
        return SIDE_END[name] ? say(SIDE_END[name], { side }) : null
      case '-fieldstart':
        return FIELD[plain(parts[2])] ? say(FIELD[plain(parts[2])][0]) : undefined
      case '-fieldend':
        return FIELD[plain(parts[2])]?.[1] ? say(FIELD[plain(parts[2])][1] as ModernKey) : null
      case '-weather': {
        const w = parts[2] ?? ''
        const fromAb = fromRaw(parts).startsWith('ability: ')
        if (w === 'none') {
          const key = WEATHER[this.weather]?.[2]
          this.weather = ''
          return key ? say(key) : null
        }
        if (!WEATHER[w]) return undefined
        const was = this.weather
        this.weather = w
        if (parts.includes('[upkeep]')) return say(WEATHER[w][1])
        if (fromAb) return w === 'Hail' ? say('hailAbility', { ability: an(fromOf(parts)), holder: who(ofOf(parts)) }) : undefined
        return was === w ? null : say(WEATHER[w][0])
      }
      case '-damage': {
        const from = fromOf(parts)
        if (parts.includes('[partiallytrapped]')) return say('trapHurt', { holder, move: mark(from) })
        if (fromRaw(parts).startsWith('ability: ')) return from === 'Liquid Ooze' ? undefined : say('abilityHurt2', { holder, ability: an(from) })
        return HURT[from] ? say(HURT[from], { holder }) : undefined
      }
      case '-heal': {
        const from = fromOf(parts)
        if (fromRaw(parts).startsWith('ability: ')) return TRAIL_HEAL.has(from) ? undefined : say('abilityHeal', { holder, ability: an(from) })
        if (from === 'Aqua Ring') return say('aquaRingHeal', { holder })
        if (from === 'Ingrain') return say('ingrainHeal', { holder })
        if (from === 'drain') return say('drain', { target: ofOf(parts) ? who(ofOf(parts)) : '' })
        if (from === 'Healing Wish') return say('healingWish', { holder })
        if (from === 'Lunar Dance') return say('lunarDance', { holder })
        return undefined
      }
      case '-start': {
        if (silent) return null
        if (name === 'Flash Fire') return undefined
        if (/^perish\d$/.test(name)) return name === 'perish0' ? null : say('perish', { holder, x: name.slice(6) })
        if (/^stockpile\d$/.test(name)) return say('stockpile', { holder, x: name.slice(9) })
        if (name === 'Uproar') return say(parts.includes('[upkeep]') ? 'uproarUp' : 'uproarStart', { holder })
        if (name === 'Disable') return say('disable', { holder, move: mark(parts[4] ?? '') })
        if (name === 'Curse') return say('curse', { holder: ofOf(parts) ? who(ofOf(parts)) : '', target: holder })
        if (name === 'typechange') {
          if (fromRaw(parts) === 'ability: Color Change') return undefined
          const types = (parts[4] ?? '').split('/').filter((t) => t && !t.startsWith('['))
          return types.length ? say('typeChange', { holder, x: types.map((t) => m.typeName(t)).join('/') }) : null
        }
        if (parts[3]?.startsWith('ability: ') && name !== 'Slow Start') return say('abilityStart', { holder, ability: an(name) })
        return START[name] ? say(START[name], { holder }) : undefined
      }
      case '-end':
        if (silent) return null
        if (parts.includes('[partiallytrapped]')) return say('trapEnd', { holder, move: mark(name) })
        return END[name] ? say(END[name], { holder }) : undefined
      case '-activate': {
        if (name === 'Attract') return say('attractAct', { holder, target: ofOf(parts) ? who(ofOf(parts)) : '' })
        if (name === 'Quick Guard' || name === 'Wide Guard') return say('guardBlock', { holder, move: mark(name) })
        if (name === 'Lock-On' || name === 'Mind Reader') return ofOf(parts) ? say('lockOn', { holder, target: who(ofOf(parts)) }) : say('lockOnAny', { holder })
        if (name === 'Snatch') return say('snatch', { holder, target: ofOf(parts) ? who(ofOf(parts)) : '' })
        if (name === 'Grudge') return say('grudge', { holder, move: mark(parts[4] ?? '') })
        if (name === 'Spite') return say('spite', { holder, move: mark(gameDex.moves.get(parts[4] ?? '').name || parts[4] || ''), x: parts[5] ?? '' })
        if (name === 'Mimic') return say('mimic', { holder, move: mark(parts[4] ?? '') })
        if (name === 'Forewarn') return say('forewarn', { holder, ability: an('Forewarn'), move: mark(parts[4] ?? '') })
        if (name === 'Mummy') return say('mummy', { holder, ability: an('Mummy') })
        if (name === 'Bide') return null
        if (TRAPS.has(name)) return say('trapStart', { holder, move: mark(name) })
        return ACTIVATE[name] ? say(ACTIVATE[name], { holder }) : undefined
      }
      case '-singleturn':
        return name in SINGLE ? (SINGLE[name] ? say(SINGLE[name] as ModernKey, { holder }) : null) : undefined
      case '-singlemove':
        return name === 'Grudge' ? say('grudgeReady', { holder }) : name === 'Destiny Bond' ? say('destinyReady', { holder }) : undefined
      case '-prepare':
        return PREPARE[name] ? say(PREPARE[name], { holder, target: parts[4] ? who(parts[4]) : '' }) : undefined
      case '-hitcount':
        return Number(parts[3]) >= 2 ? say('hitCount', { x: parts[3] }) : null
      case '-notarget':
        return say('noTarget')
      case '-ohko':
        return say('ohko')
      case '-clearboost':
        return say('clearBoost', { holder })
      case '-clearallboost':
        return say('clearAllBoost')
      case '-swapboost':
        return SWAP[fromOf(parts)] ? say(SWAP[fromOf(parts)], { holder, target: who(parts[3] ?? '') }) : undefined
      case '-copyboost':
        return fromOf(parts) === 'Psych Up' ? say('psychUp', { holder, target: who(parts[3] ?? '') }) : undefined
      case '-sethp':
        return fromOf(parts) === 'Pain Split' ? maybe('painSplit') : undefined
      case '-transform':
        return say('transform', { holder, target: who(parts[3] ?? '') })
      case '-cureteam':
        return fromOf(parts) === 'Aromatherapy' ? say('aromatherapy') : fromOf(parts) === 'Heal Bell' ? say('healBell') : undefined
      case '-curestatus':
        return fromRaw(parts) === 'ability: Healer' && ofOf(parts) ? say('healer', { holder: who(ofOf(parts)), target: holder, ability: an('Healer') }) : undefined
      case '-fail':
        return parts[3] === 'slp' && fromOf(parts) === 'Uproar' ? say('uproarNoSleep', { holder }) : undefined
      case '-item':
        return fromRaw(parts) === 'ability: Frisk' && ofOf(parts) ? say('frisk', { holder: who(ofOf(parts)), target: holder, ability: an('Frisk') }) : undefined
      case '-endability':
        return say('abilityLost', { holder })
      case '-formechange':
        return fromRaw(parts).startsWith('ability: ') ? say('formeChange', { holder, ability: an(fromOf(parts)) }) : undefined
      case '-ability': {
        const ab = parts[3] ?? ''
        if (fromRaw(parts).startsWith('ability: ') || SKIP.has(ab)) return undefined
        if (GAINED.has(fromOf(parts))) return say('abilityGain', { holder, ability: an(ab) })
        if (parts[4] === 'boost') {
          this.pending = { ability: ab, holder: tag }
          return null
        }
        if (ab === 'Pressure') return silent ? null : say('pressure', { holder })
        return ANNOUNCE[ab] ? say(ANNOUNCE[ab], { holder }) : undefined
      }
      case '-boost':
        if (pending) {
          this.pending = null
          const stat = m.stats[parts[3] as keyof BattleMsg['stats']]
          if (stat) return say('abilityBoost', { holder: who(pending.holder), ability: an(pending.ability), x: stat })
        }
        return undefined
      case '-unboost':
        this.pending = pending
        return undefined
    }
    return undefined
  }
}
