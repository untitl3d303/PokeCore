// Ce qu'est chaque terrain (d'après les images du jeu) et à quelle matière appartient chaque morceau.
// Table « à nous » : les noms sont ceux des maillages et matières lus dans la ROM du joueur.
import type { Couche } from './detailSurfaces'

export type Famille = 'non' | 'net' | 'sol' | 'mur' | 'roche' | 'feuille' | 'touffe' | 'loin' | 'eau'
export interface Lieu {
  /** matière du sol et des murs */
  sol: Couche
  mur?: Couche
  /** jour : soleil et ombres ; bois : sous-bois, lumière douce ; int : salle ; grotte */
  lum?: 'jour' | 'bois' | 'int' | 'grotte'
  /** reflet du sol verni, 0 à 1 */
  reflet?: number
  /** hauteur des brins, et où : 'vert' là où le sol est vert, 'tout' partout */
  herbe?: [number, 'vert' | 'tout']
  /** le vert du sol est de l'herbe ou de la mousse (faux : c'est une couleur de peinture) */
  vert?: boolean
  /** les feuillages d'une autre couleur que le vert sont aussi des feuilles */
  toutes?: boolean
  cailloux?: boolean
  /** familles imposées à certains morceaux */
  x?: [RegExp, Famille][]
  /** matières imposées à certains morceaux */
  m?: [RegExp, Couche][]
  /** feuillages gardés à plat (fonds peints, percées de lumière) */
  nu?: RegExp
  /** terrain fait seulement de lumières : dessiné tel quel */
  brut?: boolean
  sansOmbre?: boolean
  sansBrume?: boolean
  /** hauteur du sol qui reflète */
  y?: number
  brume?: number[]
}
const interieur = (sol: Couche, reflet: number, mur: Couche = 'beton', plus: Partial<Lieu> = {}): Lieu => ({ sol, mur, lum: 'int', reflet, vert: false, ...plus })
const ligue = interieur('metal', 0.17, 'metal', { x: [[/kabe01/, 'mur'], [/light0[1345]|grad0/, 'sol'], [/meta|step|road/, 'mur']], m: [[/kabe01/, 'pierre']] })
const tour: Lieu = { sansOmbre: true, sol: 'bois', mur: 'bois', lum: 'jour', vert: false, x: [[/grd0[6]/, 'feuille'], [/f0uw_jime/, 'loin'], [/alp0[26]/, 'mur'], [/alp/, 'feuille'], [/grd0[79]/, 'mur']] }
const autel: Lieu = { sol: 'pierre', mur: 'pierre', lum: 'jour', vert: true, sansBrume: true, sansOmbre: true, x: [[/F_p_mo_obj01|strtm|mark/, 'mur'], [/stair|ground|symb|stone|wall|break/, 'sol'], [/water/, 'eau']] }
const plagiste = (sol: Couche = 'sable'): Lieu => ({ sol, mur: 'roche', lum: 'jour', x: [[/kb0/, 'roche'], [/para|biru/, 'mur']], m: [[/para/, 'tissu'], [/biru/, 'beton']] })
const caverne = (sol: Couche = 'pierre'): Lieu => ({ sol, mur: 'roche', lum: 'grotte', vert: false, x: [[/_kb\d|kb1|iwa|rock/, 'roche'], [/_mu1?$/, 'net']] })
const champ: Lieu = { brut: true, sol: 'metal', lum: 'int', vert: false, x: [[/./, 'net']] }

