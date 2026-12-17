// Animations de combat qui suivent les 355 attaques dans la MÊME table de la ROM (ordre des tables Gen 3,
// vérifié sur la ROM FR : 355 Poison, 356 Confusion, 357 Brûlure... ; 366 = tâche AnimTask_StatsChange seule).
// La table des attaques a 356 cases (355 = case de fin), les 9 statuts suivent (vérifié sur la ROM FR :
// bloc contigu 356-364, puis 365 Morphéo, 366 changement de stats). Ligotage : B_ANIM_TURN_TRAP (365 + 6).
export const STATUS_ANIM = {
  psn: 356,
  confusion: 357,
  brn: 358,
  attract: 359,
  slp: 360,
  par: 361,
  frz: 362,
  curse: 363,
  nightmare: 364,
  wrap: 371
} as const
export type StatusAnimKey = keyof typeof STATUS_ANIM

// Animation générale « changement de stats » (B_ANIM_STATS_CHANGE).
export const STATS_ANIM = 366

// Numéro de stat du jeu (STAT_ATK = 1 ... STAT_EVASION = 7) pour un nom Showdown.
const STAT_NUM: Record<string, number> = { atk: 1, def: 2, spe: 3, spa: 4, spd: 5, accuracy: 6, evasion: 7 }

// Argument lu par AnimTask_StatsChange (gBattleSpritesDataPtr->animationData->animArg, ROM FR 0x80786b8 :
// valeurs 15 à 58). +1 : 14 + stat, -1 : 21 + stat, +2 : 38 + stat, -2 : 45 + stat ; plusieurs stats : 55 à 58.
export function statAnimArg(up: boolean, stages: number, stat: string | 'multi'): number {
  const two = stages >= 2
  if (stat === 'multi') return up ? (two ? 56 : 55) : two ? 58 : 57
  const n = STAT_NUM[stat] ?? 1
  return (up ? (two ? 38 : 14) : two ? 45 : 21) + n
}

// Effets généraux de Blanc 2 (a/0/6/6, numéro = 0x231 + rang ; noms de la décompilation, vérifiés par
// les appels du serveur : ServerControl_AddCondition, ServerControl_ConditionDamage, sWeatherStartTable).
export const DS_FX = {
  slp: 0x256, psn: 0x257, brn: 0x258, frz: 0x259, par: 0x25a, confusion: 0x25b, attract: 0x25c,
  heldItem: 0x25f, statUp: 0x261, statDown: 0x262, rain: 0x268, hail: 0x269, sand: 0x26a, sun: 0x26b,
  curse: 0x273, nightmare: 0x274, leechSeed: 0x275, ingrain: 0x27d, weatherDamage: 0x290
} as const
// Dégâts des attaques qui piègent : une animation par attaque (0x276 Étreinte ... 0x27c Tourbi-Sable).
const DS_TRAP: Record<string, number> = { bind: 0x276, wrap: 0x277, 'fire spin': 0x278, 'magma storm': 0x279, clamp: 0x27a, whirlpool: 0x27b, 'sand tomb': 0x27c }
const DS_WEATHER: Record<string, number> = { raindance: DS_FX.rain, primordialsea: DS_FX.rain, hail: DS_FX.hail, snow: DS_FX.hail, sandstorm: DS_FX.sand, sunnyday: DS_FX.sun, desolateland: DS_FX.sun }

const fromOf = (parts: string[]): string | null => {
  const f = parts.slice(4).find((p) => p.startsWith('[from]'))
  return f ? f.replace(/^\[from\]\s*/, '').replace(/^move: /, '').toLowerCase() : null
}

// Effet général Blanc 2 pour une ligne du protocole Showdown (null : aucun) ; joué en mode « Blanc 2 uniquement ».
export function dsFxFor(kind: string, parts: string[]): number | null {
  if (kind === '-boost' || kind === '-unboost') return Number(parts[4] ?? 1) > 0 ? (kind === '-boost' ? DS_FX.statUp : DS_FX.statDown) : null
  if (kind === '-weather') {
    if (parts.slice(3).includes('[upkeep]')) return null
    return DS_WEATHER[(parts[2] ?? '').toLowerCase().replace(/[^a-z]/g, '')] ?? null
  }
  if (kind === '-enditem') return parts.slice(4).some((p) => p === '[eat]') ? DS_FX.heldItem : null
  const from = kind === '-damage' || kind === '-heal' ? fromOf(parts) : null
  if (from?.startsWith('item: ')) return DS_FX.heldItem
  if (kind === '-heal' && from === 'ingrain') return DS_FX.ingrain
  if (kind === '-damage' && from) {
    if (from === 'leech seed') return DS_FX.leechSeed
    if (from === 'sandstorm' || from === 'hail') return DS_FX.weatherDamage
    if (from in DS_TRAP) return DS_TRAP[from]
    if (from === 'infestation' || from === 'snap trap' || from === 'thunder cage') return DS_TRAP.wrap
  }
  const sa = statusAnimFor(kind, parts)
  return sa && sa !== 'wrap' ? DS_FX[sa] : null
}

// Animation de statut jouée par le jeu pour une ligne du protocole Showdown (null : aucune).
//   -status (statut infligé), -start (confusion, amour, malédiction, cauchemar),
//   -activate (confusion / amour au début du tour), cant (endormi, paralysé, gelé), -damage [from] (dégâts de fin de tour).
export function statusAnimFor(kind: string, parts: string[]): StatusAnimKey | null {
  const what = (parts[3] ?? '').replace(/^move: /, '').toLowerCase()
  if (kind === '-status') {
    if (what === 'tox') return 'psn'
    return what in STATUS_ANIM ? (what as StatusAnimKey) : null
  }
  if (kind === '-start' || kind === '-activate') {
    if (what === 'confusion' || what === 'attract' || what === 'curse' || what === 'nightmare') return what
    return null
  }
  if (kind === 'cant') return what === 'slp' || what === 'par' || what === 'frz' ? what : null
  if (kind === '-damage') {
    const from = parts.slice(4).find((p) => p.startsWith('[from]'))
    if (!from) return null
    const f = from.replace(/^\[from\]\s*/, '').replace(/^move: /, '').toLowerCase()
    if (f === 'psn' || f === 'tox') return 'psn'
    if (f === 'brn') return 'brn'
    if (f === 'curse') return 'curse'
    if (f === 'nightmare') return 'nightmare'
    if (['wrap', 'bind', 'fire spin', 'clamp', 'whirlpool', 'sand tomb'].includes(f)) return 'wrap'
  }
  return null
}
