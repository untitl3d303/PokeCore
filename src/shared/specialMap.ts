import type { Engine } from './gameProfile'

// Specials (fonctions du jeu appelées par la commande special) : le reste du jeu parle en numéros Rouge Feu.
// Ceux d'Émeraude qui ont le même rôle sont ramenés à ce numéro à l'extraction des scripts ; les autres (propres
// à Hoenn : concours, bases secrètes, Zone de Combat...) gardent leur numéro Émeraude + EM_SPECIAL_ONLY, pour ne
// jamais tomber sur un special Rouge Feu qui voudrait dire autre chose.
// Paires « Émeraude:Rouge Feu » : même nom de fonction dans la série (124), code comparé sur les ROM FR des deux jeux
// (scripts/emSpecials.test.ts : 82 fonctions presque identiques, les autres diffèrent par les tables qu'elles lisent).
export const EM_SPECIAL_ONLY = 0x1000
const SAME_NAME = '0:0,1:1,2:2,3:3,4:4,5:5,28:28,29:29,30:30,32:31,40:39,41:40,42:41,43:42,53:50,54:51,55:52,56:53,59:56,60:57,61:58,63:60,64:61,97:94,98:95,127:124,128:125,134:131,135:132,136:133,144:141,145:142,150:147,153:150,156:153,161:158,162:159,173:170,174:171,183:180,184:181,185:182,186:183,187:184,188:185,189:186,190:187,191:188,192:189,193:190,195:192,196:193,197:194,200:197,201:198,202:199,203:200,208:205,209:206,222:219,224:221,225:222,226:223,227:224,230:227,249:246,252:249,253:250,255:252,256:253,257:254,258:255,273:270,274:271,278:275,279:276,287:285,289:287,294:292,295:293,297:295,298:296,299:297,310:308,313:311,315:313,319:317,320:318,321:319,324:322,330:328,333:331,334:332,341:339,392:390,414:406,415:362,416:363,417:364,418:365,419:366,420:386,421:387,422:393,423:398,424:435,425:430,426:384,427:411,428:402,429:405,430:438,431:422,463:412,464:413,467:416,477:397,482:443,486:358,487:394,488:357,496:385,499:367,511:418'
// Même rôle, nom différent : coût de la pension (194 prépare aussi le texte), fin du jeu (275 -> Panthéon),
// menus déroulants (446 ouvre la liste VAR_0x8004, 447 la rouvre après un choix).
const SAME_ROLE = '194:191,275:272,446:344,447:345'

const EM_TO_FR = new Map<number, number>()
const FR_TO_EM = new Map<number, number>()
for (const p of `${SAME_NAME},${SAME_ROLE}`.split(',')) {
  const [em, fr] = p.split(':').map(Number)
  EM_TO_FR.set(em, fr)
  FR_TO_EM.set(fr, em)
}

// Numéro d'un special Émeraude dans la numérotation du jeu (Rouge Feu, ou EM_SPECIAL_ONLY + numéro Émeraude).
export function specialFromEmerald(em: number): number {
  return EM_TO_FR.get(em) ?? EM_SPECIAL_ONLY + em
}

// Numéro dans la table gSpecials de la ROM d'un special connu par son numéro Rouge Feu ; null = absent de ce jeu.
export function romSpecialIndex(engine: Engine, fr: number): number | null {
  if (engine === 'firered') return fr
  if (fr >= EM_SPECIAL_ONLY) return fr - EM_SPECIAL_ONLY
  return FR_TO_EM.get(fr) ?? null
}
