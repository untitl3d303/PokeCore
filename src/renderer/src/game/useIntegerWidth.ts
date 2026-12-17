import { useEffect, useState } from 'react'
import { integerWidth } from './pixelFit'

// Largeur CSS (px) d'un écran de jeu de sceneW × sceneH pixels, agrandi d'un nombre entier de fois pour rester net.
// el = conteneur dont on prend la largeur (moins padX) ; reserveH = hauteur de fenêtre laissée au reste (px CSS).
// null tant que ce n'est pas mesuré ou si même ×1 ne rentre pas.
// exact = remplir tout le conteneur en gardant les proportions (agrandissement pas forcément entier, choix du joueur).
export function useIntegerWidth(el: HTMLElement | null, sceneW: number, sceneH: number, padX: number, reserveH: number, exact = false): number | null {
  const [w, setW] = useState<number | null>(null)
  useEffect(() => {
    if (!el) return
    const apply = (): void =>
      setW(
        exact
          ? Math.floor(Math.min(el.clientWidth, (el.clientHeight * sceneW) / sceneH))
          : integerWidth(el.clientWidth - padX, window.innerHeight - reserveH, sceneW, sceneH, window.devicePixelRatio || 1)
      )
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    window.addEventListener('resize', apply)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', apply)
    }
  }, [el, sceneW, sceneH, padX, reserveH, exact])
  return w
}


// Largeur d'un élément (px CSS), tenue à jour ; 0 tant qu'il n'est pas affiché.
export function useWidth(el: HTMLElement | null): number {
  const [w, setW] = useState(0)
  useEffect(() => {
    if (!el) return
    const apply = (): void => setW(el.clientWidth)
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return w
}