export const LIEUX: Record<string, Lieu> = {
  kaza: { sol: 'terre', mur: 'roche', lum: 'jour', vert: false, cailloux: true, x: [[/magm|sm01/, 'non']] },
  haka: { sol: 'terre', mur: 'pierre', lum: 'jour', herbe: [7, 'vert'], cailloux: true, x: [[/kb01/, 'roche'], [/haka01/, 'mur']] },
  eg_0: { sol: 'terre', lum: 'jour', herbe: [17, 'tout'], nu: /eg0/, x: [[/eg0?[567]/, 'feuille']] },
  f_ye: { sol: 'terre', mur: 'roche', lum: 'jour', herbe: [8, 'tout'], toutes: true, x: [[/_kb0/, 'roche']] },
  lili: { sol: 'bois', mur: 'bois', lum: 'bois', vert: false, x: [[/yama|gake/, 'roche'], [/adnc|yata|saku/, 'mur']], m: [[/ie01/, 'bois']] },
  city: { sansOmbre: true, sol: 'pierre', mur: 'beton', lum: 'jour', herbe: [6, 'vert'] },
  road: { sol: 'asphalte', lum: 'jour', herbe: [9, 'vert'] },
  hama: plagiste(), ham1: plagiste(), ham2: { ...plagiste(), m: [[/road/, 'asphalte']] },
  sea: { sol: 'roche', mur: 'roche', lum: 'jour', vert: false, x: [[/sima01|sibu/, 'non'], [/sima02/, 'loin'], [/ki01/, 'feuille']] },
  do_0: caverne(), do_f: caverne(), do_s: caverne(), mz_d: caverne('roche'),
  do_k: { sol: 'terre', mur: 'roche', lum: 'grotte', vert: true, x: [[/wall|rock/, 'roche']] },
  heya: interieur('beton', 0.14, 'beton', { x: [[/Comb|kabe/, 'net']] }), kura: interieur('pierre', 0.08, 'pierre', { x: [[/Comb|kabe/, 'net']] }), ika: interieur('tissu', 0, 'beton', { m: [[/carp01$|jime/, 'tissu'], [/carp|obj|door|hand/, 'bois']] }),
  vs1: interieur('metal', 0.26), vs2: interieur('metal', 0.26), vs3: interieur('metal', 0.3),
  jyan: { sol: 'terre', mur: 'roche', lum: 'bois', herbe: [7, 'vert'], cailloux: true }, jya1: { sol: 'terre', mur: 'roche', lum: 'bois', herbe: [15, 'tout'], nu: /eg07/, x: [[/eg07/, 'feuille']] },
  siba: { sol: 'terre', mur: 'bois', lum: 'jour', herbe: [5, 'tout'], x: [[/G_siba_kusa/, 'touffe'], [/_gf/, 'mur']] },
  boku: { sol: 'terre', mur: 'bois', lum: 'jour', herbe: [6, 'tout'], x: [[/siba_kusa/, 'touffe']] },
  mz_k: { sol: 'roche', lum: 'jour', vert: false, nu: /k[56]/, x: [[/k[56]/, 'feuille'], [/ob1/, 'net']] },
  mori: { sol: 'terre', nu: /mori01/, mur: 'roche', lum: 'bois', herbe: [7, 'vert'], cailloux: true },
  sc_g: { sol: 'terre', mur: 'beton', lum: 'jour', herbe: [6, 'vert'], x: [[/gake/, 'feuille'], [/supi/, 'mur'], [/ense/, 'net']] },
  sc_r: interieur('metal', 0.12, 'beton', { m: [[/tana/, 'bois']] }),
  yama: { sol: 'terre', mur: 'roche', lum: 'jour', vert: false, cailloux: true }, yam1: { sol: 'asphalte', mur: 'roche', lum: 'jour', vert: false, m: [[/N_yama_jime|saba_jime02/, 'terre']] },
  yuki: { sol: 'terre', mur: 'roche', lum: 'jour', vert: false },
  asia: { sol: 'pierre', mur: 'bois', lum: 'jour', herbe: [6, 'vert'] },
  saba: { sol: 'sable', mur: 'roche', lum: 'jour', vert: false, x: [[/jime03/, 'sol']] },
  br: interieur('metal', 0.16, 'metal', { x: [[/tuya/, 'non'], [/jime2/, 'sol'], [/mk01/, 'net']] }),
  taki: { sol: 'roche', mur: 'roche', lum: 'jour', vert: true, x: [[/kb0|jimi/, 'roche']] },
  kyok: { sansOmbre: true, sol: 'terre', mur: 'roche', lum: 'jour', cailloux: true, x: [[/kb0/, 'roche']] },
  haik: interieur('pierre', 0.1, 'beton', { m: [[/danb/, 'tissu']] }),
  f_re: { sol: 'bois', mur: 'bois', lum: 'jour', toutes: true, x: [[/kb01/, 'roche'], [/grd0[1235]/, 'sol']], m: [[/N_f_re_grd0[12]|grd01/, 'terre']] },
  f_pu: { sol: 'terre', mur: 'roche', lum: 'bois', herbe: [9, 'vert'], toutes: true, x: [[/N_f_pu_grd0[34]/, 'roche'], [/alp06/, 'roche'], [/G_f_pu_alp01/, 'mur']], m: [[/G_f_pu_alp01/, 'bois']] },
  poo: { sol: 'pierre', mur: 'beton', lum: 'jour', herbe: [5, 'vert'] },
  pani: { sol: 'terre', mur: 'bois', lum: 'jour', herbe: [7, 'vert'], cailloux: true, m: [[/jime0[23]/, 'sable']] },
  ise: interieur('pierre', 0, 'pierre'),
  gym: interieur('metal', 0.3), hone: interieur('metal', 0.26), et_i: interieur('metal', 0.2, 'metal'),
  '4t_1': ligue, '4t_2': { ...ligue, x: [[/iwa0/, 'net'], ...ligue.x!] }, '4t_3': ligue, '4t_4': ligue, m_4t5: ligue,
  cham: interieur('metal', 0.3, 'metal', { x: [[/dome/, 'non'], [/metal03|_metal01|step|light02/, 'sol'], [/daiza|metal|wall02/, 'mur']], m: [[/wall02/, 'pierre']] }),
  et_o: { sansOmbre: true, sol: 'beton', mur: 'beton', lum: 'jour', vert: false, x: [[/siba/, 'feuille']] }, et_p: { sol: 'beton', mur: 'beton', lum: 'jour', herbe: [5, 'vert'] },
  p_su: autel, p_mo: autel, p_s2: autel, p_m2: autel,
  para: { sol: 'roche', mur: 'roche', lum: 'grotte', vert: false, reflet: 0.14, x: [[/wall04/, 'net'], [/wall|grd01/, 'roche'], [/_mu$/, 'net']] },
  b_tw: tour, b_t1: tour, b_t2: tour,
  roa2: { sol: 'terre', lum: 'jour', herbe: [9, 'vert'], cailloux: true },
  basi: { sol: 'bois', mur: 'bois', lum: 'jour', vert: false },
  mari: { nu: /take/, sol: 'terre', mur: 'bois', lum: 'jour', herbe: [7, 'vert'], cailloux: true, x: [[/yama01/, 'feuille']] },
  eg_k: { sol: 'terre', lum: 'jour', herbe: [17, 'tout'], nu: /egk/, x: [[/egk0?[156]/, 'feuille'], [/egk4/, 'sol']] },
  fw_eleki: champ, fw_grass: champ, fw_mist: champ, fw_psycho: champ, pf_free1: champ, pf_free2: champ, m_ub0: champ,
  ara: { sol: 'roche', mur: 'roche', lum: 'jour', vert: false, x: [[/to01/, 'roche'], [/oka/, 'roche']] },
  tmpl: { sol: 'pierre', mur: 'pierre', lum: 'jour', herbe: [6, 'vert'], x: [[/block/, 'mur'], [/brid/, 'mur']] },
  kusm: { nu: /take/, sol: 'terre', lum: 'jour', herbe: [9, 'vert'], cailloux: true },
  pf_sekiei: { sol: 'pierre', mur: 'pierre', lum: 'jour', herbe: [7, 'vert'], x: [[/zou|statue|Entr|paul/, 'mur'], [/kb01/, 'loin']] },
  pf_suzu: { sol: 'pierre', mur: 'bois', lum: 'bois', toutes: true, vert: false, x: [[/otiba/, 'net'], [/tou6|sekisyo|bg_eg/, 'mur'], [/test/, 'non']] },
  pf_kaitei: { sol: 'sable', mur: 'roche', lum: 'grotte', vert: false, x: [[/seaB|_sea$|kb1|aw/, 'non'], [/yukaB/, 'sol'], [/sang|kasa/, 'mur'], [/love|chon|glan|sunny/, 'net']] },
  pf_yari: { sol: 'pierre', mur: 'pierre', lum: 'grotte', vert: false, x: [[/fg|sky/, 'non'], [/symbol/, 'sol'], [/pillar|cross|wal1|rock/, 'mur']] },
  pf_bridge: { nu: /tree/, sol: 'pierre', mur: 'beton', lum: 'jour', herbe: [6, 'vert'], x: [[/enkei/, 'net']] },
  pf_miare: { sol: 'pierre', mur: 'beton', lum: 'jour', vert: false },
  pf_free3: { sol: 'neige', lum: 'int', vert: false, x: [[/niji|kira|kumo|kaze/, 'non'], [/crm/, 'net'], [/./, 'net']] },
  pf_free4: interieur('metal', 0.3, 'metal', { y: -8, x: [[/yuka0[23]/, 'sol'], [/kazari|hashira/, 'net'], [/./, 'non']] }),
  pf_free5: { sol: 'metal', lum: 'int', vert: false, x: [[/obj/, 'net'], [/./, 'non']] },
  m_has: { sol: 'bois', mur: 'bois', lum: 'bois', x: [[/bridge/, 'sol'], [/gr0/, 'feuille'], [/farobj/, 'net']] },
  m_hab: { sol: 'bois', mur: 'bois', lum: 'bois', x: [[/bridge/, 'sol'], [/gr0/, 'feuille'], [/farobj/, 'net']] },
  m_fes: interieur('metal', 0.3, 'metal', { x: [[/enkei|people/, 'net']] }),
  m_ub2: interieur('metal', 0.4, 'metal', { x: [[/cloud/, 'non']] }),
  m_rkc: interieur('metal', 0.3), m_rkr: interieur('metal', 0.3), m_rkb: interieur('tissu', 0.12, 'metal', { m: [[/yuka01/, 'metal']] }),
  m_7cp: interieur('tissu', 0, 'bois'),
  m_r01: { sol: 'terre', lum: 'jour', herbe: [9, 'vert'], nu: /kusa0/, x: [[/kusa0/, 'feuille'], [/gr06/, 'feuille']] }
}
export const DEFAUT: Lieu = { sol: 'terre', mur: 'beton', lum: 'jour', herbe: [8, 'vert'] }

