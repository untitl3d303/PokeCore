// Réglages de performance appliqués au démarrage d'Electron (avant que la fenêtre existe) : moteur graphique et vsync.
// « Accélération matérielle » = la carte graphique dessine l'image ; sans elle, c'est le processeur (plus lent mais sûr).
import { trObj } from './trLazy'

export type GpuMode = 'auto' | 'metal' | 'gl' | 'd3d11' | 'vulkan' | 'swiftshader' | 'off'

export interface PerfSettings {
  gpu: GpuMode
  vsync: boolean // false = images envoyées sans attendre l'écran (plus d'images par seconde, possible déchirure)
  autoFallback: GpuMode | null // mode choisi tout seul après un plantage de la carte graphique en « auto »
}

export interface PerfStatus {
  saved: PerfSettings
  active: PerfSettings // réglages du démarrage : différents de saved = redémarrage nécessaire
  platform: string
  webgl: string // état WebGL vu par Chromium (enabled, disabled_software…)
  webgl2?: string // idem pour WebGL2 (décor 3D Blanc 2 ; sans lui, repli WebGL1)
}

export const DEFAULT_PERF: PerfSettings = { gpu: 'auto', vsync: true, autoFallback: null }

type Platform = 'darwin' | 'win32' | 'linux' | string

export const GPU_MODES: { id: GpuMode; label: string; help: string; platforms?: Platform[] }[] = [
  trObj({ id: 'auto' as GpuMode }, { label: ['Auto', 'Auto'], help: ['Choix du système ; passe tout seul à un mode plus sûr si la carte graphique plante.', 'Chosen by the system; switches by itself to a safer mode if the graphics card crashes.'] }),
  trObj({ id: 'metal' as GpuMode, platforms: ['darwin'] }, { label: ['Metal', 'Metal'], help: ['API graphique d’Apple (Mac récents).', "Apple's graphics API (recent Macs)."] }),
  trObj({ id: 'd3d11' as GpuMode, platforms: ['win32'] }, { label: ['Direct3D 11', 'Direct3D 11'], help: ['API graphique de Windows, la plus compatible.', "Windows graphics API, the most compatible."] }),
  trObj({ id: 'gl' as GpuMode }, { label: ['OpenGL', 'OpenGL'], help: ['Ancienne API, souvent la solution sur Mac Intel ou vieux PC.', 'Older API, often the fix on Intel Macs or old PCs.'] }),
  trObj({ id: 'vulkan' as GpuMode, platforms: ['win32', 'linux'] }, { label: ['Vulkan', 'Vulkan'], help: ['API moderne (Windows / Linux), expérimentale.', 'Modern API (Windows / Linux), experimental.'] }),
  trObj({ id: 'swiftshader' as GpuMode }, { label: ['Logiciel (WebGL)', 'Software (WebGL)'], help: ['Le processeur imite la carte graphique : marche partout, plus lent.', 'The CPU imitates the graphics card: works everywhere, slower.'] }),
  trObj({ id: 'off' as GpuMode }, { label: ['Désactivée', 'Disabled'], help: ['Aucune accélération : dessin 2D simple par le processeur. Dernier recours.', 'No acceleration: simple 2D drawing by the CPU. Last resort.'] })
]

export const gpuModesFor = (platform: Platform): typeof GPU_MODES => GPU_MODES.filter((m) => !m.platforms || m.platforms.includes(platform))

// Ordre de repli en « auto » quand la carte graphique plante au démarrage (ex. Mac Intel : « EGL display types failed »).
export function nextFallback(current: GpuMode | null): GpuMode | null {
  const chain: GpuMode[] = ['gl', 'swiftshader', 'off']
  if (current === null) return chain[0]
  const i = chain.indexOf(current)
  return i >= 0 && i < chain.length - 1 ? chain[i + 1] : null
}

export function normalizePerf(raw: unknown, platform: Platform): PerfSettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const modes = gpuModesFor(platform)
  const gpu = modes.some((m) => m.id === r.gpu) ? (r.gpu as GpuMode) : 'auto'
  const fb = GPU_MODES.some((m) => m.id === r.autoFallback) ? (r.autoFallback as GpuMode) : null
  return { gpu, vsync: r.vsync !== false, autoFallback: fb }
}

// Mode réellement utilisé au démarrage.
export const effectiveGpu = (s: PerfSettings): GpuMode => (s.gpu === 'auto' ? (s.autoFallback ?? 'auto') : s.gpu)

// Options de ligne de commande Chromium pour ce mode (« off » se fait par app.disableHardwareAcceleration()).
export function chromiumSwitches(s: PerfSettings): [string, string?][] {
  const out: [string, string?][] = []
  const mode = effectiveGpu(s)
  if (mode === 'metal' || mode === 'gl' || mode === 'd3d11' || mode === 'vulkan') {
    out.push(['use-angle', mode])
    out.push(['ignore-gpu-blocklist']) // moteur choisi : on tente même sur une carte « non garantie » (vieux Mac Intel)
  }
  if (mode === 'vulkan') out.push(['enable-features', 'Vulkan'])
  if (mode === 'swiftshader') out.push(['use-angle', 'swiftshader'], ['enable-unsafe-swiftshader'])
  if (!s.vsync) out.push(['disable-gpu-vsync'], ['disable-frame-rate-limit'])
  return out
}

// FPS : limite d'images par seconde dans le jeu (0 = illimité).
// « Sans limite » plafonné : sans vsync, Chromium enchaîne des milliers d'images (8000+) que l'écran n'affiche
// presque jamais (le personnage semble figé) et le processeur sature. 500 dépasse tous les écrans courants.
export const FPS_MAX = 500

export const FPS_LIMITS: { value: number; label: string }[] = [
  { value: 30, label: '30' },
  { value: 60, label: '60' },
  { value: 120, label: '120' },
  { value: 144, label: '144' },
  { value: 240, label: '240' },
  { value: 0, label: `Max (${FPS_MAX})` }
] // « Max » est le même mot dans les deux langues
