// Profil de jeu : ce qui change de structure entre le moteur Rouge Feu / Vert Feuille et celui d'Émeraude.
// Le profil se déduit du code de la ROM (en-tête 0xAC) ; les tables elles-mêmes sont toujours retrouvées dans la ROM.
import type { Region } from './game'
export type Engine = 'firered' | 'emerald'

export interface GameProfile {
  engine: Engine
  primaryTiles: number // tuiles 8x8 du tileset primaire (le secondaire commence après)
  primaryMetatiles: number // blocs 16x16 du tileset primaire
  primaryPalettes: number // palettes du tileset primaire (les suivantes viennent du secondaire)
  attrBytes: 2 | 4 // taille des attributs d'un bloc : FRLG u32 (comportement, couche, rencontre, terrain), Émeraude u16
  home: { group: number; index: number } // village de départ (Bourg Palette 3.0, Bourg-en-Vol 0.9) : 1re section des noms de lieux
  townGroup: number // groupe des villes et routes de la région
}

// Rouge Feu / Vert Feuille : NUM_TILES_IN_PRIMARY 640, NUM_METATILES_IN_PRIMARY 640, NUM_PALS_IN_PRIMARY 7, attributs u32.
// Émeraude : 512, 512, 6, attributs u16 (comportement bits 0-7, type de couche bits 12-15).
const PROFILES: Record<Engine, GameProfile> = {
  firered: { engine: 'firered', primaryTiles: 640, primaryMetatiles: 640, primaryPalettes: 7, attrBytes: 4, home: { group: 3, index: 0 }, townGroup: 3 },
  emerald: { engine: 'emerald', primaryTiles: 512, primaryMetatiles: 512, primaryPalettes: 6, attrBytes: 2, home: { group: 0, index: 9 }, townGroup: 0 }
}

// Code de jeu (4 lettres de l'en-tête) -> moteur. BPE* = Émeraude, le reste (BPR*, BPG*) = Rouge Feu / Vert Feuille.
export function engineOfCode(gameCode: string): Engine {
  return gameCode.startsWith('BPE') ? 'emerald' : 'firered'
}

export function profileOf(engine: Engine): GameProfile {
  return PROFILES[engine]
}

// Région d'une partie -> moteur de sa ROM (Kanto = Rouge Feu / Vert Feuille, Hoenn = Émeraude). Absent = Kanto.
export function engineOfRegion(region: Region | undefined): Engine {
  return region === 'hoenn' ? 'emerald' : 'firered'
}

// Drapeaux et variables « système » que le jeu lit lui-même (menu, badges, allure...) : numéros propres à chaque moteur.
// Émeraude : drapeaux système après les 864 drapeaux de dresseurs (0x500-0x85F), donc 0x820-0x85F y sont des dresseurs.
// Vérifiés dans les scripts des ROM FR/USA (src/main/romEmerald.test.ts, src/main/sysFlags.test.ts) : setflag du Dex au labo,
// des Chaussures de course chez maman, des 8 badges après les champions.
export interface SysIds {
  monGet: number // premier monstre reçu
  dexGet: number // Dex reçu (onglet du menu)
  badgeBase: number // badge n = badgeBase + n (n = 0 à 7)
  runShoes: number // Chaussures de course
  gameClear: number[] // posés par le special GameClear (fin du jeu)
  nationalDex: number
  starterMon: number // variable : starter choisi (0, 1, 2)
  // Émeraude : sols fendus (Grotte Granite, Pilier Céleste) : rappel de pas STEP_CB_CRACKED_FLOOR et variable qu'il met à 0
  // sur un trou ou un sol fendu pris à pied (VAR_ICE_STEP_COUNT) ; la table « à chaque image » de la carte lance alors la chute
  crackedFloor?: { callback: number; var: number }
  // vélo : chanson jouée en montant (RF 282, EM 403 = savebgm du script d'arrivée de la Route 110), lieux sans cette musique,
  // drapeau « Piste Cyclable » (pas de descente ; setflag des entrées : RF 0x830, EM 0x88B, vérifiés dans la ROM)
  bike: { song: number; quiet: number[]; roadFlag: number }
  ctrlObjDelete?: number // FLAG_SYS_CTRL_OBJ_DELETE (Émeraude) : posé autour d'un combat contre un monstre fixe, comme 0x807 à Rouge Feu
  camera?: number // numéro local de l'objet « caméra » des scripts (Émeraude 127 : panoramiques sans personnage, ignorés ici)
  safariFlag: number // drapeau « mode Safari » (RF 0x800, EM 0x860 + 0x2C)
}
const SYS: Record<Engine, SysIds> = {
  firered: { camera: 127, monGet: 0x828, dexGet: 0x829, badgeBase: 0x820, runShoes: 0x82f, gameClear: [0x82c, 0x83b], nationalDex: 0x840, starterMon: 0x4031, bike: { song: 282, quiet: [97, 123, 132], roadFlag: 0x830 }, safariFlag: 0x800 },
  emerald: { monGet: 0x860, dexGet: 0x861, badgeBase: 0x867, runShoes: 0x8c0, gameClear: [0x864], nationalDex: 0x896, starterMon: 0x4023, crackedFloor: { callback: 7, var: 0x4022 }, camera: 127, ctrlObjDelete: 0x8c1, bike: { song: 403, quiet: [], roadFlag: 0x88b }, safariFlag: 0x88c }
}
export function sysIds(region: Region | Engine | undefined): SysIds {
  return SYS[region === 'firered' || region === 'emerald' ? region : engineOfRegion(region)]
}

