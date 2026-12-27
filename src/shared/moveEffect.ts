// Effet chiffré d'une attaque en clair, calculé à partir des données du simulateur (génération de la partie).
// Pur : ni ROM ni Electron. Un effet trop particulier ne donne aucune ligne : la description le dit.
import type { Lang } from './lang'
import { withWords } from './lang/words'

type Boosts = Partial<Record<string, number>>

export interface EffectPart {
  chance?: number
  status?: string
  volatileStatus?: string
  boosts?: Boosts
  sideCondition?: string
  self?: EffectPart | null
}

/** Ce que le simulateur sait d'une attaque (sous-ensemble de Move). */
export interface EffectMove extends EffectPart {
  id?: string
  category: string
  basePower: number
  accuracy: number | true
  target?: string
  priority?: number
  critRatio?: number
  willCrit?: boolean
  multihit?: number | number[]
  recoil?: number[]
  drain?: number[]
  heal?: number[]
  ohko?: boolean | string
  damage?: number | string
  forceSwitch?: boolean
  selfSwitch?: boolean | string
  selfdestruct?: string | boolean
  hasCrashDamage?: boolean
  struggleRecoil?: boolean
  mindBlownRecoil?: boolean
  weather?: string
  pseudoWeather?: string
  terrain?: string
  slotCondition?: string
  breaksProtect?: boolean
  thawsTarget?: boolean
  secondary?: EffectPart | null
  secondaries?: EffectPart[] | null
  flags?: Partial<Record<string, number>>
}

type Two = [string, string] // français, anglais

const STATS: Record<string, Two> = {
  atk: ['Attaque', 'Attack'],
  def: ['Défense', 'Defense'],
  spa: ['Atq. Spé.', 'Sp. Atk'],
  spd: ['Déf. Spé.', 'Sp. Def'],
  spe: ['Vitesse', 'Speed'],
  accuracy: ['Précision', 'Accuracy'],
  evasion: ['Esquive', 'Evasion']
}

// état principal : [infinitif (avec chances), présent]
const STATUS: Record<string, { inf: Two; now: Two }> = {
  brn: { inf: ['de brûler la cible', 'to burn the target'], now: ['Brûle la cible', 'Burns the target'] },
  par: { inf: ['de paralyser la cible', 'to paralyze the target'], now: ['Paralyse la cible', 'Paralyzes the target'] },
  slp: { inf: ["d'endormir la cible", 'to put the target to sleep'], now: ['Endort la cible', 'Puts the target to sleep'] },
  frz: { inf: ['de geler la cible', 'to freeze the target'], now: ['Gèle la cible', 'Freezes the target'] },
  psn: { inf: ["d'empoisonner la cible", 'to poison the target'], now: ['Empoisonne la cible', 'Poisons the target'] },
  tox: { inf: ["d'empoisonner gravement la cible", 'to badly poison the target'], now: ['Empoisonne gravement la cible', 'Badly poisons the target'] }
}

