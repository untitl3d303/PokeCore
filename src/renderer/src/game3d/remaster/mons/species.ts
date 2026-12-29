// Matière de chaque espèce, dix par ligne (nos choix, faits à l’œil). e écailles, d écailles douces, g écailles moyennes,
// f fourrure, u plumes, r roche, b bloc, h humide, m métal, c carapace, p plante, t tige, s spectre, l gelée, k cristal,
// N peau nue, O objet lisse, B bois, T tissu, L peau lisse, C cuir, V lave.
const NAMES: Record<string, string> = {e:'',d:'doux',g:'gros',f:'fourrure',u:'plumes',r:'roche',b:'bloc',h:'humide',m:'metal',c:'carapace',p:'plante',t:'tige',s:'spectre',l:'gelee',k:'cristal',N:'peau',O:'objet',B:'bois',T:'tissu',L:'lisse',C:'cuir',V:'lave'}
const L=`1 pppdgehhhN
11 ccNccuuuff
21 uugeffggNN
31 eNNeffffff
41 NNtttccfcf
51 ffffhffffh
61 hhNNNNNNtt
71 tllrrrffNN
81 mmuuuhhllc
91 cssSbNNccm
101 mOBNNNNNNN
111 CCNtedghhN
121 NNcTfgcfeh
131 hlfhffOccc
141 cdfuuuhhdL
151 NpppfffdgE
161 ffuuccccNh
171 hfffNfuuff
181 NthhBhtttf
191 ttchhffuNs
201 ONfBmdcmff
211 hcccfffVVf
221 fhhhuhmffe
231 NNOffNNNfd
241 fNfffdbeuu
251 tdgeuuuhhh
261 ffffNcccct
271 ttBBfuuuuL
281 LLccttfffc
291 ccNNNNNhbf
301 fNNmmmNNff
311 ffcctlNhhh
321 hffbNNfcce
331 ttuufErrhh
341 ccrrttcchh
351 NgTTTTpOfN
361 fkfffchheh
371 dcemmmbkmN
381 NheeNNpppf
391 ffuuuuuuff
401 ccfffttgeb
411 bttcccffft
421 thhfOOffsu
431 ffOffmmBNN
441 usdgefffNN
451 cchhthhhff
461 fmNCtfgucf
471 fcfOLbTTON
481 NNmembeNll
491 TfNfdggNNf
501 ffffffffff
511 ffffffNNuu
521 uffrrrffff
531 fNNNhhhNNt
541 ttcccttTth
551 dgefftrrdg
561 OsmhhuuNNf
571 fffTTTlllu
581 ukkkfffcct
591 tllhffmmmm
601 mhhhNNOOOd
611 gefFkcchff
621 errmmfuuuu
631 fmffffffff
641 NNueNefNmf
651 fffffhhhff
661 uuucccfftt
671 tffffffFmm
681 mfffOhhrrh
691 hccdgdeNNf
701 ufklllmBBt
711 tkkNNfuekN
721 muuufffhhh
731 uuuffccccf
741 uffffhccff
751 ccttttdgff
761 ttttffccrr
771 hffrfefTHf
781 tdgeOOOOsO
791 fNlccNmTeb
801 msNcrOf`
const T: string[] = [];for(const l of L.split('\n')){const [n,c]=l.split(' ');[...c].forEach((x,i)=>T[+n+i]=NAMES[x]===undefined&&NAMES[x.toLowerCase()]!==undefined?x.toLowerCase():x)}
// formes qui n’ont pas la matière de leur espèce
const FORMS: Record<string, string> = {'27.1':'m','28.1':'m','412.1':'r','413.1':'r','412.2':'T','413.2':'T','555.1':'r','774.7':'O','774.8':'O','774.9':'O','774.10':'O','774.11':'O','774.12':'O','774.13':'O','800.1':'m','800.2':'N','800.3':'O'}

// corrections après lecture des planches
Object.assign(T,{548:'t',639:'N',10:'c',13:'c',265:'c',103:'t',685:'T'})

/** matière de l’espèce (numéro du {#Dex}) sous cette forme ; null : rien à refaire */
export function surfaceOf(species: number, form: number): string | null {
  const letter = FORMS[species + '.' + form] ?? T[species]
  return letter === undefined ? null : (NAMES[letter] ?? null)
}
