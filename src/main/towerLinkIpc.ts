// Branchement IPC de la Tour de Combat à deux (main/towerLink) : état dans la sauvegarde, adversaires lus dans la ROM, vues traduites.
import { ipcMain, type WebContents } from 'electron'
import { IPC } from '@shared/api'
import type { LinkRequest, LinkUpdate } from '@shared/towerLink'
import { loadTentData, storeTentState, tentState } from './battleTent'
import { loadBattleTexts } from './battleTextStore'
import { loadAi } from './aiStore'
import { localize } from './duel'
import { loadGameNames } from './frNames'
import { loadFrontier } from './frontierTower'
import { loadSave } from './saveStore'
import { createTowerLink } from './towerLink'

export function registerTowerLinkIpc(): void {
  let sender: WebContents | null = null
  const handle = createTowerLink({
    state: tentState,
    store: storeTentState,
    data: async () => {
      const d = await loadTentData()
      const f = await loadFrontier()
      return d && f ? { d, f } : null
    },
    gender: async () => ((await loadSave()).intro?.gender === 1 ? 1 : 0),
    localize: async (view) => localize(view, await loadGameNames()),
    texts: loadBattleTexts,
    ai: loadAi,
    emit: (u: LinkUpdate) => {
      if (sender && !sender.isDestroyed()) sender.send(IPC.towerLinkUpdate, u)
    }
  })
  ipcMain.handle(IPC.towerLink, (e, req: LinkRequest) => {
    sender = e.sender
    // fenêtre réduite ou en arrière-plan pendant le défi : minuteries non ralenties, sinon l'ami nous croirait partis
    if (req?.op === 'awake') e.sender.setBackgroundThrottling(req.on !== true)
    return req && typeof req === 'object' ? handle(req) : null
  })
}
