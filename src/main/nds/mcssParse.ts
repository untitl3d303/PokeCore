// Lecture des marionnettes de combat (archive a/0/0/4) : 20 fichiers par groupe d'espèce.
//   0/1 image seule (96x96) mâle/femelle   2/3 feuille de pièces 256x128 de face
//   4 cellules (OAM, inutile) 5 mouvements 6 multi-cellules 7 animations de pose 8 infos (quads)
//   9..17 idem pour le dos   18/19 palette normale / chromatique
import type { NdsRom } from './ndsRom'
import { unpacked } from './ndsRom'
import type { Puppet, PuppetNode, PuppetSeq } from '../../shared/mcss'

export interface PuppetOptions {
  back?: boolean
  /** Les données de mouvement sont communes aux deux sexes : seule la feuille d'image change (voir puppetSheetFile). */
  female?: boolean
}

/** Numéros (dans l'archive) de la feuille de pièces et de la palette d'un groupe. */
export function puppetSheetFile(num: number, o: PuppetOptions = {}): { sheet: number; female: number; pal: number; shiny: number } {
  const b = num * 20 + (o.back ? 9 : 0)
  return { sheet: b + 2, female: b + 3, pal: num * 20 + 18, shiny: num * 20 + 19 }
}

// Premier bloc de données d'un fichier Nitro : octets après son en-tête de bloc de 8 octets.
const bank = (b: Buffer): Buffer => b.subarray(24, 16 + b.readUInt32LE(20))

// Fichier d'animation (mouvement ou multi-cellules) -> séquences.
function readAnims(b: Buffer): PuppetSeq[] {
  const d = bank(b)
  const count = d.readUInt16LE(0)
  const seqBase = d.readUInt32LE(4)
  const frameBase = d.readUInt32LE(8)
  const contentBase = d.readUInt32LE(12)
  const seqs: PuppetSeq[] = []
  for (let i = 0; i < count; i++) {
    const o = seqBase + 16 * i
    const n = d.readUInt16LE(o)
    const ls = d.readUInt16LE(o + 2)
    const type = d.readUInt16LE(o + 4) // 0 index, 1 index+srt, 2 index+t
    const mode = d.readUInt32LE(o + 8)
    const at = d.readUInt32LE(o + 12)
    const f: number[][] = []
    for (let j = 0; j < n; j++) {
      const fo = frameBase + at + 8 * j
      const dur = d.readUInt16LE(fo + 4)
      const c = contentBase + d.readUInt32LE(fo)
      const idx = d.readUInt16LE(c)
      if (type === 0) f.push([dur, idx])
      else if (type === 2) f.push([dur, idx, d.readInt16LE(c + 4), d.readInt16LE(c + 6)])
      else
        f.push([
          dur, idx, d.readInt16LE(c + 12), d.readInt16LE(c + 14),
          d.readUInt16LE(c + 2), d.readInt32LE(c + 4) / 4096, d.readInt32LE(c + 8) / 4096,
        ])
    }
    // modes du fichier : 1 une fois, 2 boucle, 3 aller-retour, 4 aller-retour en boucle
    const m = ({ 1: 0, 2: 1, 3: 2, 4: 3 } as Record<number, 0 | 1 | 2 | 3>)[mode] ?? 0
    seqs.push({ m, ls, f })
  }
  return seqs
}

