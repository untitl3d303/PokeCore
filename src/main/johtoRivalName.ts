// Johto : le nom du rival, donné au policier du labo ; il arrive en codes de caractères (porte des demandes d'histoire).
import { loadSave, writeSave } from './saveStore'

export async function johtoRivalName(codes: number[]): Promise<number> {
  const name = String.fromCharCode(...codes).replace(/[\u0000-\u001f{}]/g, '').trim().slice(0, 10)
  if (!name) return 0
  const save = await loadSave()
  save.intro = { ...save.intro, gender: save.intro?.gender ?? 0, rivalName: name }
  await writeSave(save)
  return 1
}
