// Une icône d'espèce (64 x 32) découpée dans la bande lue de la ROM.
import { memo, useEffect, useRef } from 'react'
import type { DexIcons7 } from '@shared/n3ds/dex'

function DexIcon({ icons, icon, scale = 1.5 }: { icons: DexIcons7; icon: number; scale?: number }): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx || icon < 0 || icon >= icons.count) return
    const size = icons.width * icons.height * 4
    ctx.putImageData(new ImageData(new Uint8ClampedArray(icons.rgba.subarray(icon * size, (icon + 1) * size)), icons.width, icons.height), 0, 0)
  }, [icons, icon])
  return <canvas ref={ref} width={icons.width} height={icons.height} style={{ width: icons.width * scale, height: icons.height * scale, imageRendering: 'pixelated' }} />
}

export default memo(DexIcon)