const VOLATILE: Record<string, Two> = {
  confusion: ['Rend la cible confuse', 'Confuses the target'],
  flinch: ['Apeure la cible', 'Makes the target flinch'],
  partiallytrapped: ['Piège la cible plusieurs tours et lui retire des PV', 'Traps and damages the target for several turns'],
  leechseed: ['Vole des PV à la cible à chaque tour', 'Drains HP from the target every turn'],
  attract: ["Rend la cible amoureuse (sexe opposé)", 'Infatuates the target (opposite gender)'],
  protect: ['Protège le lanceur pendant ce tour', 'Protects the user for this turn'],
  endure: ['Le lanceur garde au moins 1 PV ce tour', 'The user keeps at least 1 HP this turn'],
  substitute: ['Crée un clone avec 1/4 des PV max', 'Makes a substitute with 1/4 of max HP'],
  focusenergy: ['Augmente le taux de coups critiques', 'Raises the critical hit ratio'],
  lockedmove: ['Se répète 2 à 3 tours, puis le lanceur devient confus', 'Repeats for 2-3 turns, then confuses the user'],
  mustrecharge: ['Le lanceur doit se reposer au tour suivant', 'The user must recharge next turn'],
  curse: ['Maudit la cible', 'Curses the target'],
  yawn: ["La cible s'endort au tour suivant", 'The target falls asleep next turn'],
  taunt: ['La cible ne peut plus utiliser que des attaques offensives', 'The target can only use damaging moves'],
  torment: ["La cible ne peut plus répéter la même attaque", 'The target cannot repeat a move'],
  encore: ['Force la cible à répéter sa dernière attaque', 'Forces the target to repeat its last move'],
  disable: ['Bloque la dernière attaque de la cible', "Disables the target's last move"],
  embargo: ['La cible ne peut plus utiliser d\'objet', 'The target cannot use items'],
  healblock: ['Empêche la cible de se soigner', 'Prevents the target from healing'],
  nightmare: ["La cible endormie perd des PV", 'A sleeping target loses HP'],
  foresight: ["Permet de toucher les Spectres et ignore l'esquive", 'Hits Ghosts and ignores evasion'],
  miracleeye: ["Permet de toucher les Ténèbres et ignore l'esquive", 'Hits Dark types and ignores evasion'],
  ingrain: ['Soigne le lanceur à chaque tour, il ne peut plus changer', 'Heals the user each turn; it cannot switch'],
  aquaring: ['Soigne le lanceur à chaque tour', 'Heals the user each turn'],
  destinybond: ['Si le lanceur tombe K.O., la cible aussi', 'If the user faints, so does the attacker'],
  grudge: ["Si le lanceur tombe K.O., l'attaque adverse perd ses PP", "If the user faints, the foe's move loses its PP"],
  stockpile: ['Fait des réserves (Défense et Déf. Spé. +1)', 'Stockpiles (Defense and Sp. Def +1)'],
  charge: ['Double la prochaine attaque Électrik', 'Doubles the next Electric move'],
  defensecurl: ['Renforce Roulade', 'Powers up Rollout'],
  minimize: ['Rend le lanceur plus petit', 'The user shrinks'],
  imprison: ['La cible ne peut plus utiliser les attaques du lanceur', "Seals the user's moves for the foe"],
  magiccoat: ['Renvoie les attaques de statut', 'Reflects status moves'],
  snatch: ['Vole les effets de soutien adverses', "Steals the foe's support moves"],
  followme: ['Attire les attaques adverses', 'Draws foes\' attacks'],
  ragepowder: ['Attire les attaques adverses', 'Draws foes\' attacks'],
  helpinghand: ["Renforce l'attaque de l'allié", "Boosts an ally's attack"],
  magnetrise: ['Immunise le lanceur aux attaques Sol', 'The user is immune to Ground moves'],
  powertrick: ["Échange l'Attaque et la Défense du lanceur", "Swaps the user's Attack and Defense"],
  telekinesis: ['Fait léviter la cible', 'Levitates the target'],
  smackdown: ['Fait tomber la cible au sol', 'Grounds the target'],
  gastroacid: ['Supprime le talent de la cible', "Suppresses the target's Ability"],
  powder: ['Fait exploser les attaques Feu de la cible', "The target's Fire moves explode"],
  electrify: ["L'attaque de la cible devient Électrik", "The target's move becomes Electric"],
  rage: ["L'Attaque monte si le lanceur est touché", 'Attack rises when the user is hit'],
  uproar: ['Vacarme pendant 3 tours, personne ne peut dormir', 'Uproar for 3 turns; no one can sleep'],
  bide: ['Encaisse 2 tours puis rend le double des dégâts', 'Waits 2 turns, then returns double damage'],
  roost: ['Le lanceur perd le type Vol ce tour', 'The user loses its Flying type this turn']
}

