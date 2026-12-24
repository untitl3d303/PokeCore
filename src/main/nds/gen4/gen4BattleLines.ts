// Phrases de la banque de combat Platine (mêmes places dans HeartGold) pour les lignes du simulateur que le moteur ne
// disait pas : objets tenus, attaques à effet, dégâts et soins annexes. Forme « à moi » ; variables : {0} monstre
// concerné, {1} autre monstre, {ITEM}, {MOVE}, {ABILITY}, {STAT}.
export type DsLineKey =
  | 'regain' | 'freed' | 'mist' | 'recoil' | 'seeded' | 'storing' | 'recharge' | 'stolen' | 'nightmare' | 'nightmareHurt'
  | 'endure' | 'bellyDrum' | 'blewAway' | 'takeAttack' | 'prepare' | 'beatUp' | 'centre' | 'torment' | 'focusEnergy'
  | 'helpingHand' | 'trick' | 'obtained' | 'copied' | 'wish' | 'rooted' | 'knockedOff' | 'found' | 'tookAttack' | 'nothing'
  | 'coins' | 'shared' | 'perish' | 'mentalHerb' | 'berryHeal' | 'berryPp' | 'whiteHerb' | 'itemHeal' | 'hangOn' | 'gravity'
  | 'angerPoint' | 'resistBerry' | 'itemHurt' | 'fling' | 'micle' | 'itemRetaliate' | 'brokeThrough' | 'powerHerb' | 'quickItem'

type Roles = Record<string, string>
const ONE: Roles = { '101:0': '{0}' }
const TWO: Roles = { '101:0': '{0}', '101:1': '{1}' }
const MOVE: Roles = { ...ONE, '106:1': '{MOVE}' }
const ITEM: Roles = { ...ONE, '108:1': '{ITEM}' }
const OWN_ITEM: Roles = { '108:1': '{ITEM}', '101:0': '{0}' }

export const DS_LINES: Record<DsLineKey, [number, Roles]> = {
  regain: [184, ONE], freed: [265, MOVE], mist: [273, ONE], recoil: [279, ONE], seeded: [290, ONE], storing: [332, ONE],
  recharge: [360, ONE], stolen: [401, { ...TWO, '108:2': '{ITEM}' }], nightmare: [411, ONE], nightmareHurt: [414, ONE],
  endure: [442, ONE], bellyDrum: [449, ONE], blewAway: [466, MOVE], takeAttack: [475, MOVE], prepare: [478, MOVE],
  beatUp: [481, ONE], centre: [484, ONE], torment: [494, ONE], focusEnergy: [497, ONE], helpingHand: [503, TWO],
  trick: [510, ONE], obtained: [513, ITEM], copied: [523, { ...TWO, '105:2': '{ABILITY}' }], wish: [533, ONE], rooted: [542, ONE],
  knockedOff: [552, { ...TWO, '108:2': '{ITEM}' }], found: [589, ITEM], tookAttack: [724, { ...ONE, '105:1': '{ABILITY}' }],
  nothing: [795, {}], coins: [818, {}], shared: [820, {}], perish: [822, {}], mentalHerb: [896, OWN_ITEM],
  berryHeal: [899, OWN_ITEM], berryPp: [902, { ...OWN_ITEM, '106:2': '{MOVE}' }], whiteHerb: [905, OWN_ITEM],
  itemHeal: [908, OWN_ITEM], hangOn: [912, ITEM], gravity: [998, ONE],
  angerPoint: [1093, { ...ONE, '10d:2': '{STAT}', '105:1': '{ABILITY}' }], resistBerry: [1131, { '108:0': '{ITEM}', '106:1': '{MOVE}' }],
  itemHurt: [1132, OWN_ITEM], fling: [1144, ITEM], micle: [1157, ITEM],
  itemRetaliate: [1160, { '108:2': '{ITEM}', '101:1': '{1}', '101:0': '{0}' }], brokeThrough: [1243, ONE], powerHerb: [1251, ITEM],
  quickItem: [1254, OWN_ITEM]
}
