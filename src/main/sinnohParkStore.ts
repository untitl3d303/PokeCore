// Parc de l'Amitié : fichiers des parties (écriture atomique : fichier à côté puis renommage) et journal du passage.
import { mkdir, open, readFile, rename, unlink } from 'fs/promises'
import { join } from 'path'
import { savesDir } from './twin/playerDir'
import { saveTaken } from './twin/shared'
import { recoverPark, type ParkIo, type ParkJournal, type ParkSave } from './sinnohParkTransfer'

/** Partie en mémoire à remettre d'accord avec le fichier qu'on vient d'écrire (`before` : ce qu'il contenait). */
export type ParkMirror = (id: string, save: ParkSave, before: ParkSave | null) => void

const slot = (id: string): string => {
  if (!/^[0-9]{1,16}$/.test(id)) throw new Error('park: id')
  return join(savesDir(), 'slots', `${id}.json`)
}
const journalFile = (): string => join(savesDir(), 'park-journal.json')

// null = absent ; toute autre panne de lecture remonte (jamais prise pour une absence)
async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, 'utf-8')) as T
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

async function writeAtomic(file: string, data: unknown): Promise<void> {
  const f = await open(`${file}.tmp`, 'w')
  try {
    await f.writeFile(JSON.stringify(data, null, 2), 'utf-8')
    await f.sync() // vraiment sur le disque avant de remplacer l'ancien (coupure de courant)
  } finally {
    await f.close()
  }
  await rename(`${file}.tmp`, file)
}

export function parkIo(mirror: ParkMirror): ParkIo {
  const io: ParkIo = {
    readJournal: () => readJson<ParkJournal>(journalFile()),
    async writeJournal(journal) {
      if (journal) {
        await mkdir(savesDir(), { recursive: true })
        await writeAtomic(journalFile(), journal)
      } else await unlink(journalFile()).catch((e: NodeJS.ErrnoException) => { if (e.code !== 'ENOENT') throw e })
    },
    async read(id) {
      const data = await readJson<ParkSave>(slot(id))
      if (data && !(data.version === 1 && Array.isArray(data.party) && Array.isArray(data.pc?.boxes))) throw new Error('park: save')
      return data
    },
    async write(id, save) {
      const before = await io.read(id)
      await writeAtomic(slot(id), save)
      mirror(id, save, before)
    }
  }
  return io
}

/** Finit un passage coupé. Remis à plus tard si l'autre partie a l'une des deux sauvegardes ouverte ; jamais bloquant. */
export async function parkRecover(mirror: ParkMirror): Promise<void> {
  try {
    const io = parkIo(mirror)
    const journal = await io.readJournal()
    if (!journal || (await saveTaken(slot(journal.from))) || (await saveTaken(slot(journal.to)))) return
    await recoverPark(io)
  } catch (e) {
    console.error('Parc : passage à finir', e) // le journal reste, il garde les créatures
  }
}
