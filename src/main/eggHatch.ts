import type { Region } from '@shared/game'
import type { SaveData, StoredMon } from '@shared/mon'
import { logEvent } from '@shared/trust'
import { gameDex } from './gameData'

// Cycles d'éclosion (3e génération) : le compteur de l'oeuf (`egg`, repris de l'amitié du jeu) baisse d'un cycle tous les 256 pas ;
// à 0, l'oeuf éclot au cycle suivant (cycle de 255 pas à Sinnoh). Émeraude et Platine : un équipier à Corps Ardent ou Armure Magma (même K.O.) double la vitesse.
const FAST_HATCH = ['flamebody', 'magmaarmor']

export function cyclesPerStep(party: StoredMon[], region?: Region): number {
  if ((region ?? 'kanto') === 'kanto') return 1 // Rouge Feu / Vert Feuille : aucun talent n'accélère (vérifié dans le code de la ROM)
  return party.some((p) => p.egg === undefined && FAST_HATCH.includes(gameDex.abilities.get(p.ability).id)) ? 2 : 1
}

// Un cycle de 256 pas : tous les oeufs avancent ; renvoie l'oeuf qui éclot (un seul par cycle), déjà devenu un monstre.
export function stepEggCycle(save: SaveData): StoredMon | null {
  const sub = cyclesPerStep(save.party, save.region)
  let ready: StoredMon | null = null
  for (const e of save.party) {
    if (e.egg === undefined) continue
    if (e.egg > 0) e.egg = Math.max(0, e.egg - sub)
    else { ready = e; break } // comme la console : ceux qui suivent ne baissent pas ce cycle-là
  }
  if (!ready) return null
  ready.egg = undefined
  ready.friendship = 120
  const num = gameDex.species.get(ready.species).num
  for (const list of [save.dex.seen, save.dex.caught]) if (!list.includes(num)) list.push(num)
  logEvent(ready, 'gift', 'éclos')
  return ready
}
