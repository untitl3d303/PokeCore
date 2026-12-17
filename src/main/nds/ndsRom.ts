// Lecture d'une ROM Nintendo DS : en-tête, arborescence de fichiers (FNT) et positions (FAT).
// La ROM (512 Mo) n'est jamais chargée en entier : chaque fichier interne est lu à la demande.
import { closeSync, openSync, readSync } from 'fs'
import { lzDecompress } from './lz'
import { parseNarc } from './narc'

export interface NdsRom {
  title: string // 12 caractères de l'en-tête
  code: string // code jeu de 4 lettres (IRDF = version blanche 2 française)
  files: ReadonlyMap<string, [start: number, end: number]>
  read(start: number, length: number): Buffer
  file(path: string): Buffer
  narc(path: string): Buffer[] // archive NARC ; gardée en mémoire jusqu'à close()
  close(): void
}

// Liste des fichiers : table des dossiers (8 octets chacun) puis noms, dossier racine = 0xF000.
export function readFileTree(fnt: Buffer, fat: Buffer): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>()
  const walk = (dir: number, path: string, depth: number): void => {
    const e = (dir & 0xfff) * 8
    if (depth > 16 || e + 8 > fnt.length) return
    let o = fnt.readUInt32LE(e)
    let id = fnt.readUInt16LE(e + 4)
    while (o < fnt.length) {
      const t = fnt[o++]
      if (t === 0) return
      const name = fnt.toString('latin1', o, o + (t & 0x7f))
      o += t & 0x7f
      if (t & 0x80) {
        walk(fnt.readUInt16LE(o), `${path}${name}/`, depth + 1)
        o += 2
      } else {
        if (id * 8 + 8 <= fat.length) out.set(path + name, [fat.readUInt32LE(id * 8), fat.readUInt32LE(id * 8 + 4)])
        id++
      }
    }
  }
  walk(0xf000, '', 0)
  return out
}

export function openNds(path: string): NdsRom {
  const fd = openSync(path, 'r')
  const read = (start: number, length: number): Buffer => {
    const b = Buffer.alloc(length)
    const n = readSync(fd, b, 0, length, start)
    return n === length ? b : b.subarray(0, n)
  }
  try {
    const h = read(0, 0x200)
    const files = readFileTree(read(h.readUInt32LE(0x40), h.readUInt32LE(0x44)), read(h.readUInt32LE(0x48), h.readUInt32LE(0x4c)))
    const narcs = new Map<string, Buffer[]>()
    const file = (p: string): Buffer => {
      const at = files.get(p)
      if (!at) throw new Error(`fichier absent de la ROM : ${p}`)
      return read(at[0], at[1] - at[0])
    }
    return {
      title: h.toString('latin1', 0, 12).replace(/\0+$/, ''),
      code: h.toString('latin1', 12, 16),
      files,
      read,
      file,
      narc: (p) => {
        let n = narcs.get(p)
        if (!n) narcs.set(p, (n = parseNarc(file(p))))
        return n
      },
      close: () => closeSync(fd)
    }
  } catch (e) {
    closeSync(fd)
    throw e
  }
}

// Fichier d'une archive, décompressé s'il l'est.
export function unpacked(b: Buffer): Buffer {
  return b[0] === 0x10 || b[0] === 0x11 ? lzDecompress(b) : b
}
