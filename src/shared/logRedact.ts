// Nettoie une ligne de journal avant qu'elle soit écrite : le joueur peut la publier dans un signalement de bug.
// Retire le dossier perso (C:\Users\<nom>) et le nom d'utilisateur Windows.
export function redactLine(line: string, home: string, user: string): string {
  let out = line
  if (home) {
    const variants = [home, home.replaceAll('\\', '/'), home.replaceAll('\\', '\\\\')]
    for (const v of variants) out = out.split(v).join('~')
  }
  if (user && user.length >= 3) out = out.replace(new RegExp(user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '<user>')
  return out
}
