// Les deux programmes du décor 3D d'Unys. Sommets : position, texture (texels), couleur (ou normale d'un sommet éclairé),
// fiche de la texture, pose, puis animation et drapeaux (shared/ds3d/fieldPack). La lumière se calcule par sommet comme la
// console (émission + diffus, ambiant, reflet de chaque lumière) ; le brouillard suit la profondeur de la console.

export const FIELD_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aCol;
layout(location=3) in uvec4 aTex; layout(location=4) in vec3 aAt; layout(location=5) in uvec3 aExtra;
uniform mat4 uView;
uniform vec3 uLight[4]; uniform vec3 uDir[4];
uniform vec3 uMat[4]; // diffus, ambiant, reflet, émission (0-31)
uniform vec4 uShift[25]; uniform ivec4 uSpot[25];
out highp vec2 vUv; out vec4 vCol; flat out uvec4 vTex; flat out uint vFog; flat out float vId; out highp float vDist;
const vec3 VIEW = vec3(0.0, -0.707107, -0.707107); // le regard de l'image à plat
vec3 lit(vec3 n, uint mask) {
  vec3 c = uMat[3];
  for (int i = 0; i < 4; i++) {
    if ((mask & (1u << uint(i))) == 0u) continue;
    float d = max(0.0, -dot(uDir[i], n));
    vec3 h = uDir[i] + VIEW;
    float l = length(h);
    float s = max(0.0, -dot(h, n) / (l > 0.0 ? l : 1.0));
    s = max(0.0, 2.0 * s * s - 1.0);
    c += uLight[i] * (uMat[0] * d + uMat[1] + uMat[2] * s) / 31.0;
  }
  return min(c, vec3(31.0)) / 31.0;
}
void main() {
  gl_Position = uView * vec4(aPos + aAt, 1.0);
  vDist = gl_Position.w;
  uint flags = aExtra.y;
  vCol = (flags & 16u) != 0u ? vec4(lit((aCol.rgb * 255.0 - 128.0) / 127.0, flags & 15u), aCol.a) : aCol;
  vFog = flags & 32u;
  vId = float(aExtra.z) / 255.0;
  vUv = aUv;
  vTex = aTex;
  if (aExtra.x != 0u) {
    vec4 k = uShift[aExtra.x];
    vUv = aUv * k.xy + k.zw;
    ivec4 p = uSpot[aExtra.x];
    if (p.w != 0) vTex.xyz = uvec3(p.xyz);
  }
}`

// texture lue au pixel près (jamais lissée), répétée ou étirée comme la console ; uSolid : 1 = pixels pleins, 0 = les autres
export const FIELD_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
in highp vec2 vUv; in vec4 vCol; flat in uvec4 vTex; flat in uint vFog; flat in float vId; in highp float vDist;
uniform sampler2DArray uTex; uniform float uSolid; uniform float uIds; // 1 : l'alpha des pixels pleins porte l'identifiant
uniform vec4 uFog; // début, largeur d'un pas (0 : pas de brouillard), 1 = profondeur en distance
uniform vec3 uFogColor;
out vec4 o;
int wrap(float t, int size, uint mode) {
  int k = int(floor(t + 0.0001));
  if (mode == 0u) return clamp(k, 0, size - 1);
  if (mode == 1u) return k & (size - 1);
  k &= size * 2 - 1;
  return k < size ? k : size * 2 - 1 - k;
}
void main() {
  uint f = vTex.w;
  uint cull = (f >> 12) & 3u;
  if ((cull & (gl_FrontFacing ? 2u : 1u)) == 0u) discard;
  vec4 c = vCol;
  if ((f >> 14) != 0u) {
    int w = 1 << int(f & 15u);
    int h = 1 << int((f >> 4) & 15u);
    c *= texelFetch(uTex, ivec3(int(vTex.x) + wrap(vUv.x, w, (f >> 8) & 3u), int(vTex.y) + wrap(vUv.y, h, (f >> 10) & 3u), int(vTex.z)), 0);
  }
  if (c.a <= 0.0 || (c.a >= 0.999) != (uSolid > 0.5)) discard;
  if (vFog != 0u && uFog.y > 0.0) {
    float depth = uFog.z > 0.5 ? vDist * 8.0 : gl_FragCoord.z * 32768.0;
    float t = clamp((depth - uFog.x) / uFog.y, 0.0, 31.0) * 4.125;
    c.rgb = mix(c.rgb, uFogColor, t >= 127.0 ? 1.0 : t / 128.0);
  }
  o = vec4(c.rgb * c.a, uIds > 0.5 && uSolid > 0.5 ? vId : c.a);
}`

// panneaux : teinte et brouillard des personnages (la console les éclaire et les noie comme le décor)
export const PANEL_VS = `#version 300 es
layout(location=0) in vec4 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec4 aCol;
out vec2 vUv; out vec4 vCol; out highp float vDist;
void main() { gl_Position = aPos; vDist = aPos.w; vUv = aUv; vCol = aCol; }`
export const PANEL_FS = `#version 300 es
precision highp float;
in vec2 vUv; in vec4 vCol; in highp float vDist;
uniform sampler2D uTex; uniform vec3 uTint; uniform vec4 uFog; uniform vec3 uFogColor;
out vec4 o;
void main() {
  vec4 c = texture(uTex, vUv) * vCol;
  if (c.a < 0.02) discard;
  c.rgb *= uTint;
  if (uFog.y > 0.0) {
    float depth = uFog.z > 0.5 ? vDist * 8.0 : gl_FragCoord.z * 32768.0;
    float t = clamp((depth - uFog.x) / uFog.y, 0.0, 31.0) * 4.125;
    c.rgb = mix(c.rgb, uFogColor, t >= 127.0 ? 1.0 : t / 128.0);
  }
  o = vec4(c.rgb * c.a, c.a);
}`
