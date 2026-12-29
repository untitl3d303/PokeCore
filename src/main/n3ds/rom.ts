// Lecture d'une cartouche 3DS déchiffrée : NCSD > NCCH > RomFS et ExeFS. La ROM (4 Go) n'est lue que par morceaux.
import { closeSync, openSync, readSync } from 'fs'
import { createHash } from 'crypto'
import { blz } from './blz'

export interface RomFile {
  path: string
  offset: number
  size: number
}

export interface Rom3ds {
  /** code produit, ex. CTR-P-A2AA */
  product: string
  /** empreinte de l'en-tête NCCH (il contient les empreintes d'ExeFS et RomFS) : sert de clé de cache */
  id: string
  files: RomFile[]
  file(path: string): RomFile
  read(offset: number, size: number): Buffer
  /** programme principal (ExeFS .code), décompressé */
  code(): Buffer
  close(): void
}

const align = (v: number, a: number): number => Math.ceil(v / a) * a

export function openRom3ds(path: string): Rom3ds {
  const h = openSync(path, 'r')
  try {
    return readCart(h)
  } catch (e) {
    closeSync(h) // une ROM refusée ne reste pas ouverte
    throw e
  }
}

function readCart(h: number): Rom3ds {
  const read = (offset: number, size: number): Buffer => {
    const b = Buffer.alloc(size)
    if (readSync(h, b, 0, size, offset) !== size) throw new Error(`lecture hors du fichier : ${offset} + ${size}`)
    return b
  }
  const ncsd = read(0, 0x200)
  if (ncsd.toString('latin1', 0x100, 0x104) !== 'NCSD') throw new Error('pas une cartouche 3DS (NCSD absent)')
  const nc = ncsd.readUInt32LE(0x120) * 0x200
  const ncch = read(nc, 0x200)
  if (ncch.toString('latin1', 0x100, 0x104) !== 'NCCH') throw new Error('partition principale illisible (NCCH absent)')
  if (!(ncch[0x18f] & 4)) throw new Error('ROM chiffrée : une copie déchiffrée est nécessaire')
  const romfs = nc + ncch.readUInt32LE(0x1b0) * 0x200

  // RomFS : arbre IVFC. Les données du niveau 3 suivent l'en-tête et l'empreinte maîtresse, alignées sur leur bloc.
  const ivfc = read(romfs, 0x60)
  if (ivfc.toString('latin1', 0, 4) !== 'IVFC') throw new Error('RomFS : IVFC absent')
  const l3 = romfs + align(0x60 + ivfc.readUInt32LE(8), 2 ** ivfc.readUInt32LE(0x4c))
  const head = read(l3, 0x28)
  if (head.readUInt32LE(0) !== 0x28) throw new Error('RomFS : niveau 3 introuvable')
  const u = (i: number): number => head.readUInt32LE(i * 4)
  const dirs = read(l3 + u(3), u(4))
  const metas = read(l3 + u(7), u(8))
  const data = l3 + u(9)
  const files: RomFile[] = []
  const NONE = 0xffffffff
  const walk = (d: number, prefix: string): void => {
    for (let f = dirs.readUInt32LE(d + 12); f !== NONE; f = metas.readUInt32LE(f + 4)) {
      const name = metas.toString('utf16le', f + 32, f + 32 + metas.readUInt32LE(f + 28))
      files.push({ path: prefix + name, offset: data + Number(metas.readBigUInt64LE(f + 8)), size: Number(metas.readBigUInt64LE(f + 16)) })
    }
    for (let c = dirs.readUInt32LE(d + 8); c !== NONE; c = dirs.readUInt32LE(c + 4)) {
      walk(c, prefix + dirs.toString('utf16le', c + 24, c + 24 + dirs.readUInt32LE(c + 20)) + '/')
    }
  }
  walk(0, '')
  const byPath = new Map(files.map((f) => [f.path, f]))

  const code = (): Buffer => {
    const exefs = nc + ncch.readUInt32LE(0x1a0) * 0x200
    const table = read(exefs, 0x200)
    for (let i = 0; i < 10; i++) {
      if (table.toString('latin1', i * 16, i * 16 + 8).replace(/\0+$/, '') !== '.code') continue
      const raw = read(exefs + 0x200 + table.readUInt32LE(i * 16 + 8), table.readUInt32LE(i * 16 + 12))
      // drapeau de compression : en-tête étendu, octet 0x0D
      return read(nc + 0x200, 0x10)[0x0d] & 1 ? blz(raw) : raw
    }
    throw new Error('.code introuvable')
  }

  return {
    product: ncch.toString('latin1', 0x150, 0x160).replace(/\0+$/, ''),
    id: createHash('sha1').update(ncch).digest('hex'),
    files,
    file: (p) => {
      const f = byPath.get(p)
      if (!f) throw new Error(`fichier absent de la ROM : ${p}`)
      return f
    },
    read,
    code,
    close: () => closeSync(h)
  }
}
