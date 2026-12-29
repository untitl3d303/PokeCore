import { trRecord } from './trLazy'
import type { Stats } from './mon'

// Numéro d'espèce de l'oeuf dans la ROM : sert à demander son image à getBattleSprites.
export const EGG_DEX = 1000

export interface TeamMoveView {
  id: string // identifiant Showdown (flash, fly, ...)
  num?: number // numéro de l'attaque (nom traduit par la ROM de chacun, ex. fiche partagée dans le chat)
  name: string
  type: string // français
  category: string // Physique / Spéciale / Statut
  power: number // 0 = pas de puissance fixe
  accuracy: number // 0 = ne rate jamais
  pp: number
  maxPp: number
}

export interface TeamMonView {
  uid: string
  egg?: boolean // oeuf : image d'oeuf, pas de fiche
  eggCycles?: number // cycles de pas restants avant l'éclosion
  eggSteps?: number // pas restants (équipe et PC de la partie en cours)
  name: string
  species: string // nom de l'espèce (français si dispo)
  dex: number
  form?: number // Zarbi : lettre à dessiner (absente = A)
  level: number
  shiny: boolean
  gender: 'M' | 'F' | 'N'
  types: string[]
  nature: string
  natureUp?: string // statistique augmentée
  natureDown?: string
  ability: string
  heldItem?: string
  heldItemNum?: number // numéro ROM de l'objet tenu (pour l'icône)
  hp: number
  status?: string
  stats: Stats // statistiques calculées (hp = PV max)
  ivs: Stats // valeurs individuelles (cachées dans le jeu) : 0 à 31
  evs: Stats
  hiddenPower: { type: string; power: number }
  moves: TeamMoveView[]
  ball: string
  originTrainer: string
  metLocation?: string // zone de rencontre (capture sauvage)
  hmOnly?: boolean // exception CS du Nuzlocke : ne combat pas
  link?: string // Soul Link : « lié à ... »
  contestRibbons?: number[] // Émeraude : rubans de concours par catégorie (0 aucun, 1 à 4 = rang gagné)
  sinnohRibbons?: number[] // Platine et HeartGold : rubans de concours (même forme, à part)
  artistRibbon?: boolean // Émeraude : ruban de l'artiste
  dsRibbons?: number[] // Platine et HeartGold : rubans reçus par les scripts, par leur rang dans le jeu
  cond?: import('./pokeblock').Conditions // Platine : qualités montées par les Poffins
  unys?: { exp: number; toNext: number; part: number; id: string; ball: number; ability: number } // fiche de Blanc 2 : numéros du jeu
}

export const STAT_LABELS = trRecord(
  { hp: 'PV', atk: 'Attaque', def: 'Défense', spa: 'Atq. Spé.', spd: 'Déf. Spé.', spe: 'Vitesse' },
  { hp: 'HP', atk: 'Attack', def: 'Defense', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed' }
) as Record<keyof Stats, string>

// Noms de type : français ou anglais selon la langue (la clé reste l'identifiant Showdown).
export const TYPE_FR: Record<string, string> = trRecord(
  {
    normal: 'Normal', fire: 'Feu', water: 'Eau', electric: 'Électrik', grass: 'Plante', ice: 'Glace',
    fighting: 'Combat', poison: 'Poison', ground: 'Sol', flying: 'Vol', psychic: 'Psy', bug: 'Insecte',
    rock: 'Roche', ghost: 'Spectre', dragon: 'Dragon', dark: 'Ténèbres', steel: 'Acier', fairy: 'Fée'
  },
  {
    normal: 'Normal', fire: 'Fire', water: 'Water', electric: 'Electric', grass: 'Grass', ice: 'Ice',
    fighting: 'Fighting', poison: 'Poison', ground: 'Ground', flying: 'Flying', psychic: 'Psychic', bug: 'Bug',
    rock: 'Rock', ghost: 'Ghost', dragon: 'Dragon', dark: 'Dark', steel: 'Steel', fairy: 'Fairy'
  }
)

export const CATEGORY_FR: Record<string, string> = trRecord(
  { physical: 'Physique', special: 'Spéciale', status: 'Statut' },
  { physical: 'Physical', special: 'Special', status: 'Status' }
)

export const NATURE_FR: Record<string, string> = trRecord(
  {
    hardy: 'Hardi', lonely: 'Solo', brave: 'Brave', adamant: 'Rigide', naughty: 'Mauvais',
    bold: 'Assuré', docile: 'Docile', relaxed: 'Relax', impish: 'Malin', lax: 'Lâche',
    timid: 'Timide', hasty: 'Pressé', serious: 'Sérieux', jolly: 'Jovial', naive: 'Naïf',
    modest: 'Modeste', mild: 'Doux', quiet: 'Discret', bashful: 'Pudique', rash: 'Foufou',
    calm: 'Calme', gentle: 'Gentil', sassy: 'Malpoli', careful: 'Prudent', quirky: 'Bizarre'
  },
  {
    hardy: 'Hardy', lonely: 'Lonely', brave: 'Brave', adamant: 'Adamant', naughty: 'Naughty',
    bold: 'Bold', docile: 'Docile', relaxed: 'Relaxed', impish: 'Impish', lax: 'Lax',
    timid: 'Timid', hasty: 'Hasty', serious: 'Serious', jolly: 'Jolly', naive: 'Naive',
    modest: 'Modest', mild: 'Mild', quiet: 'Quiet', bashful: 'Bashful', rash: 'Rash',
    calm: 'Calm', gentle: 'Gentle', sassy: 'Sassy', careful: 'Careful', quirky: 'Quirky'
  }
)

const HP_TYPES = [
  'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel',
  'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark'
]

// Puissance Cachée (Gen 3) : le type vient du dernier bit de chaque IV, la puissance du deuxième bit.
export function hiddenPower(ivs: Stats): { type: string; power: number } {
  const order: (keyof Stats)[] = ['hp', 'atk', 'def', 'spe', 'spa', 'spd']
  let t = 0
  let p = 0
  order.forEach((id, i) => {
    t += (ivs[id] & 1) << i
    p += ((ivs[id] >> 1) & 1) << i
  })
  return { type: HP_TYPES[Math.floor((t * 15) / 63)], power: Math.floor((p * 40) / 63) + 30 }
}
