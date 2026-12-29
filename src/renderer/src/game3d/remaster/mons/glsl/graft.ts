// Greffe des matières refaites sur le nuanceur de la console, et ses variantes (corps, couches, paroi du fond).
import type { Program } from '../../../glcore'
import { MON_ATTRIBUTES } from '../../../shaders'
import { COMMUN, GOUTTES } from './common'
import { LUMIERE } from './light'
import { surfaceStart } from './surface'
import { surfaceEnd } from './surfaceEnd'
import { SHELLS } from '../shells'

export interface Surface {
  type: string
  eye: boolean
  mouth: boolean
  paras: boolean
  /** numéro de l'espèce quand une pierre est peinte sur le corps, 0 sinon */
  gem: number
  bigGem: boolean
}

export interface Variants {
  body: Program
  /** couches de fourrure, de coton ou de fumée */
  shell: Program | null
  /** paroi du fond d'une gelée ou d'un cristal */
  back: Program | null
}

type Compile = (key: string, vs: string, fs: string, attributes: string[]) => Program

/** niveau de détail validé */
const N = 3

function fragment(fs: string, eye: boolean, mouth: boolean): string {
  let s = fs.replace('void main(){', () => COMMUN + GOUTTES + 'uniform mat4 uVue;\nvoid main(){')
  s = s.replace('vec3 V=normalize(-vPos);', () => surfaceStart(N, eye, mouth) + surfaceEnd(N, eye, mouth) + 'vec3 V=normalize(-vPos);')
  // les étages de la ROM ne donnent que la couleur (et ses zones d'ombre), sans lumière plate
  s = s.replace(/vec4 spec=vec4\(toon,rim\*0\.32,toon,1\.0-nv\);/, 'vec4 spec=vec4(1.0,0.0,1.0,0.0);diff=vec4(1.0);')
  const end = s.lastIndexOf('o=vec4(mix(color,uFlash')
  s = s.slice(0, s.indexOf('color*=uTint;')) + LUMIERE(N, eye) + 'color*=uTint;' + s.slice(end)
  return s.slice(0, s.lastIndexOf('}')) + 'if(uPoil>0.0)o.a=poilA;if(uChitine>0.5&&uAile>0.5)o.a=vAl*smoothstep(0.0,0.25,o.a);if(uSpectre>0.5||uGelee>0.5||uCristal>0.5)o.a=uCalque>0.5&&uCristal<0.5?o.a*(uGelee>0.5?mix(1.0,0.55,vJ):1.0):vAl;}'
}

function vertex(vs: string): string {
  return vs
    .replace('in vec3 aPos,aNormal,aTangent;', 'in vec3 aPos,aNormal;in vec4 aTangent;uniform mat4 uLumiere;uniform float uPoil,uLong,uPlume,uCarte,uRentre,uSpectre,uT;out vec3 vRest,vWorldL;out float vThin,vNuV;')
    .replace(/dot\((a|c|d)\.xyz,aTangent\)/g, 'dot($1.xyz,aTangent.xyz)')
    .replace('skin(p,n,t);', 'skin(p,n,t);if(uPlume>0.5&&uCarte<0.5)p-=normalize(n)*uRentre*smoothstep(0.5,1.0,aColor.r);if(uPoil>0.0&&uSpectre>0.5){vec3 u=normalize(n);float o1=sin(aPos.y*0.09+uT*1.3+aPos.x*0.05),o2=cos(aPos.y*0.07-uT*1.1+aPos.z*0.06);p+=(u*uPoil*0.75+(vec3(0.0,0.9,0.0)+vec3(o1,0.0,o2)*0.35)*uPoil*uPoil)*uLong;}else if(uPoil>0.0){vec3 u=normalize(n),g=vec3(0.0,-1.0,-0.35);g-=u*dot(u,g);float court=mix(0.34,1.0,aColor.r)*mix(1.0,0.5,step(aColor.r,0.5)*smoothstep(0.2,0.8,aNormal.z));p+=(u*uPoil+g*uPoil*uPoil*0.75)*uLong*court*smoothstep(0.02,0.3,aTangent.w+0.12)*step(aTangent.w,1.05);}')
    .replace('vRestT=aTangent;', 'vRestT=aTangent.xyz;vRest=aPos;vNuV=clamp(aTangent.w/10.0,0.0,1.0);vThin=aTangent.w>9.95?aTangent.w-10.0:aTangent.w>1.05?1.0:aTangent.w;vWorldL=(uLumiere*uModel*vec4(p,1.0)).xyz;')
}

