// Le dossier des {#Mon} refaits : <cache>/<rom>/mons3d-v<n>/<clé>.bin.gz. Tout échec (disque plein, droits,
// fichier absent) est muet : la fenêtre recalcule. Le ménage ne touche que ces dossiers.
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'fs/promises'
import { join } from 'path'
import { MONS3D_VERSION, validKey } from '../../shared/mons3d'

export const MONS3D_MAX = 1 << 30
/** un {#Mon} pèse quelques Mo : au-delà, ce n'est pas un fichier à nous */
const FILE_MAX = 64 << 20

const FOLDER = `mons3d-v${MONS3D_VERSION}`
const romOk = (rom: unknown): rom is string => typeof rom === 'string' && /^[0-9a-f]{40}$/.test(rom)
const fileOf = (root: string, rom: string, key: string): string => join(root, rom, FOLDER, key + '.bin.gz')

export async function readMon(root: string, rom: unknown, key: unknown): Promise<Uint8Array | null> {
  if (!romOk(rom) || !validKey(key)) return null
  try {
    const file = fileOf(root, rom, key)
    const bytes = await readFile(file)
    // le dernier servi est le dernier effacé
    const now = new Date()
    await utimes(file, now, now).catch(() => {})
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  } catch {
    return null
  }
}

let writes = 0

export async function writeMon(root: string, rom: unknown, key: unknown, bytes: unknown, max = MONS3D_MAX): Promise<boolean> {
  if (!romOk(rom) || !validKey(key) || !(bytes instanceof Uint8Array) || !bytes.length || bytes.length > Math.min(FILE_MAX, max)) return false
  const file = fileOf(root, rom, key)
  const tmp = `${file}.${process.pid}-${++writes}.tmp`
  try {
    await mkdir(join(root, rom, FOLDER), { recursive: true })
    await writeFile(tmp, bytes)
    await rename(tmp, file)
  } catch {
    await rm(tmp, { force: true }).catch(() => {})
    return false
  }
  await tidy(root, max).catch(() => {})
  return true
}

/** anciens numéros effacés, puis les moins récemment utilisés tant que le total dépasse la limite */
export async function tidy(root: string, max = MONS3D_MAX): Promise<void> {
  const files: { path: string; size: number; at: number }[] = []
  for (const rom of await readdir(root).catch(() => [] as string[])) {
    if (!romOk(rom)) continue
    for (const name of await readdir(join(root, rom)).catch(() => [] as string[])) {
      if (!/^mons3d-v\d+$/.test(name)) continue
      const dir = join(root, rom, name)
      if (name !== FOLDER) {
        await rm(dir, { recursive: true, force: true }).catch(() => {})
        continue
      }
      for (const f of await readdir(dir).catch(() => [] as string[])) {
        const path = join(dir, f)
        const s = await stat(path).catch(() => null)
        if (!s?.isFile()) continue
        // reste d'une écriture coupée
        if (f.endsWith('.tmp')) {
          if (Date.now() - s.mtimeMs > 60000) await rm(path, { force: true }).catch(() => {})
        } else if (f.endsWith('.bin.gz')) files.push({ path, size: s.size, at: s.mtimeMs })
      }
    }
  }
  let total = files.reduce((n, f) => n + f.size, 0)
  for (const f of files.sort((a, b) => a.at - b.at)) {
    if (total <= max) break
    await rm(f.path, { force: true }).catch(() => {})
    total -= f.size
  }
}
