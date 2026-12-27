// Carte dresseur et boîte à badges de Blanc 2 : BadgeScreen garde les données et le clavier.
import { unysCardScene } from '@shared/unysCardScene'
import { tr } from '@shared/lang/tr'
import UnysView from './unysView'
import type { UnysSkinKit } from './unysKit'

export default function UnysCard({ kit, rows, have, stars, girl, onClose }: { kit: UnysSkinKit; stars: number; girl: boolean; rows: [string, string][]; have: boolean[]; onClose: () => void }) {
  const scene = unysCardScene(kit, kit.art.more, { stars, girl, rows, have, badgeTitle: tr('Boîte à badges', 'Badge Case') + `  ${have.filter(Boolean).length}/8` }, '')
  return <UnysView scene={scene} labels={[tr('Fermer', 'Close')]} onPick={onClose} onClose={onClose} />
}
