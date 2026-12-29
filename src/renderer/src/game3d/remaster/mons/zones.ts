import type { Model, Texture, SubMesh, Material } from '../../../../../shared/n3ds/types'
import type { Image, Images, Subject } from './types'
// Ce que chaque morceau reçoit : type par matière, peau autour des yeux et de la bouche, parties sans poils.
// à partir de Kalos, le numéro écrit dans le modèle n'est plus celui du {#Dex}
const REEL = new Map<number, number>([[720,650],[721,651],[722,652],[717,653],[718,654],[719,655],[723,656],[724,657],[725,658],[711,659],[712,660],[753,661],[754,662],[755,663],[706,664],[707,665],[708,666],[704,667],[705,668],[713,669],[714,670],[715,671],[728,672],[729,673],[752,674],[730,675],[701,676],[733,677],[734,678],[744,679],[745,680],[746,681],[758,682],[759,683],[742,684],[743,685],[726,686],[727,687],[747,688],[748,689],[709,690],[710,691],[756,692],[757,693],[731,694],[732,695],[737,696],[738,697],[739,698],[740,699],[767,700],[761,701],[741,702],[766,703],[763,704],[764,705],[765,706],[760,707],[702,708],[703,709],[735,710],[736,711],[749,712],[751,713],[716,714],[762,715],[768,716],[769,717],[770,718],[772,719],[774,720],[773,721],[841,722],[842,723],[843,724],[844,725],[845,726],[846,727],[847,728],[848,729],[849,730],[807,731],[808,732],[809,733],[826,734],[827,735],[836,736],[837,737],[838,738],[859,739],[860,740],[825,741],[834,742],[835,743],[828,744],[829,745],[820,746],[801,747],[802,748],[839,749],[840,750],[850,751],[851,752],[868,753],[869,754],[803,755],[804,756],[805,757],[806,758],[852,759],[853,760],[812,761],[813,762],[814,763],[863,764],[810,765],[815,766],[866,767],[867,768],[822,769],[823,770],[821,771],[861,772],[862,773],[824,774],[811,775],[854,776],[858,777],[819,778],[855,779],[856,780],[857,781],[816,782],[817,783],[818,784],[830,785],[831,786],[832,787],[833,788],[871,789],[872,790],[873,791],[874,792],[875,793],[877,794],[879,795],[878,796],[881,797],[880,798],[876,799],[865,800],[882,801],[883,802],[886,803],[887,804],[884,805],[885,806],[888,807]])
const num = (model: Model): number => { const n = +(/pm(\d{4})/.exec(model.bones.map((b) => b.name).join(' '))?.[1] ?? 0); return REEL.get(n) ?? n }
/** parties d'une autre matière que le corps : [nom du matériau, texture], relevées sur la ROM */
const PARTIES: Record<number, [RegExp, string][]> = {
  425: [[/Dodo/, 'coton']], 679: [[/^Body02$/, 'tissu']], 682: [[/^BodyA$/, 'objet']], 641: [[/^BodyB(DodoVco|Buffron)/, 'coton']], 642: [[/^BodyBDodoVco/, 'coton']], 645: [[/^BodyB(DodoVco|Buffron)/, 'coton']], 546: [[/Buffron/, 'coton']], 547: [[/Buffron/, 'coton']], 557: [[/^BodySpc/, 'carapace']], 558: [[/^BodyASpc/, 'carapace']], 614: [[/Tunbear/, 'cristal']], 492: [[/^BodyA01$|^BodyAVco01$/, 'plante'], [/^BodyAVco0|^BodyB$|^BodyVco0/, 'plante']], 503: [[/^BodyB/, 'objet']], 199: [[/Spc/, 'objet']], 245: [[/^BodyASpc00/, 'cristal']], 333: [[/Buffron/, 'coton'], [/^Body01$/, 'objet']], 334: [[/Buffron|Pururill/, 'coton']], 54: [[/^BodyVco/, 'objet']], 80: [[/^BodyB$/, 'objet']], 50: [[/^Body(01|B)/, 'roche']], 51: [[/^BodyB/, 'roche'], [/^BodyA0[34]/, 'tissu']],
  15: [[/^BodyANutrey/, 'objet']], 57: [[/^BodyNutrey/, 'metal']], 67: [[/^BodyNutrey/, 'metal']], 68: [[/^BodyANutrey/, 'metal']],
  72: [[/Nutrey/, 'cristal']], 73: [[/Nutrey/, 'cristal']], 97: [[/Nutrey/, 'metal']], 104: [[/Spc/, 'objet']], 105: [[/Spc/, 'objet']], 107: [[/^BodySpc/, 'objet']],
  90: [[/^BodyVco/, 'langue']], 103: [[/^BodyA$|^Body00$/, 'bois']], 144: [[/^BodyAVco/, 'cristal']], 188: [[/^BodyKurumiru/, 'plante']], 189: [[/Cotton|^BodyB$/, 'coton']],
  113: [[/Spc/, 'objet']], 120: [[/Nutrey/, 'metal']], 121: [[/Nutrey/, 'metal']], 123: [[/Nutrey/, 'objet']], 128: [[/Nutrey|^BodySpc/, 'objet']], 148: [[/Hakuryu/, 'joyau']],
  175: [[/^BodySpc/, 'objet']], 179: [[/Nutrey|^BodyInc/, 'objet']], 180: [[/Nutrey|^BodyInc/, 'objet']], 181: [[/Nutrey/, 'objet']], 196: [[/Hakuryu/, 'joyau']], 200: [[/Nutrey/, 'objet']],
  219: [[/^BodyB$/, 'bloc']], 221: [[/^BodySpc/, 'objet']], 228: [[/Nutrey/, 'objet']], 229: [[/Nutrey/, 'objet']], 232: [[/Spc/, 'objet']], 234: [[/^BodyB0/, 'objet']], 236: [[/^Body02/, 'tissu']], 242: [[/^BodySpc/, 'objet']],
  244: [[/^BodyBSpc/, 'objet'], [/Nutrey/, 'metal']], 325: [[/Nutrey/, 'objet']], 326: [[/Arceus/, 'objet']], 336: [[/Nutrey/, 'objet']], 355: [[/^BodySpc/, 'objet']], 478: [[/Ice/, 'cristal']], 589: [[/^Body(ASpc00|BSpc)/, 'metal']], 665: [[/Dodo/, 'tissu']], 778: [[/^Body02/, 'bois']], 359: [[/^Body0[23]|^BodyBVco|^BodyA?Vco00/, 'objet']], 385: [[/^BodyA02/, 'tissu']],
  429: [[/Nutrey/, 'joyau']], 473: [[/Spc/, 'objet']], 493: [[/Arceus/, 'metal']], 501: [[/^BodySpc/, 'carapace']], 502: [[/^BodySpc/, 'carapace']], 538: [[/^BodyVco00/, 'tissu']], 539: [[/^BodyVco00/, 'tissu']],
  569: [[/Nutrey/, 'metal']], 586: [[/^BodyB(\d+_0[01]|12|13Vco01)/, 'plante']], 626: [[/^BodyASpc/, 'objet']], 672: [[/^BodySpc/, 'objet'], [/^BodyVco0[12]$/, 'plante']], 673: [[/^BodyASpc/, 'objet'], [/^BodyBVco$|^BodyB$/, 'plante']], 698: [[/Nutrey/, 'cristal']], 699: [[/Nutrey/, 'cristal']],
  716: [[/^Body(C|D)/, 'cristal'], [/^BodyBInc00/, 'objet']], 772: [[/^BodyB/, 'metal'], [/^BodyASpc01/, 'objet']], 773: [[/^Body(BSpc|ASpc01)/, 'objet']], 775: [[/^BodyVco00/, 'bois']],
  779: [[/Nutrey/, 'objet']], 781: [[/Nutrey/, 'metal']], 791: [[/^BodyA06Env/, 'metal']], 792: [[/Nutrey/, 'metal']],
}
/** cornes, défenses et sabots peints dans le même matériau que le pelage : [matériau, os, hauteur mini] */
const LISSES: Record<number, [RegExp, RegExp, number]> = { 241: [/./, /^head/i, 0.9], 365: [/^BodyA00/, /^[LR]?feelerC/i, 0.5], 638: [/^BodyBVco/, /^[LR]?feeler/i, 0.3], 766: [/^BodyB01Vco/, /^[LR]?feelerP/i, -1] }
/** becs peints dans la même image que le plumage, mais modelés à part : lisses, sans plumes */
export const BECS: Record<number, RegExp> = { 145: /^BodyA01$/, 276: /^BodyAVco$/, 277: /^BodyA01$/, 333: /^Body01$/, 334: /^(BodyA02|BodyASpc)$/, 733: /^BodyB/ }
/** morceau du corps qui entoure un œil ou une bouche posés à part */
export function voisin(assets: Subject, nom: string): string {
  const c = (assets.__voisins ??= {}); if (assets.__num === 54) return 'Body00'
  if (nom === 'Mouth' && assets.__num === 492 && assets.model.materials.some((m) => m.name === 'BodyA00')) return 'BodyA00'
  if (c[nom] !== undefined) return c[nom]
  const subs = assets.model.meshes.flatMap((m) => m.subMeshes), P: number[][] = [], n: Record<string, number> = {}
  for (const s of subs) if (s.material === nom) for (let v = 0; v < s.vertexCount; v++) P.push([s.positions[v * 3], s.positions[v * 3 + 1], s.positions[v * 3 + 2]])
  const corps = subs.filter((s) => /^Body/.test(s.material))
  for (const p of P) { let m = Infinity, q = ''; for (const s of corps) for (let v = 0; v < s.vertexCount; v++) { const d = (s.positions[v * 3] - p[0]) ** 2 + (s.positions[v * 3 + 1] - p[1]) ** 2 + (s.positions[v * 3 + 2] - p[2]) ** 2; if (d < m) { m = d; q = s.material } } if (q) n[q] = (n[q] ?? 0) + 1 }
  return (c[nom] = Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '')
}
/** morceau fait surtout d'une langue */
const langue = (assets: Subject, nom: string): boolean => {
  assets.__langues ??= (() => { const t: Record<string, number[]> = {}; for (const s of assets.model.meshes.flatMap((m) => m.subMeshes)) { const c = (t[s.material] ??= [0, 0]); for (let v = 0; v < s.vertexCount; v++) { c[1]++; for (let k = 0; k < 4; k++) if (/tongue/i.test(assets.model.bones[s.bones[s.boneIndices[v * 4 + k]]]?.name ?? '')) c[0] += s.boneWeights[v * 4 + k] } } return new Set(Object.keys(t).filter((k) => t[k][0] > t[k][1] * 0.75)) })()
  return assets.__langues.has(nom)
}
/** parties qui brillent d'elles-mêmes, d'après la matière de la ROM */
const LAMPES: Record<number, RegExp> = { 155: /^BodyBInc/, 156: /^BodyBInc/, 157: /^BodyC$/, 170: /NeolantInc|ChonchieNon/, 171: /NeolantInc|ChoncheNon/, 179: /^BodyInc|Nutrey/, 180: /^BodyInc|Nutrey/, 181: /Pokabu_Tail|Nutrey/, 313: /Pokabu_Tail/, 607: /handela_?Fire/i, 608: /handela_?Fire/i, 609: /handela_?Fire/i, 646: /_Chonchie/, 796: /^GlowInc/ }
/** type de texture d'un morceau : celui de l'espèce, sauf coquille, ailes, feuilles, casquette, bave… */
export function typeMatiere(assets: Subject, nom: string): string {
  const T: string = assets.__type ?? '', e = (assets.__num ??= num(assets.model))
  if (/sacap/i.test(nom)) return 'tissu'
  if (LAMPES[e]?.test(nom)) return 'lampe'
  if (e === 463 && nom === 'BodyB') return 'lisse'
  if (e === 442 && /^BodyBIde/.test(nom)) return 'roche'
  if (e === 679 && nom === 'Body02') return 'tissu'
  if (T && T !== 'spectre' && T !== 'gelee' && T !== 'metal' && T !== 'cristal' && T !== 'fourrure' && langue(assets, nom)) return 'langue'
  // l'œil et la bouche prennent la matière du morceau qui les entoure
  if (T && T !== 'spectre' && /(eye|mouth)/i.test(nom) && !/^body|iris/i.test(nom)) { const v = voisin(assets, nom), t = v && typeMatiere(assets, v); if (t && t !== T && /^(objet|metal|tissu|bois|roche|peau|carapace|humide|doux|gros|lisse|cuir|lave)$/.test(t)) return t }
  // la ROM nomme elle-même la matière de certains morceaux, d'après le {#Mon} qui lui sert de modèle
  if (T && T !== 'metal' && T !== 'cristal') {
    if (/desukarn/i.test(nom) || (e === 302 && /diavco/i.test(nom))) return e === 302 ? 'joyau' : 'metal'
    if (/tekkotu/i.test(nom) || (/komatana/i.test(nom) && T !== 'humide')) return 'metal'
    if (/mokuzai/i.test(nom)) return 'bois'
    if (/cylinder/i.test(nom)) return 'roche'
    if (/hitodeman/i.test(nom)) return 'joyau'
    if (/omstar/i.test(nom) && T !== 'carapace' && e !== 487) return 'carapace'
    for (const [re, x] of PARTIES[e] ?? []) if (re.test(nom)) return x
    if (e === 613 && /pururill/i.test(nom)) return 'gelee'
    if (/pokabu_tail/i.test(nom) && [181, 386, 484].includes(e)) return 'objet'
  }
  if (T === 'humide' && e >= 7 && e <= 9) return /komatana/i.test(nom) ? 'metal' : /spc/i.test(nom) ? 'carapace' : T
  if (e === 124 && /^Body0[23]$|^BodyVco01$/.test(nom)) return 'peau'
  if (e === 44 && nom === 'BodyASpcVco_00') return 'gelee'
  if (/kurumiru/i.test(nom)) {
    if (T === 'carapace' || e === 637) return 'papillon'
    if (T === 'fourrure' || T === 'bois') return 'plante'
  }
  return T
}
/** taille des mailles du tissu ; 0 = papier, négatif = cheveux */
export function maille(assets: Subject, nom: string): number {
  const e = (assets.__num ??= num(assets.model))
  return /sacap/i.test(nom) ? 78 : e === 798 || e === 685 || e === 385 ? 0 : e === 124 && nom === 'Body01' ? -1 : e === 51 && /^BodyA0[34]/.test(nom) ? -0.4 : 105
}
/** les nervures ne vont que sur les vraies feuilles et le bulbe */
export function feuilles(assets: Subject, nom: string): number {
  const e = (assets.__num ??= num(assets.model))
  if (!/^body/i.test(nom)) { const v = voisin(assets, nom); if (v) return feuilles(assets, v) }
  if (assets.__mega ??= e === 3 && assets.model.materials.some((m) => m.name === 'BodyBKurumiruVco01')) return 2
  if (e === 1) return /^BodyB/.test(nom) ? 1 : 0
  // pétales et peaux jaunes : pas d'écorce
  if ([182, 191, 192, 331, 540, 542, 549, 556, 764].includes(e)) return 0.99
  return [152, 153, 154, 387].includes(e) ? (/kurumiru/i.test(nom) ? 1 : 0) : 1
}
/** taille des écailles : plus petit = plus grosses */
/** de près : écailles fines (Dracaufeu validé à 1) ; de loin, `echelle` prend le relais */
export const echelleFine = (assets: Subject): number => {
  const e = (assets.__num ??= num(assets.model))
  return e === 6 ? 1 : ({ 24: 0.42, 31: 0.5, 34: 0.5 } as Record<number, number>)[e] ?? ((assets.__type ?? '') === '' ? 0.72 : 0.62)
}
export const echelle = (assets: Subject): number | undefined => {
  // même nombre d'écailles en travers du corps pour tous : surface de peau rapportée à la hauteur
  if (!['', 'doux', 'gros'].includes(assets.__type ?? '')) return undefined
  return (assets.__ech ??= (() => {
    let S = 0; const H = assets.model.boundsMax[1] - assets.model.boundsMin[1]
    for (const me of assets.model.meshes) for (const s of me.subMeshes) { const p = s.positions; for (let i = 0; i < s.indices.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => s.indices[i + k] * 3), u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]); S += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2 } }
    if (assets.__num === 142) return 0.62
    return Math.min(0.48, echelleFine(assets), Math.max(0.29, 0.64 / (Math.sqrt(S) / H)))
  })())
}

