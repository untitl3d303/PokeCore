import { fingerprintRom, fingerprintTight } from './fingerprint'

// Les remplacements (HLE) du moteur d'animations sont rangés par empreinte de la ROM Rouge Feu.
// Le jeu Émeraude contient les mêmes fonctions, compilées un peu autrement (ou suivies d'autres constantes) :
// leurs empreintes serrées (voir fingerprintTight) pointent ici vers l'empreinte Rouge Feu équivalente.
// Valables pour Émeraude FR et USA (code identique, adresses décalées) ; relevées sur les deux ROM.
export const EM_ALLOC = 'em:alloc' // Alloc / AllocZeroed / Free : trois fonctions de même forme
export const EM_IS_CONTEST = 'em:isContest' // IsContest() : lit gMain.inBattle, absent de la mémoire émulée

const ALIAS: Record<string, string> = {
  '1fd968d7': 'b3b7e0cf', // SetGpuReg
  a2257bf5: '519ab4fd', // RequestDma3Copy
  '699f1c84': '2a0e1fa8', // CreateSprite
  ededea5a: '6b2903c6', // BeginNormalPaletteFade
  '38a4db3f': '8bd3e74d', // CreateTask
  d230667a: '85fa6b99', // GetBattlerSpriteCoord2
  c871641f: '3732441f', // GetAnimBattlerSpriteId
  '162e7de1': '5268b432', // IsCryPlaying
  a081a8a7: '5046c7cf', // PlaySE
  e398a6a4: 'a68864fc', // IsBattlerSpriteVisible
  '9509a64d': 'f591010e', // BattleAnimAdjustPanning
  a1ec00f8: '42d48954', // LoadMoveBg
  '6cdfd53c': 'd2f6ad5f', // LoadDefaultBg
  edf16bf7: EM_ALLOC,
  '9108739f': EM_IS_CONTEST
}
// Fonctions dont la fin touche une table de constantes : on ne lit que leurs premiers demi-mots.
const PREFIX: { n: number; fp: string; to: string }[] = [
  { n: 16, fp: '6c202061', to: '56170e0c' }, // GetBattlerSpriteCoord (avant la table de sauts)
  { n: 14, fp: '5a3a39de', to: '2373951a' }, // ScanlineEffect_SetParams
  { n: 12, fp: '147182b6', to: '6a888606' }, // GetMonData (avant sa table de sauts)
  // Rouge Feu USA / Vert Feuille : même code que Rouge Feu FR, mais table de sauts (adresses) ou adresse de gTasks
  // rangée dans la fonction : empreinte normale différente (relevé sur BPRF, BPRE, BPGF, BPGE)
  { n: 12, fp: '912963cb', to: '56170e0c' }, // GetBattlerSpriteCoord (jusqu'au saut dans la table)
  { n: 16, fp: 'c5f704c1', to: '8bd3e74d' } // CreateTask (avant la constante gTasks)
]
// Empreintes Rouge Feu à ne jamais remplacer (même forme que Alloc, autre rôle)
const KEEP = new Set<string>(['73f9ae24', 'e388b83e', 'd91ae66c'])
const FR_VALUES = new Set<string>(Object.values(ALIAS).concat(PREFIX.map((p) => p.to)))

// Empreinte « canonique » : celle de Rouge Feu quand la fonction est reconnue (Émeraude), sinon l'empreinte normale.
export function canonFp(rom: Uint8Array, addr: number): string {
  const std = fingerprintRom(rom, addr)
  if (KEEP.has(std) || FR_VALUES.has(std)) return std
  const a = ALIAS[fingerprintTight(rom, addr)]
  if (a) return a
  for (const p of PREFIX) if (fingerprintTight(rom, addr, p.n) === p.fp) return p.to
  return std
}