// Comportements des cases : le reste du jeu (scène, rencontres, sorties, murs...) parle en numéros Rouge Feu.
// Les comportements d'Émeraude qui ont le même rôle sont ramenés à ce numéro ; ceux propres à Hoenn (cendre, sable
// profond, sols fragiles, bases secrètes...) gardent leur numéro Émeraude + 0x100 (EM_ONLY), pour ne jamais
// tomber sur un numéro Rouge Feu qui voudrait dire autre chose (ex. 0x6C : porte sous l'eau en Émeraude,
// escalier de sortie en Rouge Feu).
export const EM_ONLY = 0x100

// Émeraude -> Rouge Feu, rôle identique (noms des deux jeux comparés, numéros vérifiés sur les cartes des ROM).
const EM_TO_FR: Record<number, number> = {
  0x00: 0x00, // sol
  0x02: 0x02, // hautes herbes
  0x08: 0x08, // sol de grotte
  0x0a: 0x0a, // course interdite
  0x0b: 0x0b, // rencontres en intérieur
  0x0c: 0x0c, // sommet
  0x0f: 0x66, // trou du Mont Mémoria : on tombe à l'étage du dessous (comme les trous de Rouge Feu)
  0x10: 0x10, // eau d'étang
  0x11: 0x12, // eau profonde d'intérieur (« comme l'eau profonde » d'après le jeu)
  0x12: 0x12, // eau profonde
  0x13: 0x13, // cascade
  0x15: 0x15, // mer
  0x16: 0x16, // flaque
  0x17: 0x17, // eau peu profonde
  0x1b: 0x64, // escalier au pied de l'Épave (Route 108) : sortie en appuyant vers le nord (MetatileBehavior_IsNorthArrowWarp)
  0x1c: 0x65, // entrée de la Grotte Écume : sortie en appuyant vers le sud (MetatileBehavior_IsSouthArrowWarp)
  0x20: 0x23, // glace
  0x21: 0x21, // sable
  0x22: 0x22, // algues
  0x26: 0x26, // glace fine
  0x27: 0x27, // glace fendue
  0x28: 0x28, // source chaude
  0x30: 0x30, 0x31: 0x31, 0x32: 0x32, 0x33: 0x33, 0x34: 0x34, 0x35: 0x35, 0x36: 0x36, 0x37: 0x37, // bords à sens unique
  0x38: 0x38, 0x39: 0x39, 0x3a: 0x3a, 0x3b: 0x3b, // corniches
  0x40: 0x40, 0x41: 0x41, 0x42: 0x42, 0x43: 0x43, // tapis roulants
  0x44: 0x44, 0x45: 0x45, 0x46: 0x46, 0x47: 0x47, // glissades
  0x48: 0x48, // sol de la Maison Piège 8
  0x50: 0x50, 0x51: 0x51, 0x52: 0x52, 0x53: 0x53, // courants
  0x60: 0x60, // porte sans animation
  0x61: 0x61, // échelle
  0x62: 0x62, 0x63: 0x63, 0x64: 0x64, 0x65: 0x65, // tapis de sortie
  0x66: 0x66, // trou dans un sol fragile : chute
  0x67: 0x67, // dalle de téléportation (repaire Aqua)
  0x68: 0x68, // sortie de l'arène de Vermilava (1er étage)
  0x69: 0x69, // porte animée
  0x6a: 0x6a, 0x6b: 0x6b, // escalators
  0x6c: 0x60, // porte sous l'eau : porte sans animation
  0x6d: 0x65, // tapis de sortie vers le sud, dans l'eau
  0x6e: 0x60, // sortie en marchant vers le sud : porte sans animation
  0x80: 0x80, // comptoir
  0x83: 0x83, // ordinateur
  0x85: 0x85, // carte de la région
  0x86: 0x86, // télévision
  0x8f: 0x8f, // questionnaire
  0xe1: 0x81 // étagère de livres
}

// Sorties d'Émeraude hors de la plage 0x60-0x6F (on y entre en marchant dessus) : pyramide, dalles d'Algatia,
// sortie du sous-sol de l'arène de Vermilava.
export const EM_STEP_WARPS = [0x0d, 0x0e, 0x29].map((b) => EM_ONLY | b)
// Sol fendu (Grotte Granite B1F) : à pied il cède sous le joueur (trou 0x66 trois images après le pas), Vélo Course : il tient.
export const EM_CRACKED_FLOOR = EM_ONLY | 0xd2
// Pentes et barres du Vélo Cross (Émeraude seulement ; numéros de la ROM, identiques FR / USA, vérifiés sur les cartes) :
// pente boueuse (on glisse en bas sauf au Vélo Course lancé), pente cahoteuse (sautillé seulement), barres blanches
// isolées (une case : on y monte d'un saut de côté) ou longues (on les suit dans leur sens).
export const EM_MUDDY_SLOPE = EM_ONLY | 0xd0
export const EM_BUMPY_SLOPE = EM_ONLY | 0xd1
export const EM_RAIL_ISO_V = EM_ONLY | 0xd3
export const EM_RAIL_ISO_H = EM_ONLY | 0xd4
export const EM_RAIL_V = EM_ONLY | 0xd5
export const EM_RAIL_H = EM_ONLY | 0xd6

// Comportement de la ROM -> numéro commun (Rouge Feu).
export function commonBehavior(engine: Engine, raw: number): number {
  if (engine === 'firered') return raw & 0x1ff
  const b = raw & 0xff
  return EM_TO_FR[b] ?? EM_ONLY | b
}
