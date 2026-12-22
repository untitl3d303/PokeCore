// Effets des objets de soin du sac (logique pure). Numéros d'objets de la ROM FR vérifiés
// dans names.json (13 POTION ... 25 RAPPEL MAX) ; la clé du sac est « item:N ».
import { DS_ITEM_BASE } from './sinnohItems'

export interface ItemEffect {
  heal?: number // PV rendus (Infinity = tous)
  cure?: string[] | 'all' // statuts guéris
  revive?: 'half' | 'full' // relève un monstre K.O.
}

const ALL = Infinity
export const ITEM_EFFECTS: Record<number, ItemEffect> = {
  13: { heal: 20 },
  14: { cure: ['psn', 'tox'] },
  15: { cure: ['brn'] },
  16: { cure: ['frz'] },
  17: { cure: ['slp'] },
  18: { cure: ['par'] },
  19: { heal: ALL, cure: 'all' },
  20: { heal: ALL },
  21: { heal: 200 },
  22: { heal: 50 },
  23: { cure: 'all' },
  24: { revive: 'half' },
  25: { revive: 'full' },
  26: { heal: 50 }, // Eau Fraiche
  27: { heal: 60 }, // Soda Cool
  28: { heal: 80 }, // Limonade
  29: { heal: 100 }, // Lait Meumeu
  30: { heal: 50 }, // Poudrenergie
  31: { heal: 200 }, // Racinenergie
  32: { cure: 'all' }, // Poudre Soin
  33: { revive: 'full' }, // Herbe Rappel
  38: { cure: 'all' }, // Lava Cookie
  39: { cure: ['slp'] }, // Flute Bleue
  44: { heal: 20 }, // Jus De Baie
  [DS_ITEM_BASE + 54]: { cure: 'all' } // Vieux Gâteau (Platine)
}

// Repousse (nombre de pas) : 86 Repousse, 83 Superepousse, 84 Max Repousse.
export const REPEL_STEPS: Record<number, number> = { 86: 100, 83: 200, 84: 250 }

// Vitamines : stat augmentée de 10 EV (plafond 100 par vitamine, 510 au total).
export const VITAMINS: Record<number, 'hp' | 'atk' | 'def' | 'spe' | 'spa' | 'spd'> = { 63: 'hp', 64: 'atk', 65: 'def', 66: 'spe', 67: 'spa', 70: 'spd' }

// Objets de restauration de PP : 34 Huile (+10), 35 Huile Max (tous), 36 Elixir (+10 à toutes), 37 Max Elixir.
export const PP_ITEMS: Record<number, { amount: number; all: boolean }> = {
  34: { amount: 10, all: false },
  35: { amount: Infinity, all: false },
  36: { amount: 10, all: true },
  37: { amount: Infinity, all: true }
}
// PP maximum d'une attaque : PP de base + 1/5 par PP Plus (0 à 3).
export function maxPpOf(base: number, ups: number): number {
  return base + Math.floor(base / 5) * Math.min(3, Math.max(0, ups))
}
// Objets utilisables en combat (numéros de la ROM FR, vérifiés dans names.json : 73 Défense Spec, 74 Muscle +,
// 75-79 Attaque + / Défense + / Vitesse + / Précision + / Spécial +, 80 poupée).
export type BattleItemKind = { volatile: 'confusion' | 'attract' } | { boost: 'atk' | 'def' | 'spe' | 'accuracy' | 'spa' | 'spd' } | { crit: true } | { mist: true } | { doll: true }
export const BATTLE_ITEMS: Record<number, BattleItemKind> = {
  40: { volatile: 'confusion' }, // Flûte Jaune
  41: { volatile: 'attract' }, // Flûte Rouge
  73: { mist: true },
  74: { crit: true },
  75: { boost: 'atk' },
  76: { boost: 'def' },
  77: { boost: 'spe' },
  78: { boost: 'accuracy' },
  79: { boost: 'spa' },
  80: { doll: true },
  [DS_ITEM_BASE + 62]: { boost: 'spd' } // Déf. Spé. + (Platine)
}
export const SACRED_ASH = 45
export const PP_UP = 69
export const PP_MAX = 71

export const RARE_CANDY_ITEM = 68 // Super Bonbon (numéro 3e génération)

export function itemNumber(key: string): number | null {
  const m = /^item:(\d+)$/.exec(key)
  return m ? Number(m[1]) : null
}

export interface UseTarget {
  hp: number
  maxHp: number
  status?: string
}

// Applique l'objet ; renvoie null si cela n'aurait aucun effet (l'objet n'est alors pas consommé).
export function applyItem(effect: ItemEffect, t: UseTarget): UseTarget | null {
  const fainted = t.hp <= 0
  if (effect.revive) {
    if (!fainted) return null
    return { hp: effect.revive === 'full' ? t.maxHp : Math.max(1, Math.floor(t.maxHp / 2)), maxHp: t.maxHp, status: undefined }
  }
  if (fainted) return null
  let hp = t.hp
  let status = t.status
  if (effect.heal && hp < t.maxHp) hp = Math.min(t.maxHp, hp + effect.heal)
  if (effect.cure && status && (effect.cure === 'all' || effect.cure.includes(status))) status = undefined
  if (hp === t.hp && status === t.status) return null
  return { hp, maxHp: t.maxHp, status }
}
