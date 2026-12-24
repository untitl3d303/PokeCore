// Questions qu'un script d'arrivée de carte (joué avant l'affichage) a le droit de poser : elles lisent, sans rien changer.
// Toute autre demande y reçoit 0. Les demandes communes aux cartes GBA ne sont ouvertes qu'aux cartes DS.
const ALWAYS = ['getpartysize', 'setrespawn', 'sinnohturnback', 'sinnohturnbackhall', 'sinnohhas', 'sinnohholds', 'sinnohhasseen',
  'sinnohcount', 'sinnohfind', 'sinnohformsowned', 'sinnohformcount', 'sinnohform', 'sinnohfirst', 'sinnohalive', 'sinnohseen', 'sinnohspecies']
const DS_ONLY = ['checkitem', 'countitem', 'hasheld', 'partyspecies', 'checkpartymove', 'partymoveat', 'checkmoney', 'checkcoins']

export const arrivalQuery = (op: string, ds: boolean): boolean => ALWAYS.includes(op) || (ds && DS_ONLY.includes(op))