const SIDE: Record<string, Two> = {
  reflect: ["Réduit les dégâts physiques sur l'équipe du lanceur (5 tours)", "Halves physical damage to the user's team (5 turns)"],
  lightscreen: ["Réduit les dégâts spéciaux sur l'équipe du lanceur (5 tours)", "Halves special damage to the user's team (5 turns)"],
  safeguard: ["Protège l'équipe des changements d'état (5 tours)", 'Protects the team from status (5 turns)'],
  mist: ["Empêche la baisse des statistiques de l'équipe (5 tours)", "Prevents the team's stats from dropping (5 turns)"],
  tailwind: ["Double la Vitesse de l'équipe", "Doubles the team's Speed"],
  luckychant: ["Empêche les coups critiques sur l'équipe (5 tours)", 'Blocks critical hits on the team (5 turns)'],
  spikes: ['Pose des piques : blesse les adversaires qui entrent', 'Lays spikes that hurt incoming foes'],
  toxicspikes: ['Pose des pics toxiques : empoisonne les adversaires qui entrent', 'Lays spikes that poison incoming foes'],
  stealthrock: ['Pose des rocs : blesse les adversaires qui entrent', 'Lays rocks that hurt incoming foes'],
  quickguard: ["Protège l'équipe des attaques prioritaires", 'Protects the team from priority moves'],
  wideguard: ["Protège l'équipe des attaques à plusieurs cibles", 'Protects the team from spread moves']
}

const WEATHER: Record<string, Two> = {
  raindance: ['Fait tomber la pluie (5 tours)', 'Summons rain (5 turns)'],
  sunnyday: ['Fait briller le soleil (5 tours)', 'Summons harsh sunlight (5 turns)'],
  sandstorm: ['Lève une tempête de sable (5 tours)', 'Summons a sandstorm (5 turns)'],
  hail: ['Fait tomber la grêle (5 tours)', 'Summons hail (5 turns)']
}

const FIELD: Record<string, Two> = {
  trickroom: ["Les plus lents attaquent d'abord (5 tours)", 'Slower ones move first (5 turns)'],
  gravity: ['Ramène tout le monde au sol et augmente la précision (5 tours)', 'Grounds everyone and raises accuracy (5 turns)'],
  wonderroom: ['Échange Défense et Déf. Spé. (5 tours)', 'Swaps Defense and Sp. Def (5 turns)'],
  magicroom: ['Les objets tenus sont sans effet (5 tours)', 'Held items have no effect (5 turns)'],
  mudsport: ['Affaiblit les attaques Électrik', 'Weakens Electric moves'],
  watersport: ['Affaiblit les attaques Feu', 'Weakens Fire moves'],
  iondeluge: ['Les attaques Normal deviennent Électrik ce tour', 'Normal moves become Electric this turn']
}

// attaques dont le simulateur n'expose aucune donnée chiffrée alors que le chiffre compte
const BY_ID: Record<string, Two> = {
  rest: ['Soigne tous les PV et les états, puis dort 2 tours', 'Restores all HP and status, then sleeps 2 turns'],
  bellydrum: ['Attaque au maximum contre la moitié des PV', 'Maxes Attack at the cost of half HP'],
  haze: ['Annule tous les changements de statistiques', 'Resets all stat changes'],
  painsplit: ['Partage les PV avec la cible', 'Splits HP with the target'],
  moonlight: ['Rend 25 à 66 % des PV max selon le temps', 'Restores 25-66% of max HP depending on weather'],
  morningsun: ['Rend 25 à 66 % des PV max selon le temps', 'Restores 25-66% of max HP depending on weather'],
  synthesis: ['Rend 25 à 66 % des PV max selon le temps', 'Restores 25-66% of max HP depending on weather'],
  swallow: ['Soigne selon les réserves faites', 'Heals according to the stockpile'],
  wish: ['Rend des PV à la fin du tour suivant', 'Restores HP at the end of the next turn'],
  healbell: ["Soigne les états de toute l'équipe", "Cures the whole team's status"],
  aromatherapy: ["Soigne les états de toute l'équipe", "Cures the whole team's status"],
  refresh: ['Soigne poison, brûlure et paralysie du lanceur', "Cures the user's poison, burn and paralysis"],
  rapidspin: ['Enlève les pièges et les entraves du lanceur', 'Removes hazards and binding from the user'],
  triattack: ['20 % de chances de brûler, geler ou paralyser la cible', '20% chance to burn, freeze or paralyze the target'],
  teleport: ['Permet de fuir un combat sauvage', 'Escapes from wild battles'],
  recycle: ["Récupère l'objet tenu utilisé", 'Recovers the used held item'],
  meanlook: ['La cible ne peut plus fuir ni changer', 'The target cannot flee or switch'],
  block: ['La cible ne peut plus fuir ni changer', 'The target cannot flee or switch'],
  spiderweb: ['La cible ne peut plus fuir ni changer', 'The target cannot flee or switch'],
  mindreader: ["La prochaine attaque ne ratera pas", 'The next move will not miss'],
  lockon: ["La prochaine attaque ne ratera pas", 'The next move will not miss'],
  perishsong: ['Tous les combattants tombent K.O. dans 3 tours', 'All battlers faint in 3 turns'],
  transform: ['Le lanceur devient une copie de la cible', 'The user becomes a copy of the target'],
  metronome: ['Lance une attaque au hasard', 'Uses a random move'],
  mimic: ['Copie la dernière attaque de la cible', "Copies the target's last move"],
  sketch: ['Apprend pour de bon la dernière attaque de la cible', "Permanently learns the target's last move"],
  mirrormove: ['Renvoie la dernière attaque de la cible', "Uses the target's last move"],
  sleeptalk: ['Utilisable endormi : lance une de ses attaques au hasard', 'While asleep, uses one of its moves at random'],
  psychup: ['Copie les changements de statistiques de la cible', "Copies the target's stat changes"],
  trick: ['Échange les objets tenus', 'Swaps held items'],
  switcheroo: ['Échange les objets tenus', 'Swaps held items'],
  defog: ["Baisse l'Esquive de la cible et enlève les pièges", "Lowers the target's evasion and removes hazards"],
  spite: ['Retire des PP à la dernière attaque de la cible', "Cuts PP from the target's last move"],
  splash: ["Ne fait rien", 'Does nothing'],
  knockoff: ["Fait tomber l'objet tenu par la cible", "Knocks off the target's held item"],
  thief: ["Vole l'objet tenu par la cible", "Steals the target's held item"],
  covet: ["Vole l'objet tenu par la cible", "Steals the target's held item"]
}

