// Obéissance branchée sur le simulateur, pour le côté du joueur seulement : juste après le sommeil et le gel (priorité 10),
// avant le reste (peur, confusion, paralysie), un monstre étranger trop fort peut refuser l'attaque demandée.
import type { Battle } from '@pkmn/sim'
import type { SimMon } from './simTypes'
import { tr } from '@shared/lang/tr'
import type { StoredMon } from '@shared/mon'
import { fromOtherTrainer, unysBadges, unysObedience, unysObeyLevel } from '@shared/unysObey'
import { gen5ObeyTexts, type Gen5ObeyTexts } from './nds/gen5/gen5GameTexts'
import { loadSave } from './saveStore'
import { unysRom } from './unysData'

// Repli si la ROM ne donne pas ses phrases.
const fallback = (): Gen5ObeyTexts => ({
  refuse: tr("{MON} n'obéit pas !", "{MON} won't obey!"),
  ignore: [
    tr("{MON} n'obéit pas !", "{MON} won't obey!"),
    tr('{MON} a la tête ailleurs...', '{MON} is loafing around...'),
    tr('{MON} détourne la tête !', '{MON} turned away!'),
    tr("{MON} fait comme s'il n'avait rien entendu !", '{MON} pretended not to notice!')
  ],
  nap: tr('{MON} se met à faire la sieste !', '{MON} began to nap!'),
  asleep: tr('{MON} ignore les ordres et continue de dormir !', '{MON} ignored orders and kept sleeping!')
})

/** `label` : nom affiché d'un monstre d'après son uid (nom du monstre dans le simulateur). */
export async function unysObey(team: StoredMon[], label: (uid: string) => string, rng: () => number): Promise<((battle: Battle) => void) | null> {
  const save = await loadSave()
  const badges = unysBadges(save.story.flags)
  const foreign = new Set(team.filter((m) => fromOtherTrainer(m, save.trainerName)).map((m) => m.uid))
  if (!foreign.size || unysObeyLevel(badges) === null) return null
  const rom = await unysRom().catch(() => null)
  const texts = (rom && gen5ObeyTexts(rom)) ?? fallback()
  const roll = (n: number): number => Math.floor(rng() * n)
  // « arena » : ligne de journal que la séance de combat montre telle quelle, à sa place dans la lecture
  const say = (b: Battle, text: string): void => void b.add('arena', text.replace(/\|/g, '/'))
  return (battle) => void battle.onEvent('BeforeMove', battle.format, { priority: 9 }, function (this: Battle, mon: SimMon) {
    if (mon.side.n !== 0 || !foreign.has(mon.name)) return undefined
    const uproar = this.getAllActive().some((p) => p.volatiles['uproar'])
    const canNap = !mon.status && !uproar && !mon.hasAbility(['insomnia', 'vitalspirit']) && !(mon.hasAbility('leafguard') && this.field.isWeather('sunnyday'))
    const asleep = mon.status === 'slp'
    const outcome = unysObedience({ level: mon.level, badges, asleep, canNap }, roll)
    if (outcome === 'obey') return undefined
    const name = label(mon.name)
    const line = (text: string): void => say(this, text.replace('{MON}', name).replace(/\n+/g, ' '))
    if (outcome === 'nap') {
      line(texts.nap)
      mon.setStatus('slp', mon)
    } else if (outcome === 'hurt') {
      line(texts.refuse)
      // même coup que la confusion : puissance 40, sans type
      const damage = this.actions.getConfusionDamage(mon, 40)
      this.damage(damage, mon, mon, { id: 'confused', effectType: 'Move', type: '???' } as never)
    } else line(asleep ? texts.asleep : texts.ignore[roll(texts.ignore.length)])
    return false
  } as never)
}
