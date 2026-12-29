// Son du combat 3D : cris et musique d'Ultra-Soleil, aux volumes du jeu (audio/gen7Sound).
import { playBattleMusic, playCry, stopBattleMusic } from '../../audio/gen7Sound'

let wanted = false

export const sound = {
  /** entrée, K.O., Méga-Évolution : espèce et numéro de forme ; sans eux ou sans cri lisible, silence */
  cry(cry: [species: number, form: number] | undefined): void {
    if (cry) void playCry(cry[0], cry[1]).catch(() => false)
  },
  /** la musique « combat de dresseur » (choix à nous), arrêtée à la sortie */
  music(on: boolean): void {
    wanted = on
    if (!on) return stopBattleMusic()
    void window.api.sound7
      .musicList()
      .then((list) => {
        const name = list.find((n) => n.includes('vs_trainer'))
        if (name && wanted) void playBattleMusic(name)
      })
      .catch(() => {})
  }
}