function readMultiCells(b: Buffer): PuppetNode[][] {
  const d = bank(b)
  const count = d.readUInt16LE(0)
  const cellOff = d.readUInt32LE(4)
  const nodeOff = d.readUInt32LE(8)
  const out: PuppetNode[][] = []
  for (let i = 0; i < count; i++) {
    const n = d.readUInt16LE(cellOff + 8 * i)
    const at = d.readUInt32LE(cellOff + 8 * i + 4)
    const nodes: PuppetNode[] = []
    for (let j = 0; j < n; j++) {
      const o = nodeOff + at + 8 * j
      const attr = d.readUInt16LE(o + 6)
      nodes.push([d.readUInt16LE(o), d.readInt16LE(o + 2), d.readInt16LE(o + 4), attr >> 8, attr & 15])
    }
    out.push(nodes)
  }
  return out
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000

/** Marionnette d'un groupe d'espèce (numéro = groupe dans l'archive) ; null si le groupe n'en a pas. */
export function readPuppet(rom: NdsRom, num: number, o: PuppetOptions = {}): Puppet | null {
  const g = rom.narc('a/0/0/4')
  const base = num * 20 + (o.back ? 9 : 0)
  const files = [4, 5, 6, 7, 8].map((k) => g[base + k])
  if (files.some((f) => !f || f.length < 32)) return null
  try {
    const info = files[4]
    const count = info.readUInt32LE(0)
    const cellsRaw: number[][] = []
    for (let i = 0; i < count; i++) {
      const v: number[] = []
      for (let k = 0; k < 12; k++) v.push(info.readInt32LE(12 + 48 * i + 4 * k))
      // x,y : 256e de pixel ; largeur, hauteur, s, t : 4096e de pixel (vérifié sur les images)
      cellsRaw.push([v[0] / 256, v[1] / 256, v[2] / 4096, v[3] / 4096, v[4] / 4096, v[5] / 4096,
        v[6] / 256, v[7] / 256, v[8] / 4096, v[9] / 4096, v[10] / 4096, v[11] / 4096].map(r3))
    }
    const anims = readAnims(unpacked(files[1]))
    const mcs = readMultiCells(files[2])
    const [multi, pose] = readAnims(files[3])
    // après les cellules : nombre de nœuds qui bougent pendant la pause entre deux boucles (255 = pas de pause), puis leurs numéros
    const tail = 12 + 48 * count
    const restNodes = info[tail] ?? 255
    if (!multi || !multi.f.length) return null
    // On ne garde que ce que l'animation de repos atteint, en renumérotant.
    const mcMap = new Map<number, number>()
    const seqMap = new Map<number, number>()
    const cellMap = new Map<number, number>()
    const outMcs: PuppetNode[][] = []
    const outAnims: PuppetSeq[] = []
    const outCells: number[][] = []
    const useMc = (i: number): number => {
      let r = mcMap.get(i)
      if (r !== undefined) return r
      r = outMcs.length
      mcMap.set(i, r)
      const nodes: PuppetNode[] = []
      outMcs.push(nodes)
      for (const nd of mcs[i] ?? []) nodes.push([useSeq(nd[0]), nd[1], nd[2], nd[3], nd[4]])
      return r
    }
    const useSeq = (i: number): number => {
      let r = seqMap.get(i)
      if (r !== undefined) return r
      r = outAnims.length
      seqMap.set(i, r)
      const s = anims[i] ?? { m: 0 as const, ls: 0, f: [] }
      const copy: PuppetSeq = { m: s.m, ls: s.ls, f: [] }
      outAnims.push(copy)
      for (const fr of s.f) {
        const ci = fr[1]
        let c = cellMap.get(ci)
        if (c === undefined) {
          c = outCells.length
          cellMap.set(ci, c)
          outCells.push(cellsRaw[ci] ?? [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
        }
        copy.f.push([fr[0], c, ...fr.slice(2)])
      }
      return r
    }
    const useMulti = (s: PuppetSeq): PuppetSeq => ({ m: s.m, ls: s.ls, f: s.f.map((fr) => [fr[0], useMc(fr[1]), ...fr.slice(2)]) })
    const outMulti = useMulti(multi)
    const rest = restNodes === 255
      ? { restart: true }
      : { rest: { nodes: [...info.subarray(tail + 2, tail + 2 + restNodes)], ...(pose?.f.length ? { pose: useMulti(pose) } : {}) } }
    return {
      w: info.readUInt16LE(4), h: info.readUInt16LE(6), ox: info.readInt16LE(8), oy: info.readInt16LE(10),
      cells: outCells, anims: outAnims, mcs: outMcs, multi: outMulti, ...rest,
    }
  } catch {
    return null
  }
}
