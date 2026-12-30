// Sons d'Ultra-Soleil entre le processus principal et l'écran : cris et musiques décodés, jamais écrits sur le disque.

export const SOUND7_IPC = { cry: 'sound7:cry', musicList: 'sound7:musicList', music: 'sound7:music', effect: 'sound7:effect' }

export interface Cry7 {
  rate: number
  pcm: Int16Array
}

export interface Music7 {
  rate: number
  channels: Int16Array[]
  loop: boolean
  loopStart: number
  loopEnd: number
}

/** bruitage stéréo ; loop : il ne finit pas de lui-même (séquence ou onde en boucle, rendu coupé à 8 s) */
export interface Effect7 {
  rate: number
  left: Int16Array
  right: Int16Array
  loop: boolean
}

export interface Sound7Api {
  /** numéro demandé par un effet d'attaque, ou nom porté par la séquence (SE_BT_KOUKA_M...) */
  effect(sound: number | string): Promise<Effect7 | null>
  cry(species: number, form: number): Promise<Cry7 | null>
  musicList(): Promise<string[]>
  music(name: string): Promise<Music7 | null>
}

export function sound7Bridge(invoke: (channel: string, ...args: unknown[]) => Promise<any>): Sound7Api {
  return {
    effect: (sound) => invoke(SOUND7_IPC.effect, sound),
    cry: (species, form) => invoke(SOUND7_IPC.cry, species, form),
    musicList: () => invoke(SOUND7_IPC.musicList),
    music: (name) => invoke(SOUND7_IPC.music, name)
  }
}