const NON = /sunny|light|hika|kaze|kira|dust|komo|kumo|fire|wind|_sm\d|gns|exit|hole|halo|rmlight|rmsdw|kage|shadow|moko|cld|_tv|movie|moji|cycl|fla\d|_li_?[t\d]|_add|adnc|eff|shine|wtadd|wtedge|mnit|warp|hoko|_cr$|_wm|sq1|po1|sG_vs\d_02|vs\d_02|people|hito|poke|char|_body|_eye|sky|icon|neon|display|star|moon|_sun|aurora|meteor|heart|arm0|ev0|wing|window|mado|yaji|_ring|suna|obj02\/a|glss|glans|bubble|gla01|sima01|carp03|pain0|hana1/
const FEUILLE = /mori|ueki|yasi|leaf|plant|take|_ki\d|kiha|flo0|flow|hana|alp|tree|kusa0|asiueki|siba01|grass|_jw|yura|oka0|kii0|plnt/
const ROCHE = /iwa|gake|rock|stone01/
const SOL = /jime|jimen|_ji\d|grd|ground|road|yuka|soko|floor|grou0|_gr\d|stage$|hasi|_bridge|_eg\d|egk\d|carp01|base0|ita0|_mc\d|town0[23]|_ji03|hone|gr1$|isijimen|siba_|symb|vs_hex/
const EAU = /sea|iro0|_iro|nami|mz0|water|_wt\d/

export function famille(lieu: Lieu, couche: string, nom: string, blend: string | null, y1: number): Famille {
  if (blend === 'add' || blend === 'multiply') return 'non'
  for (const [r, f] of lieu.x ?? []) if (r.test(nom)) return f
  if (/_all_(rain|snow|sand|hail)/.test(nom) || NON.test(nom)) return /window|mado/.test(nom) ? 'net' : 'non'
  if (couche === 'F' && /jime/.test(nom)) return 'loin'
  if (/yama\d/.test(nom)) return 'loin'
  if (EAU.test(nom)) return 'eau'
  if (/_kusa0/.test(nom) && y1 < 130) return 'touffe'
  if (/_jime|_jimen/.test(nom)) return 'sol'
  if (ROCHE.test(nom)) return 'roche'
  if (FEUILLE.test(nom)) return 'feuille'
  if (SOL.test(nom)) return 'sol'
  return 'mur'
}
