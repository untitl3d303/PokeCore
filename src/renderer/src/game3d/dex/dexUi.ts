// Aides de l'écran du {#Dex} 3D : couleurs des types et mouvements proposés.
import { TYPE_COLOR } from '@shared/battle'
import { SLOT } from '@shared/n3ds/motionSlots'
import { tr } from '@shared/lang/tr'

export const typeColor = (key: string): string => (key === 'Fairy' ? '#ec8fe6' : (TYPE_COLOR[key] ?? '#64748b'))

/** mouvements de combat proposés ; les calques (yeux, bouche, flamme) n'en sont pas */
export const motionChoices = (): { slot: number; name: string }[] => [
  { slot: SLOT.idle, name: tr('Attente', 'Idle') },
  { slot: SLOT.idleAlt, name: tr('Réaction', 'Reaction') },
  { slot: SLOT.megaAppear, name: tr('Apparition', 'Appear') },
  { slot: SLOT.physical, name: tr('Attaque 1', 'Attack 1') },
  { slot: SLOT.physicalAlt, name: tr('Attaque 2', 'Attack 2') },
  { slot: SLOT.special, name: tr('Spéciale 1', 'Special 1') },
  { slot: SLOT.specialAlt, name: tr('Spéciale 2', 'Special 2') },
  { slot: SLOT.hop, name: tr('Saut', 'Hop') },
  { slot: SLOT.damage, name: tr('Touché', 'Hit') },
  { slot: SLOT.faint, name: tr('K.O.', 'Faint') }
]
