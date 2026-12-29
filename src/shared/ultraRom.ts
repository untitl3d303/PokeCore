// ROM 3DS facultative (Ultra-Soleil ou Ultra-Lune) : ce que les écrans en voient, et le réglage « Combats » posé une fois.
import type { BattleChoice } from './battleStyle'
import { tr } from './lang/tr'

export interface UltraRomView {
  status: 'none' | 'ok' | 'missing' // missing = fichier retenu déplacé, supprimé ou changé
  title?: string
  code?: string
  path?: string
}

/** nom du jeu d'après les 4 dernières lettres du code produit (A2B : Ultra-Lune) */
export const ultraTitle = (code?: string): string => (code?.startsWith('A2B') ? tr('Ultra-Lune', 'Ultra Moon') : tr('Ultra-Soleil', 'Ultra Sun'))

/**
 * Quand la ROM devient présente, les combats passent une fois sur « ultra » ; le choix du joueur n'est ensuite plus
 * touché. `applied` rendu : la valeur à retenir (absent : effacée). `choice` rendu : seulement s'il faut le changer.
 */
export function ultraSync(o: { present: string | null; applied?: string; choice: BattleChoice }): { applied?: string; choice?: BattleChoice } {
  if (o.present) return o.applied === o.present ? { applied: o.applied } : { applied: o.present, choice: 'ultra' }
  return o.choice === 'ultra' ? { choice: 'auto' } : { applied: o.applied }
}
