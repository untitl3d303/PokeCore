// Fragment shader d'une matière de {#Mon}, écrit à partir des étages de mélange lus dans la ROM.
// L'éclairage qui les nourrit (tables de la console non lues) est à nous : voir LIGHTING.
import type { FragmentShader, TevStage } from '../../../shared/n3ds/gfShader'

export interface TevOptions {
  /** texture servant de carte de relief (-1 : aucune) */
  bump: number
  /** constante de matière de chaque étage */
  assign: number[] | null
  alphaTest: { func: number; ref: number } | null
  /** découpe d'un décor : en « Amélioré », bord adouci par l'anticrénelage (alpha vers couverture) */
  coverage?: boolean
  textures: number
  /** décor : la texture i lit son propre jeu de coordonnées, et l’éclairage est neutre */
  stage?: boolean
  /** modèle d'effet : une lampe neutre nourrit les étages qui lisent la lumière (à nous : celle du jeu n'est pas lue) */
  lamp?: boolean
}

const float = (v: number): string => (Number.isInteger(v) ? `${v}.0` : `${v}`)

function source(code: number, constant: string, textures: number): string {
  if (code === 0) return 'vColor'
  if (code === 1) return 'diff'
  if (code === 2) return 'spec'
  if (code >= 3 && code <= 5) return code - 3 < textures ? `t${code - 3}` : 'vec4(0.0)'
  if (code === 13) return 'buf'
  if (code === 14) return constant
  if (code === 15) return 'prev'
  return 'vec4(0.0)'
}

const RGB: Record<number, string> = { 0: 'S.rgb', 1: '(1.0-S.rgb)', 2: 'S.aaa', 3: '(1.0-S.aaa)', 4: 'S.rrr', 5: '(1.0-S.rrr)', 8: 'S.ggg', 9: '(1.0-S.ggg)', 12: 'S.bbb', 13: '(1.0-S.bbb)' }
const ALPHA = ['S.a', '(1.0-S.a)', 'S.r', '(1.0-S.r)', 'S.g', '(1.0-S.g)', 'S.b', '(1.0-S.b)']

function combine(mode: number, [a, b, c]: string[], one: string): string {
  switch (mode) {
    case 1: return `${a}*${b}`
    case 2: return `${a}+${b}`
    case 3: return `${a}+${b}-0.5*${one}`
    case 4: return `mix(${b},${a},${c})`
    case 5: return `${a}-${b}`
    case 6:
    case 7: return `${one}*(4.0*dot(${a}-0.5,${b}-0.5))`
    case 8: return `${a}*${b}+${c}`
    case 9: return `min(${a}+${b},${one})*${c}`
    default: return a
  }
}

export function stageGlsl(stage: TevStage, i: number, options: TevOptions, update: number): string {
  const slot = options.assign?.[i]
  const constant = slot !== undefined && slot < 6 ? `uK[${slot}]` : `vec4(${stage.color.map((c) => float(c / 255)).join(',')})`
  // supposé : sur un {#Mon}, l'alpha du sommet n'entre pas dans les couleurs (la console le met à zéro au repos ; à 1,
  // Léviator vire au blanc et les flammes au rose)
  const from = (k: number): string => (!options.stage && stage.src[k] === 0 && (stage.op[k] === 2 || stage.op[k] === 3) ? 'vec4(0.0)' : source(stage.src[k], constant, options.textures))
  const rgb = [0, 1, 2].map((k) => (RGB[stage.op[k]] ?? 'S.rgb').replace('S', from(k)))
  const alpha = [0, 1, 2].map((k) => (ALPHA[stage.opA[k]] ?? 'S.a').replace('S', source(stage.srcA[k], constant, options.textures)))
  const color = `clamp(${combine(stage.combine, rgb, 'vec3(1.0)')},0.0,1.0)`
  const a = stage.combine === 7 ? 'c.r' : `clamp(${combine(stage.combineA, alpha, '1.0')},0.0,1.0)`
  let out = `{vec3 c=${color};float a=${a};buf=next;prev=clamp(vec4(c*${float(stage.scale)},a*${float(stage.scaleA)}),0.0,1.0);`
  if (i < 4 && update & (1 << i)) out += 'next.rgb=prev.rgb;'
  if (i < 4 && update & (16 << i)) out += 'next.a=prev.a;'
  return out + '}\n'
}

const TEST = ['false', 'true', 'prev.a==R', 'prev.a!=R', 'prev.a<R', 'prev.a<=R', 'prev.a>R', 'prev.a>=R']

/** vrai si la matière est éclairée (sinon : flamme, halo, elle garde sa couleur) */
export function usesLight(shader: FragmentShader): boolean {
  return shader.stages.some((s) => [...s.src, ...s.srcA].some((c) => c === 1 || c === 2))
}

/** aucune couleur ne vient d'une texture : seule la lumière peut donner la forme (épées de Danse-Lames) */
function untextured(shader: FragmentShader): boolean {
  return !shader.stages.some((s) => s.src.slice(0, s.combine === 0 ? 1 : [4, 8, 9].includes(s.combine) ? 3 : 2).some((c) => c >= 3 && c <= 5))
}

