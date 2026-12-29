// Import d'un fichier ROM désigné (boîte de choix ou dossier) : vérifié, retenu, et son cache préparé.
import { tr } from '@shared/lang/tr'
import { isDsRegion } from '@shared/game'
import { isGen4Code, isWhite2Code, type RomImportResult } from '@shared/rom'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { UNYS_PLAYABLE } from '@shared/unysGate'
import { refreshLang } from './gameLang'
import { buildMapCache } from './mapCache'
import { importUltra } from './n3ds/ultraStore'
import { importDs } from './nds/dsStore'
import { dsCodeOf, readRomInfo } from './rom'
import { saveRom } from './romStore'
import { syncUltra } from './ultraSync'
import { importUnys } from './unysImport'

export async function importRomFile(filePath: string, onExtract: () => void): Promise<RomImportResult> {
  if (GEN7_PLAYABLE && /\.(3ds|cci)$/i.test(filePath)) {
    const ultra = await importUltra(filePath)
    if (!ultra.ok) return { status: 'error', message: ultra.message }
    await syncUltra()
    return { status: '3ds', title: ultra.title }
  }
  // .nds : les ROM de Sinnoh et de Johto passent comme une ROM de région (ci-dessous), les autres sont la ROM DS facultative
  const code = /\.nds$/i.test(filePath) ? await dsCodeOf(filePath) : ''
  if (code && !isGen4Code(code)) {
    const ds = await importDs(filePath)
    if (ds.ok && UNYS_PLAYABLE && isWhite2Code(code)) return importUnys(filePath) // Blanc 2 : aussi la région d'Unys
    return ds.ok ? { status: 'ds', title: ds.title } : { status: 'error', message: ds.message }
  }
  const result = await readRomInfo(filePath)
  if (result.status === 'ok') {
    await saveRom(result.rom.region, filePath, result.rom)
    await refreshLang() // langue auto = celle de la nouvelle ROM
    if (isDsRegion(result.rom.region)) return result // ROM DS : ses cartes sont dessinées à la demande
    // Kanto et Hoenn : cache construit dès l'import (les extracteurs pas encore prêts pour Émeraude n'écrivent rien)
    onExtract()
    const cache = await buildMapCache(filePath, result.rom.sha1)
    result.extra =
      cache.status === 'ok'
        ? tr(`${cache.info.maps.length} cartes ${cache.reused ? 'déjà ' : ''}extraites`, `${cache.info.maps.length} maps ${cache.reused ? 'already ' : ''}extracted`)
        : cache.message
  }
  return result
}
