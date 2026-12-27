import type { HealFxMeta } from './healAnim'

// Textes de l'infirmière du Centre de soins, lus dans la ROM (cache utilisateur : ils ne sont jamais commités).
export interface NurseTexts {
  greeting: string // « Bienvenue… Voulez-vous que je m'occupe de vos monstre ? » (pages séparées par une ligne vide)
  taking: string // « OK, je prends vos monstre un instant. »
  bye: string // réponse si on refuse
  done: string // « Merci d'avoir attendu… »
  fxPngBase64?: string // feuille d'images de la machine de soin (ajoutée à la lecture, jamais écrite dans nurse.json)
  fxMeta?: HealFxMeta // place et animation de l'écran (healfx.json)
  pcBoot?: string // « {PLAYER} allume le PC. » (écran du PC qui s'allume)
}

// Sprite de l'infirmière (cheveux roses), vérifié sur la ROM : planche d'images n°64.
export const NURSE_GRAPHICS = 64
// Émeraude : la même infirmière est le n°58 (le 64 y est le Prof. Seko) ; son soin passe par son script.
export const NURSE_GRAPHICS_EMERALD = 58
// Effet de terrain « machine du Centre » demandé par les scripts (dofieldeffect).
export const FLDEFF_POKECENTER_HEAL = 25
export const NURSE_BOW_FRAME = 9 // image penchée de sa planche (10e)
