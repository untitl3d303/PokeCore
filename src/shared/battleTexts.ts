// Textes de combat de dresseur lus dans la ROM (cache de l'utilisateur) : {TRAINER} = « Classe Nom », {MON} = nom du monstre.
export interface BattleTexts {
  classNames: string[] // nom de chaque classe de dresseur (indexé par la classe de trainers.json)
  wants: string // « {TRAINER} veut se battre ! »
  sendsOut: string // « {TRAINER} envoie {MON} ! »
  // Textes de fin de combat et de rappel (absents des caches anciens : phrases par défaut)
  retires?: string // « {TRAINER} retire {MON} ! » (le dresseur rappelle son monstre)
  recall?: string[] // rappel du joueur selon les PV : [« Ça suffit, {MON} ! Reviens ! », « Reviens, {MON} ! », « OK, {MON} ! Reviens ! », « Bien, {MON} ! Reviens ! »]
  wins?: string // « {PLAYER} remporte {MONEY}₽ ! »
  lostNoMons?: string // « {PLAYER} n'a plus de monstre en forme ! »
  lostPay?: string // « {PLAYER} paye {MONEY}₽ comme récompense… » (défaite contre un dresseur)
  lostOut?: string // « {PLAYER} est hors-jeu ! »
  lostPanic?: string // « {PLAYER} panique et perd {MONEY}₽… » (défaite contre un monstre sauvage)
  // Talents (table des textes de combat de la ROM) : {ABILITY} = talent de {HOLDER}, {TARGET} = monstre touché
  abilityNames?: string[] // nom de chaque talent, indexé par son numéro (le même dans Showdown en 3e génération)
  abilityStatus?: Partial<Record<'slp' | 'psn' | 'brn' | 'frz' | 'par', string>> // « {ABILITY} de {HOLDER} paralyse {TARGET} ! » (Statik, Point Poison...)
  abilityHurt?: string // « {ABILITY} du {HOLDER} blesse {TARGET} ! » (Peau Dure)
  abilityLove?: string // « {ABILITY} du {HOLDER} rend {TARGET} amoureux ! » (Joli Sourire)
  dontLeaveBirch?: string // Émeraude : fuite refusée au 1er combat (« PROF. SEKO : Ne me laisse pas comme ça ! »)
  wally?: { usedItem: string; caught: string; throwNow: string } // Émeraude, capture guidée : « TIMMY utilise {ITEM} ! », « Et hop ! {MON} est attrapé ! », « Tu lances une balle... »
  weatherStarts?: { rain: string; sandstorm: string; sun: string } // météo du terrain au début du combat (« Il pleut. »...)
}

// Remplit un texte de talent de la ROM ; les retours à la ligne deviennent des espaces, les paragraphes restent séparés.
export function fillAbilityText(template: string, v: { ability: string; holder: string; target: string }): string {
  return template
    .replace(/\{ABILITY\}/g, v.ability)
    .replace(/\{HOLDER\}/g, v.holder)
    .replace(/\{TARGET\}/g, v.target)
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter((p) => p.length > 0)
    .join('\n')
}

// Remplit un texte de la ROM : {TRAINER}, {MON}, {PLAYER}, {MONEY} ; les paragraphes (\n\n) restent séparés.
export function fillText(template: string, v: { trainer?: string; mon?: string; player?: string; money?: number }): string {
  return template
    .replace(/\{TRAINER\}/g, v.trainer ?? '')
    .replace(/\{MON\}/g, v.mon ?? '')
    .replace(/\{PLAYER\}/g, v.player ?? '')
    .replace(/\{MONEY\}/g, String(v.money ?? 0))
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter((p) => p.length > 0)
    .join('\n')
}

export function fillTrainerText(template: string, trainer: string, mon = ''): string {
  return template.replace(/\{TRAINER\}/g, trainer).replace(/\{MON\}/g, mon).replace(/\s*\n\s*/g, ' ')
}