const nice = (n: number[]): string => (n[0] * 100) % n[1] === 0 ? `${(n[0] * 100) / n[1]} %` : `${n[0]}/${n[1]}`

export function moveEffects(m: EffectMove, lang: Lang): string[] {
  const t = (p: Two): string => p[lang === 'en' ? 1 : 0]
  const out: string[] = []
  const add = (fr: string, en: string): void => {
    out.push(t([fr, en]))
  }
  const chanceOf = (c: number | undefined, p: Two): string => (c && c < 100 ? t([`${c} % de chances : ${p[0]}`, `${c}% chance: ${p[1]}`]) : t(p))
  const boosts = (b: Boosts, self: boolean, chance?: number): void => {
    const list = Object.entries(b).filter((e): e is [string, number] => !!e[1] && !!STATS[e[0]])
    if (list.length === 0) return
    const fr = list.map(([k, v]) => `${STATS[k][0]} ${self ? 'du lanceur' : 'de la cible'} ${v > 0 ? '+' : ''}${v}`).join(', ')
    const en = list.map(([k, v]) => `${self ? "user's" : "target's"} ${STATS[k][1]} ${v > 0 ? '+' : ''}${v}`).join(', ')
    out.push(chanceOf(chance, [fr, en.charAt(0).toUpperCase() + en.slice(1)]))
  }
  const part = (p: EffectPart, chance: number | undefined, self: boolean): void => {
    if (p.status) {
      const s = STATUS[p.status]
      if (s) out.push(chance && chance < 100 ? t([`${chance} % de chances ${s.inf[0]}`, `${chance}% chance ${s.inf[1]}`]) : t(s.now))
    }
    const v = p.volatileStatus
    if (v === 'flinch') out.push(chance && chance < 100 ? t([`Peut apeurer (${chance} %)`, `May cause flinching (${chance}%)`]) : t(VOLATILE.flinch))
    else if (v === 'confusion') out.push(chance && chance < 100 ? t([`${chance} % de chances de rendre la cible confuse`, `${chance}% chance to confuse the target`]) : t(VOLATILE.confusion))
    else if (v && VOLATILE[v]) out.push(chanceOf(chance, VOLATILE[v]))
    if (p.boosts) boosts(p.boosts, self, chance)
    if (p.sideCondition && SIDE[p.sideCondition]) out.push(t(SIDE[p.sideCondition]))
    if (p.self) part(p.self, chance, true)
  }

  const onSelf = m.target === 'self' || m.target === 'adjacentAllyOrSelf' || m.target === 'allySide' || m.target === 'allyTeam'
  if (m.priority) add(`Priorité ${m.priority > 0 ? '+' : ''}${m.priority} (frappe ${m.priority > 0 ? 'en premier' : 'en dernier'})`, `Priority ${m.priority > 0 ? '+' : ''}${m.priority} (moves ${m.priority > 0 ? 'first' : 'last'})`)
  if (m.ohko) add('Met K.O. en un coup', 'One-hit KO')
  if (m.damage === 'level') add('Dégâts égaux au niveau du lanceur', "Damage equals the user's level")
  else if (typeof m.damage === 'number') add(`Inflige toujours ${m.damage} PV`, `Always deals ${m.damage} HP`)
  else if (m.category !== 'Status' && m.basePower === 0 && !m.ohko) add('Dégâts variables', 'Variable damage')
  if (m.flags?.charge) add('Charge au premier tour, frappe au second', 'Charges first turn, hits on the second')
  if (Array.isArray(m.multihit)) add(`Frappe ${m.multihit[0]} à ${m.multihit[1]} fois`, `Hits ${m.multihit[0]}-${m.multihit[1]} times`)
  else if (m.multihit && m.multihit > 1) add(`Frappe ${m.multihit} fois`, `Hits ${m.multihit} times`)
  if (m.willCrit) add('Coup critique assuré', 'Always a critical hit')
  else if ((m.critRatio ?? 1) > 1) add('Taux de coups critiques élevé', 'High critical hit ratio')

  part({ status: m.status, volatileStatus: m.volatileStatus, sideCondition: m.sideCondition }, undefined, onSelf)
  if (m.boosts) boosts(m.boosts, onSelf)
  if (m.self) part(m.self, undefined, true)
  for (const s of m.secondaries ?? (m.secondary ? [m.secondary] : [])) part(s, s.chance, false)

  const w = m.weather?.toLowerCase()
  if (w && WEATHER[w]) out.push(t(WEATHER[w]))
  if (m.pseudoWeather && FIELD[m.pseudoWeather]) out.push(t(FIELD[m.pseudoWeather]))
  if (m.drain) add(`Soigne le lanceur de ${nice(m.drain)} des dégâts infligés`, `Heals the user by ${nice(m.drain)} of damage dealt`)
  if (m.recoil) add(`Contrecoup : ${nice(m.recoil)} des dégâts infligés`, `Recoil: ${nice(m.recoil)} of damage dealt`)
  if (m.struggleRecoil) add('Contrecoup : 1/4 des PV max', 'Recoil: 1/4 of max HP')
  if (m.mindBlownRecoil) add('Le lanceur perd la moitié de ses PV max', 'The user loses half its max HP')
  if (m.hasCrashDamage) add('Si elle rate, le lanceur se blesse', 'The user is hurt if it misses')
  if (m.heal) add(`Rend ${nice(m.heal)} des PV max`, `Restores ${nice(m.heal)} of max HP`)
  if (m.selfdestruct) add('Le lanceur tombe K.O.', 'The user faints')
  if (m.flags?.recharge && !m.self?.volatileStatus) add(...VOLATILE.mustrecharge)
  if (m.forceSwitch) add("Fait changer l'adversaire (met fin au combat sauvage)", 'Forces the foe out (ends wild battles)')
  if (m.selfSwitch) add('Le lanceur laisse sa place à un autre', 'The user switches out')
  if (m.breaksProtect) add('Traverse Abri', 'Breaks through Protect')
  if (m.thawsTarget) add('Dégèle la cible', 'Thaws the target')
  if (m.id && BY_ID[m.id]) out.push(t(BY_ID[m.id]))
  if (m.category !== 'Status' && m.accuracy === true) add('Ne rate jamais', 'Never misses')
  return [...new Set(out)].map(withWords)
}

/** Vrai si les données du simulateur annoncent un effet : sa description à l'écran ne doit pas être vide. */
export function hasEffect(m: EffectMove): boolean {
  return Boolean(
    m.category === 'Status' || m.secondary || m.secondaries?.length || m.status || m.volatileStatus || m.boosts || m.self || m.drain || m.recoil || m.heal || m.multihit || m.priority || (m.critRatio ?? 1) > 1
  )
}
