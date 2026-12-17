// Messages du combat (français ou anglais, voir @shared/lang/battleMsg), à partir des lignes du simulateur Showdown.
import { fillAbilityText, fillTrainerText, type BattleTexts } from '@shared/battleTexts'
import { BATTLE_MSG, type BattleMsg } from '@shared/lang/battleMsg'
import { abilityName, type AbilityTrail } from './battleAbility'

// Ligne causée par un talent d'un autre monstre : « [from] ability: Static » + « [of] p1a: X » (porteur).
function fromAbility(parts: string[]): { ability: string; holder: string } | null {
  const from = parts.find((p) => p.startsWith('[from] ability: '))
  const of = parts.find((p) => p.startsWith('[of] '))
  if (!from || !of) return null
  return { ability: from.slice('[from] ability: '.length), holder: of.slice('[of] '.length) }
}

// Talents qui blessent l'autre monstre (même phrase que Peau Dure)
const HURTS = new Set(['Rough Skin', 'Iron Barbs', 'Aftermath', 'Bad Dreams'])

// Message d'un talent de contact (Statik, Point Poison, Corps Ardent, Pose Spore, Synchro, Peau Dure, Joli Sourire) :
// texte de la ROM si le cache l'a, sinon le texte de l'appli.
function abilityLine(kind: string, parts: string[], who: (tag: string) => string, m: BattleMsg, rom?: BattleTexts | null): string | null {
  const src = fromAbility(parts)
  if (!src) return null
  const v = { ability: abilityName(src.ability, rom), holder: who(src.holder), target: who(parts[2] ?? '') }
  if (kind === '-status') {
    const s = (parts[3] === 'tox' ? 'psn' : parts[3]) as keyof BattleMsg['abilityStatus']
    if (!m.abilityStatus[s]) return null
    const tpl = rom?.abilityStatus?.[s]
    return tpl ? fillAbilityText(tpl, v) : m.abilityStatus[s](v.ability, v.holder, v.target)
  }
  if (kind === '-damage' && HURTS.has(src.ability)) return rom?.abilityHurt ? fillAbilityText(rom.abilityHurt, v) : m.abilityHurt(v.ability, v.holder, v.target)
  if (kind === '-start' && parts[3] === 'Attract') return rom?.abilityLove ? fillAbilityText(rom.abilityLove, v) : m.abilityLove(v.ability, v.holder, v.target)
  return null
}

// `who` = nom affiché du monstre concerné ; une étiquette p1 = monstre du joueur.
// Le nom d'attaque est marqué [[Nom Showdown]] : frenchView le remplace par le nom de la ROM.
// `rom` = textes de combat de la ROM (battle-text.json) : messages des talents.
// `trail` = suivi des lignes du combat : messages des autres talents (Intimidation, Absorb Volt..., voir battleAbility).
export function translateLine(parts: string[], who: (tag: string) => string, trainer?: string, sendsOut?: string, m: BattleMsg = BATTLE_MSG.fr, rom?: BattleTexts | null, trail?: AbilityTrail): string | null {
  const kind = parts[1]
  const byAbility = abilityLine(kind, parts, who, m, rom)
  if (byAbility) return byAbility
  const other = trail?.line(parts, who, m, rom)
  if (other !== undefined) return other
  const tag = parts[2] ?? ''
  const name = who(tag)
  const own = tag.startsWith('p1')
  switch (kind) {
    case 'switch':
    case 'drag':
      return own ? m.go(name) : trainer ? (sendsOut ? fillTrainerText(sendsOut, trainer, name) : m.sendsOut(trainer, name)) : m.wild(name)
    case 'move':
      return m.uses(name, `[[${parts[3]}]]`)
    case '-supereffective':
      return m.superEffective
    case '-resisted':
      return m.resisted
    case '-immune':
      return m.immune(name)
    case '-crit':
      return m.crit
    case '-miss':
      return m.miss
    case '-fail':
      return m.fail
    case 'faint':
      return m.faint(name)
    case '-status':
      return m.statusOn[parts[3] as keyof BattleMsg['statusOn']]?.(name) ?? null
    case '-curestatus':
      return m.statusOff[parts[3] as keyof BattleMsg['statusOff']]?.(name) ?? null
    case 'cant': {
      const reason = parts[3]
      if (reason === 'par') return m.cantPar(name)
      if (reason === 'slp') return m.cantSlp(name)
      if (reason === 'frz') return m.cantFrz(name)
      if (reason === 'flinch') return m.cantFlinch(name)
      if (reason === 'recharge') return own ? null : m.cantRecharge(name)
      return m.cant(name)
    }
    case '-damage': {
      const from = parts.find((p) => p.startsWith('[from]')) ?? ''
      if (from.includes('psn')) return m.hurtPsn(name)
      if (from.includes('brn')) return m.hurtBrn(name)
      return null
    }
    case '-boost':
    case '-unboost': {
      const stat = m.stats[parts[3] as keyof BattleMsg['stats']]
      if (!stat) return null
      return m.boost(stat, name, kind === '-boost', Number(parts[4]) >= 2)
    }
    default:
      return null
  }
}
