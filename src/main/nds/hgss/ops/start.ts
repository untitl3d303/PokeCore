// Début de l'histoire : départ, Prof. Orme, rival, Pokématos, Dex, chaussures.
// Commandes propres à HeartGold (HGSS_OWN + numéro) ou jumelles dont le sens change -> instructions du moteur.
import { sinnohVar } from '../../../../shared/sinnohFlags'
import { STARTER_VAR } from '../../../../shared/sinnohRun/story'
import { phoneFlag } from '../../../../shared/johtoGear'
import { HERO_LOOKS } from '../../../../shared/sinnohLooks'
import type { Translate } from '../../gen4/ops/types'
import { HGSS_OWN } from '../hgssScripts'

const VERSION_HEARTGOLD = 7
// rang du monstre nommé : 0 le joueur, 1 le rival, 2 le troisième
const STARTER_NAMES: Record<number, number> = { 0xdb: 0, 0xdc: 1, 0xdd: 2, 0x341: 0, 0x342: 2 }

export const translateStart: Translate = (t) => {
  const { a, v, isVar, push } = t
  const starter = sinnohVar(0x4030)
  if (STARTER_NAMES[t.c.cmd] !== undefined) {
    const bank = t.items()?.banks.species
    return bank === undefined ? 'stop' : push(['jostartername', a[0], t.text(bank, 0), STARTER_VAR, STARTER_NAMES[t.c.cmd]])
  }
  switch (t.c.cmd) {
    case 0x246: return push(['setvar', v(0), t.version ?? VERSION_HEARTGOLD]) // version du jeu (SoulSilver : 8)
    case 0x1b4: return push(['setvar', v(0), 0]) // nombre de lettres en boîte : pas de courrier
    case 0x2ac: return undefined // active le cadeau mystère : absent ici
    case HGSS_OWN + 0xa7: return push(['jostarter', starter])
    case HGSS_OWN + 0x83: return push(['jostarterkeep', v(0), starter])
    case HGSS_OWN + 0x8f: return push(['jonamerival', v(0)])
    // apparence de l'ami (l'autre sexe) : les deux premiers `setvar` font charger les deux planches
    case HGSS_OWN + 0x90: return push(['setvar', v(0), HERO_LOOKS[0]], ['setvar', v(0), HERO_LOOKS[1]], ['jofriendsprite', v(0)])
    case HGSS_OWN + 0x91: return undefined // carte de l’appareil de poche : la variable et le drapeau de la ville suffisent
    case HGSS_OWN + 0x92: return push(['setflag', phoneFlag(a[0])]) // numéro ajouté au répertoire
    case HGSS_OWN + 0x26d: return undefined // Balls sur la machine : posées à l’arrivée dans la salle (renderer game/labBalls)
    case HGSS_OWN + 0x31b: return undefined // fenêtre de l'argent
    case HGSS_OWN + 0x254: return push(['setvar', v(0), 0]) // créature qui suit de grande taille (à rentrer aux portes) : non
    case HGSS_OWN + 0x339: return push(['setvar', v(1), 0]) // feuilles brillantes du monstre : aucune
    case HGSS_OWN + 0x32d: return push(['setvar', v(0), 0]) // cadeau de maman en attente : aucun
    case HGSS_OWN + 0x33b: return push(['setvar', v(1), 0]) // forme d'un monstre de l'équipe : ordinaire
    case HGSS_OWN + 0x34d: { // emplacement, place dans l'équipe : nom de l'espèce
      const bank = t.items()?.banks.species
      return bank === undefined ? 'stop' : push(['dspartyspecies', a[0], t.text(bank, 0), v(1), isVar(1) ? 1 : 0])
    }
  }
  return null
}
