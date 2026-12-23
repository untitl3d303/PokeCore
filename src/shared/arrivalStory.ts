// Scripts d'arrivée d'une carte (joués avant l'affichage) : les questions qui ne changent rien ont leur vraie réponse
// (« as-tu cet objet ? » : Sceau Magma du Sentier Sinuroc, sans quoi la planque ne s'ouvre jamais) ;
// tout ce qui modifie la partie reste ignoré.
const ANSWERED = ['getpartysize', 'setrespawn', 'checkitem']
export const answeredOnArrival = (op: string): boolean => ANSWERED.includes(op)
