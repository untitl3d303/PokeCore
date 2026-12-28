// « Mon anniversaire » : jour et mois, sur ce PC seulement (jamais dans la partie, jamais envoyé). Vide par défaut.
const KEY = 'pokecoop.birthday'

export interface Birthday {
  day: number // 0 = pas choisi
  month: number
}

export function getBirthday(): Birthday {
  try {
    const m = /^(\d{1,2})-(\d{1,2})$/.exec(localStorage.getItem(KEY) ?? '')
    if (m) return { day: Number(m[1]), month: Number(m[2]) }
  } catch {
    // stockage indisponible : pas d'anniversaire
  }
  return { day: 0, month: 0 }
}

export function saveBirthday(b: Birthday): void {
  try {
    if (b.day || b.month) localStorage.setItem(KEY, `${b.day}-${b.month}`)
    else localStorage.removeItem(KEY)
  } catch {
    // réglage perdu à la fermeture
  }
}

export const isBirthday = (now = new Date()): boolean => {
  const b = getBirthday()
  return b.day === now.getDate() && b.month === now.getMonth() + 1
}
