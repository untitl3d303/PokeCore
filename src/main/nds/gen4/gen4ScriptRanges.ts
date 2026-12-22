// Plages des scripts communs : numéro de script >= seuil -> (fichier de scripts, banque de texte).
// Retrouvées dans le code principal par leur forme : une suite de « comparer le numéro à un seuil ; sinon, charger
// (r2 = fichier, r3 = banque) puis retirer le seuil ». Les registres sont suivis instruction par instruction.

export interface ScriptRange {
  from: number
  file: number
  bank: number
}

const MIN_CHAIN = 20 // la vraie suite en a une trentaine

interface Regs {
  [r: number]: number | undefined
}

// Applique une instruction simple aux registres connus ; faux si elle n'est pas du calcul de constantes.
function step(code: Buffer, o: number, h: number, r: Regs): boolean {
  const d8 = (h >> 8) & 7
  const imm = h & 255
  if ((h & 0xf800) === 0x2000) r[d8] = imm
  else if ((h & 0xf800) === 0x3000) r[d8] = r[d8] === undefined ? undefined : r[d8]! + imm
  else if ((h & 0xf800) === 0x3800) r[d8] = r[d8] === undefined ? undefined : r[d8]! - imm
  else if ((h & 0xf800) === 0x4800) {
    const at = ((o + 4) & ~3) + imm * 4
    r[d8] = at + 4 <= code.length ? code.readUInt32LE(at) : undefined
  } else if ((h & 0xf800) === 0x0000) {
    const v = r[(h >> 3) & 7]
    r[h & 7] = v === undefined ? undefined : (v << ((h >> 6) & 31)) >>> 0
  } else if ((h & 0xf800) === 0x0800) {
    const v = r[(h >> 3) & 7]
    r[h & 7] = v === undefined ? undefined : v >>> ((h >> 6) & 31 || 31)
  } else if ((h & 0xf800) === 0x1800) {
    const a = r[(h >> 3) & 7]
    const b = h & 0x400 ? (h >> 6) & 7 : r[(h >> 6) & 7]
    r[h & 7] = a === undefined || b === undefined ? undefined : h & 0x200 ? a - b : a + b
  } else return false
  return true
}

const isCmpR4 = (h: number): boolean => (h & 0xffc7) === 0x4284 // cmp r4, rN
const isBcc = (h: number): boolean => (h & 0xff00) === 0xd300
const isBl = (a: number, b: number): boolean => (a & 0xf800) === 0xf000 && (b & 0xe800) === 0xe800

// Suit la chaîne à partir d'un « cmp r4, rN » dont le registre est connu.
function walk(code: Buffer, start: number, regs: Regs): ScriptRange[] {
  const out: ScriptRange[] = []
  let o = start
  let r = regs
  for (;;) {
    const h = code.readUInt16LE(o)
    const bcc = code.readUInt16LE(o + 2)
    const from = r[(h >> 3) & 7]
    if (!isCmpR4(h) || !isBcc(bcc) || from === undefined) return out
    const target = o + 6 + ((bcc << 24) >> 24) * 2
    const inside: Regs = { ...r }
    let p = o + 4
    while (p + 4 <= code.length && !isBl(code.readUInt16LE(p), code.readUInt16LE(p + 2))) {
      if (!step(code, p, code.readUInt16LE(p), inside)) return out
      p += 2
    }
    if (inside[2] === undefined || inside[3] === undefined) return out
    out.push({ from, file: inside[2], bank: inside[3] })
    // bloc suivant : mêmes registres qu'au moment du branchement, jusqu'à la comparaison
    o = target
    r = { ...r }
    while (o + 4 <= code.length && !isCmpR4(code.readUInt16LE(o))) {
      if (!step(code, o, code.readUInt16LE(o), r)) return out
      o += 2
    }
    if (o + 4 > code.length) return out
  }
}

/** Les plages, du plus grand seuil au plus petit ; erreur si le code n'en contient pas exactement une suite. */
export function findScriptRanges(code: Buffer): ScriptRange[] {
  const found: ScriptRange[][] = []
  let skipTo = 0
  for (let o = 12; o + 4 <= code.length; o += 2) {
    if (o < skipTo || !isCmpR4(code.readUInt16LE(o)) || !isBcc(code.readUInt16LE(o + 2))) continue
    const regs: Regs = {}
    for (let p = o - 12; p < o; p += 2) step(code, p, code.readUInt16LE(p), regs)
    const chain = walk(code, o, regs)
    if (chain.length >= MIN_CHAIN && chain.every((c, i) => i === 0 || c.from < chain[i - 1].from)) {
      found.push(chain)
      skipTo = o + chain.length * 8 // les maillons suivants sont des suites de la même chaîne
    }
  }
  const longest = Math.max(0, ...found.map((c) => c.length))
  const best = found.filter((c) => c.length === longest)
  if (best.length !== 1) throw new Error(`plages de scripts : ${best.length} candidates au lieu d'une`)
  return best[0]
}
