// Surface de chaque matière (première partie) : couleur, poils, fumée, relief commun.
export const surfaceStart = (n: number, oeil: boolean, bouche: boolean): string => `
if(uPoil>0.0&&uFourrure>0.5){vec4 po=texture(uPoils,uCoton>0.5?vRest/uTaille.x*12.0+bruit(vRest/uTaille.x*14.0+uPoil*0.5).yzw*1.1:vRest/uTaille.x*21.0);if(po.r<mix(0.30,0.84,uPoil/(0.55+0.45*po.g))+0.01)discard;}
vec3 albedo=t0.rgb;${oeil ? '' : `if(uEau>0.5){vec3 hu=vec3(vUv,1.0);vec2 uvE=vec2(dot(uUvA[0],hu),dot(uUvB[0],hu));albedo=texture(uCuit0,uvE).rgb;}`}float lum=dot(albedo,vec3(0.3,0.59,0.11)),sat=max(albedo.r,max(albedo.g,albedo.b))-min(albedo.r,min(albedo.g,albedo.b));
float mateO=1.0,ligne=0.0,corneE=0.0,brillant=0.0,rugueux=0.62,creuxE=0.0,mince=(1.0-smoothstep(0.42,0.7,vThin))*smoothstep(0.3,0.8,vColor.r);${oeil ? 'mince=0.0;' : ''}
float humideG=0.0,poilA=1.0,eau=0.0,perle=0.0,metal=0.0,poli=0.0,chit=0.0,trou=0.0,vF=0.0,vP=0.0,peauO=0.0,vG=0.0,vAl=1.0,vVol=0.0,vJ=0.0,vBul=0.0,vBom=0.0,vLu=0.0,vC=0.0,vFis=0.0,vFac=0.0,vGiv=0.0,vEcl=0.0,vNer=0.0,vCel=0.0,vFil=0.0,vLa=0.0,vLc=0.0;vec3 Neau=N;
// vapeur : le spectre fume, couche après couche
if(uSpectre>0.5&&uPoil>0.0){vec3 p=vRest/uTaille.x,cs=albedo/max(lum,0.05),cq=uSkin/max(dot(uSkin,vec3(0.3,0.59,0.11)),0.05);float lk=max(dot(uSkin,vec3(0.3,0.59,0.11)),0.08),rs=(1.0-smoothstep(0.16,0.42,length(cs-cq)))*smoothstep(0.55,0.85,lum/lk)*(1.0-smoothstep(1.15,1.3,lum/lk));
vec3 m1=vec3(0.0,uT*0.045,0.0);vec4 w=bruit(FT(p-m1)*5.0),f1=bruit(FT2(p-m1*1.3)*11.0+(w.x-0.5)*1.6),f2=bruit(FT(p-m1*1.8)*25.0+(f1.x-0.5)*1.8),f4=bruit(FT2(p-m1*2.2)*58.0+(f2.x-0.5)*1.4);float f=w.x*0.24+f1.x*0.38+f2.x*0.24+f4.x*0.14;
float d=smoothstep(mix(0.36,0.60,uPoil),mix(0.60,0.80,uPoil),f)*rs*pow(1.0-uPoil,0.8)*0.13;if(d<0.004)discard;
vec3 vi=normalize(uSkin+VIO(vec3(0.10,0.0,0.22),vec3(0.0,0.04,0.05)));o=vec4(mix(uSkin*0.62,vi*0.85,uPoil*0.8+(f2.x-0.5)*0.4)*uTint,d);return;}
${`
{vec3 p=vRest/uTaille.x;vec3 dx=dFdx(p),dy=dFdy(p);float pas=max(length(dx),length(dy));
float corne=smoothstep(0.17,0.08,sat)*smoothstep(0.35,0.6,lum);
float froid=smoothstep(0.02,0.13,albedo.b-albedo.r);// bleus et violets : l'ombre garde leur couleur au lieu de tirer sur le brun
float clair=(1.0-corne)*smoothstep(0.1,0.02,abs(sat-0.2)-0.06)*smoothstep(0.72,0.82,lum);
vec3 ch=albedo/max(lum,0.05),cp=uSkin/max(dot(uSkin,vec3(0.3,0.59,0.11)),0.05);float ressemble=(1.0-smoothstep(0.16,0.42,length(ch-cp)))*smoothstep(0.35,0.75,lum/max(dot(uSkin,vec3(0.3,0.59,0.11)),0.2));
${oeil || bouche ? 'float resC=1.0-smoothstep(0.16,0.42,length(ch-cp));{vec3 hm=vec3(vUv,1.0);vec2 mo=texture(uMasqueO,vec2(dot(uUvA[0],hm),dot(uUvB[0],hm))).rg;ressemble=smoothstep(0.35,0.65,mo.r);mateO=ressemble;ligne=smoothstep(0.2,0.6,mo.g);}' : ''}float nuV=smoothstep(0.35,0.65,vNuV);
if(uGrise>0.5||uPeauN>1.5){float lS=max(dot(uSkin,vec3(0.3,0.59,0.11)),0.05);corne*=smoothstep(0.10,0.26,abs(lum/lS-1.0)+length(ch-cp)*0.5);${bouche ? 'corne*=1.0-ressemble;' : ''}}
float encre=smoothstep(0.42,0.22,lum/max(dot(uSkin,vec3(0.3,0.59,0.11)),0.2))*(1.0-smoothstep(0.35,0.5,sat));
${oeil ? 'corne=0.0;clair=0.0;' : ''}float sP=(max(uSkin.r,max(uSkin.g,uSkin.b))-min(uSkin.r,min(uSkin.g,uSkin.b)))/max(uSkin.r,max(uSkin.g,uSkin.b)),sT=sat/max(max(albedo.r,max(albedo.g,albedo.b)),0.05);float poilu=uFourrure*${oeil || bouche ? 'ressemble' : '(1.0-nuV)'};mince*=1.0-uFourrure;clair*=1.0-uFourrure;corne*=1.0-uFourrure*(1.0-nuV);encre*=1.0-uFourrure;float ecaille=ressemble*(1.0-mince)*(1.0-uFourrure)*uDoux${oeil || bouche ? '*resC' : ''}*(uPlume>0.5?1.0:1.0-nuV);/*PARAS*/
float h=0.0;vec3 g=vec3(0),nCarte=vec3(0);float teinte=1.0;
float bec=0.0,patte=0.0,briB=0.7,rugB=0.3;vec2 gs=vec2(0);if(uPlume>0.5){vec3 cn=uNu/max(dot(uNu,vec3(0.3,0.59,0.11)),0.05);float nue=(1.0-smoothstep(0.10,0.28,length(ch-cn)))*smoothstep(0.25,0.5,lum);{float sN=(max(uNu.r,max(uNu.g,uNu.b))-min(uNu.r,min(uNu.g,uNu.b)))/max(max(uNu.r,max(uNu.g,uNu.b)),0.05);nue*=smoothstep(0.30,0.62,sT/max(sN,0.05));}float vert=nuV*smoothstep(1.04,1.14,albedo.g/max(albedo.b,0.02))*step(0.0,uVert-0.5),lisB=nuV*step(uVert,0.5);nue=max(nue,lisB);float ongle=smoothstep(0.35,0.65,1.0-vColor.b)*smoothstep(0.55,0.30,(ch.r-ch.g)/max(cn.r-cn.g,0.02))*(1.0-uCarte);nue*=1.0-ongle;corne=max(corne,ongle);patte=nue*smoothstep(0.35,0.65,1.0-vColor.b);bec=(1.0-smoothstep(0.35,0.65,1.0-vColor.b))*nue*smoothstep(0.35,0.15,vColor.r);bec=max(bec,lisB);ecaille=patte*(uPatte<1.5?0.75:0.0);${oeil ? 'ecaille=0.0;bec=0.0;' : ''}if(uPoil>0.0&&(nue>0.4||corne>0.5${oeil ? '||true' : ''}))discard;
if(uVert>0.5&&nuV>0.01){vec4 f1=bruit(vRest/uTaille.x*vec3(60.0)+vColor.a),f2=bruit(p*vec3(190.0,30.0,190.0)),f3=bruit(p*vec3(70.0,9.0,70.0));g+=(f2.yzw*0.07+f3.yzw*0.09)*nuV;teinte*=1.0+((f3.x-0.5)*0.30+(f2.x-0.5)*0.22+(f1.x-0.5)*0.08)*nuV;briB=0.7;rugB=0.34;}
float couvert=(1.0-nue)*(1.0-corne)*(1.0-nuV*step(0.5,uVert))*${oeil ? 'ressemble' : '1.0'};float aile=mince;mince*=0.55;clair=0.0;encre=0.0;
vec3 rn=normalize(vRestN);float ext=smoothstep(0.12,0.62,abs(p.x));vec3 sens=normalize(vec3(sign(p.x)*1.5*ext*step(vColor.g*0.0,1.0),-0.75*(1.0-ext)-0.12,-0.75));
float meche=1.0-vColor.g;float f=vColor.r<0.5?44.0:aile>0.5?(ext>0.55?13.0:19.0):27.0;vec2 q;float id,omb;vec3 lg,tr;
if(meche>0.5){lg=normalize(sens-rn*dot(rn,sens));tr=cross(rn,lg);if(uPoil>0.0)discard;vec3 a=p-lg*dot(p,lg)*0.94;vec4 m1=bruit(TOUR*a*95.0),m2=bruit(TOUR*a*260.0);float mv=smoothstep(0.6,0.15,pas*200.0);g+=((m1.yzw*TOUR)*0.10+(m2.yzw*TOUR)*0.04*mv)*couvert;teinte*=1.0+((m1.x-0.5)*0.24+(m2.x-0.5)*0.12*mv)*couvert;}
else teinte*=1.0-mix(0.10,0.42,smoothstep(0.5,1.0,vColor.r))*couvert*smoothstep(0.35,0.65,vColor.b);
if(uCarte>0.5){ressemble=1.0;ecaille=0.0;bec=0.0;corne=0.0;mince=0.0;g=vec3(0);N=normalize(vNormal);vec2 q=vRestT.xy;float id=vRestT.z,al=vColor.b*8.0;
vec3 X=dFdx(vPos),Y=dFdy(vPos);vec2 qx=dFdx(q),qy=dFdy(q);float dq=qx.x*qy.y-qx.y*qy.x,sg=dq<0.0?-1.0:1.0;vec3 Tu=normalize((X*qy.y-Y*qx.y)*sg+1e-9),Tv=normalize((Y*qx.x-X*qy.x)*sg+1e-9);
float ph=(q.y*al*1.35+abs(q.x)*0.75)*46.0+id*9.0,vu=smoothstep(2.6,0.7,fwidth(ph)),vm=smoothstep(0.6,0.12,length(vec2(length(qx),length(qy))));
float tige=smoothstep(0.075,0.02,abs(q.x))*step(q.y,0.93)*vm;
nCarte=Tu*q.x*0.13+Tv*0.04+(Tv*0.55+Tu*sign(q.x)*0.35)*cos(ph)*0.05*vu+Tu*sign(q.x)*smoothstep(0.14,0.08,abs(q.x))*0.14*vm;
teinte=(0.95+0.10*id)*(1.0+sin(ph)*0.028*vu)*mix(0.84,1.0,smoothstep(0.35,0.95,q.y))*(1.0+tige*0.09);}}


// variations lentes de la couleur, sur tout le corps
float nu=uFourrure>0.5?bruit(p*9.0).x:nuage(p*9.0);teinte*=1.0+(nu-0.5)*${n === 1 ? '0.16' : n === 2 ? '0.24' : '0.38'};
// grain de peau
vec4 b=uPoil>0.0||uCarte>0.5?vec4(0.5,0.0,0.0,0.0):grain(p*${n === 1 ? '150.0' : '230.0'});float fin=smoothstep(0.9,0.25,pas*${n === 1 ? '150.0' : '230.0'});
g+=b.yzw*${n === 1 ? '0.10' : '0.07'}*fin*(1.0-corne);teinte*=1.0+(b.x-0.5)*${n === 1 ? '0.10' : '0.08'}*fin*(1.0-corne);
if(patte>0.01&&uCarte<0.5){corne*=1.0-patte;albedo=mix(albedo,uNu*mix(0.92,1.0,smoothstep(0.6,0.85,lum)),patte*0.75);
float av=smoothstep(-0.15,0.3,dot(normalize(vRestN),normalize(vec3(0.0,0.55,0.8))))*patte;
if(uPatte>1.5&&uPatte<2.5){float y=vColor.a*66.0+(bruit(p*30.0).x-0.5)*0.35,fy=fwidth(y),f=fract(y),id=hash3(vec3(floor(y),3.0,7.0)).x,vu=smoothstep(0.9,0.25,fy);
float creux=(1.0-smoothstep(0.0,0.10+fy,f)*smoothstep(0.0,0.06+fy,1.0-f))*vu;gs+=vec2(dFdx(y),dFdy(y))*0.0042*(smoothstep(0.22,0.0,f)*3.4-0.75*f)*av*vu;teinte*=1.0+((id-0.5)*0.12-creux*0.34)*av;creuxE=max(creuxE,creux*av);
float h1,i1,c1;vec3 g1;ecailles(p*135.0,h1,g1,i1,c1);float v1=smoothstep(0.6,0.12,pas*135.0)*(patte-av);g+=g1*0.15*v1;teinte*=1.0+((i1-0.5)*0.14-c1*0.16)*v1;creuxE=max(creuxE,c1*v1);}
if(uPatte>2.5){float y=vColor.a*70.0+(bruit(p*24.0).x-0.5)*2.2;vec4 w=bruit(vec3(y*0.9,p.x*22.0,p.z*14.0)),w2=bruit(vec3(y*2.6,p.x*50.0,p.z*30.0));gs+=vec2(dFdx(y),dFdy(y))*(w.y*0.0052+w2.y*0.0042)*patte;float c=smoothstep(0.42,0.22,w.x)*patte;teinte*=1.0-c*0.22;creuxE=max(creuxE,c*0.6);}}
if(bec>0.01&&uCarte<0.5){float lb=max(length(uBecD),0.001),u=clamp(dot(p-uBecB,uBecD)/(lb*lb),0.0,1.0);vec3 pb=(p-uBecB)*(0.075/lb);
float y=u*9.0+(bruit(pb*26.0).x-0.5)*1.3,ly=smoothstep(0.35,0.0,abs(fract(y)-0.5))*0.5;
if(uBec<1.5){briB=1.0;rugB=0.20;teinte*=1.0-ly*0.05*bec;albedo*=mix(vec3(1.0),mix(vec3(1.05,1.02,1.0),vec3(0.86,0.76,0.76),smoothstep(0.35,1.0,u)),bec);}
else{vec4 st=grain(pb*vec3(210.0,150.0,16.0)),s2=grain(pb*vec3(430.0,330.0,34.0)),us=bruit(pb*vec3(34.0,40.0,20.0));float vs=smoothstep(0.8,0.2,pas*300.0);
if(uBec<2.5){briB=0.55;rugB=0.40;g+=(st.yzw*0.11+s2.yzw*0.06*vs)*bec;teinte*=1.0+((st.x-0.5)*0.42+(s2.x-0.5)*0.22*vs-ly*0.10-smoothstep(0.55,0.8,us.x)*0.12)*bec;albedo*=mix(vec3(1.0),mix(vec3(1.04,1.0,0.95),vec3(0.82,0.70,0.66),smoothstep(0.3,1.0,u)),bec);}
else{briB=0.95;rugB=0.24;g+=st.yzw*0.03*bec;teinte*=1.0+((st.x-0.5)*0.24-ly*0.06)*bec;albedo*=mix(vec3(1.0),mix(vec3(1.05,1.0,0.94),vec3(0.36,0.27,0.29),smoothstep(0.45,0.92,u+(us.x-0.5)*0.22)),bec);}}}
`}`
