// Noms des terrains proposés à l'écran (à nous, d'après les rendus : docs/n3ds-terrains.md).
const LABELS: Record<string, [fr: string, en: string]> = {
  kusa: ['Prairie', 'Meadow'], eg_0: ['Hautes herbes', 'Tall grass'], eg_k: ['Herbes sèches', 'Dry grass'], f_ye: ['Champ de fleurs jaunes', 'Yellow flower field'],
  siba: ['Grande pelouse', 'Lawn'], hama: ['Plage', 'Beach'], ham1: ['Plage à parasols', 'Parasol beach'], ham2: ['Plage de sable noir', 'Black sand beach'],
  sea: ['Récif en mer', 'Reef'], do_0: ['Grotte sombre', 'Dark cave'], do_f: ['Grotte ouverte', 'Open cave'], mz_d: ['Lac souterrain', 'Underground lake'],
  mori: ['Forêt profonde', 'Deep forest'], jyan: ['Jungle', 'Jungle'], city: ['Place en ville', 'City square'], road: ['Route', 'Road'],
  saba: ['Désert', 'Desert'], yuki: ['Montagne enneigée', 'Snowy mountain'], kaza: ['Volcan', 'Volcano'], yama: ['Canyon rouge', 'Red canyon'],
  kyok: ['Gorge rayée', 'Striped gorge'], taki: ['Cascades', 'Waterfalls'], asia: ['Ville d’Orient', 'Eastern town'], lili: ['Village aux grands arbres', 'Treetop village'],
  pani: ['Ville de l’Ouest', 'Western town'], haka: ['Cimetière', 'Graveyard'], heya: ['Salle claire', 'Bright room'], gym: ['Salle d’arène', 'Gym'],
  vs1: ['Stade vert', 'Green stadium'], vs2: ['Stade bleu', 'Blue stadium'], vs3: ['Stade violet', 'Purple stadium'], '4t_1': ['Ligue, salle jaune', 'League, yellow hall'],
  '4t_2': ['Ligue, salle orange', 'League, orange hall'], '4t_3': ['Ligue, salle violette', 'League, purple hall'], '4t_4': ['Ligue, salle turquoise', 'League, teal hall'],
  cham: ['Salle du Maître', 'Champion’s room'], et_o: ['Toit de la base', 'Base rooftop'], p_su: ['Autel du soleil', 'Sun altar'], p_mo: ['Autel de la lune', 'Moon altar'],
  b_tw: ['Sommet de la tour', 'Tower summit'], tmpl: ['Parvis du temple', 'Temple court'], para: ['Caverne de cristaux', 'Crystal cavern'],
  mz_k: ['Étang', 'Pond'], kusm: ['Prairie aux bambous', 'Bamboo meadow'], do_k: ['Grotte verdâtre', 'Green cave'], do_s: ['Grotte de glace', 'Ice cave'],
  ika: ['Salle saccagée', 'Wrecked hall'], kura: ['Salle obscure', 'Dark room'], haik: ['Entrepôt abandonné', 'Abandoned store'], ise: ['Ruines', 'Ruins'],
  hone: ['Laboratoire blanc', 'White lab'], et_i: ['Salle de la base', 'Base hall'], mari: ['Jardin à la pagode', 'Pagoda garden'], basi: ['Ponton', 'Jetty'],
  pf_bridge: ['Pont et parc', 'Bridge and park'], pf_kaitei: ['Fond marin', 'Seabed'], pf_sekiei: ['Plateau de la Ligue', 'League plateau'],
  pf_suzu: ['Ancienne tour', 'Old tower'], pf_yari: ['Colonnes', 'Pillars'], fw_eleki: ['Champ électrifié', 'Electric field'],
  fw_psycho: ['Champ psychique', 'Psychic field'], m_ub0: ['Brume d’un autre monde', 'Otherworld mist']
}

export const STAGE_ORDER = Object.keys(LABELS)

/** null : terrain non proposé */
export function stageLabel(place: string, lang: 'fr' | 'en'): string | null {
  const l = LABELS[place]
  return l ? l[lang === 'en' ? 1 : 0] : null
}
