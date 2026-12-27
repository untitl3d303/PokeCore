import type { SkinRegion } from './skins'

// Fiche de chaque tête, relevée à l'œil. 1 : g homme, f femme, v vieux, w vieille.
// 2 : . rien, c casquette, b béret ou chapeau mou, p large bord, k casque ou bonnet, n bandeau, t toque, m képi, i coiffe blanche.
// 3 : c court, l long, q couettes, h queue ou chignon, p en pics, d dégarni, x chauve. Puis L lunettes, B barbe.
const lis = (s: string): Record<number, string> => Object.fromEntries(s.trim().split(/\s+/).map((e) => { const [i, c] = e.split(':'); return [+i, c] }))
const COMMUN = `3:g.cL 4:gcc 5:gpc 8:g.c 9:g.c 10:g.c 11:f.c 12:f.l 13:f.l 14:f.l 15:g.d 16:f.c 18:w.h 22:g.c 24:g.c 25:f.l 26:fiq 28:fil 29:g.cL 30:f.lL 33:fkl 34:gmc 37:wpc 40:gkc 44:vbcB 45:gkc 50:gpc
 51:gnp 52:gcc 53:fcl 54:gcc 59:g.c 60:fic 62:f.c 64:gkc 65:fkl 68:g.c 69:f.l 82:g.cB 83:f.h 88:f.c 99:v.cB 123:f.h 127:f.c 129:f.c 130:f.q 133:g.p 134:g.p 135:v.l 136:g.c 138:f.l 139:g.c 140:f.c 141:f.l 143:f.h 144:f.h
 148:g.p 164:v.dB 166:v.c 167:f.q 186:g.c 187:fnl 193:gmc 194:g.c 214:w.cL 215:gbc 231:gbc 232:fbl 233:fnl`
