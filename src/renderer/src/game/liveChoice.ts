// Menu dont l'image suit le curseur (choix du personnage des intros) : `show` joue le changement d'image. Le curseur peut
// bouger pendant ce temps : on finit le changement en cours, puis on va droit au dernier choix voulu.
export interface LiveChoice {
  move: (i: number) => void
  settle: (i: number) => Promise<void> // choix validé : rend la main quand son image est en place
}

export function liveChoice(shown: number, show: (i: number) => Promise<void>): LiveChoice {
  let want = shown
  let running: Promise<void> | null = null
  const chase = async (): Promise<void> => {
    while (shown !== want) {
      shown = want
      await show(shown)
    }
    running = null
  }
  const move = (i: number): void => {
    want = i
    if (!running && shown !== want) running = chase()
  }
  return {
    move,
    settle: async (i) => {
      move(i)
      await running
    }
  }
}
