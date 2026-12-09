// Textes de l'infirmière du Centre de soins, lus dans la ROM (cache utilisateur : ils ne sont jamais commités).
export interface NurseTexts {
  greeting: string // « Bienvenue… Voulez-vous que je m'occupe de vos monstre ? » (pages séparées par une ligne vide)
  taking: string // « OK, je prends vos monstre un instant. »
  bye: string // réponse si on refuse
  done: string // « Merci d'avoir attendu… »
  fxPngBase64?: string // feuille d'images de la machine de soin (ajoutée à la lecture, jamais écrite dans nurse.json)
  pcBoot?: string // « {PLAYER} allume le PC. » (écran du PC qui s'allume)
}

// Sprite de l'infirmière (cheveux roses), vérifié sur la ROM : planche d'images n°64.
export const NURSE_GRAPHICS = 64