export const FICHE: Record<SkinRegion, Record<number, string>> = {
  kanto: lis(`0:gcc 7:fcl 14:gbp 15:fnl 18:gcc 19:g.c 20:gpc 21:g.c 22:f.l 23:f.q 24:f.h 25:g.c 26:g.c 27:g.c 28:f.l 29:f.l 30:g.d 31:f.c 32:v.xB 33:v.dB 35:w.h 39:gcc 40:fcl 41:g.c 42:f.h 43:gkcL 44:f.h 45:gkcL 46:f.c 47:g.c 48:f.c 49:gcc
   50:fcl 51:g.c 52:g.cL 54:gnp 55:g.cL 56:gpcB 57:gcc 58:fil 59:gtc 60:gmc 61:vpcB 62:gtc 63:vmcB 64:fiq 65:f.l 66:fil 67:g.c 68:g.c 69:gmc 70:g.c 71:v.c 72:g.p 73:g.p 74:g.p 75:w.c 76:fnl 77:f.hL 78:v.x 79:g.h 80:g.p 81:f.h 82:g.p
   83:fnl 84:g.p 85:f.l 86:v.xLB 87:g.c 88:f.q 89:g.cL 90:g.c 91:g.cL`),
  hoenn: lis(`0:gbp 89:fnl 6:f.h 7:g.c 8:f.l 9:g.c 10:f.l 13:g.c 14:f.h 15:g.c 16:f.q 17:g.c 18:f.l 19:g.d 20:f.l 21:v.xB 22:w.h 23:g.p 24:f.l 25:g.d 26:f.q 27:gtc 28:fic 29:v.dB 30:w.lL 31:gcc 32:fcc 33:g.c 34:f.l 35:gcc 36:gpc 37:g.c
   38:g.cL 39:g.cL 40:f.l 42:gkcL 43:f.c 44:gnp 45:f.l 46:g.cL 47:f.q 48:vpcB 49:gmc 50:gcc 51:g.p 52:f.l 55:gpcB 58:fiq 64:g.c 65:g.c 66:g.p 67:g.cL 68:f.c 69:v.pLB 70:f.c 71:fnq 73:v.xB 74:gpc 75:f.l 83:f.c 84:f.l 85:f.l 99:vbc
   115:g.cL 116:g.p 117:gnc 118:fnl 119:gkc 120:fkl 121:g.d 122:f.q 123:f.l 124:vmcB 125:f.q 126:g.p 127:v.dB 128:f.h 129:g.c 130:fkl 131:f.h 132:g.h 133:gbl 134:g.p 135:g.c 189:g.c 190:v.c 195:gncB 196:g.p 215:f.l 218:v.c 219:g.cL
   223:gmc 227:fil 230:gcc 231:fcl 234:g.c 235:gbp 236:fnl 240:v.pLB 241:v.pLB 242:v.pLB 243:v.pLB 244:v.pLB 245:v.pLB`),
  sinnoh: { ...lis(COMMUN), 0: 'gbc', 97: 'fkl', 252: 'gbc', 253: 'fkl' },
  johto: { ...lis(COMMUN), ...lis(`0:gcc 97:fbq 146:g.cL 211:gcc 218:gcc 220:g.x 223:f.p 224:g.c 229:g.h 235:g.c 236:vmcB 238:gbc 239:fkl 277:gbc 282:gbc 283:fbl 284:fnl 293:g.p 294:gbc 295:gbc 296:fkl 299:gmc 317:gcc 319:g.c 322:g.c 323:g.c
   324:g.p 325:f.h 326:f.l 327:g.h 328:g.d 330:v.dB 331:w.h 335:fiq 337:fil 338:g.cL 344:g.c 352:g.c 353:g.c 355:gnc 357:f.q 358:v.p 359:f.h 361:g.p 363:f.l 364:g.p 366:v.c 367:g.c 370:f.h 371:fnl 372:f.h 373:g.p 375:g.p 377:g.c 378:gnp
   382:g.c 384:g.c 385:gpc 386:g.cB 392:fnl 393:f.q 394:gmc 407:g.c 421:g.p 422:f.l`) },
}
/** La même personne, ou à défaut le même métier, d'un jeu à l'autre : [Rouge Feu, Émeraude, Platine, HeartGold]. Le premier de chaque liste est le meilleur. */
export const PAREIL: number[][][] = [
  [[0], [230], [0], [211]], [[7], [231], [97], [97]], [[14], [0, 235], [148], [421]], [[15], [89, 236], [233], [284]], [[0], [230], [0, 252], [295, 238]], [[7], [231], [97, 253], [296, 239]],
  [[18], [35], [4], [0, 317]], [[72], [66], [148], [375]], [[71], [190], [166], [366]], [[81], [128], [144], [370]], [[80], [51], [186], [373]], [[82], [66], [133], [133]], [[84], [51], [186], [361]], [[86], [73], [164], [330]], [[87], [129], [194], [384]],
  [[74], [196], [136], [364]], [[75], [30], [18], [331]], [[76], [34], [233], [392]], [[73], [33], [148], [382]], [[79], [132], [68], [327]], [[89], [38], [3], [99]], [[84], [134], [148], [421]], [[29], [123], [138], [422]], [[90], [65], [194], [407]],
  [[20], [36], [5], [5]], [[57], [50], [54], [54]], [[56], [36, 55], [50], [50]], [[39], [31], [52], [52]], [[40], [32], [53], [53]], [[60], [223], [34], [34]], [[69], [223], [193], [299, 193]], [[62], [49], [45], [317]], [[63], [124], [34], [236]],
  [[64], [58], [26], [335]], [[66, 65], [227, 28], [26], [335]], [[58], [40], [28], [337]], [[54], [44], [51], [51]], [[55], [46, 115], [29], [146, 29]], [[32], [21], [164], [330]], [[33], [29], [164], [330]], [[30], [19, 25], [15], [328, 15]],
  [[35], [22], [18], [331, 18]], [[61], [48], [50], [50]], [[45, 43], [42], [64], [4]], [[46], [43], [136], [235]], [[44], [45], [141], [141]], [[41], [37], [62], [353, 62]], [[42], [128], [123], [326]], [[26], [66], [10], [323, 10]],
  [[51], [65], [194], [407, 367]], [[22], [10], [12], [12]], [[23], [125], [167], [357]], [[24], [14], [83], [325]], [[29], [123], [13], [13]], [[49], [117], [193], [218]], [[91], [219], [29], [338]], [[88], [47], [69], [393]], [[18], [36], [40], [40]],
]
