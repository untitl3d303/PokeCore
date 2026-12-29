import type { AiData, AiMoveData } from '@shared/battleAiData'
import { gameDex, rulesGen, ULTRA_GEN } from './gameData'
import { typeId } from './aiShowdown'

// Les attaques des générations 4 et 5 (numéros 355 à 559) n'ont pas de case dans la table de la ROM : l'IA des dresseurs
// les ignorait. On leur fabrique une case : puissance, type, précision, PP et priorité viennent de Showdown ;
// l'effet (celui que lisent les scripts d'IA) est emprunté à une attaque de la ROM qui joue le même rôle.
export const LAST_ROM_MOVE = 354

const SPLASH = 150 // effet « rien » : l'IA ne le note ni haut ni bas
// attaques de statut -> attaque de la ROM dont l'effet se joue de la même façon (les autres prennent l'effet de Trempette)
const STATUS_ROLE: Record<string, number> = {
  roost: 105, healorder: 105, healpulse: 105, shellsmash: 14, nastyplot: 294, quiverdance: 347, coil: 339, workup: 339, honeclaws: 339,
  rockpolish: 97, autotomize: 97, shiftgear: 97, tailwind: 97, cottonguard: 334, defendorder: 322, stealthrock: 191, toxicspikes: 191,
  darkvoid: 95, aquaring: 275, quickguard: 182, wideguard: 182, ragepowder: 266, switcheroo: 271, miracleeye: 193, acupressure: 97
}
const VARIABLE_POWER = 60 // puissance repère des attaques dont Showdown écrit 0 (Gyroball, Tout ou Rien...)

const cache = new WeakMap<AiData, AiData>()

function entry(data: AiData, num: number, m: ReturnType<typeof gameDex.moves.get>): AiMoveData {
  const status = m.category === 'Status'
  const role = status ? (STATUS_ROLE[m.id] ?? SPLASH) : 0 // 0 = effet « simple coup » de la ROM
  return {
    effect: data.moves[role]?.effect ?? 0,
    power: status ? 0 : m.basePower || VARIABLE_POWER,
    type: typeId(m.type) ?? 0,
    accuracy: m.accuracy === true ? 0 : m.accuracy,
    pp: m.pp,
    secondary: m.secondary?.chance ?? 0,
    target: 0,
    priority: m.priority,
    flags: m.flags.contact ? 1 : 0
  }
}

// Table de la ROM complétée pour les attaques 355 à 559 (sans toucher à l'originale).
export function withModernMoves(data: AiData): AiData {
  const known = cache.get(data)
  if (known) return known
  const moves = data.moves.slice(0, LAST_ROM_MOVE + 1)
  const last = rulesGen() === ULTRA_GEN ? 728 : 559 // 7e génération : ses attaques aussi (capacités Z à part)
  for (const m of gameDex.moves.all()) if (m.num > LAST_ROM_MOVE && m.num <= last && !m.isZ) moves[m.num] = entry(data, m.num, m)
  const out = { ...data, moves }
  cache.set(data, out)
  return out
}
