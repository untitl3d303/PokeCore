// Surface de chaque matière (suite) : écailles, roche, plantes, ailes, griffes.
export const surfaceEnd = (n: number, oeil: boolean, bouche: boolean): string => `${`
${n >= 2 ? `
if(uFourrure>0.5){vec4 po=texture(uPoils,uCoton>0.5?p*12.0+bruit(p*14.0+uPoil*0.5).yzw*1.1:p*21.0),pg=texture(uPoils,p*4.0+0.37);
if(uPoil>0.0){float bout=uPoil/(0.55+0.45*po.g);poilA=smoothstep(0.0,0.16,po.r-mix(0.30,0.84,bout))*step(0.3,poilu);if(poilA<0.08)discard;}
teinte*=mix(1.0,(0.88+0.24*po.b)*(0.95+0.10*pg.b),poilu);albedo*=mix(vec3(1.0),mix(mix(vec3(0.70,0.69,0.70),mix(vec3(0.80,0.66,0.46),vec3(0.60,0.66,0.76),froid),smoothstep(0.12,0.40,sT)),mix(vec3(1.08,1.09,1.12),mix(vec3(1.10,1.08,1.05),vec3(1.06,1.10,1.14),froid),smoothstep(0.12,0.40,sT)),pow(uPoil,0.6)),poilu*(1.0-uCoton));if(uCoton>0.5){vec4 fl=bruit(p*13.0),f2=bruit(p*31.0);teinte=1.0+(fl.x-0.5)*0.10+(f2.x-0.5)*0.12;g=fl.yzw*0.26+f2.yzw*0.22;albedo=mix(albedo,vec3(0.94,0.96,1.02),uCotT)*mix(vec3(0.80,0.79,0.80),vec3(1.08),pow(uPoil,0.7));}g+=(po.gba-0.5)*150.0*0.0016*poilu*uPoil;}
float roche=0.0;
if(uRoche>0.5){roche=${oeil ? 'smoothstep(0.30,0.42,lum)*(1.0-smoothstep(0.66,0.76,lum));roche=max(roche,ressemble)' : '1.0'};corne=0.0;clair=0.0;mince=0.0;ecaille=0.0;
vec3 w=p+(vec3(bruit(p*9.0).x,bruit(p*9.0+7.0).x,bruit(p*9.0+15.0).x)-0.5)*0.035;
// grandes et petites cassures
vec3 g1,g2,g3;float b1,b2,b3,i1,i2,i3;cassure(w*15.0,pas*15.0,g1,b1,i1);cassure(w*41.0+3.0,pas*41.0,g2,b2,i2);cassure(w*vec3(9.0,12.0,9.0)+9.0,pas*10.0,g3,b3,i3);
vec3 g4,g5;float b4,b5,i4,i5;cassure(w*118.0+5.0,pas*118.0,g4,b4,i4);cassure(p*vec3(300.0)+8.0,pas*300.0,g5,b5,i5);
vec4 m0=bruit(p*5.0),m1=bruit(p*24.0+2.0),m2=grain(p*85.0),m3=grain(p*260.0),m4=grain(p*620.0);
float v2=smoothstep(0.5,0.1,pas*41.0),v3=smoothstep(0.5,0.12,pas*110.0),v4=smoothstep(0.5,0.12,pas*330.0),v5=smoothstep(0.5,0.12,pas*760.0);
float eclat=smoothstep(0.42,0.62,m1.x);
g+=(g1*1.05+g2*1.15*eclat*v2+m1.yzw*0.16+m2.yzw*0.07*v3+g4*0.95*v3+g5*0.95*v4+m4.yzw*0.10*v5)*roche;
// petits trous
float trou=step(0.90,i4)*smoothstep(0.02,0.16,b4)*v3*smoothstep(0.42,0.6,m1.x);
// fissures dessinées par la ROM : creusées ; fissures fines ajoutées par endroits
float trait=0.0,creuse=0.0;
${oeil ? '' : `{vec3 hu=vec3(vUv,1.0);vec2 uvR=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu))+(m1.yz-m2.yz*0.5)*0.0006;float ls=max(dot(uSkin,vec3(0.3,0.59,0.11)),0.2);
vec4 k0=texture(uCuit0,uvR);vec3 doux=k0.rgb;vec2 pente=texture(uCuit1,uvR).xy;albedo=doux;
// trait noir fin : la pierre reprend la couleur d'à côté (une grande zone sombre, comme la bouche, reste)
float clairs=k0.a;float l2=dot(doux,vec3(0.3,0.59,0.11))/ls;
trait=smoothstep(0.88,0.42,l2+(m3.x-0.5)*0.16*v4);
vec2 dt=vec2(dot(pente,dFdx(uvR)),dot(pente,dFdy(uvR)))*mix(0.0055,0.012,uNoir);float ld=length(dt),mx=pas*1.1;gs+=dt*min(1.0,mx/max(ld,1e-7))*smoothstep(0.0,0.15,trait);float gomme=smoothstep(0.12,0.30,clairs)*(1.0-uNoir);albedo=mix(albedo,texture(uCuit2,uvR).rgb,smoothstep(0.02,0.35,trait)*gomme);creuse=trait;trait*=1.0-gomme;}`}
float fine=(1.0-smoothstep(0.002,0.009+pas*14.0,b3+(m3.x-0.5)*0.012))*smoothstep(0.50,0.66,m0.x)/(1.0+pas*120.0);
creuxE=max(max(fine*0.8,trait)*roche,trou*0.5*roche);
// arêtes usées plus claires, poussière dessus, taches de minéral
float arete=(1.0-smoothstep(0.0,0.07+pas*15.0,b1))*0.6+(1.0-smoothstep(0.0,0.10+pas*41.0,b2))*eclat*0.4*v2;
teinte*=1.0+((i1-0.5)*0.16+(i2-0.5)*0.10*eclat*v2+(m0.x-0.5)*0.20+(m1.x-0.5)*0.18+(m2.x-0.5)*0.12*v3+(i4-0.5)*0.12*v3+(i5-0.5)*0.15*v4+(m4.x-0.5)*0.30*v5+arete*0.13-fine*0.55*mix(0.35,1.0,uNoir)-creuse*0.05*(1.0-uNoir)-trou*0.28-trait*0.42)*roche;
albedo*=mix(vec3(1.0),0.88*mix(vec3(0.955,0.975,1.03),vec3(1.0,0.985,0.985),smoothstep(0.3,0.7,m0.x+(m1.x-0.5)*0.5)),roche);
float dessus=smoothstep(0.35,0.95,dot(normalize(vRestN),vec3(0.0,1.0,0.0))+(m1.x-0.5)*0.8);albedo=mix(albedo,albedo*vec3(1.13,1.11,1.07),dessus*roche*(1.0-trait));
encre=0.0;}
vec3 gE=vec3(0);float vE=0.0,vS=0.0;
if(uChitine>0.5&&uAile>0.5){// membrane : fine, plissée, tendue entre les nervures
vec3 nn=normalize(vRestN);float co=p.x<0.0?-1.0:1.0;vec3 q3=p-uAileR.xyz*vec3(co,1.0,1.0);vec3 e1=normalize(vec3(co,0.55,-0.35));e1=normalize(e1-nn*dot(e1,nn));vec3 e2=cross(nn,e1)*co*(nn.z<0.0?-1.0:1.0);vec2 q=vec2(dot(q3,e1),dot(q3,e2))/uAileR.w;
vec4 b1=bruit(FT(p)*9.0),b2=bruit(FT2(p)*30.0);vec4 ne=nervures(q+(b1.yz)*0.006,pas/uAileR.w);vec3 gc;float bc,ic;cassure(p*vec3(75.0)+b1.yzw*0.2,pas*75.0,gc,bc,ic);float fin=smoothstep(0.10,0.02,bc)*smoothstep(0.7,0.2,pas*75.0);
vNer=max(ne.x,fin*0.22);vCel=ne.y;vFil=b1.x*0.8+b2.x*0.25+ne.y*0.35+ne.w*0.6;
${oeil || bouche ? '' : `{vec3 hu=vec3(vUv,1.0);vec2 uvM=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu)),pM;float tr;albedo=gomme(uvM,tr,pM);float mm=max(albedo.r,max(albedo.g,albedo.b)),sm=smoothstep(0.10,0.22,mm-min(albedo.r,min(albedo.g,albedo.b)));albedo=mix(vec3(0.88,0.91,0.94),albedo,sm);}`}
corne=0.0;clair=0.0;mince=0.0;ecaille=0.0;encre=0.0;teinte=1.0;g=FTi(b1.yzw)*0.05+FTi2(b2.yzw)*0.035+(vec3(fract(ne.y*7.3),fract(ne.y*13.7),fract(ne.y*29.1))-0.5)*0.16;}
if(uCristal>0.5){float lk=max(dot(uSkin,vec3(0.3,0.59,0.11)),0.2);vC=uGlace*${oeil ? 'smoothstep(0.2,0.6,ressemble)' : 'smoothstep(0.14,0.30,max(lum,sat))'};
ecaille=0.0;mince*=1.0-vC;clair=0.0;corne=0.0;g*=0.0;teinte=1.0;eau=vC;encre*=1.0-vC;
${oeil ? '' : 'if(vC<0.99){vec4 r1=bruit(FT(p)*16.0),r2=grain(p*95.0),r3=grain(p*230.0);float w2=smoothstep(0.9,0.25,pas*95.0),w3=smoothstep(0.9,0.25,pas*230.0);teinte*=1.0+((r1.x-0.5)*0.22+(r2.x-0.5)*0.22*w2+(r3.x-0.5)*0.16*w3)*(1.0-vC);g+=(FTi(r1.yzw)*0.05+r2.yzw*0.09*w2+r3.yzw*0.05*w3)*(1.0-vC);}'}
if(vC>0.01){${oeil || bouche ? '' : `{vec3 hu=vec3(vUv,1.0);vec2 uvM=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu)),pM;float tr;vec3 al=gomme(uvM,tr,pM);albedo=mix(albedo,al,0.7*vC);}`}
vec4 a1=bruit(FT(p)*4.0),a2=bruit(FT2(p)*13.0),a3=grain(p*150.0);float v3=smoothstep(0.9,0.25,pas*150.0);
vec3 Px=dFdx(vPos),Py=dFdy(vPos),Np=normalize(cross(Px,Py)),W=normalize(vPos);if(dot(Np,W)>0.0)Np=-Np;float cn=dot(W,Np);vec3 Wt=W-Np*cn;float xx=dot(Px,Px),xy=dot(Px,Py),yy=dot(Py,Py),wx=dot(Wt,Px),wy=dot(Wt,Py),de=max(xx*yy-xy*xy,1e-12);
vec3 d0=(dx*(wx*yy-wy*xy)+dy*(wy*xx-wx*xy))/de*sqrt(xx)/max(length(dx),1e-7);d0=normalize(d0*0.75+normalize(vRestN)*cn*0.55);
// voiles de fêlure et facettes prises dans la masse : vus en profondeur
float att=1.0;vec4 n2=bruit(FT2(p+d0*0.08)*vec3(8.0,15.0,8.0));for(int i=0;i<12;i++){vec3 q=p+d0*(0.008+float(i)*0.016);vec4 n1=bruit(FT(q)*6.0+3.0);float vo=smoothstep(0.085+pas*6.0,0.0,abs(n1.x-0.5)/max(length(n1.yzw),0.35));
vFis+=vo*vo*att*0.30*smoothstep(0.42,0.68,n2.x);att*=0.90;}
vec3 gc;float bc,ic,bd,id;cassure((p+d0*0.055)*9.0+a1.yzw*0.05,pas*9.0,gc,bc,ic);cassure((p+d0*0.12)*5.0+9.0,pas*5.0,gc,bd,id);
vFac=(ic-0.5)*0.65+(id-0.5)*0.55;vFis+=smoothstep(0.05+pas*9.0,0.0,bc)*0.22+smoothstep(0.05+pas*5.0,0.0,bd)*0.16;
vec2 bu=bulles(p*vec3(34.0,14.0,34.0),normalize(d0*vec3(34.0,14.0,34.0)),2.4,0.22,pas*30.0);vFis+=bu.x*0.35;
// givre : cristaux fins en surface, surtout vers le haut et par plaques
float hautN=normalize(vRestN).y;vGiv=smoothstep(0.52,0.74,a2.x*0.45+a1.x*0.55+hautN*0.10+(a3.x-0.5)*0.16*v3);
vec3 cg=floor(p*320.0),hg=hash3(cg);vEcl=step(0.955,hg.x)*smoothstep(0.7,0.2,pas*320.0)*smoothstep(0.5,0.1,length(fract(p*320.0)-0.5))*pow(max(sin(dot(hg,vec3(37.0,11.0,23.0))+dot(W,vec3(19.0,27.0,13.0))*3.0),0.0),6.0);
g+=(a3.yzw*0.10*v3*vGiv+FT(a2.yzw)*0.012)*vC;
teinte*=1.0+((a1.x-0.5)*0.16)*vC;}}
if(uGelee>0.5){float lk=max(dot(uSkin,vec3(0.3,0.59,0.11)),0.2);vJ=${oeil ? 'smoothstep(0.2,0.6,ressemble)' : 'smoothstep(0.16,0.34,max(lum,sat))'};
corne=0.0;clair=0.0;mince=0.0;ecaille=0.0;g*=1.0-vJ;teinte=mix(teinte,1.0,vJ);eau=vJ;encre*=1.0-vJ;
${oeil ? '' : `{vec3 hu=vec3(vUv,1.0);vec2 uvM=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu)),pM;float tr;vec3 al=gomme(uvM,tr,pM);vec2 dt=vec2(dot(pM,dFdx(uvM)),dot(pM,dFdy(uvM)));float ld=length(dt);dt*=min(1.0,pas*100.0/max(ld,1e-7));
float bord=smoothstep(0.05,0.11,length(al/max(dot(al,vec3(0.3,0.59,0.11)),0.05)-cp))*smoothstep(0.30,0.45,gCl);tr*=max(${bouche ? '0.0' : 'smoothstep(0.62,0.80,gCl)'},bord);
float pli=(1.0-smoothstep(0.07,0.15,length(ch-cp)))*(1.0-smoothstep(0.84,0.96,lum/lk))*smoothstep(0.35,0.5,lum/lk);vJ=max(vJ,smoothstep(0.05,0.3,tr));eau=vJ;gs+=dt*0.010*max(smoothstep(0.0,0.12,tr),pli);
albedo=mix(albedo,al,smoothstep(0.02,0.2,tr));float gris=uGris*(1.0-smoothstep(0.62,0.78,lum/lk))*(1.0-pli);albedo=mix(albedo,uSkin,max(pli,gris));vJ=max(vJ,gris);eau=vJ;teinte*=1.0-0.16*pli;}`}
vec4 a1=bruit(FT(p)*3.0),a2=bruit(FT2(p)*9.0+(a1.x-0.5)*1.5);g+=(FTi(a1.yzw)*0.035+FTi2(a2.yzw)*0.022)*vJ;
teinte*=1.0+((a1.x-0.5)*0.22+(a2.x-0.5)*0.12)*vJ;
vec3 Px=dFdx(vPos),Py=dFdy(vPos),Np=normalize(cross(Px,Py)),W=normalize(vPos);if(dot(Np,W)>0.0)Np=-Np;float cn=dot(W,Np);vec3 Wt=W-Np*cn;float xx=dot(Px,Px),xy=dot(Px,Py),yy=dot(Py,Py),wx=dot(Wt,Px),wy=dot(Wt,Py),de=max(xx*yy-xy*xy,1e-12);
vec3 d0=(dx*(wx*yy-wy*xy)+dy*(wy*xx-wx*xy))/de*sqrt(xx)/max(length(dx),1e-7)+normalize(vRestN)*cn;d0=normalize(d0*vec3(0.75)+normalize(vRestN)*cn*0.35);
vec3 mt=vec3(0.0,uT*0.004,0.0);vec2 b1=bulles((p-mt)*9.0,d0,1.9,0.30,pas*9.0),b2=bulles((p-mt*1.6)*23.0+3.0,d0,2.6,0.27,pas*23.0);vBul=(b1.x*0.8+b2.x*0.55)*vJ;vBom=(b1.y+b2.y*0.6)*vJ;}
if(uSpectre>0.5){float lk=max(dot(uSkin,vec3(0.3,0.59,0.11)),0.08);vG=(1.0-smoothstep(0.16,0.42,length(ch-cp)))*smoothstep(0.55,0.85,lum/lk)*(1.0-smoothstep(1.15,1.3,lum/lk));
corne=0.0;clair=0.0;mince=0.0;ecaille=0.0;encre*=1.0-vG;g*=(1.0-vG)*0.25;teinte=mix(mix(1.0,teinte,0.35),1.0,vG);
vec3 m1=vec3(0.0,uT*0.016,0.0);vec4 w=bruit(FT(p-m1)*3.0),w2=bruit(FT2(p*vec3(1.0,0.72,1.0)-m1*1.3)*7.5+(w.x-0.5)*2.4),f1=bruit(FT(p*vec3(1.0,0.7,1.0)-m1*1.7)*17.0+(w2.x-0.5)*2.8),f2=bruit(FT2(p-m1*2.0)*44.0+(f1.x-0.5)*3.0),f3=grain(p*170.0);float v2=smoothstep(0.9,0.25,pas*42.0),v3=smoothstep(0.9,0.25,pas*170.0);
float fil=pow(1.0-abs(2.0*w2.x-1.0),5.0),fil2=pow(1.0-abs(2.0*f1.x-1.0),4.0);vVol=clamp(w.x*0.30+w2.x*0.32+f1.x*0.24+mix(0.5,f2.x,v2)*0.14,0.0,1.0);
g+=(FTi2(w2.yzw)*0.05+FTi(f1.yzw)*0.05+FTi2(f2.yzw)*0.025*v2)*vG;
teinte*=1.0+((vVol-0.5)*1.15+fil*0.16+fil2*0.13+(f2.x-0.5)*0.26*v2+(f3.x-0.5)*0.10*v3)*vG;
vec3 ds=mix(VIO(vec3(0.70,0.60,0.86),vec3(0.66,0.72,0.78)),vec3(1.04,0.98,1.06),smoothstep(0.25,0.75,vVol+fil*0.2));albedo*=mix(vec3(1.0),ds,vG);}
if(uPlante>0.5){${oeil || bouche ? 'vF=smoothstep(1.06,1.16,albedo.g/max(albedo.r,0.02))*smoothstep(1.04,1.14,albedo.g/max(albedo.b,0.02))*min(uFeuilles,1.0)*ressemble;vP=uFeu.z*(1.0-smoothstep(1.0,1.1,albedo.g/max(albedo.r,0.02)))*ressemble;vS=smoothstep(0.55,0.95,ressemble)*(1.0-vF)*(1.0-vP);' : `{float mx=max(albedo.r,max(albedo.g,albedo.b));
vF=smoothstep(1.06,1.16,albedo.g/max(albedo.r,0.02))*smoothstep(1.04,1.14,albedo.g/max(albedo.b,0.02))*min(uFeuilles,1.0);vP=uFeu.z*(1.0-smoothstep(1.0,1.1,albedo.g/max(albedo.r,0.02)));
vE=uEco*(1.0-nuV)*step(0.995,uFeuilles)*(1.0-vF)*(1.0-vP)*smoothstep(1.35,1.75,albedo.r/max(albedo.b,0.02))*smoothstep(1.0,1.12,albedo.r/max(albedo.g,0.02))*step(albedo.g,albedo.r)*smoothstep(1.1,1.4,albedo.g/max(albedo.b,0.02));}
corne*=1.0-vP;vS=(1.0-vF)*(1.0-vP)*(1.0-vE)*(1.0-corne)*(1.0-smoothstep(1.25,1.5,albedo.r/max(albedo.g,0.02)));`}
peauO=vS;clair=0.0;mince=0.0;ecaille=0.0;encre*=0.4;g*=0.3;teinte=mix(1.0,teinte,0.5);
vec4 a1=bruit(p*6.0),a2=bruit(p*20.0+4.0),a3=grain(p*110.0),a4=grain(p*280.0);float v3=smoothstep(0.9,0.25,pas*110.0),v4=smoothstep(0.9,0.25,pas*280.0);
${oeil || bouche ? `if(vF>0.01){vec3 gn;float bn,in1,bm,im;cassure(p*62.0,pas*62.0,gn,bn,in1);cassure(p*62.0*2.4,pas*62.0*2.4,gn,bm,im);float r1=smoothstep(0.055,0.01,bn)*smoothstep(0.6,0.15,pas*62.0),r2=smoothstep(0.08,0.015,bm)*smoothstep(0.6,0.15,pas*62.0*2.4),nerve=max(r1*0.26,r2*0.16);
teinte*=1.0+(nerve*0.20+(in1-0.5)*0.10*smoothstep(0.6,0.15,pas*62.0)+(a1.x-0.5)*0.30+(a3.x-0.5)*0.10*v3)*vF;float jaune=smoothstep(0.55,0.75,a1.x*0.6+a2.x*0.4),fane=smoothstep(0.66,0.74,a2.x*0.7+a3.x*0.3);
albedo=mix(albedo,albedo*mix(mix(vec3(0.62,0.72,0.54),vec3(0.82,0.84,0.55),jaune),vec3(1.04,1.04,0.80),nerve*0.75),vF);albedo=mix(albedo,vec3(0.45,0.36,0.17),fane*0.35*vF);}
if(vP>0.01){vec2 cf=p.xz-uFeu.xy;float rr=length(cf);vec2 cd=cf/max(rr,1e-4);vec4 s1=bruit(vec3(cd*34.0,rr*5.0+p.y*3.0)),s2=bruit(vec3(cd*95.0,rr*9.0+p.y*5.0));float vr=smoothstep(0.7,0.15,pas*95.0/max(rr,0.08));vec3 tg=normalize(vec3(-cd.y,0.0,cd.x));
g+=(tg*(dot(s1.yz,vec2(-cd.y,cd.x))*0.16+dot(s2.yz,vec2(-cd.y,cd.x))*0.10*vr)+a4.yzw*0.03*v4)*vP;teinte*=1.0+((s1.x-0.5)*0.34+(s2.x-0.5)*0.26*vr+(a1.x-0.5)*0.16+(a4.x-0.5)*0.10*v4)*vP;
albedo*=mix(vec3(1.0),mix(vec3(0.84,0.62,0.72),vec3(1.04,1.0,1.0),smoothstep(0.02,0.32,rr)),vP*0.8);}` : `vec3 hu=vec3(vUv,1.0);vec2 uvM=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu)),pM;float tr;
vec3 al=gomme(uvM,tr,pM);tr*=1.0-vP;albedo=mix(albedo,al,max(max(vF,vE),vS*0.75)*(1.0-vP));
vec2 dt=vec2(dot(pM,dFdx(uvM)),dot(pM,dFdy(uvM)));float ld=length(dt);dt*=min(1.0,pas*100.0/max(ld,1e-7));
gs+=dt*(vE*0.010-vS*0.007)*smoothstep(0.0,0.12,tr);
if(vF>0.01){vec2 q=fract(uvM);vec4 n=vec4(0);float d0=9.0;for(int i=0;i<8;i++){vec4 k=uNerv[i];if(k.z<=0.0)continue;float d=abs(q.x-k.x)+4.0*(max(k.y-q.y,0.0)+max(q.y-k.z,0.0));if(d<d0){d0=d;n=k;}}
float du=abs(q.x-n.x),tv=abs(q.y-n.w),lg=max(n.z-n.w,n.w-n.y),ok=step(d0,0.6);du=max(du+(a2.x-0.5)*0.004,0.0);
float sv=(tv-pow(du*12.0,0.8)/12.0*0.95)*11.0/max(lg,0.05)+(a1.x-0.5)*0.5,fw=max(fwidth(sv),1e-4),ds=abs(fract(sv)-0.5);
float ep=mix(0.10,0.045,smoothstep(0.0,0.11,du)),side=smoothstep(ep+fw,ep*0.25,0.5-ds)*smoothstep(0.7,0.2,fw)*ok,mid=smoothstep(0.0085,0.0015,du)*smoothstep(lg*1.02,lg*0.6,tv)*ok;
float bombe=cos((fract(sv)-0.5)*6.283)*0.5+0.5;
vec3 gn;float bn,in1,bm,im;cassure(vec3(uvM*62.0,1.0),0.0,gn,bn,in1);cassure(vec3(uvM*150.0,5.0),0.0,gn,bm,im);float pu=length(fwidth(uvM)),r1=smoothstep(0.055,0.01,bn)*smoothstep(0.6,0.15,pu*62.0),r2=smoothstep(0.08,0.015,bm)*smoothstep(0.6,0.15,pu*150.0);
float nerve=max(max(mid,side*0.9),max(r1*0.26,r2*0.16));
float hh=bombe*0.0034*smoothstep(0.7,0.2,fw)*ok-(mid*0.0022+side*0.0014+r1*0.0004+r2*0.0002);
vec2 dh=vec2(dFdx(hh),dFdy(hh));float lh=length(dh);gs+=dh*min(1.0,pas*0.28/max(lh,1e-7))*vF;
teinte*=1.0+(nerve*0.20-(1.0-bombe)*0.10*ok+(in1-0.5)*0.10*smoothstep(0.6,0.15,pu*62.0)+(a1.x-0.5)*0.30+(a3.x-0.5)*0.10*v3)*vF;
float jaune=smoothstep(0.55,0.75,a1.x*0.6+a2.x*0.4),fane=smoothstep(0.66,0.74,a2.x*0.7+a3.x*0.3);
albedo=mix(albedo,albedo*mix(mix(vec3(0.62,0.72,0.54),vec3(0.82,0.84,0.55),jaune),vec3(1.04,1.04,0.80),nerve*0.75),vF);albedo=mix(albedo,vec3(0.45,0.36,0.17),fane*0.35*vF);}
if(vP>0.01){vec2 cf=p.xz-uFeu.xy;float rr=length(cf);vec2 cd=cf/max(rr,1e-4);vec4 s1=bruit(vec3(cd*34.0,rr*5.0+p.y*3.0)),s2=bruit(vec3(cd*95.0,rr*9.0+p.y*5.0));float vr=smoothstep(0.7,0.15,pas*95.0/max(rr,0.08));vec3 tg=normalize(vec3(-cd.y,0.0,cd.x));
g+=(tg*(dot(s1.yz,vec2(-cd.y,cd.x))*0.16+dot(s2.yz,vec2(-cd.y,cd.x))*0.10*vr)+a4.yzw*0.03*v4)*vP;
teinte*=1.0+((s1.x-0.5)*0.34+(s2.x-0.5)*0.26*vr+(a1.x-0.5)*0.16+(a4.x-0.5)*0.10*v4)*vP;
albedo*=mix(vec3(1.0),mix(vec3(0.84,0.62,0.72),vec3(1.04,1.0,1.0),smoothstep(0.02,0.32,rr)),vP*0.8);}
if(vE>0.01){vec3 gc,gd;float bc,ic,bd,id;cassure(p*vec3(26.0,13.0,26.0)+a2.yzw*0.10,pas*26.0,gc,bc,ic);cassure(p*vec3(80.0,34.0,80.0)+3.0,pas*80.0,gd,bd,id);vec4 fi=bruit(p*vec3(240.0,22.0,240.0));float vd=smoothstep(0.6,0.15,pas*80.0),vf=smoothstep(0.8,0.2,pas*240.0);
float fe=1.0-smoothstep(0.0,0.10+pas*20.0,bc);g+=(gc*0.55+gd*0.35*vd+fi.yzw*0.05*vf+a3.yzw*0.06*v3)*vE;
teinte*=1.0+((ic-0.5)*0.24+(id-0.5)*0.16*vd+(fi.x-0.5)*0.30*vf-fe*0.42-tr*0.25)*vE;albedo*=mix(vec3(1.0),vec3(0.84,0.74,0.66),vE);creuxE=max(creuxE,fe*0.6*vE);}
`}
if(uPlante>1.5&&vS>0.01){/* corps de plante : épiderme lisse et ciré, fibres en long, petites taches */vec4 f1=bruit(vec3(p.x*46.0,p.y*4.0,p.z*46.0)),f2=bruit(vec3(p.x*150.0,p.y*9.0,p.z*150.0));float vf=smoothstep(0.7,0.15,pas*150.0),ta=smoothstep(0.60,0.68,a2.x*0.7+a3.x*0.3);
g+=(f1.yzw*vec3(1.0,0.2,1.0)*0.10+f2.yzw*vec3(1.0,0.2,1.0)*0.045*vf+a4.yzw*0.02*v4)*vS;teinte*=1.0+((f1.x-0.5)*0.26+(f2.x-0.5)*0.20*vf+(a1.x-0.5)*0.22-ta*0.16+(a4.x-0.5)*0.08*v4)*vS;
albedo*=mix(vec3(1.0),mix(vec3(0.90,0.95,0.80),vec3(1.03,1.01,0.98),smoothstep(0.3,0.7,a1.x)),vS);}
// peau de crapaud : petites bosses rondes, taches, pores
if(uPlante<1.5&&vS>0.01){float h1,i1,c1,h2,i2,c2;vec3 g1,g2,qs=p+(a2.yzw)*0.002;FL=pas*78.0*1.2;ecailles(qs*78.0,h1,g1,i1,c1);FL=pas*150.0*1.2;ecailles(qs*150.0,h2,g2,i2,c2);FL=0.0;float w1=smoothstep(0.46,0.16,pas*78.0),w2=smoothstep(0.42,0.14,pas*150.0),zo=smoothstep(0.42,0.62,a1.x*0.5+a2.x*0.5);
g+=(g1*0.17*w1*zo+g2*0.13*w2*(1.0-zo*0.6)+a4.yzw*0.03*v4)*vS;creuxE=max(creuxE,mix(c2*w2,c1*w1,zo)*0.7*vS);
float ta=smoothstep(0.54,0.64,a2.x*0.65+a1.x*0.35+(a3.x-0.5)*0.08*v3),dh=dot(normalize(vRestN),normalize(vec3(0.0,0.9,-0.4)));
teinte*=1.0+((a1.x-0.5)*0.22-ta*0.16+(mix(i2*w2,i1*w1,zo)-0.5*mix(w2,w1,zo))*0.16-mix(c2*w2,c1*w1,zo)*0.12+(a4.x-0.5)*0.10*v4)*vS;
albedo*=mix(vec3(1.0),mix(vec3(1.04,1.04,1.0),vec3(0.66,0.76,0.72),smoothstep(-0.4,0.95,dh+(a1.x-0.5)*0.8)),vS);}}
if(uChitine>0.5&&uAile<0.5){${bouche ? '' : 'corne*=smoothstep(1.07,1.17,lum/max(dot(uSkin,vec3(0.3,0.59,0.11)),0.2));'}chit=${oeil ? 'ressemble*smoothstep(0.35,0.5,lum)*(1.0-smoothstep(1.08,1.18,lum/max(dot(uSkin,vec3(0.3,0.59,0.11)),0.2)))' : bouche ? '1.0-corne' : '1.0-corne*0.85'};clair=0.0;mince=0.0;ecaille=0.0;encre*=0.3;g*=0.15;teinte=mix(1.0,teinte,0.3);
float trC=0.0;${oeil ? '' : `{vec3 hu=vec3(vUv,1.0);vec2 uvM=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu)),pM;vec3 al=gomme(uvM,trC,pM);float ba=1.0-gBa;trC*=ba;pM*=ba;albedo=mix(albedo,al,(1.0-corne)*ba);trC*=1.0-corne;
vec2 dt=vec2(dot(pM,dFdx(uvM)),dot(pM,dFdy(uvM)))*0.016;float ld=length(dt),mx=pas*1.3;gs+=dt*min(1.0,mx/max(ld,1e-7))*smoothstep(0.0,0.12,trC);}`}
float noirci=smoothstep(0.30,0.14,dot(albedo,vec3(0.3,0.59,0.11)));
// cuticule : ondulations, stries en long, ponctuation serrée de petits creux
vec4 a1=bruit(p*5.0),a2=bruit(p*16.0+4.0),a3=grain(p*210.0);float v3=smoothstep(0.9,0.25,pas*210.0);
float dC=dot(normalize(vRestN),normalize(vec3(0.0,0.55,-0.75)));
vec4 P1=goutte(p*92.0,0.85,pas*92.0)*smoothstep(0.5,0.12,pas*92.0),P2=goutte(p*165.0+9.0,0.85,pas*165.0)*smoothstep(0.5,0.12,pas*165.0);
float zone=smoothstep(0.30,0.62,a2.x*0.6+a1.x*0.4+0.10);P1*=zone;P2*=mix(1.0,0.45,zone)*(1.0-P1.w);trou=max(P1.w,P2.w)*chit*(1.0-noirci);
g+=(a1.yzw*0.060+a2.yzw*0.022+a3.yzw*0.010*v3-(P1.xyz*0.62+P2.xyz*0.50)*(1.0-noirci))*chit;
gE=(a1.yzw*0.060+a2.yzw*0.022-(P1.xyz*0.42+P2.xyz*0.32)*(1.0-noirci))*chit;
teinte*=1.0+((a1.x-0.5)*0.26+(a2.x-0.5)*0.22+(a3.x-0.5)*0.08*v3-trou*0.15-trC*0.30)*chit;
// dos plus foncé, dessous ambré ; bords et jointures bruns
float gC=dot(albedo,vec3(0.3,0.59,0.11));vec3 riche=max(mix(vec3(gC),albedo,1.22),0.0);
albedo=mix(albedo,riche*mix(vec3(1.02,0.98,0.93),vec3(0.52,0.50,0.50),smoothstep(-0.55,0.90,dC+(a1.x-0.5)*0.8)),chit*(1.0-noirci));
albedo*=mix(vec3(1.0),vec3(0.78,0.62,0.52),trC*0.7*chit);
// cornes et mandibules : ivoire poli, base plus sombre, anneaux de croissance
if(corne>0.01){vec4 an=bruit(vec3(p.x*8.0,p.y*70.0,p.z*8.0));teinte*=1.0+(an.x-0.5)*0.16*corne*smoothstep(0.7,0.15,pas*70.0);g+=an.yzw*vec3(0.1,1.0,0.1)*0.012*corne;
albedo*=mix(vec3(1.0),mix(vec3(0.80,0.74,0.74),vec3(1.03,1.01,1.0),smoothstep(0.30,0.75,a2.x*0.35+a1.x*0.65+0.05)),corne);g+=(a1.yzw*0.05+a2.yzw*0.03)*corne;gE=mix(gE,(a1.yzw*0.05+a2.yzw*0.03),corne);chit=max(chit,corne*0.9);corne*=0.12;}
creuxE=max(creuxE,trC*0.5*chit);chit*=1.0-noirci*0.7;}

if(uGriffe>0.5&&nuV>0.01){float gm=dot(albedo,vec3(0.3,0.59,0.11));albedo=mix(albedo,vec3(0.90,0.87,0.90)*mix(0.80,1.0,smoothstep(0.35,0.85,gm)),nuV*smoothstep(0.34,0.24,sat));}
if(uFourrure>0.5&&nuV>0.01){// queue de rat, dents : peau nue, anneaux fins
vec4 q1=bruit(p*22.0),q2=grain(p*150.0);float an=fract(p.z*95.0+(q1.x-0.5)*0.8),va=smoothstep(0.5,0.15,pas*95.0)*step(p.z,-0.05);float si=smoothstep(0.18,0.0,min(an,1.0-an))*va*(1.0-corne);g+=(q1.yzw*0.05+q2.yzw*0.05+vec3(0.0,0.0,1.0)*(0.5-an)*0.10*va*(1.0-corne))*nuV;teinte*=1.0+((q1.x-0.5)*0.22+(q2.x-0.5)*0.12-si*0.16)*nuV;}
if(uPeauN>0.5){float pz=${oeil ? 'ressemble' : '1.0-corne'};clair=0.0;ecaille=0.0;encre*=0.3;mince*=0.55;g*=0.2;teinte=mix(1.0,teinte,0.3);float trN=0.0;
${oeil || bouche ? '' : `{vec3 hu=vec3(vUv,1.0);vec2 uvM=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu)),pM;vec3 al=gomme(uvM,trN,pM);trN*=(1.0-corne)*uGom;pM*=uGom;albedo=mix(albedo,al,(1.0-corne)*uGom);
vec2 dt=vec2(dot(pM,dFdx(uvM)),dot(pM,dFdy(uvM)))*0.013;float ld=length(dt),mx=pas*1.2;gs+=dt*min(1.0,mx/max(ld,1e-7))*smoothstep(0.0,0.12,trN);}`}
// cuir fin : mailles irrégulières serrées, pores, petits plis, marbrures
vec4 a1=bruit(p*5.0),a2=bruit(p*17.0+4.0),a3=grain(p*130.0),a4=grain(p*310.0);float v3=smoothstep(0.9,0.25,pas*130.0),v4=smoothstep(0.9,0.25,pas*310.0),w1=smoothstep(0.24,0.08,pas*85.0),w2=smoothstep(0.24,0.08,pas*190.0);
const float kL=uPeauN>1.5&&uPeauN<2.5?1.0:0.0,kC=uPeauN>2.5?1.0:0.0,F1=uPeauN>2.5?34.0:85.0,F2=uPeauN>2.5?92.0:190.0;if(uPeauN>2.5){w1=smoothstep(0.24,0.08,pas*F1);w2=smoothstep(0.24,0.08,pas*F2);}vec3 g1,g2;float b1,i1,b2,i2;cassure(p*F1+a2.yzw*0.35,pas*F1,g1,b1,i1);cassure(p*F2+a3.yzw*0.2,pas*F2,g2,b2,i2);float s1=smoothstep(0.15,0.02,b1)*w1,s2=smoothstep(0.18,0.03,b2)*w2;
vec4 pl=bruit(p*vec3(12.0,62.0,12.0)+a1.yzw*0.8);float zp=smoothstep(0.45,0.70,a2.x*0.5+a1.x*0.5);
g+=(a1.yzw*0.055*(1.0-kL*0.6)+a2.yzw*0.035*(1.0-kL*0.5)+a3.yzw*0.045*v3*(1.0-kL*0.55)+a4.yzw*0.035*v4*(1.0-kL*0.3)+g1*(0.15-kL*0.12+kC*0.05)*w1+g2*(0.09-kL*0.06+kC*0.09)*w2+pl.yzw*vec3(0.2,1.0,0.2)*0.055*(zp+kC*0.5)*(1.0-kL*0.85+kC*3.2))*pz;if(uPeauN>2.5){float pg=smoothstep(0.42,0.30,pl.x)*(0.4+0.6*zp);teinte*=1.0-pg*0.20*pz;creuxE=max(creuxE,pg*0.5*pz);}
teinte*=1.0+((a1.x-0.5)*0.26*(1.0-kL*0.72)+(a2.x-0.5)*0.16*(1.0-kL*0.75)+(a3.x-0.5)*0.10*v3*(1.0-kL*0.5)+(i1-0.5)*(0.07-kL*0.06+kC*0.08)*w1-s1*(0.11-kL*0.09-kC*0.05)-s2*(0.07-kL*0.05+kC*0.03)-trN*0.24)*pz;
float dP=dot(normalize(vRestN),normalize(vec3(0.0,0.8,-0.6)));
albedo*=mix(vec3(1.0),uPeauN>1.5&&uPeauN<2.5?mix(vec3(0.98,1.0,1.10),vec3(0.80,0.80,0.92),smoothstep(-0.3,0.95,dP)):mix(vec3(1.06,1.02,0.98),vec3(0.70,0.68,0.74),smoothstep(-0.3,0.95,dP+(a1.x-0.5)*0.9)),pz);
albedo*=mix(vec3(1.0),vec3(1.07,0.93,0.90),smoothstep(0.52,0.70,a2.x*0.6+a1.x*0.4)*0.6*pz*(1.0-kL)*(1.0-kC));creuxE=max(creuxE,max(s1*0.45,trN*0.5)*pz);}
if(uLampe>0.5){corne=0.0;clair=0.0;mince=0.0;ecaille=0.0;encre=0.0;g=vec3(0);teinte=1.0;}
if(uLave>0.5){float lz=${oeil || bouche ? 'ressemble' : '1.0'};corne=0.0;clair=0.0;mince=0.0;ecaille=0.0;encre*=1.0-lz;g=vec3(0);teinte=mix(teinte,1.0,lz);
vec3 ql=p+vec3(0.0,uT*0.010,0.0);vec4 w1=bruit(FT(ql)*4.5),w2=bruit(FT2(ql)*11.0+w1.yzw*0.35),w3=bruit(ql*30.0+w2.yzw*0.3),w4=grain(p*140.0);vec3 qw=p*vec3(1.0,0.72,1.0)+w1.yzw*0.022+w2.yzw*0.010;
vec3 g1,g2;float b1,i1,b2,i2;cassure(qw*13.0,pas*13.0,g1,b1,i1);cassure(qw*34.0+5.0,pas*34.0,g2,b2,i2);float v2=smoothstep(0.5,0.12,pas*34.0),v4=smoothstep(0.9,0.25,pas*140.0);
float fondu=smoothstep(0.34,0.60,w1.x*0.55+w2.x*0.45),ouvre=mix(0.03,0.40,fondu)+(w3.x-0.5)*0.16,f1=1.0-smoothstep(ouvre*0.35,ouvre+pas*13.0,b1),f2=(1.0-smoothstep(0.02,0.11+pas*34.0,b2))*0.62*v2*smoothstep(0.30,0.60,w2.x);
vLa=clamp(max(max(f1,f2),fondu*0.80)*(0.50+0.62*w3.x)+(w2.x-0.5)*0.75*fondu,0.0,1.0)*lz;{float fi=pow(1.0-abs(2.0*w3.x-1.0),3.0),f0=pow(1.0-abs(2.0*w2.x-1.0),4.0);vLa*=mix(1.0,0.62+0.30*fi+0.34*f0,fondu*(1.0-f1*0.5));}vLc=(1.0-smoothstep(0.06,0.34,vLa))*lz;
g+=((g1*0.50+g2*0.34*v2)*vLc+w3.yzw*0.14+w4.yzw*0.10*v4*vLc+w2.yzw*0.10)*lz;teinte*=1.0+((i1-0.5)*0.30+(i2-0.5)*0.22*v2+(w4.x-0.5)*0.24*v4)*vLc;albedo=mix(albedo,albedo*vec3(0.58,0.46,0.46),vLc);}
if(uTissu>0.5){// toile de coton : côtes en biais, fils
float tz=${oeil || bouche ? 'ressemble' : '1.0'},trN=0.0;corne=0.0;clair=0.0;mince=0.0;ecaille=0.0;encre*=0.3;g=vec3(0);${oeil || bouche ? '' : `if(uMaille!=78.0){vec3 hu=vec3(vUv,1.0);vec2 uvM=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu)),pM;vec3 al=gomme(uvM,trN,pM);albedo=mix(albedo,al,0.9);vec2 dt=vec2(dot(pM,dFdx(uvM)),dot(pM,dFdy(uvM)))*0.012;float ld=length(dt),mx=pas*1.1;gs+=dt*min(1.0,mx/max(ld,1e-7))*smoothstep(0.0,0.12,trN);}`}
if(uMaille<0.0){/* cheveux : mèches et fils en long */vec4 b1=bruit(p*5.0);vec3 ph=p+b1.yzw*0.012;vec4 m1=bruit(ph*vec3(30.0,1.6,30.0)),m2=bruit(ph*vec3(95.0,3.0,95.0)),m3=bruit(ph*vec3(230.0,6.0,230.0));float vm=smoothstep(0.6,0.15,pas*95.0),vn=smoothstep(0.6,0.15,pas*230.0);vec3 ho=vec3(1.0,0.1,1.0);
g=(m1.yzw*ho*0.20+m2.yzw*ho*0.14*vm+m3.yzw*ho*0.08*vn)*tz;teinte=1.0-uMaille*((m1.x-0.5)*0.55+(m2.x-0.5)*0.42*vm+(m3.x-0.5)*0.30*vn-trN*0.2)*tz;}
else if(uMaille<1.0){/* papier : fibres, grain mat, plis nets */vec4 b1=bruit(p*9.0),f1=grain(FT(p)*170.0+3.0),f2=grain(FT2(p)*120.0);float vm=smoothstep(0.7,0.2,pas*210.0);g=(b1.yzw*0.03+f1.yzw*0.05*vm+f2.yzw*0.05*vm)*tz;teinte=1.0+((b1.x-0.5)*0.14+(f1.x-0.5)*0.07*vm+(f2.x-0.5)*0.12*vm-trN*0.22)*tz;}
else{vec3 an=abs(normalize(vRestN));vec3 tu=an.y>0.62?vec3(1,0,0):an.x>an.z?vec3(0,0,1):vec3(1,0,0),tv=an.y>0.62?vec3(0,0,1):vec3(0,1,0);vec4 a1=bruit(p*8.0),a2=bruit(p*30.0),pl=bruit(p*vec3(11.0,3.2,11.0)+a1.yzw*0.3);vec3 pt=p+a1.yzw*0.0015;
// toile : fils croisés dessus dessous, fondus dès qu'ils deviennent trop petits à l'écran
float u=dot(pt,tu)*uMaille,v=dot(pt,tv)*uMaille,w=smoothstep(0.24,0.09,pas*uMaille);float des=step(0.5,fract((floor(u)+floor(v))*0.5)),cu=cos((fract(u)-0.5)*6.283),cv=cos((fract(v)-0.5)*6.283);float hf=mix(cu,cv,des);vec4 fu=bruit(pt*uMaille*vec3(1.0,1.0,1.0)*2.3);
g+=(tu*-sin((fract(u)-0.5)*6.283)*mix(1.0,0.45,des)+tv*-sin((fract(v)-0.5)*6.283)*mix(0.45,1.0,des))*0.17*w+fu.yzw*0.05*w+a1.yzw*0.05+a2.yzw*0.05+pl.yzw*vec3(1.0,0.25,1.0)*0.13;
teinte=1.0+(hf*0.10+(hash1(vec3(floor(u),floor(v),des))-0.5)*0.14+(fu.x-0.5)*0.20)*w+(a1.x-0.5)*0.20+(a2.x-0.5)*0.12+(pl.x-0.5)*0.20;creuxE=max(creuxE,(0.5-0.5*hf)*0.35*w*tz);teinte=mix(1.0,teinte-trN*0.22,tz);g*=tz;}}
if(uObjet>0.5){// laque, porcelaine, plastique dur : lisse, verni, petites rayures d'usage
float oz=${oeil || bouche ? 'ressemble' : '1.0'},trN=0.0;corne=0.0;clair=0.0;mince=0.0;ecaille=0.0;encre*=0.3;g=vec3(0);teinte=1.0;${oeil || bouche ? '' : `{vec3 hu=vec3(vUv,1.0);vec2 uvM=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu)),pM;vec3 al=gomme(uvM,trN,pM);albedo=mix(albedo,al,0.9);vec2 dt=vec2(dot(pM,dFdx(uvM)),dot(pM,dFdy(uvM)))*0.009;float ld=length(dt),mx=pas*1.0;gs+=dt*min(1.0,mx/max(ld,1e-7))*smoothstep(0.0,0.12,trN);}`}
vec4 a1=bruit(p*4.0),a2=bruit(p*13.0+4.0),a3=grain(p*110.0),a4=grain(p*280.0);float v3=smoothstep(0.5,0.12,pas*110.0),v4=smoothstep(0.5,0.12,pas*280.0);
float ry=max(rayure(p*8.0,0.40,pas*8.0),rayure(p*19.0+3.0,0.35,pas*19.0)*0.7),us=smoothstep(0.62,0.78,a2.x*0.6+a1.x*0.4);
g+=(a1.yzw*0.030+a2.yzw*0.020+a3.yzw*0.016*v3+a4.yzw*0.012*v4)*oz;gE=(a1.yzw*0.022+a2.yzw*0.012)*oz;
teinte*=1.0+((a1.x-0.5)*0.16+(a2.x-0.5)*0.12+(a3.x-0.5)*0.05*v3+ry*0.16-us*0.07-trN*0.28)*oz;float dO=dot(normalize(vRestN),normalize(vec3(0.0,0.8,-0.4)));
albedo*=mix(vec3(1.0),mix(vec3(0.84,0.80,0.80),vec3(1.03,1.02,1.0),smoothstep(-0.8,0.3,dO+(a1.x-0.5)*0.5)),oz);creuxE=max(creuxE,trN*0.5*oz);chit=oz*(0.80-us*0.35);}
if(uBois>0.5){// bois : fibres en long, veines, fentes ; le feuillage reste mat et granuleux
float bz=${oeil || bouche ? 'ressemble' : '1.0'},trN=0.0;corne=0.0;clair=0.0;mince=0.0;ecaille=0.0;encre*=0.3;g=vec3(0);teinte=1.0;${oeil || bouche ? '' : `{vec3 hu=vec3(vUv,1.0);vec2 uvM=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu)),pM;vec3 al=gomme(uvM,trN,pM);albedo=mix(albedo,al,0.9);vec2 dt=vec2(dot(pM,dFdx(uvM)),dot(pM,dFdy(uvM)))*0.014;float ld=length(dt),mx=pas*1.0;gs+=dt*min(1.0,mx/max(ld,1e-7))*smoothstep(0.0,0.12,trN);}`}
float fv=smoothstep(1.08,1.25,albedo.g/max(albedo.r,0.02))*smoothstep(1.0,1.12,albedo.g/max(albedo.b,0.02))*bz,wz=bz-fv;vec4 a1=bruit(p*5.0),a2=bruit(p*17.0+4.0);
vec3 pb=p+vec3(a1.y,0.0,a1.w)*0.018;vec4 f1=bruit(pb*vec3(24.0,2.2,24.0)),f2=bruit(pb*vec3(75.0,5.0,75.0)),f3=bruit(pb*vec3(210.0,11.0,210.0));float v2=smoothstep(0.6,0.15,pas*75.0),v3=smoothstep(0.6,0.15,pas*210.0);vec3 ho=vec3(1.0,0.12,1.0);
float ve=0.5+0.5*sin((f1.x*2.2+a1.x*0.8)*6.283),bw=smoothstep(0.55,0.15,pas*120.0);vec3 gc;float bc,ic;cassure(pb*vec3(34.0,3.0,34.0)+a2.yzw*0.15,pas*34.0,gc,bc,ic);float fe=(1.0-smoothstep(0.02,0.10+pas*20.0,bc))*smoothstep(0.42,0.62,a1.x*0.5+a2.x*0.5)*smoothstep(0.5,0.15,pas*34.0);
g+=(f1.yzw*ho*0.12+f2.yzw*ho*0.12*v2+f3.yzw*ho*0.07*v3+gc*ho*0.18*fe)*wz;teinte*=1.0+((ve-0.5)*0.20*bw+(f1.x-0.5)*0.30+(f2.x-0.5)*0.34*v2+(f3.x-0.5)*0.22*v3-fe*0.24-trN*0.30)*wz;
albedo*=mix(vec3(1.0),mix(vec3(0.72,0.62,0.55),vec3(1.06,1.02,0.96),smoothstep(0.25,0.70,f1.x*0.5+a1.x*0.5)),wz);creuxE=max(creuxE,max(fe*0.7,trN*0.5)*wz);
if(fv>0.01){vec3 g1,g2;float b1,i1,b2,i2;cassure(p*46.0+a2.yzw*0.3,pas*46.0,g1,b1,i1);cassure(p*105.0+a1.yzw*0.3,pas*105.0,g2,b2,i2);float w1=smoothstep(0.24,0.08,pas*46.0),w2=smoothstep(0.24,0.08,pas*105.0);
g+=(g1*0.55*w1+g2*0.35*w2+a2.yzw*0.10)*fv;teinte*=1.0+((i1-0.5)*0.42*w1+(i2-0.5)*0.25*w2-(1.0-smoothstep(0.0,0.14,b1))*0.35*w1+(a1.x-0.5)*0.35)*fv;albedo*=mix(vec3(1.0),mix(vec3(0.72,0.80,0.60),vec3(1.05,1.03,0.86),i1),fv*0.8);}}
if(uPapil>0.5){// aile de papillon : poussière d'écailles en rangs, nervures fines depuis l'attache
corne=0.0;clair=0.0;mince=0.0;ecaille=0.0;encre=0.0;float co=p.x<0.0?-1.0:1.0;vec3 q3=(p-uAileR.xyz*vec3(co,1.0,1.0))/uAileR.w;vec3 nn=normalize(vRestN);float r=length(q3);vec3 di=q3/max(r,1e-3);
vec3 e1=abs(nn.y)<0.8?normalize(cross(nn,vec3(0,1,0))):vec3(1,0,0),e2=cross(nn,e1);float an=atan(dot(di,e2),dot(di,e1));vec4 a1=bruit(p*7.0),a2=bruit(p*26.0),s1=bruit(vec3(cos(an)*42.0,sin(an)*42.0,r*3.0)),s2=bruit(vec3(cos(an)*120.0,sin(an)*120.0,r*6.0));
float vs=smoothstep(0.6,0.15,pas*120.0/uAileR.w/max(r,0.15)),rg=fract(r*uAileR.w*190.0+(a2.x-0.5)*1.5),wr=smoothstep(0.55,0.15,pas*190.0),gp=grain(p*240.0).x-0.5,vg=smoothstep(0.9,0.25,pas*240.0);
g=a1.yzw*0.05+a2.yzw*0.035+(s1.yzw*0.06+s2.yzw*0.05*vs);teinte=1.0+(a1.x-0.5)*0.26+(s1.x-0.5)*0.22+(s2.x-0.5)*0.24*vs+(rg-0.5)*0.12*wr+gp*0.34*vg;vFil=a1.x+r*0.8;albedo*=mix(vec3(0.80,0.76,0.74),vec3(1.02,1.0,0.98),smoothstep(0.05,0.55,r+(a1.x-0.5)*0.3));}
if(uMetal>0.5){metal=${oeil ? 'ressemble*smoothstep(0.35,0.5,lum)' : bouche ? '1.0-corne' : '1.0'};${bouche ? '' : 'corne=0.0;'}clair=0.0;mince=0.0;ecaille=0.0;encre*=0.3;g=vec3(0);teinte=mix(1.0,teinte,0.25);
float trM=0.0;${oeil ? '' : `{vec3 hu=vec3(vUv,1.0);vec2 uvM=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu)),pM;albedo=gomme(uvM,trM,pM);
vec2 dt=vec2(dot(pM,dFdx(uvM)),dot(pM,dFdy(uvM)))*0.008;float ld=length(dt),mx=pas*0.9;gs+=dt*min(1.0,mx/max(ld,1e-7))*smoothstep(0.0,0.15,trM);}`}
// tôle : bosses larges, plaques meulées dans des sens différents, rayures, piqûres
vec4 a1=bruit(p*6.0),a2=bruit(p*19.0+4.0),a3=grain(p*90.0);// brossage : lignes fines qui suivent la surface (coupes en hauteur ; en travers sur le dessus)
vec3 nm=normalize(vRestN);float plat=smoothstep(0.72,0.90,abs(nm.y)+(a2.x-0.5)*0.15);vec3 pt=p+a1.yzw*0.003;
vec4 br=mix(bruit(pt*vec3(9.0,430.0,9.0)),bruit(pt*vec3(430.0,9.0,9.0)),plat),br2=mix(bruit(pt*vec3(5.0,170.0,5.0)+7.0),bruit(pt*vec3(170.0,5.0,5.0)+7.0),plat);float vb=smoothstep(0.75,0.15,pas*430.0),vb2=smoothstep(0.75,0.15,pas*190.0),v3=smoothstep(0.9,0.25,pas*90.0);
float raye=max(max(rayure(p*9.0,0.55,pas*9.0),rayure(p*21.0+3.0,0.45,pas*21.0)*0.8),max(rayure(p*46.0+7.0,0.40,pas*46.0)*0.6,rayure(p*13.0+31.0,0.4,pas*13.0)));
g+=(a1.yzw*0.085+a2.yzw*0.028+a3.yzw*0.006*v3+br.yzw*0.034*vb+br2.yzw*0.026*vb2)*metal;
// patine : creux mats et foncés, bosses polies, un peu de chaud dans les fentes
float mat=smoothstep(0.40,0.70,a1.x*0.55+a2.x*0.35+a3.x*0.10*v3+0.04);poli=clamp(1.0-mat*0.55-trM*0.5+raye*0.3,0.0,1.0);
teinte*=1.0+((br.x-0.5)*0.17*vb+(br2.x-0.5)*0.11*vb2-mat*0.09+raye*0.35-trM*0.10)*metal;
albedo*=mix(vec3(1.0),mix(vec3(0.99,1.0,1.01),vec3(0.95,0.91,0.86),mat*0.6+trM*0.5),metal);creuxE=max(creuxE,trM*0.5*metal);}
if(uEau>0.5){eau=${oeil ? 'ressemble' : '1.0'};float fin=1.0-smoothstep(0.42,0.7,vThin),voile=corne*fin*${oeil || bouche ? '0.0' : '1.0'},v3=smoothstep(0.9,0.25,pas*95.0),v4=smoothstep(0.9,0.25,pas*260.0);
corne*=${oeil ? '1.0' : bouche ? '(1.0-ressemble)' : 'nuV'}*(1.0-voile);mince*=voile;ecaille=0.0;float cl=clair;clair=0.0;encre*=0.6;
g*=0.35;teinte=mix(1.0,teinte,0.35);
// peau : marbrure douce, pores serrés, petits plis en travers
vec4 a1=bruit(p*7.0),a2=bruit(p*21.0+4.0),a3=grain(p*95.0),a4=grain(p*260.0);
float tache=smoothstep(0.50,0.74,a2.x+(a1.x-0.5)*0.5+(a3.x-0.5)*0.22*v3);
float pore=smoothstep(0.36,0.22,a4.x)*v4;
teinte*=1.0+((a1.x-0.5)*0.30-tache*0.15+(a3.x-0.5)*0.12*v3-pore*0.12)*eau*(1.0-voile)*(1.0-cl*0.6);
g+=(a3.yzw*0.022*v3+a4.yzw*0.035*v4)*eau*(1.0-cl*0.6);
if(uLangue>0.5){vec4 L1=goutte(p*125.0,0.95,pas*125.0)*smoothstep(0.5,0.12,pas*125.0),L2=goutte(p*62.0+7.0,0.40,pas*62.0)*smoothstep(0.5,0.12,pas*62.0);g+=(L1.xyz*0.34+L2.xyz*0.30+a2.yzw*0.05)*eau;teinte*=1.0+(L1.w*0.10+L2.w*0.10-0.05+(a2.x-0.5)*0.16)*eau;albedo*=mix(vec3(1.0),mix(vec3(0.98,0.70,0.72),vec3(1.06,0.90,0.90),smoothstep(0.3,0.7,a1.x)),eau);}
float yp=p.y*62.0+p.z*24.0+(a2.x-0.5)*5.0,vp=smoothstep(0.7,0.15,pas*66.0);g+=vec3(0.0,0.93,0.36)*cos(yp*6.283*0.5)*0.05*vp*smoothstep(0.42,0.62,a1.x)*eau*(1.0-voile);
// nageoires : rayons fins et membrane claire
if(voile>0.01){vec4 ra=bruit(p*vec3(60.0,7.0,34.0));vec3 pf=abs(cross(dx,dy));vec3 tf=pf.y>1.6*max(pf.x,pf.z)?vec3(1.0,0.0,0.12*sign(p.x)):abs(p.x)<0.03?vec3(0.0,0.42,0.90):vec3(0.0,0.93,0.36);
float yr=dot(p,tf)*52.0+(a1.x-0.5)*1.2+(a2.x-0.5)*0.5,fy=fwidth(yr),fr0=abs(fract(yr)-0.5)*2.0,vr=smoothstep(0.7,0.2,fy);float arr=smoothstep(0.55,1.0,fr0),cre=smoothstep(0.45,0.0,fr0);
g+=tf*(fract(yr)<0.5?-1.0:1.0)*smoothstep(0.35,0.75,fr0)*smoothstep(1.02,0.85,fr0)*0.17*vr*voile;teinte*=1.0+((a2.x-0.5)*0.16+arr*0.05*vr-cre*0.10*vr)*voile;
albedo=mix(albedo,albedo*mix(vec3(0.80,0.89,0.98),vec3(1.0,0.99,0.98),smoothstep(0.25,0.7,ra.x*0.75+arr*0.25*vr)),voile);}
// dos plus profond, flancs plus clairs
float dh=dot(normalize(vRestN),normalize(vec3(0.0,0.9,-0.4)));albedo*=mix(vec3(1.0),mix(vec3(1.06,1.08,1.05),vec3(0.62,0.72,0.82),smoothstep(-0.35,0.95,dh+(a1.x-0.5)*0.7)),eau*(1.0-voile)*(1.0-cl));
// film d'eau et gouttes
gE=(bruit(p*16.0+9.0).yzw*0.055+a2.yzw*0.03+a3.yzw*0.012*v3)*eau;
vec3 pg=p+(a3.yzw)*0.0010;float vg=smoothstep(0.5,0.12,pas*70.0);
vec4 G1=goutte(pg*vec3(44.0,34.0,44.0),0.20,pas*44.0),G2=goutte(pg*88.0+5.0,0.24,pas*88.0),G3=goutte(pg*170.0+11.0,0.26,pas*170.0);
vec4 G=(G1*smoothstep(0.5,0.12,pas*44.0)+G2*(1.0-G1.w)*smoothstep(0.5,0.12,pas*88.0)+G3*(1.0-G1.w)*(1.0-G2.w)*smoothstep(0.5,0.12,pas*170.0))*uGoutte*eau;
gE=gE*(1.0-G.w)+G.xyz*0.62;g*=1.0-G.w*0.8;perle=G.w;}
if(ecaille>0.01){
// tête, mains et parties fines : écailles deux fois plus petites
float petit=max(max(smoothstep(0.9,0.55,vThin),1.0-vColor.r),uPlume);
float e1=${n === 2 ? '110.0' : '100.0'}*uEch,e2=${n === 2 ? '150.0' : '142.0'}*uEch;
// un seul motif à toute distance : de grosses écailles, et de plus petites rangées dans chacune
float h1,h2,i1,i2,c1,c2;vec3 g1,g2;vec3 q=p+(vec3(bruit(p*14.0).x,bruit(p*14.0+9.0).x,bruit(p*14.0+21.0).x)-0.5)*0.006;
float dosE=dot(normalize(vRestN),normalize(vec3(0.0,0.7,-0.7)));float grand=smoothstep(0.05,0.35,dosE+(nu-0.5)*0.5)*(1.0-petit);
if(grand>0.001)ecDeux(q,e1,pas,h1,g1,i1,c1);else{h1=0.0;g1=vec3(0);i1=0.5;c1=0.0;}
if(grand<0.999)ecDeux(q,e2,pas,h2,g2,i2,c2);else{h2=0.0;g2=vec3(0);i2=0.5;c2=0.0;}
float force=${n === 2 ? '0.17' : '0.29'}*ecaille;
g+=(mix(g2,g1,grand))*force;
creuxE=mix(c2,c1,grand)*ecaille;
teinte*=1.0+(mix(i2,i1,grand)-0.5)*${n === 2 ? '0.11' : '0.2'}*ecaille;
teinte*=1.0-creuxE*${n === 2 ? '0.09' : '0.14'};}
// ventre : larges plaques en travers
if(clair>0.01){float y=p.y*${n === 2 ? '19.0' : '19.0'}+p.z*6.0+(bruit(p*7.0).x-0.5)*0.5+abs(p.x)*1.4;float f=fract(y);float larg=max(fwidth(y),0.04);
larg=max(fwidth(y),0.008);float sillon=smoothstep(0.0,0.035+larg,f)*smoothstep(0.0,0.012+larg,1.0-f);
float eV=uEch*1.5;float hb,ib,cb;vec3 gb2;FL=max(0.0,pas*100.0*eV-0.10)*uFiltre;ecailles(p*vec3(62.0,120.0,90.0)*eV,hb,gb2,ib,cb);FL=0.0;float vb=smoothstep(0.62,0.20,pas*100.0*eV);g+=gb2*0.055*vb*clair*sillon;creuxE=max(creuxE,cb*vb*clair*0.3);teinte*=1.0-cb*vb*clair*0.09;teinte*=1.0+(ib-0.5)*0.07*vb*clair;
float s=(smoothstep(0.0,0.12,f)-1.0)+(1.0-f)*0.0;
vec3 dir=normalize(vec3(0.0,19.0,6.0));g+=dir*clair*${n === 2 ? '0.22' : '0.36'}*(smoothstep(0.12,0.0,f)*2.4-0.5*f);
creuxE=max(creuxE,(1.0-sillon)*clair);teinte*=1.0-(1.0-sillon)*clair*${n === 2 ? '0.22' : '0.34'};
vec4 st=bruit(p*vec3(120.0,40.0,40.0));teinte*=1.0+(st.x-0.5)*0.10*clair;}
` : ''}
// ailes : peau tendue, plis et veines
if(mince>0.01&&uPlume<0.5){vec3 w=p+(vec3(bruit(p*11.0).x,bruit(p*11.0+5.0).x,bruit(p*11.0+17.0).x)-0.5)*0.10;
vec4 v1=bruit(w*vec3(16.0,16.0,9.0)),v2=bruit(w*vec3(38.0,34.0,20.0)+4.0);
${n >= 2 ? `float hv,iv,cv,hw,iw,cw;vec3 gv,gw;ecailles(w*vec3(20.0,26.0,20.0),hv,gv,iv,cv);ecailles(w*vec3(52.0,60.0,52.0)+3.0,hw,gw,iw,cw);float veine=smoothstep(0.55,1.0,cv)*(0.3+0.4*nu)+0.4*smoothstep(0.3,1.0,cw)*smoothstep(0.5,0.15,pas*52.0);` : 'float veine=0.0;'}
veine*=mince*(1.0-corne);teinte*=1.0-veine*${n === 1 ? '0.10' : n === 2 ? '0.17' : '0.26'};
g+=(v2.yzw*0.10+v1.yzw*0.10)*mince*${n === 1 ? '0.6' : n === 2 ? '1.4' : '2.2'};}
// griffes, dents : stries et brillant
if(corne>0.01){vec4 st=grain(p*vec3(330.0,60.0,330.0)),an=bruit(vec3(vThin*26.0,p.x*30.0,3.0));teinte*=1.0+(st.x-0.5)*${n === 1 ? '0.08' : '0.34'}*corne+(an.x-0.5)*0.16*corne;g+=st.yzw*0.05*corne;
${n >= 3 ? 'albedo=mix(albedo,albedo*mix(vec3(1.0,0.93,0.82),vec3(1.08,1.05,1.0),smoothstep(1.0,0.6,vThin)),corne);albedo*=mix(vec3(1.0),vec3(0.72,0.66,0.60),corne*smoothstep(0.2,0.04,vThin));' : ''}}
${n >= 3 ? `
// dos plus sombre et plus chaud, dessous plus clair ; saleté dans les creux
float dos=dot(normalize(vRestN),normalize(vec3(0.0,0.75,-0.65)));
albedo*=mix(vec3(1.0),mix(mix(vec3(1.04),vec3(1.06,1.03,1.0),smoothstep(0.10,0.30,sT)),mix(vec3(0.70,0.69,0.73),mix(vec3(0.74,0.62,0.56),vec3(0.64,0.66,0.74),froid),smoothstep(0.10,0.30,sT)),smoothstep(-0.3,0.95,dos+(nu-0.5)*0.9)),ecaille);
float gris=dot(albedo,vec3(0.3,0.59,0.11));albedo=mix(vec3(gris),albedo,0.9);
` : ''}
${oeil ? 'teinte=mix(1.0,teinte,ressemble);peauO=max(peauO,ressemble);' : ''}albedo*=mix(teinte,1.0,${oeil ? 'max(encre,1.0-ressemble)' : 'encre'});
// pente du relief ramenée à l'écran, sans repère de tangente
vec3 Px=dFdx(vPos),Py=dFdy(vPos);vec3 R1=cross(Py,N),R2=cross(N,Px);float det=dot(Px,R1);
// normale couchée sur la face (creux entre deux griffes) : le relief s'y emballe, on le coupe
float sain=smoothstep(0.12,0.40,abs(det)/max(length(cross(Px,Py)),1e-12));g*=sain;gE*=sain;gs*=sain;if(sain<0.99){vec3 Gf=normalize(cross(Px,Py));N=normalize(mix(dot(Gf,-vPos)<0.0?-Gf:Gf,N,sain));R1=cross(Py,N);R2=cross(N,Px);det=dot(Px,R1);}
float hx=dot(g,dx)*uTaille.x/${n === 1 ? '1.0' : '1.0'},hy=dot(g,dy)*uTaille.x;hx+=gs.x*uTaille.x;hy+=gs.y*uTaille.x;
vec3 pli=(det<0.0?-1.0:1.0)*(hx*R1+hy*R2);if(uEau>0.5||uChitine>0.5||uObjet>0.5){float ex=dot(gE,dx)*uTaille.x,ey=dot(gE,dy)*uTaille.x;Neau=normalize(max(abs(det),1e-9)*N-(det<0.0?-1.0:1.0)*(ex*R1+ey*R2));}N=normalize(max(abs(det),1e-9)*N-pli);if(uCarte>0.5)N=normalize(normalize(vNormal)+nCarte);if(uFeuilles>1.5&&vF>0.01){vec3 hv=(uVue*vec4(0.0,1.0,0.0,0.0)).xyz;N=normalize(mix(N,normalize(hv+uLight*0.45+N*0.45),0.78*vF));}
brillant=mix(${n === 1 ? '0.14' : n === 2 ? '0.2' : '0.34'},0.8,corne);rugueux=mix(${n === 1 ? '0.6' : n === 2 ? '0.5' : '0.45'},0.25,corne)+creuxE*0.2;rugueux=mix(rugueux,0.5,mince);brillant=mix(brillant,0.22,roche);rugueux=mix(rugueux,0.78,roche);corneE=corne;brillant=mix(brillant,0.10,vJ);brillant=mix(brillant,0.30,vC);rugueux=mix(rugueux,0.22+vGiv*0.4,vC);rugueux=mix(rugueux,0.5,vJ);brillant=mix(brillant,0.05,vG);rugueux=mix(rugueux,0.9,vG);{float rs=brillant;brillant=mix(brillant,0.42,vS);rugueux=mix(rugueux,0.42+creuxE*0.2,vS);brillant=mix(brillant,0.40,vF);rugueux=mix(rugueux,0.40,vF);brillant=mix(brillant,0.14,vP);rugueux=mix(rugueux,0.66,vP);brillant=mix(brillant,0.10,vE);rugueux=mix(rugueux,0.85,vE);}brillant=mix(brillant,0.03,ligne);{float ma=max(uTissu*(uMaille<0.0?0.0:1.0)*mateO,uPapil);brillant=mix(brillant,0.10,ma);rugueux=mix(rugueux,0.85,ma);}brillant=mix(brillant,0.10,uBois*mateO);rugueux=mix(rugueux,0.80,uBois*mateO);rugueux=mix(rugueux,uPeauN>2.5?0.62+creuxE*0.3:0.50+creuxE*0.2,min(uPeauN,1.0)*(1.0-corne));if(uLave>0.5){brillant=mix(brillant,0.16,vLc);rugueux=mix(rugueux,0.7,vLc);}if(uLangue>0.5){brillant=0.5;rugueux=0.34;}if(uPlume<0.5&&uFourrure<0.5)brillant=mix(brillant,0.45,nuV);brillant=mix(brillant,0.42,chit);rugueux=mix(rugueux,0.44,chit);brillant=mix(brillant,0.5,metal);rugueux=mix(rugueux,mix(0.58,0.34,poli),metal);brillant=mix(brillant,0.30,eau);rugueux=mix(rugueux,0.46,eau);brillant=mix(brillant,briB,bec);rugueux=mix(rugueux,rugB,bec);float humide=(uEau>0.5?0.0:1.0)*(1.0-ressemble)*(1.0-corne)*(1.0-clair)*smoothstep(0.02,0.12,albedo.r-albedo.g)*smoothstep(-0.02,0.05,albedo.b-albedo.g);humideG=humide;brillant=mix(brillant,0.8,humide);rugueux=mix(rugueux,0.3,humide);${oeil ? 'float globe=(1.0-ressemble);float bleu=globe*smoothstep(0.18,0.35,sat)*(1.0-uFourrure);vec4 ir=grain(p*vec3(420.0,120.0,420.0));albedo*=1.0+(ir.x-0.5)*0.55*bleu;albedo*=mix(1.0,1.12,globe*smoothstep(0.7,0.85,lum));brillant=mix(brillant,1.0,globe);rugueux=mix(rugueux,0.12,globe);N=normalize(mix(N,normalize(vNormal),globe));' : ''}}`}
float vJo=uJoyau<0.5?0.0:uJoyau>1.5&&uJoyau<2.5?smoothstep(0.52,0.40,max(t0.g,t0.b)/max(t0.r,0.05)-(uJoyau>2.2?0.28:0.0))*smoothstep(0.25,0.4,t0.r):1.0;if(uJoyau>0.5)albedo=mix(albedo,t0.rgb,vJo);t0.rgb=clamp(albedo,0.0,1.0);
`
