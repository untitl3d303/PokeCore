// Point d'accroche « un combat contre un dresseur commence » (ex. les reporters de télé comparent l'équipe et le Sac
// avant / après). Module sans dépendance : trainerBattle l'appelle, l'intéressé s'inscrit.
export const trainerStart: { run: (() => Promise<void>) | null } = { run: null }
