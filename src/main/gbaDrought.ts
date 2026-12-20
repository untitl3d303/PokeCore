// Sécheresse (Émeraude, météo 12) lue dans la ROM : le jeu éclaircit les couleurs avec 6 grandes tables précalculées (4096 couleurs
// chacune : 4 bits par canal en entrée), d'abord table 0 puis jusqu'à la 5 (soleil ardent), qui varient ensuite en vague.
// Les 6 tables se suivent (8 Ko chacune) ; elles sont trouvées par leur forme : 1re rangée (rouge seul qui monte, vert et bleu
// à 0) croissante, 6 tables d'affilée, de plus en plus claires ; la 1re est la première rangée valide de la série.
// On garde la courbe d'un canal (moyenne sur les autres canaux : elles sont presque identiques) : 16 valeurs 0..31 par table.
import type { Reader } from './gbaMaps'
import type { WeatherDrought } from '@shared/weatherMore'

const TABLES = 6
const SIZE = 0x2000
const ROW = 0x20

function firstRow(r: Reader, o: number): boolean {
  const u = (i: number): number => r.u16(o + i * 2)
  let prev = u(0) & 31
  if (u(0) & 0x8000 || ((u(0) >> 5) & 31) > 8 || ((u(0) >> 10) & 31) > 8) return false
  for (let i = 1; i < 16; i++) {
    const v = u(i)
    if (v & 0x8000) return false
    const red = v & 31
    if (red < prev) return false
    prev = red
  }
  return (u(15) & 31) > (u(0) & 31) + 8
}

const curve = (r: Reader, o: number): number[] => {
  const sum = Array<number>(16).fill(0)
  const n = Array<number>(16).fill(0)
  for (let i = 0; i < 4096; i++) {
    const inp = i & 15
    sum[inp] += r.u16(o + i * 2) & 31
    n[inp]++
  }
  return sum.map((s, j) => Math.round(s / n[j]))
}

export function readDrought(r: Reader): WeatherDrought | null {
  const len = r.rom.length
  const ok = (o: number): boolean => {
    for (let k = 0; k < TABLES; k++) if (!firstRow(r, o + k * SIZE)) return false
    return true
  }
  for (let o = 0; o + TABLES * SIZE <= len; o += 2) {
    // cheap rejection : 1re valeur sans bit de poids fort et petite
    if (r.rom[o + 1] & 0x80 || (r.rom[o] & 31) > 8) continue
    if (!ok(o) || ok(o - ROW)) continue
    const curves = Array.from({ length: TABLES }, (_, k) => curve(r, o + k * SIZE))
    // de plus en plus claires, jusqu'à 31 en haut
    const mean = curves.map((c) => c.reduce((a, b) => a + b, 0))
    if (!mean.every((m, i) => i === 0 || m >= mean[i - 1]) || curves.some((c) => c[15] < 30)) continue
    return { curves }
  }
  return null
}
