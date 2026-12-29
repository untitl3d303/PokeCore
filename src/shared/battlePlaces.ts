// Lieu du combat dans le jeu -> terrain 3D d'Ultra-Soleil (nom `btl_G_<lieu>`). Calcul pur.
// TOUTES les correspondances sont À NOUS : aucune ROM ne relie ses lieux aux terrains d'un autre jeu.
// Ordre : duel, scène spéciale, salle (Ligue, arène), eau, carte précise, décor du jeu, sol.
// Les lieux sont désignés par leur numéro dans la ROM (le même dans toutes les langues).
import { TERRAIN, type BgVariant } from './battleBg'

export interface GbaFacts {
  game: 'frlg' | 'em'
  mapsec: number // section de la carte (lieu)
  mapType: number // 8 et 9 = intérieur
  terrain: number // décor de combat du jeu (TERRAIN)
  water?: boolean
  sandy?: boolean // tempête de sable, cendres
  scene?: number // octet « scène de combat » de la carte : 1 arène, 4 à 7 Conseil 4
  variant?: BgVariant | null // décor spécial : champion, légendaire...
}

export interface Gen4Facts {
  game: 'pt' | 'hg'
  place: number // nom de lieu de la zone
  bg: string // fond de combat (BATTLE_BG)
  ground: string // plateforme (BATTLE_GROUND)
  gym?: boolean
  indoor?: boolean
}

export interface Gen5Facts {
  game: 'b2'
  zone: number
  place: number
  bg: number // type de lieu de combat de la zone (0 à 17)
  terrain: number // sol sous le joueur (0 à 19 ; 6 = eau)
  indoor?: boolean
  winter?: boolean
}

export type PlaceFacts = GbaFacts | Gen4Facts | Gen5Facts

export type PlaceReason = 'duel' | 'special' | 'room' | 'water' | 'map' | 'scenery' | 'ground' | 'default'

export interface PlaceChoice {
  stage: string
  by: PlaceReason
}

export const DUEL_STAGE = 'vs1' // duels entre joueurs et Arène : le stade

type Table = Record<number, string>
const of = (list: Record<string, number[]>): Table =>
  Object.fromEntries(Object.entries(list).flatMap(([stage, ids]) => ids.map((id) => [id, stage])))
const pick = (by: PlaceReason, stage: string): PlaceChoice => ({ stage, by })
const LEAGUE = ['4t_1', '4t_2', '4t_3', '4t_4']

// ----- Rouge Feu -----

// lieux à décor propre, dedans comme dehors
const FR: Table = of({
  mori: [126, 176], do_0: [127, 131, 138, 174, 183], kura: [129, 130], do_f: [132], haik: [133, 178], et_i: [134], ika: [135],
  kusm: [136], haka: [140], para: [141], fw_eleki: [142], do_s: [139, 177], kaza: [175], do_k: [181], eg_0: [182],
  ise: [180, 186, 188, 189, 190, 191, 192, 193, 194], vs2: [179], tmpl: [162, 187]
})
// lieux reconnus dehors seulement (leurs maisons restent des salles)
const FR_OUT: Table = of({
  city: [88, 89, 90, 91, 92, 93, 94, 95, 96, 98, 143, 144, 145, 146, 147, 148, 149, 167], pf_sekiei: [97], yama: [150],
  hama: [151, 155, 156, 157, 158, 165], siba: [152, 159, 164], pf_bridge: [153], basi: [154], sea: [160, 163],
  f_ye: [161], kyok: [166, 168, 169, 170]
})
const FR_GYM: Table = of({ saba: [89], do_f: [90], mz_d: [91], fw_eleki: [93], mari: [94], haik: [95], kaza: [96], fw_psycho: [98] })
const FR_SEA = new Set([96, 119, 120, 121, 143, 144, 145, 146, 147, 148, 149, 150, 151, 153, 154, 155, 156, 157, 158, 159, 160, 163, 165])

// ----- Émeraude -----

const EM: Table = of({
  do_0: [55, 60, 80, 202, 205, 210, 211], mori: [59], ika: [61], fw_eleki: [62], do_k: [63], haka: [65], do_s: [67, 81],
  mz_d: [68, 203], do_f: [70, 209], para: [72], kaza: [74, 198], ise: [78, 82, 83, 199], haik: [197], vs2: [212]
})
const EM_OUT: Table = of({
  city: [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 12, 13, 14, 58], siba: [5, 73, 201], lili: [11], pf_sekiei: [15], kaza: [56],
  kusm: [57], yama: [27, 76], eg_k: [28], b_tw: [85], tmpl: [200]
})
const EM_IN: Table = of({ vs2: [58], ise: [85], tmpl: [200] })
const EM_GYM: Table = of({ kyok: [2], kaza: [3], gym: [7], fw_eleki: [9], do_f: [10], b_tw: [11], fw_psycho: [13], mz_d: [14] })
const EM_SEA = new Set([
  2, 6, 8, 10, 12, 13, 14, 15, 20, 21, 22, 23, 24, 37, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 73, 200, 201
])