export function fragmentGlsl(shader: FragmentShader, options: TevOptions): string {
  const n = options.textures
  const lit = !options.stage && usesLight(shader)
  let body = ''
  for (let i = 0; i < n; i++) body += `vec3 h${i}=vec3(${options.stage && i ? 'vUv' + i : 'vUv'},1.0);vec4 t${i}=texture(uTex${i},vec2(dot(uUvA[${i}],h${i}),dot(uUvB[${i}],h${i})));\n`
  const neutral = options.lamp && untextured(shader)
    ? 'float lit=smoothstep(-0.5,0.6,dot(normalize(vNormal),uLight));vec4 diff=vec4(1.0),spec=vec4(vec3(lit),1.0);\n'
    : 'vec4 diff=vec4(1.0),spec=vec4(0.0,0.0,0.0,1.0);\n'
  body += options.stage ? neutral : LIGHTING(options.bump >= 0 && options.bump < n ? options.bump : -1)
  body += `vec4 prev=vec4(0.0),buf=vec4(0.0),next=uBuffer;\n`
  body += shader.stages.map((s, i) => stageGlsl(s, i, options, shader.bufferUpdate)).join('')
  if (options.alphaTest && options.alphaTest.func !== 1) {
    const test = `if(!(${TEST[options.alphaTest.func].replace('R', float(options.alphaTest.ref / 255))}))discard;`
    // la part du pixel au-dessus du seuil ; le seuil reste celui de la ROM (à la moitié au moins : le contour le plus lisse, et pas de liseré)
    const cover = `float cut=clamp((prev.a-${float(Math.max(0.5, options.alphaTest.ref / 255))})/max(fwidth(prev.a),0.004)+0.5,0.0,1.0);if(cut<=0.0)discard;prev.a=cut;`
    body += options.coverage ? `if(uEnhanced==1){${cover}}else ${test}\n` : `${test}\n`
  }
  return `#version 300 es
precision highp float;
in vec3 vPos,vNormal,vRestN,vRestT,vPoseT;in vec2 vUv,vUv1,vUv2;in vec4 vColor;
layout(location=0) out vec4 o;
uniform sampler2D uTex0,uTex1,uTex2;uniform vec3 uUvA[3],uUvB[3];uniform vec4 uK[6],uBuffer;
uniform vec4 uFlash;uniform vec3 uLight,uTint,uGlowPos,uGlowColor;uniform vec2 uPhong,uRim;uniform float uGlow;uniform int uEnhanced,uMode;
mat3 frame(vec3 n,vec3 t){n=normalize(n);t=normalize(t-n*dot(n,t)+vec3(1e-5,0.0,0.0));return mat3(t,cross(n,t),n);}
void main(){
${body}vec3 color=prev.rgb;
if(uMode==1){o=vec4(0.0,0.0,0.0,smoothstep(0.1,0.9,prev.a));return;}
if(uMode==2){if(prev.a<0.3)discard;o=vec4(0.0);return;}
${lit ? ENHANCE : ''}o=vec4(mix(color,uFlash.rgb,uFlash.a),prev.a);
}
`
}

function LIGHTING(bump: number): string {
  const relief =
    bump < 0
      ? ''
      : `{vec3 map=(t${bump}.rgb*255.0-128.0)/64.0;float len=length(map);
if(len>0.6){map/=len;if(dot(map,normalize(vRestN))>0.25){vec3 local=map*frame(vRestN,vRestT);N=normalize(mix(N,frame(vNormal,vPoseT)*local,uEnhanced==1?0.7:1.0));}}}
`
  return `vec3 N=normalize(vNormal);
${relief}vec3 V=normalize(-vPos);float nv=max(dot(N,V),0.0),nl=dot(N,uLight),nh=max(dot(N,normalize(uLight+V)),0.0);
float toon=uEnhanced==1?smoothstep(-0.14,0.3,nl):clamp((nl-0.02)/0.22,0.0,1.0);
float rim=clamp(uRim.y*pow(1.0-nv,max(uRim.x,1.0)),0.0,1.0);
vec4 diff=vec4(vec3(0.6+0.4*max(nl,0.0)),1.0);
vec4 spec=vec4(toon,rim*0.32,toon,1.0-nv);
`
}

// ce que la qualité « Amélioré » ajoute aux couleurs de la console : dégradé ciel/sol, liseré, lueur d'une flamme
const ENHANCE = `color*=uTint;
if(uEnhanced==1){color*=mix(vec3(0.9,0.87,0.93),vec3(1.02,1.01,1.0),smoothstep(-1.0,1.0,N.y));
float edge=pow(1.0-nv,3.2);color+=edge*(vec3(0.55,0.68,1.0)*0.22*smoothstep(-0.2,0.8,dot(N,normalize(vec3(0.8,0.35,-0.3))))+vec3(1.0,0.82,0.6)*0.07*smoothstep(0.0,0.9,nl));
if(uGlow>0.0){vec3 F=uGlowPos-vPos;float d=length(F);color+=pow(max(1.0-d/uGlow,0.0),2.0)*uGlowColor*(0.15+0.45*max(dot(N,F/max(d,0.001)),0.0))*(color*0.8+0.15);}}
`
