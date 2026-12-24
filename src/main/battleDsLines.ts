// Sinnoh et Johto : phrase de la ROM DS pour les lignes du simulateur restées sans message (places dans
// nds/gen4/gen4BattleLines). undefined = pas une de ces lignes ; la traduction habituelle s'en charge.
import type { BattleTexts } from '@shared/battleTexts'
import type { BattleMsg } from '@shared/lang/battleMsg'
import { abilityName } from './battleAbility'
import type { DsLineKey } from './nds/gen4/gen4BattleLines'

export interface DsLineCtx {
  who: (tag: string) => string
  item: (name: string) => string
  lastMove: string // dernière attaque lancée (nom Showdown)
  msg: BattleMsg
}

type Vars = { holder?: string; other?: string; item?: string; move?: string; ability?: string; stat?: string }

const plain = (s: string | undefined): string => (s ?? '').replace(/^(move|ability|item): /, '')

export function dsLine(parts: string[], rom: BattleTexts | null | undefined, ctx: DsLineCtx): string | undefined {
  const lines = rom?.lines
  if (!lines) return undefined
  const kind = parts[1]
  const tag = parts[2] ?? ''
  const name = plain(parts[3])
  const tagged = (key: string): string => parts.find((p) => p.startsWith(`[${key}] `))?.slice(key.length + 3) ?? ''
  const fromRaw = tagged('from')
  const from = plain(fromRaw)
  const of = tagged('of')
  const fromItem = fromRaw.startsWith('item: ')
  const silent = parts.includes('[silent]')
  const say = (key: DsLineKey, v: Vars = {}): string | undefined => {
    const tpl = lines[key]
    if (!tpl) return undefined
    return tpl
      .replace('{0}', ctx.who(v.holder ?? tag))
      .replace('{1}', v.other ? ctx.who(v.other) : '')
      .replace('{ITEM}', v.item ? ctx.item(v.item) : '')
      .replace('{MOVE}', v.move ? `[[${v.move}]]` : '')
      .replace('{ABILITY}', v.ability ? abilityName(v.ability, rom) : '')
      .replace('{STAT}', v.stat ?? '')
      .split(/\n{2,}/)
      .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
      .filter(Boolean)
      .join('\n')
  }
  const berry = from.endsWith('Berry')
  switch (kind) {
    case 'cant':
      return name === 'recharge' && tag.startsWith('p1') ? say('recharge') : undefined
    case '-nothing':
      return say('nothing')
    case '-fieldactivate':
      return plain(tag) === 'Pay Day' ? say('coins') : plain(tag) === 'Perish Song' ? say('perish') : undefined
    case '-sethp':
      // Balance : une ligne par monstre, une seule phrase (la première)
      return from === 'Pain Split' && tag.startsWith('p2') ? say('shared') : undefined
    case '-setboost':
      if (from === 'Belly Drum') return say('bellyDrum')
      return from === 'Anger Point' ? say('angerPoint', { ability: from, stat: ctx.msg.stats.atk }) : undefined
    case '-damage':
      if (from.toLowerCase() === 'recoil') return say('recoil')
      if (from === 'Nightmare') return say('nightmareHurt')
      if (!fromItem) return undefined
      return from === 'Jaboca Berry' || from === 'Rowap Berry' ? say('itemRetaliate', { other: of, item: from }) : say('itemHurt', { item: from })
    case '-heal':
      if (silent) return undefined
      if (from === 'Wish') return say('wish')
      if (fromItem) return say(berry ? 'berryHeal' : 'itemHeal', { item: from })
      return fromRaw ? undefined : say('regain')
    case '-enditem':
      if (from === 'Knock Off') return of ? say('knockedOff', { holder: of, other: tag, item: name }) : undefined
      if (from === 'stealeat') return of ? say('stolen', { holder: of, other: tag, item: name }) : undefined
      if (from === 'Fling') return say('fling', { item: name })
      if (fromRaw || silent) return undefined
      if (parts.includes('[weaken]')) return say('resistBerry', { item: name, move: ctx.lastMove })
      if (name === 'White Herb') return say('whiteHerb', { item: name })
      if (name === 'Mental Herb') return say('mentalHerb', { item: name })
      if (name === 'Focus Sash') return say('hangOn', { item: name })
      if (name === 'Power Herb') return say('powerHerb', { item: name })
      return name === 'Micle Berry' ? say('micle', { item: name }) : undefined
    case '-item':
      if (from === 'Trick' || from === 'Switcheroo') return say('obtained', { item: name })
      if (from === 'Thief' || from === 'Covet') return of ? say('stolen', { other: of, item: name }) : undefined
      return from === 'Recycle' ? say('found', { item: name }) : undefined
    case '-activate':
      if (name === 'Trick') return say('trick')
      if (name === 'Beat Up') return say('beatUp', { holder: of ? `${tag.slice(0, 3)}: ${of}` : tag })
      if (name === 'Bide') return say('storing')
      if (name === 'Mist') return say('mist')
      if (name === 'Gravity') return say('gravity')
      if (name === 'Ingrain') return say('rooted')
      if (name === 'Storm Drain') return say('tookAttack', { ability: name })
      if (name === 'Feint' || parts.includes('[broken]')) return say('brokeThrough')
      if (parts[3] === 'item: Leppa Berry') return say('berryPp', { item: name, move: parts[4] })
      if (parts[3] === 'item: Custap Berry' || parts[3] === 'item: Quick Claw') return say('quickItem', { item: name })
      return parts[3] === 'item: Focus Band' ? say('hangOn', { item: name }) : undefined
    case '-start':
      if (name === 'Leech Seed') return say('seeded')
      if (name === 'Focus Energy') return say('focusEnergy')
      if (name === 'Torment') return say('torment')
      if (name === 'Nightmare') return say('nightmare')
      return name === 'Doom Desire' ? say('prepare', { move: name }) : undefined
    case '-end':
      if (silent) return undefined
      if (from === 'Rapid Spin') return say('freed', { move: name })
      return name === 'Doom Desire' || name === 'Future Sight' ? say('takeAttack', { move: name }) : undefined
    case '-sideend':
      return (from === 'Rapid Spin' || from === 'Defog') && of ? say('blewAway', { holder: of, move: name }) : undefined
    case '-singleturn':
      if (name === 'Endure') return say('endure')
      if (name === 'Follow Me') return say('centre')
      return name === 'Helping Hand' ? say('helpingHand', { holder: of, other: tag }) : undefined
    case '-ability':
      return from === 'Role Play' && of ? say('copied', { other: of, ability: name }) : undefined
  }
  return undefined
}