const GBA_GROUND: Table = {
  [TERRAIN.grass]: 'kusa', [TERRAIN.longGrass]: 'eg_0', [TERRAIN.sand]: 'hama', [TERRAIN.underwater]: 'pf_kaitei',
  [TERRAIN.water]: 'sea', [TERRAIN.pond]: 'mz_k', [TERRAIN.mountain]: 'yama', [TERRAIN.cave]: 'do_0',
  [TERRAIN.building]: 'heya', [TERRAIN.plain]: 'siba'
}
const SPECIAL: Partial<Record<BgVariant, string>> = { kyogre: 'mz_d', groudon: 'kaza', rayquaza: 'b_tw', frontier: 'vs2', champion: 'cham' }
const SCENE_ELITE = 4
const INDOOR_TYPES = [8, 9]
const UNDERGROUND = 4
const UNDERWATER = 5
const SECRET_BASE = 9

function gbaPlace(f: GbaFacts): PlaceChoice {
  const em = f.game === 'em'
  const special = f.variant ? SPECIAL[f.variant] : undefined
  if (f.mapType === SECRET_BASE) return pick('room', 'heya')
  if (special) return pick('special', special)
  const elite = (f.scene ?? 0) - SCENE_ELITE
  if (elite >= 0 && elite < LEAGUE.length) return pick('room', LEAGUE[elite])
  if (f.scene === 1 || f.variant === 'leader' || f.variant === 'gym') return pick('room', (em ? EM_GYM : FR_GYM)[f.mapsec] ?? 'gym')
  const inside = INDOOR_TYPES.includes(f.mapType)
  if (f.mapType === UNDERWATER) return pick('water', 'pf_kaitei')
  if (f.water) {
    if (f.mapType === UNDERGROUND) return pick('water', 'mz_d')
    if (!inside) return pick('water', (em ? EM_SEA : FR_SEA).has(f.mapsec) ? 'sea' : 'mz_k')
  }
  const map = (inside ? (em ? EM_IN[f.mapsec] : undefined) : (em ? EM_OUT : FR_OUT)[f.mapsec]) ?? (em ? EM : FR)[f.mapsec]
  if (map) return pick('map', map)
  if (f.terrain === TERRAIN.sand || (f.sandy && !inside)) return pick('ground', f.sandy ? 'saba' : 'hama')
  const ground = GBA_GROUND[f.terrain]
  return ground ? pick('ground', ground) : pick('default', 'siba')
}

// ----- Platine et HeartGold -----

// salles de la Ligue, d'après le fond de combat
const G4_LEAGUE: Record<string, string> = { aaron: '4t_1', terry: '4t_2', adrien: '4t_3', lucio: '4t_4', maitre: 'cham', distorsion: 'm_ub0' }
// installations de combat
const G4_HALLS = ['tour', 'usine', 'roulette', 'chateau', 'salle']

const G4_MAP: Table = of({
  // Sinnoh
  mori: [48, 58], kusm: [68], mz_k: [52, 76, 77], yuki: [78], pf_yari: [51], do_0: [46, 54, 57, 59, 61, 124, 125],
  do_k: [53, 66, 67], mz_d: [87, 88, 89], ise: [86, 123], ika: [70, 99], haik: [71, 122], fw_eleki: [47],
  siba: [55, 56, 100], f_ye: [63], vs2: [80, 111, 112, 113, 114, 115, 116, 225], tmpl: [64],
  // Johto et Kanto (HeartGold)
  para: [199], pf_suzu: [205], kura: [204, 206], kusa: [207], eg_0: [202],
  basi: [188], taki: [223], mari: [230]
})
const G4_HG: Table = of({
  mori: [214, 224], do_s: [203, 217], mz_d: [211, 218, 222], do_0: [197, 198, 216, 220, 228, 232, 234], do_f: [221],
  ise: [209, 231], do_k: [210], haik: [213]
})
const G4_OUT: Table = of({
  city: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 81, 83, 126, 127, 128, 129, 131, 132, 134, 135, 136, 138, 139, 140, 141, 142, 143, 144, 145, 148, 229],
  asia: [133], ham1: [130, 146], pf_sekiei: [15, 147], yuki: [14]
})
const G4_GYM: Table = of({
  // Sinnoh
  haka: [10], hone: [7], do_f: [8], mari: [9], mz_d: [11, 141], kyok: [12, 130], fw_eleki: [13, 143], do_s: [14, 134],
  // Johto et Kanto
  b_tw: [128], mori: [129], gym: [131], et_i: [132], asia: [133], tmpl: [136], saba: [139], yama: [140],
  siba: [144], haik: [145], kaza: [146], fw_psycho: [148]
})
const G4_GROUND: Record<string, string> = {
  chemin: 'road', sable: 'hama', herbe: 'kusa', flaque: 'mz_k', montagne: 'yama', grotte: 'do_0', neige: 'yuki',
  eau: 'sea', glace: 'do_s', batiment: 'heya', marais: 'mz_k', pont: 'pf_bridge', giratina: 'm_ub0'
}
// eau douce : partout ailleurs qu'à ces lieux de mer
const G4_SEA = new Set([13, 28, 35, 38, 41, 45, 85, 130, 132, 146, 167, 168, 169, 188, 189, 203, 218])

