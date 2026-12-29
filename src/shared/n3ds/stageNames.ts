// Ce qu'on voit dans chaque lieu (noms à nous, d'après les rendus ; « ? » = supposé d'après le seul nom interne).
export const PLACE_LABELS: Record<string, string> = {
  kusa: 'prairie, cercle d’herbe', kaza: 'volcan, terre et lave', haka: 'cimetière', eg_0: 'hautes herbes', f_ye: 'champ de fleurs jaunes',
  lili: 'village aux grands arbres, estrade en bois', city: 'place en ville', road: 'route goudronnée', hama: 'plage', sea: 'récif en pleine mer',
  do_0: 'grotte sombre', heya: 'salle claire', kura: 'salle obscure', ika: 'grande salle saccagée', vs1: 'stade vert', vs2: 'stade bleu',
  vs3: 'stade violet (Ligue ?)', jyan: 'jungle, clairière de terre', siba: 'grande pelouse', mz_k: 'étang', mori: 'forêt profonde',
  sc_g: 'cour d’école', sc_r: 'salle de classe', yama: 'canyon de sable rouge', ham1: 'plage à parasols', mz_d: 'lac souterrain',
  yuki: 'montagne enneigée', asia: 'ville de style asiatique', saba: 'désert de dunes', br: 'arène Battle Royale', taki: 'cascades',
  kyok: 'gorge aux roches rayées', haik: 'magasin abandonné', f_re: 'pont au-dessus des fleurs rouges', f_pu: 'mare aux fleurs violettes',
  poo: 'village tagué (Team Skull ?)', pani: 'ville de l’Ouest', ham2: 'plage de sable noir, ruines', ise: 'ruines, salle de pierre',
  gym: 'salle d’arène', '4t_1': 'Ligue, salle jaune', '4t_2': 'Ligue, salle orange', '4t_3': 'Ligue, salle violette', '4t_4': 'Ligue, salle turquoise',
  cham: 'Ligue, salle du Maître', et_o: 'toit de la base Aether', et_i: 'intérieur de la base Aether', et_p: 'jardin sous verrière',
  p_su: 'autel du soleil', p_mo: 'autel de la lune', para: 'caverne de cristaux sombres', b_tw: 'sommet de l’Arbre de Combat', do_f: 'grotte ouverte',
  yam1: 'canyon avec route', roa2: 'chemin de terre', basi: 'ponton de bois', mari: 'jardin à la pagode', jya1: 'jungle, herbe sombre',
  hone: 'laboratoire blanc', do_s: 'grotte de glace ?', eg_k: 'hautes herbes sèches', boku: 'pré clos (ferme)',
  fw_eleki: 'champ électrifié', fw_grass: 'champ herbu', fw_mist: 'champ brumeux', fw_psycho: 'champ psychique',
  b_t1: 'Arbre de Combat, variante 1', b_t2: 'Arbre de Combat, variante 2', ara: 'côte de rochers gris', tmpl: 'parvis du temple',
  kusm: 'prairie aux bambous', p_s2: 'autel du soleil isolé', p_m2: 'autel de la lune isolé', do_k: 'grotte verdâtre',
  pf_sekiei: 'Plateau Indigo ?', pf_suzu: 'Tour Carillon ?', pf_kaitei: 'fond marin', pf_yari: 'Colonnes Lances ?', pf_bridge: 'pont et parc',
  pf_miare: 'place d’Illumis ?', pf_free1: 'fond de cœurs', pf_free2: 'ciel étoilé et aurores', pf_free3: 'gâteau géant',
  pf_free4: 'scène disco', pf_free5: 'arche de ballons', m_has: 'pont suspendu', m_ub0: 'brume d’Outre-Brèche', m_fes: 'arène de la Fête des Rencontres ?',
  m_ub2: 'sol étoilé sombre', m_4t5: 'Ligue, salle blanche', m_rkc: 'salle quadrillée verte', m_rkb: 'base Rainbow Rocket', m_7cp: 'intérieur de maison',
  m_r01: 'clairière fleurie', m_rkr: 'salle quadrillée rouge', m_hab: 'pont suspendu abîmé',
  f0i1: 'lointain : île 1', f0i2: 'lointain : île 2', f0i3: 'lointain : île 3', f0i4: 'lointain : île 4', f0uw: 'lointain : terres vues de haut',
  f0s0: 'lointain : mer, îlots', f0sc: 'lointain : ville et port', f0s1: 'lointain : mer et île 1', f0s2: 'lointain : mer et île 2',
  f0s3: 'lointain : mer et île 3', f0s4: 'lointain : mer et île 4'
}

/** choix par situation (à nous : la table du jeu qui lie un lieu à son terrain n'a pas été lue) */
export const BY_SITUATION: Record<string, string> = {
  grass: 'btl_G_kusa', tallGrass: 'btl_G_eg_0', cave: 'btl_G_do_0', beach: 'btl_G_hama', sea: 'btl_G_sea', forest: 'btl_G_mori',
  jungle: 'btl_G_jyan', city: 'btl_G_city', road: 'btl_G_road', desert: 'btl_G_saba', snow: 'btl_G_yuki', volcano: 'btl_G_kaza',
  mountain: 'btl_G_yama', building: 'btl_G_heya', gym: 'btl_G_gym', stadium: 'btl_G_vs1', league: 'btl_G_4t_1', champion: 'btl_G_cham'
}
