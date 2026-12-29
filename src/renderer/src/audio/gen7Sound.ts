// Sons d'Ultra-Soleil (cris et musiques), joués avec les volumes du jeu. Usage :
//   import { playCry, playBattleMusic, stopBattleMusic } from '@renderer/audio/gen7Sound' (ou chemin relatif)
//   await playCry(espèce, forme)        cri, bus des effets. false si inconnu (650 à 721 : il faut aussi X ou Y ;
//                                        722 à 807 : pas encore).
//   await playBattleMusic('bgm_nj_vs_trainer') musique en boucle (points de la ROM), bus de la musique ; remplace la précédente
//                                        et arrête la chanson du jeu. Noms : window.api.sound7.musicList().
//                                        Sauvage 'bgm_nj_vs_norapoke', dresseur 'bgm_nj_vs_trainer', Conseil 'bgm_nj_vs_shitenno',
//                                        Maître 'bgm_nj_vs_champ', rival 'bgm_nj_vs_rival', légendaire 'bgm_nj_vs_legend',
//                                        victoire 'bgm_nj_win1' à 'win9' (laquelle pour quoi : à l'oreille).
//   stopBattleMusic(fonduMs)            à appeler en quittant le combat.
//   prepareEffectSounds(numéros)        avec l'attaque : rend les bruitages à l'avance (numéros de onSound).
//   playEffectSound(numéro, { pan, volume })  dans onSound(id, volume) : playEffectSound(id, { volume }).
//                                        pan de -1 (gauche) à 1, volume 0 à 127. Accepte aussi un nom :
//                                        'SE_BT_KOUKA_M' coup normal, '_H' super efficace, '_L' peu efficace,
//                                        'SE_BT_DEAD' K.O., 'SE_BT_NAGERU' lancer de Ball, 'SE_BT_NIGERU' fuite,
//                                        'SE_BT_RECOVERY' soin, 'SE_SELECT0' curseur, 'SE_DECIDE0' valider,
//                                        'SE_CANCEL0' retour (sens lu dans le nom : supposé).
import type { Cry7, Effect7 } from '@shared/n3ds/sound'
import { audio } from '.'

const cries = new Map<string, Promise<Cry7 | null>>()

function toBuffer(ctx: AudioContext, rate: number, channels: Int16Array[]): AudioBuffer {
  const buffer = ctx.createBuffer(channels.length, channels[0].length, rate)
  channels.forEach((pcm, c) => {
    const out = buffer.getChannelData(c)
    for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768
  })
  return buffer
}

export async function playCry(species: number, form = 0): Promise<boolean> {
  const key = `${species}:${form}`
  let cry = cries.get(key)
  if (!cry) cries.set(key, (cry = window.api.sound7.cry(species, form)))
  const data = await cry.catch(() => null)
  if (!data) {
    cries.delete(key)
    return false
  }
  const { ctx, effects } = audio.outputs()
  const source = ctx.createBufferSource()
  source.buffer = toBuffer(ctx, data.rate, [data.pcm])
  source.connect(effects)
  source.start()
  return true
}

let music: { name: string; source?: AudioBufferSourceNode; gain?: GainNode } | null = null

export async function playBattleMusic(name: string): Promise<boolean> {
  if (music?.name === name) return true
  stopBattleMusic(200)
  const mine: typeof music = (music = { name })
  const data = await window.api.sound7.music(name).catch(() => null)
  // demandée puis remplacée pendant la lecture
  if (music !== mine) return false
  if (!data) {
    music = null
    return false
  }
  audio.stopSong(200)
  const { ctx, music: bus } = audio.outputs()
  const source = ctx.createBufferSource()
  source.buffer = toBuffer(ctx, data.rate, data.channels)
  source.loop = data.loop
  source.loopStart = data.loopStart / data.rate
  source.loopEnd = data.loopEnd / data.rate
  const gain = ctx.createGain()
  source.connect(gain).connect(bus)
  source.start()
  mine.source = source
  mine.gain = gain
  return true
}

export function stopBattleMusic(fadeMs = 600): void {
  const old = music
  music = null
  if (!old?.source || !old.gain) return
  const { ctx } = audio.outputs()
  old.gain.gain.setValueAtTime(old.gain.gain.value, ctx.currentTime)
  old.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + fadeMs / 1000)
  old.source.stop(ctx.currentTime + fadeMs / 1000)
}

const effects = new Map<number | string, Promise<AudioBuffer | null>>()

function effect(sound: number | string): Promise<AudioBuffer | null> {
  let found = effects.get(sound)
  if (!found) {
    found = window.api.sound7
      .effect(sound)
      .then((e: Effect7 | null) => (e && e.left.length ? toBuffer(audio.outputs().ctx, e.rate, [e.left, e.right]) : null))
      .catch(() => null)
    effects.set(sound, found)
  }
  return found
}

export function prepareEffectSounds(sounds: (number | string)[]): Promise<void> {
  return Promise.all(sounds.map(effect)).then(() => undefined)
}

export async function playEffectSound(sound: number | string, { pan = 0, volume = 127 }: { pan?: number; volume?: number } = {}): Promise<boolean> {
  const asked = performance.now()
  const buffer = await effect(sound)
  // arrivé trop tard (pas préparé) : mieux vaut le silence qu'un bruit à contretemps
  if (!buffer || performance.now() - asked > 600) return false
  const { ctx, effects: bus } = audio.outputs()
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const gain = ctx.createGain()
  gain.gain.value = Math.max(0, Math.min(1, volume / 127))
  const side = ctx.createStereoPanner()
  side.pan.value = Math.max(-1, Math.min(1, pan))
  source.connect(gain).connect(side).connect(bus)
  source.start()
  return true
}
