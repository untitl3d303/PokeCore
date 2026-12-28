// Bicyclette (logique pure). Tout vient du code de la ROM Rouge Feu FR, lu avec scripts/thumbdis.mjs :
// - objet 360 « Bicyclette » (poche Objets rares, utilisation hors combat 0x80A13D9) ;
// - vélo permis : octet 0x18 de l'en-tête de carte (0x8055D7C lit gMapHeader + 24), refusé en Surf
//   (0x80BD6EC : drapeaux du joueur & 0x18) ; impossible de descendre sur la Piste Cyclable (drapeau 0x830) ;
// - vitesse : le vélo avance toujours avec l'action 49-52 (table 0x83A0904, appelée par 0x80BD474 via 0x805C20C),
//   vitesse 2 de InitMovementNormal (0x80647BC) ; table des durées de pas 0x83A15A0 = 16, 8, 6, 4, 2 images.
//   Marche = vitesse 0 (16 images), course 8 images, vélo 6 images par case (2+3+3+2+3+3 px). Pas d'accélération en RFVF. Durées et images : gait.ts.
// - musique : 0x80BD774 (monter / descendre) lance la chanson 282 si 0x8056204 le permet (pas dans les lieux 97, 123, 132).
import { trObj } from './trLazy'

export const BICYCLE_ITEM = 360
export const BIKE_KEY = `item:${BICYCLE_ITEM}`
export const MUS_CYCLING = 282
export const FLAG_ON_CYCLING_ROAD = 0x830

// Émeraude : deux vélos (Rydel, Lavandia). Objets 259 / 272 donnés par giveitem dans le magasin de vélos (vérifié FR/USA,
// romEmerald.test) ; GetPlayerAvatarBike (EM230) rend 1 = Cross, 2 = Course. Vélo Course : sMachBikeSpeeds = marche,
// rapide, plus rapide (16, 8, 4 images par case, un cran de plus à chaque case sans s'arrêter) ; Cross : 6 images (RideWaterCurrent).
export type BikeKind = 'plain' | 'mach' | 'acro' | 'ds'
// Platine et HeartGold (kind 'ds') : images à 60 par seconde, par case. Platine a deux braquets, changés avec B (petit au
// départ) : le petit roule toujours pareil et s'arrête net ; le grand part lentement, gagne un cran par case (les virages
// ne le ralentissent pas) et roule encore une ou deux cases une fois la flèche lâchée. HeartGold : le grand seulement.
export const DS_LOW_GEAR_FRAMES = 6
export const DS_HIGH_GEAR_FRAMES = [12, 8, 6, 4]
export const DS_RAMP = { leap: 24, hop: 32 } as const // tremplin : bond de trois cases au grand braquet, petit saut au petit
export const DS_SLOPE = { ride: 4, slip: 32 } as const // pente boueuse : dévalée ou montée lancé, sinon on recule doucement
export const MACH_BIKE_ITEM = 259
export const ACRO_BIKE_ITEM = 272
export const BIKE_ITEMS: Record<number, BikeKind> = { [BICYCLE_ITEM]: 'plain', [MACH_BIKE_ITEM]: 'mach', [ACRO_BIKE_ITEM]: 'acro' }
export const MACH_TILE_FRAMES = [16, 8, 4]
export const ACRO_BIKE_SHEET = 63 // Émeraude : planche du héros sur le vélo Cross (objet d'événement 63 ; Course = 1 comme la Bicyclette)
export const ACRO_BIKE_SHEET_GIRL = 91 // idem pour l'héroïne (objet d'événement 91)
export const ACRO_SHEET_FRAMES = 27 // images de cette planche (debout, marche, roue levée, pédalé ; gbaSprites la reconnaît à sa table d'animations)

export function bikeOfKey(key: string | undefined): BikeKind | null {
  const m = key?.match(/^item:(\d+)$/)
  return m ? (BIKE_ITEMS[Number(m[1])] ?? null) : null
}

// Valeur de GetPlayerAvatarBike : 0 à pied, 1 Cross, 2 Course (Bicyclette de Kanto : comptée comme Course).
export function avatarBikeValue(kind: BikeKind | null): number {
  return kind === null ? 0 : kind === 'acro' ? 1 : 2
}

// SwapRegisteredBike (EM133) : l'objet enregistré passe d'un vélo à l'autre (échange chez Rydel).
export function swappedBikeKey(key: string | undefined): string | undefined {
  if (key === `item:${MACH_BIKE_ITEM}`) return `item:${ACRO_BIKE_ITEM}`
  if (key === `item:${ACRO_BIKE_ITEM}`) return `item:${MACH_BIKE_ITEM}`
  return key
}

// Lieux où la musique vélo ne se lance pas : liste du jeu (Rouge Feu : 97, 123, 132 ; Émeraude : aucun, GetOnOffBike).
export function cyclingMusicAllowed(mapsec: number | undefined, quiet: number[] = [97, 123, 132]): boolean {
  return mapsec === undefined || !quiet.includes(mapsec)
}

export interface BikeContext {
  riding: boolean
  bikeOk: boolean // en-tête de carte
  surfing: boolean
  cyclingRoad: boolean // drapeau 0x830 posé
}

// Pourquoi on ne peut pas monter / descendre (null = c'est possible). Ordre des tests de 0x80A13D8.
export function bikeRefusal(c: BikeContext): 'dismount' | 'notHere' | null {
  if (c.riding && c.cyclingRoad) return 'dismount'
  if (c.riding) return null // descendre : toujours possible ailleurs
  if (!c.bikeOk || c.surfing) return 'notHere'
  return null
}

export const BIKE_TEXT = trObj({}, {
  notHere: ["Ce n'est pas le moment d'utiliser ça !", "This isn't the time to use that!"],
  dismount: ['Impossible de descendre de vélo ici.', "You can't get off your bike here."]
}) as { readonly notHere: string; readonly dismount: string }

// En arrivant sur une carte où le vélo est interdit (intérieur...), la ROM remet le joueur à pied.
export function keepRidingOnMap(riding: boolean, bikeOk: boolean | undefined): boolean {
  return riding && bikeOk !== false
}
