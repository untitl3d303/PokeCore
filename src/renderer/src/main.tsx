import './assets/main.css'
import './assets/hud.css'
import './assets/hudMulti.css'
import './assets/hudRules.css'
import './assets/coopPanel.css'
import './assets/miniMap.css'
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import DevWindow from './DevWindow'
import CrashScreen from './ui/CrashScreen'
import { initAppearance } from './settings/displayStore'
import { loadMyLook } from './game/avatarTexture'
import { installGamepad } from './input/gamepad'
import { installStills } from './game3d/stills'
import { installTextEditor } from './dev/textEditor'
import { installDevSpeed } from './dev/devSpeed'
import { initLang } from './settings/langStore'
import { setRomWords } from '@shared/lang/words'
import { initTwin } from './twin/twinStore'
import { bootTwin } from './twin/twinBoot'
import TwinFrame from './twin/TwinFrame'

initAppearance()
initTwin()
installGamepad()
installStills()
const DEV = import.meta.env.DEV // F3, F4, F8, F9 : seulement en développement, jamais dans la version des joueurs
if (DEV && location.hash !== '#dev') installDevSpeed() // F4 : jeu x2
if (DEV && location.hash !== '#dev') installTextEditor() // F8 : changer les textes des menus
void loadMyLook()

// Mots du jeu (lus dans la ROM) avant le premier affichage : les textes de l'appli en dépendent.
const loadWords = (): Promise<void> => window.api.romWords().then(setRomWords, () => undefined)
void Promise.all([initLang(), loadWords(), bootTwin()]).then(() =>
  createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <CrashScreen>{DEV && location.hash === '#dev' ? <DevWindow /> : <App />}</CrashScreen>
      <TwinFrame />
    </React.StrictMode>
  )
)
