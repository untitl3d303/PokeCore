// PCM 16 bits -> flottants du lecteur audio. Une boucle simple : Float32Array.from avec une fonction coûtait
// près de 300 ms par musique DS (quelques millions d'échantillons), le temps d'un arrêt visible.
export function pcmFloats(pcm: Int16Array): Float32Array<ArrayBuffer> {
  const out = new Float32Array(pcm.length)
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768
  return out
}