/** réglages constants d'une matière : seuls les calculs utiles restent dans le programme */
function constants(s: Surface, gem: boolean): Record<string, string> {
  const t = s.type
  const on = (b: boolean, v = '1.0'): string => (b ? v : '0.0')
  return {
    uRoche: on(t === 'roche' || t === 'bloc'),
    uEau: on(t === 'humide' || t === 'langue'),
    uMetal: on(t === 'metal'),
    uChitine: on(t === 'carapace'),
    uPlante: on(t === 'plante' || t === 'tige', t === 'tige' ? '2.0' : '1.0'),
    uSpectre: on(t === 'spectre'),
    uLangue: on(t === 'langue'),
    uLave: on(t === 'lave'),
    uLampe: on(t === 'lampe'),
    uCoton: on(t === 'coton'),
    uGelee: on(t === 'gelee'),
    uCristal: on(t === 'cristal'),
    uPeauN: on(t === 'peau' || t === 'lisse' || t === 'cuir', t === 'peau' ? '1.0' : t === 'cuir' ? '3.0' : '2.0'),
    uTissu: on(t === 'tissu'),
    uPapil: on(t === 'papillon'),
    uObjet: on(t === 'objet'),
    uJoyau: on(t === 'joyau' || gem, gem ? (s.gem === 302 ? '2.4' : '2.0') : s.bigGem ? '3.0' : '1.0'),
    uBois: on(t === 'bois'),
    uFourrure: on(t === 'fourrure' || t === 'coton'),
    uPlume: on(t === 'plumes')
  }
}

export function graft(compile: Compile, vs: string, fs: string, s: Surface): Variants {
  const gem = !!s.gem && !s.eye && !s.mouth
  const fixed = constants(s, gem)
  const set = /\b(uRoche|uEau|uMetal|uChitine|uPlante|uSpectre|uGelee|uCristal|uFourrure|uPlume|uPeauN|uTissu|uPapil|uObjet|uJoyau|uBois),?/g
  let src = fragment(fs, s.eye, s.mouth).replace(/uniform [^;]*;/g, (l) => (l.startsWith('uniform float') ? l.replace(set, '').replace(/,;/, ';').replace(/uniform float ;/, '') : l))
  src = src.replace(/(precision highp float;)/, (l) => l + Object.entries(fixed).map(([k, v]) => `const float ${k}=${v};`).join(''))
  if (s.paras) src = src.replace('/*PARAS*/', 'albedo=mix(albedo,vec3(0.015),smoothstep(0.90,0.945,dot(normalize(N),normalize(-vPos))));')
  const v = vertex(vs)
  const key = `refait/${fs}/${s.type}/${s.eye}${s.mouth}${s.paras}${gem && s.gem}${s.bigGem}`
  const freeze = (x: string, shell: boolean): string => x.replace(/uPoil>0\.0/g, String(shell)).replace(/uPoil<=0\.0/g, String(!shell))
  const body = compile(key, v, freeze(src, false), MON_ATTRIBUTES)
  const shell = SHELLS[s.type] ? compile(key + '/couche', v, freeze(src, true), MON_ATTRIBUTES) : null
  const back = /gelee|cristal/.test(s.type)
    ? compile(
        key + '/fond',
        v,
        freeze(src, false)
          .replace(/gl_FrontFacing/g, 'false')
          .replace('i<12;i++){vec3 q=p+d0*(0.008+float(i)*0.016)', 'i<5;i++){vec3 q=p+d0*(0.008+float(i)*0.038)')
          .replace('att*0.30*', 'att*0.72*')
          .replace('att*=0.90', 'att*=0.77')
          .replace(/(b1|b2|bu)=bulles\(/g, '$1=SANS(')
          .replace('precision highp float;', 'precision highp float;\n#define SANS(a,b,c,d,e) vec2(0.0)\n')
          .replace('?10:12;', '?10:4;')
          .replace(/'0\.075,14'/, '0.075,5'),
        MON_ATTRIBUTES
      )
    : null
  return { body, shell, back }
}
