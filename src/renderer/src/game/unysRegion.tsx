// Carte de la région d'Unys plein écran : SinnohMapScreen garde le curseur, le clavier et le Vol.
import { unysRegionScene } from '@shared/unysCardScene'
import { flyAt, placeAt, type SinnohTownData, type SinnohTownFly } from '@shared/sinnohTownMap'
import { mapGeo } from '@shared/johtoTownMap'
import { tr } from '@shared/lang/tr'
import { useImages } from './DsScreen'
import UnysView from './unysView'
import type { UnysSkinKit } from './unysKit'

interface Props {
  kit: UnysSkinKit
  data: SinnohTownData
  cursor: { x: number; z: number }
  setCursor: (c: { x: number; z: number }) => void
  canFly: boolean
  onFly: (to: SinnohTownFly) => void
  onClose: () => void
}

export default function UnysRegion({ kit, data, cursor, setCursor, canFly, onFly, onClose }: Props) {
  const [map, mark, player] = useImages([data.image, data.cursor, data.player])
  if (!map) return <div className="absolute inset-0 z-30 bg-black/85" />
  const geo = mapGeo(data)
  const place = placeAt(data, cursor.x, cursor.z)
  const target = canFly ? flyAt(data, cursor.x, cursor.z) : null
  const me = data.spots.find((s) => s.id === 'me')
  const friends = data.spots.filter((s) => s.id !== 'me')
  const scene = unysRegionScene(kit, kit.art.more, {
    map,
    cursor: mark ?? undefined,
    player: player ?? undefined,
    at: geo.pixel(cursor.x, cursor.z),
    me: me && geo.pixel(me.x, me.z),
    friends: friends.map((f) => ({ ...geo.pixel(f.x, f.z), name: f.id })),
    name: place === null ? '' : (data.names[place] ?? ''),
    lines: [
      friends.filter((f) => place !== null && placeAt(data, f.x, f.z) === place).map((f) => f.id).join(', '),
      !canFly ? '' : target ? tr(`Voler vers ${target.name} : Interagir ou second clic.`, `Fly to ${target.name}: Interact or click again.`) : tr('Vol : choisis une ville déjà visitée.', 'Fly: pick a town you already visited.')
    ].filter(Boolean)
  })
  // un clic sur la carte : le curseur y va ; un second au même endroit : Vol
  const click = (e: React.MouseEvent): void => {
    const el = e.target as HTMLElement
    if (el.getAttribute('aria-label') !== 'map') return
    const r = el.getBoundingClientRect()
    const c = geo.cell(((e.clientX - r.left) / r.width) * 256, ((e.clientY - r.top) / r.height) * 192)
    const next = geo.clamp(c.x, c.z)
    const to = canFly && next.x === cursor.x && next.z === cursor.z ? flyAt(data, next.x, next.z) : null
    if (to) onFly(to)
    else setCursor(next)
  }
  return (
    <div className="contents" onClickCapture={click}>
      <UnysView scene={scene} labels={[tr('Fermer', 'Close'), 'map']} onPick={(i) => i === 0 && onClose()} onClose={onClose} />
    </div>
  )
}
