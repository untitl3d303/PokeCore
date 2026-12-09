import { useEffect, useState, useSyncExternalStore } from 'react'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import { activeGame } from './fpsControl'

// Compteur d'images par seconde (réglage « Afficher les FPS ») : celles du jeu Phaser quand la carte tourne,
// sinon celles du navigateur (combats, menus). Ne coûte rien quand il est masqué.
export default function FpsCounter() {
  const show = useSyncExternalStore(subscribeDisplay, () => getDisplay().showFps)
  const [fps, setFps] = useState(0)

  useEffect(() => {
    if (!show) return
    let frames = 0
    let raf = requestAnimationFrame(function tick() {
      frames++
      raf = requestAnimationFrame(tick)
    })
    let last = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      const game = activeGame()
      const browser = (frames * 1000) / (now - last)
      frames = 0
      last = now
      // jeu : ce qu'il dessine vraiment (son limiteur ne compte que les images dessinées ; sans vsync il ne
      // tourne plus sur requestAnimationFrame, dont le rythme ne veut alors plus rien dire)
      setFps(game && game.loop.running ? game.loop.actualFps : browser)
    }, 500)
    return () => {
      cancelAnimationFrame(raf)
      clearInterval(id)
    }
  }, [show])

  if (!show) return null
  return (
    <div className="pointer-events-none fixed left-1 top-1 z-[100] rounded bg-black/60 px-1.5 py-0.5 font-mono text-xs text-lime-300">
      {Math.round(fps)} FPS
    </div>
  )
}