function gen4Place(f: Gen4Facts): PlaceChoice {
  const league = G4_LEAGUE[f.bg]
  if (league) return pick('room', league)
  if (f.gym) return pick('room', G4_GYM[f.place] ?? 'gym')
  if (G4_HALLS.includes(f.bg)) return pick('scenery', 'vs2')
  const cave = f.bg.startsWith('grotte')
  if (f.ground === 'eau' || f.bg === 'eau') return pick('water', cave || f.indoor ? 'mz_d' : G4_SEA.has(f.place) ? 'sea' : 'mz_k')
  const map = (f.indoor ? undefined : G4_OUT[f.place]) ?? (f.game === 'hg' ? G4_HG[f.place] : undefined) ?? G4_MAP[f.place]
  if (map) return pick('map', map)
  if (f.ground === 'neige' || f.ground === 'glace') return pick('ground', G4_GROUND[f.ground])
  // décor du jeu : les sols précis (herbe, sable...) passent devant le fond
  if (['herbe', 'sable', 'flaque', 'marais', 'pont'].includes(f.ground)) return pick('ground', G4_GROUND[f.ground])
  if (cave) return pick('scenery', f.bg === 'grotte3' ? 'do_k' : 'do_0')
  if (f.indoor) return pick('scenery', 'heya')
  const scenery: Record<string, string> = { plaine: 'siba', ville: 'city', foret: 'mori', montagne: 'yama', neige: 'yuki', interieur1: 'heya', interieur2: 'heya', interieur3: 'heya' }
  if (scenery[f.bg]) return pick('scenery', scenery[f.bg])
  return G4_GROUND[f.ground] ? pick('ground', G4_GROUND[f.ground]) : pick('default', 'siba')
}

// ----- Blanc 2 -----

const B2_MAP: Table = of({
  vs2: [36, 48], kura: [47, 129], ise: [35, 39, 116, 149], haka: [56, 133], ika: [135, 139, 140], et_i: [45, 63, 144],
  mori: [33, 55, 72, 75, 143, 153], mz_k: [57, 147], do_s: [60, 84, 151], kusm: [130], f_ye: [70], haik: [131],
  saba: [34], taki: [142], pf_bridge: [64, 65, 66, 67, 68, 89, 90, 91, 92], hama: [71, 141], b_tw: [46],
  gym: [49, 120], asia: [43], yama: [132], do_k: [136, 137], et_o: [121]
})
// arènes, par numéro de zone (436 : supposé)
const B2_GYM: Table = of({ gym: [436], haik: [455, 502], mori: [29], fw_eleki: [63], kyok: [97], b_tw: [108], tmpl: [121], mz_d: [473] })
// fond de combat propre à une salle
const B2_ROOMS: Table = { 11: '4t_1', 12: '4t_2', 13: '4t_3', 14: '4t_4', 16: 'cham', 15: 'et_i', 17: 'tmpl' }
const B2_BG: Table = {
  0: 'siba', 1: 'siba', 2: 'city', 3: 'city', 4: 'do_0', 5: 'do_f', 6: 'mori', 7: 'yama', 8: 'sea', 9: 'heya', 10: 'saba'
}
const B2_GRASS = [0, 1, 2, 3, 5]
const B2_WATER = 6
const B2_LEAGUE_PLACE = 44

function gen5Place(f: Gen5Facts): PlaceChoice {
  if (B2_GYM[f.zone]) return pick('room', B2_GYM[f.zone])
  if (B2_ROOMS[f.bg]) return pick('room', B2_ROOMS[f.bg])
  if (f.place === B2_LEAGUE_PLACE) return pick('room', f.indoor ? 'vs3' : 'pf_sekiei')
  const cave = f.bg === 4 || f.bg === 5
  if (f.terrain === B2_WATER) return pick('water', cave || f.indoor ? 'mz_d' : f.bg === 8 ? 'sea' : 'mz_k')
  const map = B2_MAP[f.place]
  if (map) return pick('map', map)
  const open = !f.indoor && f.bg !== 9 && !cave
  if (open && f.winter) return pick('scenery', 'yuki')
  if (open && f.bg <= 1 && B2_GRASS.includes(f.terrain)) return pick('ground', f.terrain === 0 ? 'kusa' : f.terrain === 5 ? 'eg_0' : 'siba')
  const bg = B2_BG[f.bg]
  return bg ? pick('scenery', bg) : pick('default', 'siba')
}

export function battlePlace(f: PlaceFacts): PlaceChoice {
  if (f.game === 'b2') return gen5Place(f)
  if (f.game === 'frlg' || f.game === 'em') return gbaPlace(f)
  return gen4Place(f as Gen4Facts)
}
