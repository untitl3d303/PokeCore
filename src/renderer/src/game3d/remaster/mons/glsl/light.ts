// Lumière ajoutée après les étages de la ROM : soleil, ciel, sol, ombres portées.
export const LUMIERE = (n: number, oeil: boolean): string => `
{vec3 H=normalize(uLight+V);float a=max(rugueux*rugueux,0.02),nhh=max(dot(N,H),0.0),vh=max(dot(V,H),0.0),nll=max(dot(N,uLight),0.0),nvv=max(dot(N,V),0.05);
float D=a*a/(3.14159*pow(nhh*nhh*(a*a-1.0)+1.0,2.0)),F=0.04+0.96*pow(1.0-vh,5.0),G=1.0/mix(max(nll,0.05)+nvv,2.0*nll*nvv+0.02,1.0-a);
float reflet=min(D*F*G*0.5,3.0)*nll*brillant*3.0;
if(dot(normalize(vNormal),V)<-0.35)N=-N;float ao=uPoil>0.0?1.0:creuxEcran(vPos,normalize(vNormal),uTaille.x*${n === 1 ? '0.045,8' : n === 2 ? '0.055,10' : '0.075,14'});
ao=mix(ao,smoothstep(0.0,0.75,ao),uCarte);if(uEssai>0.5&&uEssai<1.5)ao=1.0;ao=mix(ao,max(ao,0.8),corneE);
${n < 3 ? `color*=mix(vec3(1.0),mix(vec3(0.42,0.36,0.44),vec3(1.0),ao),${n === 1 ? '0.65' : '0.85'});
color+=reflet*vec3(1.0,0.97,0.9)*smoothstep(0.0,0.4,toon)*ao;
// l'aile laisse passer la lumière quand elle vient de derrière
color+=t0.rgb*t0.rgb*mince*${n === 1 ? '0.10' : '0.30'}*max(dot(-N,uLight),0.0);
` : `
// niveau 3 : la lumière plate de la console est remplacée (soleil, ciel, sol, ombres portées, peau qui laisse passer la lumière)
vec3 base=pow(clamp(uCoton>0.5?t0.rgb:prev.rgb,0.0,1.0),vec3(2.2));if(uCoton>0.5)ao=mix(ao,1.0,0.75);
float porte=${oeil ? 'mix(1.0,ombrePortee(vWorldL,max(dot(normalize(vNormal),uLight),0.0)),max(peauO,0.25))' : 'ombrePortee(vWorldL,max(dot(normalize(vNormal),uLight),0.0))'};
if(uEssai>1.5)porte=1.0;porte=mix(porte,1.0,humideG*0.45);vec3 traverse=mix(mix(vec3(0.28,0.12,0.06),vec3(0.20,0.17,0.15),uPlume),vec3(0.03),uRoche);if(uCoton>0.5)traverse=vec3(0.42,0.40,0.38);vec3 enrobe=clamp((vec3(dot(N,uLight))+traverse)/(1.0+traverse),0.0,1.0);
vec3 haut=normalize((uVue*vec4(0.0,1.0,0.0,0.0)).xyz);float ciel=dot(N,haut)*0.5+0.5;
vec3 soleil=vec3(1.0,0.95,0.86)*1.12,amb=mix(vec3(0.17,0.125,0.10),vec3(0.25,0.29,0.36),ciel);
vec3 lu=soleil*enrobe*mix(vec3(0.05,0.02,0.01),vec3(1.0),porte)+amb*ao*mix(ao,1.0,0.4);
vec3 c=base*lu;
c+=base*vec3(1.0,0.55,0.35)*mince*soleil*0.38*max(dot(-N,uLight)*0.6+0.4,0.0)*mix(0.35,1.0,ao);
c+=reflet*soleil*0.55*porte*ao;
float fr=0.03+0.5*pow(1.0-nvv,4.0)*(1.0-rugueux*0.6);c+=fr*amb*ao*(0.4+brillant)*0.9;
if(metal>0.01){vec3 Rm=reflect(-V,N);float um=dot(Rm,haut),lm=max(dot(Rm,uLight),0.0),flou=mix(0.38,0.11,poli);
vec3 mi=mix(vec3(0.075,0.07,0.07),vec3(0.34,0.385,0.45),smoothstep(-flou,flou,um+0.05));mi+=vec3(0.95,0.98,1.05)*smoothstep(0.50-flou,0.62+flou,um)*0.34;mi*=1.0-0.55*smoothstep(flou+0.14,0.0,abs(um-0.06));
mi+=soleil*mix(0.55,1.0,poli)*(smoothstep(0.72-flou,1.0,lm)*0.75*porte);
// or : le reflet bleu du ciel sur du jaune tirait au vert
float dore=smoothstep(0.15,0.5,(min(base.r,base.g)-base.b)/max(max(base.r,base.g),0.02));mi=mix(mi,vec3(1.12,0.98,0.80)*dot(mi,vec3(0.33,0.45,0.22))*1.12,dore);vec3 bM=base*mix(vec3(1.0),vec3(1.06,min(1.0,0.80*base.r/max(base.g,0.02)),0.9),dore);
vec3 F0=bM*mix(0.72,0.90,poli),Fm=F0+(1.0-F0)*pow(1.0-nvv,5.0)*0.6;
c=mix(c,bM*lu*0.26+mi*Fm*mix(0.30,1.0,ao)*mix(0.55,1.0,porte)+reflet*soleil*F0*1.2*porte*ao,metal);}
if(uLave>0.5){float pu=0.90+0.10*sin(uT*1.3+vRest.y/uTaille.x*9.0);vec3 ch=mix(vec3(0.30,0.012,0.0),mix(vec3(0.80,0.065,0.006),vec3(1.0,0.36,0.035),smoothstep(0.60,1.0,vLa)),smoothstep(0.05,0.60,vLa));c=mix(c,c*0.42+ch*pu*mix(0.80,1.0,nvv),smoothstep(0.02,0.40,vLa));c+=vec3(0.30,0.03,0.005)*vLc*pow(1.0-nvv,2.0)*0.5;}
if(uLampe>0.5){float pu=0.93+0.07*sin(uT*2.4),mb=max(max(base.r,max(base.g,base.b)),0.04);vec3 co=pow(base/mb,vec3(1.15));c=co*(0.62+0.34*nvv)*pu+vec3(1.0,0.94,0.80)*pow(nvv,5.0)*0.55*pu+reflet*soleil*0.12;}
if(uPapil>0.5){float dl=dot(N,uLight),fa=dl>0.0?dl*mix(0.12,1.0,porte):-dl*0.62,bs=smoothstep(0.10,0.32,dot(base,vec3(0.3,0.59,0.11)));vec3 ir=0.5+0.5*cos(6.283*(vFil*0.7+nvv*1.1+vec3(0.0,0.33,0.62)));
c=base*(soleil*(0.20+0.85*fa)*mix(vec3(1.0),vec3(1.08,0.98,0.86),step(dl,0.0))+amb*mix(0.5,1.0,ao)*1.25);c+=ir*(0.022+0.10*pow(max(dot(N,H),0.0),10.0)*porte+0.10*pow(1.0-nvv,3.0))*mix(1.0,0.45,bs)*soleil;}
if(uChitine>0.5&&uAile>0.5){// aile : presque du verre, reflets de bulle de savon, nervures ambrées
vec3 bg=pow(clamp(albedo,0.0,1.0),vec3(2.2));float sa=smoothstep(0.22,0.5,max(albedo.r,max(albedo.g,albedo.b))-min(albedo.r,min(albedo.g,albedo.b))),nv=abs(dot(N,V)),fr=pow(1.0-nv,2.5),dl=abs(dot(N,uLight));
vec3 irise=0.5+0.5*cos(6.283*(vFil*1.1+nv*1.6+vec3(0.0,0.33,0.62)));vec3 Rf=reflect(-V,dot(N,V)<0.0?-N:N);float sp=pow(max(dot(Rf,uLight),0.0),60.0),la=pow(max(dot(Rf,uLight),0.0),9.0),ci=smoothstep(-0.1,0.7,dot(Rf,haut));
vec3 mem=mix(bg,vec3(dot(bg,vec3(0.3,0.59,0.11)))*vec3(0.95,1.0,1.05),0.55*(1.0-sa))*(0.35+0.55*dl)*soleil;mem+=irise*(0.17+0.60*fr+0.50*la)*mix(0.5,1.0,ci);mem+=vec3(0.75,0.85,1.0)*ci*fr*0.45+soleil*sp*1.3;
vec3 nerv=mix(vec3(0.16,0.10,0.05),bg*0.30,sa*0.7)*(0.55+0.75*dl)*soleil+soleil*(la*0.18+sp*0.4);
c=mix(mem,nerv,vNer);vAl=clamp(mix(mix(0.30,0.54,sa)+0.06*(vCel-0.5)+0.38*fr+0.28*la+sp,0.88,vNer),0.0,1.0);}
if(uCristal>0.5&&vC>0.01){// glace et cristal : on voit dedans, les fêlures accrochent la lumière, les bords s'allument
vec3 bg=pow(clamp(albedo,0.0,1.0),vec3(2.2));{float lb=dot(base,vec3(0.3,0.59,0.11)),la=dot(bg,vec3(0.3,0.59,0.11));bg=mix(bg,base*clamp(la*0.95/max(lb,0.02),0.8,2.5),0.60);}float bo=1.0-nvv,dl=dot(N,uLight),op=pow(clamp(0.5-0.5*dl,0.0,1.0),1.5);
vec3 bR=refract(-V,N,0.76);float s1=dot(bR,haut),s2=dot(bR,uLight);float bande=smoothstep(-0.55,-0.15,s1)*0.5+smoothstep(0.05,0.35,s1)*0.8;
vec3 disp=vec3(smoothstep(0.30,0.75,s2+0.05),smoothstep(0.30,0.75,s2),smoothstep(0.30,0.75,s2-0.05));
vec3 j=bg*(vec3(0.34,0.38,0.44)*mix(0.7,1.0,ao)+soleil*(0.30*clamp(dl*0.6+0.4,0.0,1.0)*mix(0.6,1.0,porte)+0.55*op*mix(0.6,1.0,ao)+0.30*bande));
j*=1.0+vFac*0.75;j+=disp*bg*0.7*soleil;j+=(bg*0.45+vec3(0.30,0.36,0.40))*clamp(vFis,0.0,1.6)*mix(0.45,0.85,porte)*soleil;
j+=(bg*0.5+0.12)*pow(bo,2.2)*0.8*soleil;
if(!gl_FrontFacing)j=bg*(vec3(0.42,0.47,0.55)+soleil*(0.5*op+0.45*bande))*(1.0+vFac);
vec3 gi=(bg*0.35+vec3(0.52,0.56,0.60))*lu;j=mix(j,gi,vGiv*0.50);j+=vEcl*2.2*porte;
c=mix(c,j,vC);vAl=1.0-vC*(0.62-0.34*pow(bo,1.6))*(1.0-0.55*vGiv)*(1.0-0.45*clamp(vFis,0.0,1.0));vLu=dot(c,vec3(0.3,0.59,0.11));}
if(uGelee>0.5&&vJ>0.01){base=mix(base,pow(clamp(albedo,0.0,1.0),vec3(2.2)),0.75);// gelée : la lumière entre, se colore dans l'épaisseur et ressort du côté opposé
float ep=smoothstep(0.15,0.95,vThin),dl=dot(N,uLight),op=pow(clamp(0.5-0.5*dl,0.0,1.0),1.6),bo=1.0-nvv;vec3 coeur=pow(base,vec3(mix(1.0,1.40,ep)))*mix(1.05,1.30,ep);
vec3 j=coeur*(vec3(0.36,0.38,0.42)*mix(0.6,1.0,ao)+soleil*(0.50*clamp(dl*0.6+0.4,0.0,1.0)*mix(0.72,1.0,porte)+0.95*op*mix(0.7,1.0,ao)));
j+=base*pow(bo,1.8)*0.34*soleil;j*=1.0-vBom*0.30;j+=(base*0.55+0.22)*vBul*soleil*mix(0.45,0.8,porte);
j=max(mix(vec3(dot(j,vec3(0.3,0.59,0.11))),j,mix(2.0,1.35,smoothstep(0.12,0.32,sat))),0.0);
if(!gl_FrontFacing)j=coeur*(vec3(0.45,0.46,0.50)+soleil*(0.55*op+0.35))*(1.0-0.45*pow(1.0-bo,2.0));
c=mix(c,j,vJ);vAl=1.0-vJ*mix(0.72,0.52,ep)*mix(1.0,0.45,pow(bo,1.5))*(1.0-0.55*uPlein);vAl=min(1.0,vAl+(vBul*0.5+vBom*0.25)*vJ);vLu=dot(c,vec3(0.3,0.59,0.11));}
if(uSpectre>0.5&&vG>0.01){// matière de fumée : cœur sombre, lumière diffuse, bord qui luit et se défait
float bo=1.0-nvv,lk=max(dot(uSkin,vec3(0.3,0.59,0.11)),0.08);vec3 vi=pow(clamp(normalize(uSkin+VIO(vec3(0.10,0.0,0.24),vec3(0.0,0.05,0.06))),0.0,1.0),vec3(2.2));
c=mix(c,c*mix(VIO(vec3(0.62,0.52,0.80),vec3(0.58,0.64,0.68)),vec3(1.15,1.05,1.2),smoothstep(0.1,0.8,bo+(vVol-0.5)*0.6)),vG);
c+=vi*vG*(pow(bo,2.2)*0.55*(0.55+0.9*vVol)+pow(clamp(vVol*1.25,0.0,1.0),6.0)*0.10)*(0.45+0.55*max(dot(N,uLight)*0.5+0.5,porte*0.6));
c+=vi*vG*smoothstep(0.55,1.0,bo+(vVol-0.5)*0.3)*0.16;vAl=1.0;}
${oeil ? 'if(uSpectre>0.5)c+=base*(1.0-vG)*smoothstep(0.12,0.4,dot(base,vec3(0.3,0.59,0.11)))*mix(0.12,0.55,smoothstep(0.15,0.5,sat));' : ''}
if(uPlante>0.5){float env=max(dot(-N,uLight)*0.65+0.35,0.0);c+=base*(vec3(0.80,0.90,0.25)*vF*0.27+vec3(1.0,0.42,0.48)*vP*0.42)*soleil*env*mix(0.35,1.0,ao);
c+=(vF*0.10+vP*0.05)*pow(1.0-nvv,3.0)*amb*ao*2.0;}
if(uChitine>0.5||uObjet>0.5){float ver=max(chit,corneE*0.6);vec3 Rc=reflect(-V,Neau);float nc=max(dot(Neau,V),0.0),uc=dot(Rc,haut),nhc=max(dot(Neau,H),0.0),lc=max(dot(Rc,uLight),0.0),fc=0.065+0.66*pow(1.0-nc,3.4);
vec3 mc=mix(vec3(0.06,0.055,0.05),vec3(0.30,0.34,0.41),smoothstep(-0.2,0.3,uc));mc+=vec3(0.9,0.94,1.0)*smoothstep(0.48,0.82,uc)*0.7;
// léger film irisé, seulement en biais
vec3 iri=0.5+0.5*cos(6.283*(nc*1.15+vec3(0.0,0.33,0.62)));mc*=mix(vec3(1.0),iri*1.7,0.38*smoothstep(0.95,0.35,nc)*chit*(1.0-uObjet));
c=mix(c,mc*mix(0.35,1.0,ao)*mix(0.55,1.0,porte),fc*ver);
c+=soleil*ver*(pow(nhc,260.0)*1.1+pow(nhc,42.0)*0.26+smoothstep(0.60,0.92,lc)*0.06)*porte*smoothstep(0.0,0.15,nll)*mix(0.45,1.0,ao);}
if(eau>0.01){vec3 Re=reflect(-V,Neau);float ne=max(dot(Neau,V),0.0),fe=0.06+0.75*pow(1.0-ne,3.2),up=dot(Re,haut),nh=max(dot(Neau,H),0.0),le=max(dot(Re,uLight),0.0);
vec3 mi=mix(vec3(0.05,0.055,0.065),vec3(0.30,0.36,0.46),smoothstep(-0.25,0.35,up));mi+=vec3(0.85,0.9,1.0)*smoothstep(0.55,0.9,up)*0.9;if(uGelee>0.5||uCristal>0.5)mi=max(mi,c*0.9);
c*=1.0+perle*clamp((dot(N,uLight)-dot(Neau,uLight))*1.5,-0.5,0.8);c=mix(c,mi*mix(0.45,1.0,ao)*mix(0.6,1.0,porte),fe*eau);
c+=soleil*eau*(pow(nh,420.0)*1.5+pow(nh,90.0)*0.42+smoothstep(0.55,0.90,le)*0.13)*porte*smoothstep(0.0,0.15,nll)*mix(0.5,1.0,ao);}
if((uGelee>0.5&&vJ>0.01)||(uCristal>0.5&&vC>0.01))vAl=min(1.0,vAl+max(dot(c,vec3(0.3,0.59,0.11))-vLu,0.0)*1.6);
c+=base*uFourrure*uPoil*(0.55*pow(1.0-max(dot(normalize(vNormal),V),0.0),2.5)*(0.35+0.65*porte))*soleil;
if(uJoyau>0.5&&vJo>0.01){vec3 cJ=c;// pierre taillée : couleur profonde, facettes qui renvoient la lumière à l'intérieur, reflet net en surface
vec3 q=vRest/uTaille.x,qx=dFdx(q),qy=dFdy(q),Px=dFdx(vPos),Py=dFdy(vPos),Ns=normalize(vNormal),W=-V;if(dot(Ns,V)<0.0)Ns=-Ns;float pq=max(length(qx),length(qy)),cn=dot(W,Ns);vec3 Wt=W-Ns*cn;
float xx=dot(Px,Px),xy=dot(Px,Py),yy=dot(Py,Py),wx=dot(Wt,Px),wy=dot(Wt,Py),de=max(xx*yy-xy*xy,1e-12);vec3 dq=normalize((qx*(wx*yy-wy*xy)+qy*(wy*xx-wx*xy))/de*sqrt(xx)/max(length(qx),1e-7)*0.6+normalize(vRestN)*cn);
float mx=max(max(albedo.r,max(albedo.g,albedo.b)),0.05);vec3 te=pow(clamp(albedo/mx,0.0,1.0),vec3(4.6)),fond=te*mix(0.45,0.85,smoothstep(0.55,1.0,mx));
vec3 Rr=refract(-V,Ns,0.57),in3=vec3(0);float som=0.0;
for(int i=0;i<3;i++){float k=float(i),S=(10.0+k*5.0)*(uJoyau>2.5?0.32:1.0);vec3 gc;float bd,id;cassure((q+dq*(0.018+k*0.030))*S+k*13.0,pq*S,gc,bd,id);vec3 nf=normalize(Ns+gc*(1.5+k*0.5)),Ri=reflect(Rr,nf);
float u=dot(Ri,haut),s=dot(Ri,uLight),ec=0.10+0.62*smoothstep(0.0,0.6,u)+1.7*smoothstep(0.70,0.97,s)*mix(0.35,1.0,porte)+0.25*smoothstep(-0.35,-0.8,u);
float w=0.52/(1.0+k*0.55);in3+=pow(max(fond,vec3(0.004)),vec3(0.90+k*0.40))*ec*w;in3+=mix(te,vec3(1.0),0.15)*smoothstep(0.030+pq*S,0.0,bd)*0.09*w*(0.4+ec);}
float nv=max(dot(Ns,V),0.0),nh=max(dot(Ns,H),0.0),Fj=0.085+0.80*pow(1.0-nv,4.0);vec3 Rs=reflect(-V,Ns);float us=dot(Rs,haut),ls=max(dot(Rs,uLight),0.0);
vec3 stu=mix(vec3(0.05,0.055,0.07),vec3(0.30,0.36,0.46),smoothstep(-0.2,0.3,us))+vec3(0.95,0.98,1.05)*smoothstep(0.46,0.54,us)*0.9;
c=in3*soleil*mix(0.6,1.0,ao)+fond*(amb*0.55+soleil*0.10);c=mix(c,stu,Fj*mix(0.5,1.0,ao));
c+=soleil*porte*(pow(nh,700.0)*3.0+pow(nh,70.0)*0.35+smoothstep(0.80,0.97,ls)*0.10);c=mix(cJ,c,vJo);}
if(uGlow>0.0){vec3 Fl=uGlowPos-vPos;float d=length(Fl);c+=pow(max(1.0-d/uGlow,0.0),2.0)*uGlowColor*uGlowColor*(0.3+1.3*max(dot(N,Fl/max(d,0.001)),0.0))*(base+0.03);}
float fort=max(c.r,max(c.g,c.b));if(fort>0.75)c*=(0.75+0.25*(1.0-exp(-(fort-0.75)/0.25)))/fort;color=pow(clamp(c,0.0,1.0),vec3(1.0/2.2));
`}}
`
