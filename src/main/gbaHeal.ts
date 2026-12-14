import type { Reader } from './gbaMaps'

// Lieux de soin (là où on se réveille après une défaite) et argent perdu selon les badges, retrouvés par leur structure :
// - lieux : entrées de 8 octets (groupe, carte, x, y en 16 bits), les villes de Kanto (groupe 3, cartes 0, 1, 2, 3, 4...) d'abord ;
//   le numéro de lieu (setrespawn) est la position + 1 (vérifié : 1 = Bourg Palette en (6, 8)) ;
// - multiplicateurs : la suite d'octets 2, 4, 6, 9, 12, 16, 20, 25, 30 (0 à 8 badges), unique dans la ROM.
// Émeraude : mêmes entrées de 8 octets ; les 2 chambres du héros (groupe 1) puis les villes de Hoenn (groupe 0, cartes 0, 1, 2...) ;
// pas de table de multiplicateurs : le jeu enlève la moitié de l'argent (half).
export interface HealInfo {
  heal: { group: number; map: number; x: number; y: number }[]
  mult: number[]
  half?: boolean
}

// size : taille d'une entrée ; skip : entrées avant les villes ; group : groupe des villes (cartes 0, 1, 2, 3, 4 à la suite).
const LAYOUTS = [
  { size: 8, skip: 0, group: 3 },
  { size: 8, skip: 2, group: 0 }
]

export function extractHeal(r: Reader): HealInfo | null {
  let heal: HealInfo['heal'] = []
  for (const L of LAYOUTS) {
    for (let o = L.skip * L.size; o + L.size * 12 < r.rom.length && heal.length === 0; o += 2) {
      let ok = true
      for (let k = 0; k < 5 && ok; k++) ok = r.u8(o + k * L.size) === L.group && r.u8(o + k * L.size + 1) === k && r.u16(o + k * L.size + 2) < 256
      if (!ok) continue
      for (let k = 0; k < 40; k++) {
        const b = o - L.skip * L.size + k * L.size
        const g = r.u8(b)
        const x = r.u16(b + 2)
        const y = r.u16(b + 4)
        if ((g === 0 && L.group !== 0) || g > 60 || r.u8(b + 1) > 120 || x > 255 || y > 255 || (x === 0 && y === 0)) break
        heal.push({ group: g, map: r.u8(b + 1), x, y })
      }
      if (heal.length < 8) heal = []
    }
    if (heal.length > 0) break
  }
  if (heal.length === 0) return null
  const sig = Buffer.from([2, 4, 6, 9, 12, 16, 20, 25, 30])
  const at = r.rom.indexOf(sig)
  return at >= 0 ? { heal, mult: [...sig] } : { heal, mult: [], half: true }
}

// Argent perdu : niveau le plus haut de l'équipe x multiplicateur selon le nombre de badges (limité à l'argent possédé) ;
// Émeraude : la moitié de l'argent.
export function moneyLost(info: HealInfo | null, badges: number, topLevel: number, money: number): number {
  if (info?.half) return Math.floor(money / 2)
  const m = info?.mult[Math.min(badges, 8)] ?? 2
  return Math.min(money, topLevel * m)
}