const lit = (model: Model, textures: Images, nom: string): ((s: SubMesh, v: number) => number[]) => {
  const u = model.materials.find((m) => m.name === nom)?.textures[0], t = u && textures[u!.texture]
  const w = (x: number, m: number): number => (m === 3 ? 1 - Math.abs((((x % 2) + 2) % 2) - 1) : ((x % 1) + 1) % 1)
  return (s, v) => {
    if (!t?.rgba || !s.uvs[0]) return [0.5, 0.5, 0.5]
    const x = Math.min(t.width - 1, Math.floor(w((s.uvs[0][v * 2] - u!.translation[0]) * u!.scale[0], u!.wrapU) * t.width)), y = Math.min(t.height - 1, Math.floor(w(s.uvs[0][v * 2 + 1] * u!.scale[1], u!.wrapV) * t.height)), i = (y * t.width + x) * 4
    return [t.rgba[i] / 255, t.rgba[i + 1] / 255, t.rgba[i + 2] / 255]
  }
}
const L = (c: number[]): number => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
/** couleur la plus fréquente d'un morceau (ni noir, ni blanc si possible) */
export function peauMatiere(model: Model, textures: Images, nom: string): number[] | null {
  const c = new Map<string, [number, number[]]>(), l = lit(model, textures, nom)
  for (const me of model.meshes) for (const s of me.subMeshes) if (s.material === nom) for (let v = 0; v < s.vertexCount; v++) {
    const q = l(s, v), m = Math.max(...q); if (L(q) < 0.25) continue
    const k = q.map((x) => Math.round(x * 12)).join(), o = c.get(k) ?? [0, q]; o[0] += m - Math.min(...q) < 0.08 ? 0.2 : 1; c.set(k, o)
  }
  return [...c.values()].sort((a, b) => b[0] - a[0])[0]?.[1] ?? null
}
/** dents, langue et queue de rat : marquées sans poils (10 ajouté à l'épaisseur du sommet) */
export function nus(model: Model, textures: Images, H: number): void {
  const e = num(model); let n = 0
  for (const me of model.meshes) for (const s of me.subMeshes) {
    if (!/^Body/.test(s.material) || !s.tangents) continue
    const l = lit(model, textures, s.material), N = s.vertexCount, pere = Array.from({ length: N }, (_, i) => i), tete = (i: number): number => { while (pere[i] !== i) i = pere[i] = pere[pere[i]]; return i }
    // feuille de Pandespiègle et Pandarbare
    if (e === 674 || e === 675) for (let v = 0; v < N; v++) { const q = l(s, v); if (q[1] > q[0] * 1.35 && q[1] > 0.3 && q[1] > q[2] * 1.1) s.tangents[v * 4 + 3] += 10 }
    // défenses de Kaimorse
    if (e === 365 && /^BodyA0/.test(s.material)) for (let v = 0; v < N; v++) { const q = l(s, v); if (q[0] > q[2] * 1.12 && q[1] > 0.68) s.tangents[v * 4 + 3] += 10 }
    const vu = new Map<string, number>()
    for (let v = 0; v < N; v++) { const k = [0, 1, 2].map((q) => Math.round((s.positions[v * 3 + q] / H) * 3000)).join(), o = vu.get(k); if (o === undefined) vu.set(k, v); else pere[tete(v)] = tete(o) }
    for (let i = 0; i < s.indices.length; i += 3) { const a = tete(s.indices[i]); pere[tete(s.indices[i + 1])] = a; pere[tete(s.indices[i + 2])] = tete(a) }
    const os = (v: number, re: RegExp): number => { let w = 0; for (let k = 0; k < 4; k++) if (re.test(model.bones[s.bones[s.boneIndices[v * 4 + k]]]?.name ?? '')) w += s.boneWeights[v * 4 + k]; return w }
    const g = new Map<number, number[]>()
    for (let v = 0; v < N; v++) { const t = tete(v); (g.get(t) ?? g.set(t, []).get(t)!).push(v) }
    const nu = new Set<number>()
    for (const vs of g.values()) {
      const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; let b = 0, r = 0, m = 0
      for (const v of vs) { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], s.positions[v * 3 + k]); hi[k] = Math.max(hi[k], s.positions[v * 3 + k]) } const c = l(s, v), x = Math.max(...c); if (x - Math.min(...c) < 0.12 && x > 0.6) b++; if (c[0] > c[1] * 1.3 && c[0] > c[2] * 1.05) r++; if (os(v, /^(head|jaw|mouth|tongue|tooth|teeth|lip|nose)/i) > 0.5) m++ }
      const d = Math.max(...[0, 1, 2].map((k) => hi[k] - lo[k])) / H
      // tour noir de l'œil de Rubombelle : peint sur la tête, lisse
      if (e === 743 && s.material === 'BodyA00') for (const v of vs) if (Math.max(...l(s, v)) < 0.25 && os(v, /^head/i) > 0.5) nu.add(v)
      const li = LISSES[e]
      if (li && li[0].test(s.material) && lo[1] / H > li[2] && vs.every((v) => os(v, li[1]) > 0.5)) { for (const v of vs) nu.add(v); continue }
      // nez, truffe et groin à part : lisses
      const tete0 = vs.every((v) => os(v, /^(head|nose|waist|jaw|upperjaw|lowerjaw|spine)/i) > 0.6), moy = (re: RegExp): number => vs.reduce((a, v) => a + os(v, re), 0) / vs.length
      const sombre = vs.filter((v) => { const c = l(s, v); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 < 0.38 }).length
      if (e === 492) { for (const v of vs) if (Math.max(...l(s, v)) < 0.35 && os(v, /^(nose|head)/i) > 0.5) nu.add(v); continue }
      if (d < 0.35 && tete0 && moy(/^nose/i) > 0.25 || (d < 0.12 && vs.length < 90 && moy(/^(head|nose)/i) > 0.85 && sombre > vs.length * 0.55 && lo[1] / H > 0.3)) { for (const v of vs) nu.add(v); continue }
      // bec et pattes de Psykokwak
      if (e === 54 && (moy(/jaw/i) > 0.5 || vs.every((v) => os(v, /^(foot|toe)/i) > 0.5))) { for (const v of vs) nu.add(v); continue }
      // griffe : petit morceau blanc à part, au bout d'un doigt
      if (d < 0.13 && b > vs.length * 0.9 && vs.every((v) => os(v, /finger|toe|claw|nail|hand|foot/i) > 0.6)) { for (const v of vs) nu.add(v); continue }
      // joyau rouge du front de Persian
      if (e === 53) for (const v of vs) { const q = l(s, v); if (((q[0] > 0.6 && q[1] < 0.4 && q[2] < 0.4) || (q[0] < 0.35 && q[1] > 0.45 && q[2] > 0.4)) && os(v, /^head/i) > 0.5 && s.positions[v * 3 + 1] / H > 0.78) nu.add(v) }
      if (vs.every((v) => os(v, /^tongue/i) > 0.5)) { for (const v of vs) nu.add(v); continue }
      if (d < 0.22 && m > vs.length * 0.6 && (b > vs.length * 0.6 || r > vs.length * 0.8) && /Vco|Non/.test(s.material) || (d < 0.12 && m > vs.length * 0.9 && vs.every((v) => os(v, /^(jaw|tongue|tooth|teeth)/i) > 0.3) && b > vs.length * 0.7)) for (const v of vs) nu.add(v)
    }
    if (e === 51 && s.material === 'BodyA01') for (let v = 0; v < N; v++) nu.add(v)
    if (e === 275 && s.material === 'BodyASpc') for (let v = 0; v < N; v++) if (os(v, /^(head|upperbeak|lowerbeak)/i) > 0.5) nu.add(v)
    // becs et nez en bois : lisses
    for (let v = 0; v < N; v++) if (os(v, /beak/i) > 0.5) nu.add(v)
    // poireau de Canarticho, bec d'Électhor
    if (e === 83) for (let v = 0; v < N; v++) if (os(v, /^feelerB/i) > 0.5) nu.add(v)
    // griffes blanches de Farfuret, bec orange de Nénupiot
    if (e === 215 || e === 461) for (let v = 0; v < N; v++) { const q = l(s, v); if ((q[2] < q[0] * 1.08 && q[0] > 0.25 && q[0] < q[1] * 1.35 && os(v, /finger|toe|hand|foot|arm/i) > 0.5) || (q[0] > 0.6 && q[1] > 0.4 && q[0] > q[2] * 1.02 && os(v, /head|spine|neck/i) > 0.5)) nu.add(v) }
    if (e === 683 && s.material === 'BodyA') for (let v = 0; v < N; v++) if (Math.min(...l(s, v)) > 0.5 && os(v, /^(head|nose|jaw)/i) > 0.5) nu.add(v)
    if (e === 270) for (let v = 0; v < N; v++) { const q = l(s, v); if (q[0] > q[2] * 1.5 && q[0] > 0.5 && os(v, /^(head|lowerbeak)/i) > 0.5) nu.add(v) }
    if (e === 177 || e === 178) for (let v = 0; v < N; v++) { const q = l(s, v); if (q[0] > q[1] * 1.04 && q[2] < q[1] * 0.75 && os(v, /^(head|feeler|jaw)/i) > 0.5) nu.add(v) }
    if (BECS[e]?.test(s.material)) for (let v = 0; v < N; v++) nu.add(v)
    if (e === 19 || e === 20) for (let v = 0; v < N; v++) if (os(v, /^tail/i) > 0.5) nu.add(v)
    for (const v of nu) s.tangents[v * 4 + 3] += 10
    n += nu.size
  }
}
/** étend la peau jusqu'au trait : les points mêlés au bord ont encore la teinte de la peau */
export function borde(t: Image, q: Uint8Array): Uint8Array {
  const W = t.width, H = t.height, d = t.rgba, tours = Math.max(2, Math.round(Math.min(W, H) / 32)), l = (i: number): number => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11
  let P = -1, nP = 0; const nb = new Map<number, number>(); for (let i = 0; i < W * H; i++) if (q[i * 2]) { const k = ((d[i * 4] >> 4) << 8) | ((d[i * 4 + 1] >> 4) << 4) | (d[i * 4 + 2] >> 4), n = (nb.get(k) ?? 0) + 1; nb.set(k, n); if (n > nP) { nP = n; P = i } }
  if (P < 0) return q
  const LP = Math.max(l(P), 20), cp = [0, 1, 2].map((k) => d[P * 4 + k] / LP)
  for (let e = 0; e < tours; e++) { const z = q.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (z[i * 2] || q[i * 2 + 1] > 128) continue; const L0 = l(i); if (L0 < LP * 0.42 || L0 > LP * 1.12) continue
    let pres = false; for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const a = x + u, b = y + v; if (a >= 0 && b >= 0 && a < W && b < H && z[(b * W + a) * 2]) pres = true } if (!pres) continue
    if (Math.hypot(...[0, 1, 2].map((k) => d[i * 4 + k] / L0 - cp[k])) < 0.22) q[i * 2] = 255 } }
  return q
}
/** peau autour de l'œil ou de la bouche : tout ce qu'on atteint depuis le bord de la case sans franchir le trait */
export function masquePeau(t: Image, peau: number[]): Uint8Array {
  const W = t.width, H = t.height, d = t.rgba, out = new Uint8Array(W * H), pile: number[] = []
  const c = (i: number): number[] => [d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255], ec = (a: number[], b: number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  const nb = new Map<string, number>(), cle = (q: number[]): string => q.map((x) => Math.round(x * 16)).join()
  for (let i = 0; i < W * H; i++) { const k = cle(c(i)); nb.set(k, (nb.get(k) ?? 0) + 1) }
  const cx = W / (W >= 128 ? Math.round(W / 64) : 1), cy = H / (H >= 128 ? Math.round(H / 64) : 1)
  const rouge = (q: number[]): boolean => q[0] > 0.95 && q[1] < 0.03 && q[2] < 0.03
  // peau sombre (visage de Kokiyas) : le trait est encore plus noir qu'elle
  let noir = 0.12
  { const b = new Map<string, number>(); let m = 0, q0 = [1, 1, 1], tot = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const bx = x % cx, by = y % cy; if (bx > 0 && bx < cx - 1 && by > 0 && by < cy - 1) continue; const q = c(y * W + x); if (rouge(q)) continue; tot++; const k = cle(q), n = (b.get(k) ?? 0) + 1; b.set(k, n); if (n > m) { m = n; q0 = q } } if (m > tot * 0.25 && L(q0) < 0.2 && L(q0) > 0.06) noir = L(q0) * 0.6 }
  // blanc de l'œil : plus gris que la peau claire qui l'entoure
  let P = peau, nP = 0
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = c(y * W + x); if (rouge(q) || L(q) < noir) continue; const k = nb.get(cle(q)) ?? 0; if (k > nP) { nP = k; P = q } }
  const gris = (q: number[]): boolean => Math.max(...q) - Math.min(...q) < 0.07 && L(q) > 0.62 && ec(q, P) > 0.075 && L(q) > L(P) - 0.2
  // seulement s'il est entouré de peau : un visage blanc, lui, va jusqu'au bord de la case
  const bl = new Uint8Array(W * H), vb = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) {
    if (vb[i] || !gris(c(i))) continue
    const m = [i]; vb[i] = 1; let bord = false
    for (let k = 0; k < m.length; k++) { const a = m[k], x = a % W, y = (a - x) / W, bx = x % cx, by = y % cy; if (bx < 1 || bx >= cx - 1 || by < 1 || by >= cy - 1) bord = true; for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (u < 0 || v < 0 || u >= W || v >= H) continue; const j = v * W + u; if (!vb[j] && gris(c(j))) { vb[j] = 1; m.push(j) } } }
    if (!bord) for (const a of m) bl[a] = 1
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const bx = x % cx, by = y % cy; if (bx > 0 && bx < cx - 1 && by > 0 && by < cy - 1) continue
    const i = y * W + x, q = c(i); if (rouge(q) || L(q) < noir) continue
    if (bl[i]) continue
    if (ec(q, peau) < 0.22 || (nb.get(cle(q)) ?? 0) > W * H * 0.05) { if (!out[i]) { out[i] = 255; pile.push(i) } }
  }
  while (pile.length) {
    const i = pile.pop()!, x = i % W, y = (i - x) / W, q = c(i)
    for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (a < 0 || b < 0 || a >= W || b >= H) continue; const j = b * W + a; if (out[j]) continue; const r = c(j); if ((ec(q, r) < 0.09 || (L(r) < L(q) && L(r) < 0.45 && ec(q, r) < 0.24 && (nb.get(cle(r)) ?? 0) > W * H * 0.03 && ec(q.map((v) => v / Math.max(L(q), 0.05)), r.map((v) => v / Math.max(L(r), 0.05))) < 0.16)) && !bl[j] && !rouge(r) && L(r) > noir) { out[j] = 255; pile.push(j) } }
  }
  // un trait seul (paupière fermée, sourcil, sourire) n'a pas le brillant d'un œil
  const rg = new Uint8Array(W * H * 2), vu = new Uint8Array(W * H)
  for (let i = 0; i < W * H; i++) {
    rg[i * 2] = out[i]
    if (out[i] || vu[i]) continue
    const m = [i]; vu[i] = 1; let clair = 0
    for (let k = 0; k < m.length; k++) { const a = m[k], x = a % W, y = (a - x) / W, q = c(a); if (L(q) > 0.45 || Math.max(...q) - Math.min(...q) > 0.35) clair++; for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (u < 0 || v < 0 || u >= W || v >= H) continue; const j = v * W + u; if (!out[j] && !vu[j]) { vu[j] = 1; m.push(j) } } }
    if (clair < m.length * 0.06 && m.length < W * H * 0.06) for (const a of m) rg[a * 2 + 1] = 255
  }
  return rg
}
