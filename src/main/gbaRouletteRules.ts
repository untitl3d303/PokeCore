// Règles et réglages de la roulette lus dans les tables de la ROM, citées par le code du jeu (pointeurs de la grappe).
// Chaque table est reconnue par sa forme (jamais par une adresse) ; disposition des champs = celle des structures du jeu :
// - sélections de la grille : 20 x 20 octets (n° du sprite d'icône, multiplicateur de base, x, y, segment, drapeau 32 bits,
//   cases couvertes 32 bits, couleurs qui clignotent 16 bits) ; la 1re vaut 0xFF (aucune) ;
// - cases de la roue : 12 x 8 octets (2 n° inutilisés, case de la grille, drapeau 32 bits = 1 << case) ;
// - mises minimum : 4 octets (gauche, droite, promos) puis 2 tables de 32 octets (mise, distance de bille haute / basse, vitesse et délai de la roue, parachute des monstres, bille : voir RouletteTable) ;
// - clignotements : 13 + 3 x 8 octets (couleur, n° de couleur, nombre, délai, pas, cycles) ;
// - multiplicateurs : 5 octets croissants commençant par 0 ; fenêtre de texte : 8 octets juste avant les sélections ; fonds : 3 x 4 octets
//   juste avant la fenêtre.
// Petites constantes seulement dans le code (non lues ici, dites au chef) : GetMultiplier choisit parmi ces 5 valeurs selon
// colonne / ligne / case ; 6 billes par manche ; roue 3 couleurs x 4 monstres.
import type { CodeCluster } from '@shared/romCluster'
import type { RouletteFlash, RouletteRules, RouletteSelection, RouletteSlot, RouletteTable } from '@shared/rouletteTypes'
import type { Reader } from './gbaMaps'

const SEL = 20
const SLOT = 8
const TABLE = 32
const FLASH = 8

export interface RouletteLayout {
  rules: RouletteRules
  textBox: { left: number; top: number; width: number; height: number; palette: number }
  bgPriority: number[]
  bgDepth8: boolean[] // fond en 256 couleurs (la roue)
}

function findFlash(r: Reader, cl: CodeCluster): number | null {
  for (const p of cl.data) {
    const o = r.off(p)
    const ok = Array.from({ length: 13 }, (_, i) => o + i * FLASH).every((q, i) => (i === 12 || r.u16(q) === 0x8000) && r.u8(q + 6) === 0xff && r.u8(q + 4) >= 1)
    const icons = Array.from({ length: 3 }, (_, i) => o + (13 + i) * FLASH).every((q) => r.u16(q) !== 0x8000 && r.u8(q + 4) === 5)
    if (ok && icons) return p
  }
  return null
}

const flash = (r: Reader, o: number): RouletteFlash => ({ color: r.u16(o), paletteOffset: r.u16(o + 2), numColors: r.u8(o + 4), delay: r.u8(o + 5), numFadeCycles: r.u8(o + 7) & 31 })

export function readRouletteRules(r: Reader, cl: CodeCluster): RouletteLayout | null {
  const data = [...cl.data].sort((a, b) => a - b)
  const sel = data.find((p) => {
    const o = r.off(p)
    if (r.u8(o) !== 0xff) return false
    const e = (i: number): number => o + i * SEL
    return Array.from({ length: SEL }, (_, i) => i).every((i) => {
      if (i === 0) return r.u32(e(0) + 8) === 0
      const bm = r.u8(e(i) + 1) & 15
      const flag = r.u32(e(i) + 8)
      return [3, 4, 12].includes(bm) && flag !== 0 && (flag & (flag - 1)) === 0 && r.u8(e(i)) < 24
    })
  })
  if (sel === undefined) return null
  const slotsAt = data.find((p) => {
    const o = r.off(p)
    return Array.from({ length: 12 }, (_, i) => i).every((i) => r.u8(o + i * SLOT) === i && r.u8(o + i * SLOT + 2) > 5 && r.u32(o + i * SLOT + 4) === 1 << r.u8(o + i * SLOT + 2))
  })
  const minBetsAt = data.find((p) => {
    const o = r.off(p)
    const b = [0, 1, 2, 3].map((i) => r.u8(o + i))
    return b[0] === b[2] && b[1] > b[0] && b[3] > b[1] && b[3] <= 12 && b[0] >= 1 && r.u8(o + 4) === b[0] && r.u8(o + 4 + TABLE) === b[1]
  })
  const multAt = data.find((p) => {
    const o = r.off(p)
    const m = [0, 1, 2, 3, 4].map((i) => r.u8(o + i))
    return m[0] === 0 && m.every((v, i) => i === 0 || v > m[i - 1]) && m[4] <= 50 && r.u8(o + 5) === 0
  })
  const flashAt = findFlash(r, cl)
  if (slotsAt === undefined || minBetsAt === undefined || multAt === undefined || flashAt === null) return null
  const so = r.off(sel)
  const selections: RouletteSelection[] = Array.from({ length: SEL }, (_, i) => {
    const o = so + i * SEL
    return { iconSprite: r.u8(o), baseMultiplier: r.u8(o + 1) & 15, x: r.u8(o + 3), y: r.u8(o + 4), tilemapOffset: r.u8(o + 6), flag: r.u32(o + 8), inSelection: r.u32(o + 12), flash: r.u16(o + 16) }
  })
  const slots: RouletteSlot[] = Array.from({ length: 12 }, (_, i) => {
    const o = r.off(slotsAt) + i * SLOT
    return { square: r.u8(o + 2), flag: r.u32(o + 4) }
  })
  const mo = r.off(minBetsAt)
  const tables: RouletteTable[] = [0, 1].map((k) => {
    const o = mo + 4 + k * TABLE
    return {
      minBet: r.u8(o), randDistanceHigh: r.u8(o + 1), randDistanceLow: r.u8(o + 2), wheelSpeed: r.u8(o + 3), wheelDelay: r.u8(o + 4),
      shroomish: { startAngle: r.u16(o + 8), dropAngle: r.u16(o + 10), fallSlowdown: r.u16(o + 12) },
      taillow: { baseDropDelay: r.u16(o + 16), rightStartAngle: r.u16(o + 18), leftStartAngle: r.u16(o + 20) },
      ballSpeed: r.u16(o + 24), baseTravelDist: r.u16(o + 26), var1C: Buffer.from(r.rom.subarray(o + 28, o + 32)).readFloatLE(0)
    }
  })
  const fo = r.off(flashAt)
  // fenêtre de texte et fonds : juste avant la liste des sélections (ordre du fichier du jeu)
  const wo = so - 8
  const bgs = [0, 1, 2].map((i) => r.u32(wo - 12 + i * 4))
  if (bgs.some((b, i) => (b & 3) !== i)) return null
  return {
    rules: {
      tableMinBets: [0, 1, 2, 3].map((i) => r.u8(mo + i)),
      tables,
      slots,
      selections,
      multipliers: [0, 1, 2, 3, 4].map((i) => r.u8(r.off(multAt) + i)),
      flashColors: Array.from({ length: 13 }, (_, i) => flash(r, fo + i * FLASH)),
      flashIcons: Array.from({ length: 3 }, (_, i) => flash(r, fo + (13 + i) * FLASH))
    },
    textBox: { left: r.u8(wo + 1), top: r.u8(wo + 2), width: r.u8(wo + 3), height: r.u8(wo + 4), palette: r.u8(wo + 5) },
    bgPriority: bgs.map((b) => (b >> 12) & 3),
    bgDepth8: bgs.map((b) => ((b >> 11) & 1) === 1)
  }
}
