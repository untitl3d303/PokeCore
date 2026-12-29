// Icône d'une espèce ou d'une forme, découpée dans la bande lue de la ROM.
import type { Icons7 } from '@shared/battle7View'
import DexIcon from '../dex/DexIcon'

export default function MonIcon({ icons, species, scale = 1 }: { icons: Icons7 | null; species: string; scale?: number }): React.JSX.Element {
  const icon = icons?.byId[species]
  if (!icons || icon === undefined) return <span style={{ width: 64 * scale, height: 32 * scale }} />
  return <DexIcon icons={{ ...icons, count: icons.rgba.length / (icons.width * icons.height * 4) }} icon={icon} scale={scale} />
}
