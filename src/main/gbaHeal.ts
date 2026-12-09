import type { Reader } from './gbaMaps'

// Lieux de soin (là où on se réveille après une défaite) et argent perdu selon les badges, retrouvés par leur structure :
// - lieux : entrées de 8 octets (groupe, carte, x, y en 16 bits), les villes de Kanto (groupe 3, cartes 0, 1, 2, 3, 4...) d'abord ;
//   le numéro de lieu (setrespawn) est la position + 1 (vérifié : 1 = Bourg Palette en (6, 8)) ;
// - multiplicateurs : la suite d'octets 2, 4, 6, 9, 12, 16, 20, 25, 30 (0 à 8 badges), unique dans la ROM.
export interface HealInfo {
  heal: { group: number; map: number; x: number; y: number }[]
  mult: number[]
}

export function extractHeal(r: Reader): HealInfo | null {
  let heal: HealInfo['heal'] = []
  for (let o = 0; o + 8 * 12 < r.rom.length; o += 2) {
    let ok = true
    for (let k = 0; k < 5 && ok; k++) ok = r.u8(o + k * 8) === 3 && r.u8(o + k * 8 + 1) === k
    if (!ok) continue
    heal = []
    for (let k = 0; k < 40; k++) {
      const b = o + k * 8
      const g = r.u8(b)
      const x = r.u16(b + 2)
      const y = r.u16(b + 4)
      if (g === 0 || g > 60 || r.u8(b + 1) > 120 || x > 255 || y > 255) break
      heal.push({ group: g, map: r.u8(b + 1), x, y })
    }
    break
  }
  if (heal.length === 0) return null
  const sig = Buffer.from([2, 4, 6, 9, 12, 16, 20, 25, 30])
  const at = r.rom.indexOf(sig)
  const mult = at >= 0 ? [...sig] : [2, 4, 6, 9, 12, 16, 20, 25, 30]
  return { heal, mult }
}

// Argent perdu : niveau le plus haut de l'équipe x multiplicateur selon le nombre de badges (limité à l'argent possédé).
export function moneyLost(info: HealInfo | null, badges: number, topLevel: number, money: number): number {
  const m = info?.mult[Math.min(badges, 8)] ?? 2
  return Math.min(money, topLevel * m)
}
