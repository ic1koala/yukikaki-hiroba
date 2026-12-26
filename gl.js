// 描画: 事前計算した街の光 + その場で光線をたどって描く雪
'use strict';
const S2 = Math.SQRT2, EL = 46 * Math.PI / 180, sE = Math.sin(EL), cE = Math.cos(EL);
const VW = 26.8, VH = 24.8, CY = 2.05, SZ = 19.4, G = 448, CELL = SZ / G;
// 画面の座標 (A: 右, B: 上) と地面の座標 (x, y, 高さ z)
const toA = (x, y) => (x - y) / S2, toB = (x, y, z = 0) => (x + y) / S2 * sE + z * cE;
const toXY = (A, B, z = 0) => { const d = (B - z * cE) / sE; return [(d + A) / S2, (d - A) / S2]; };
const SUN = { day: [54, -50], dusk: [70, -62], night: [48, -40] };
const sunDir = l => { const [t, p] = SUN[l].map(v => v * Math.PI / 180); return [Math.sin(t) * Math.sin(p), -Math.sin(t) * Math.cos(p), Math.cos(t)]; };
const SKY = { day: [[.30, .56, .85], [.80, .90, .97]], dusk: [[.27, .27, .54], [.95, .62, .50]], night: [[.035, .075, .19], [.12, .24, .48]] };

const HEAD = `#version 300 es
precision highp float;precision highp sampler2D;
#define S2 1.41421356
const float sE=${sE.toFixed(6)},cE=${cE.toFixed(6)};
vec2 gxy(vec2 P,float z){float d=(P.y-z*cE)/sE;return vec2(d+P.x,d-P.x)/S2;}
vec2 guv(vec2 p){return p/${SZ.toFixed(1)}+.5;}
vec3 L(vec3 c){return c*c*(c*.305+.695);}
vec3 D(vec3 c){return sqrt(max(c,0.))*1.055-.055*max(c,0.);}
`;
const VS_SCENE = HEAD + `in vec2 q;uniform vec4 cam;out vec2 P,V;void main(){V=q*.5+.5;P=cam.xy+q*.5*cam.zw;gl_Position=vec4(q,0.,1.);}`;
const FS_SCENE = HEAD + `
in vec2 P,V;out vec4 o;
uniform sampler2D bg,bg2,zm,lt,la,lt2,la2,hm,nz;
uniform float mx,time,wet;uniform vec3 sun,sky0,sky1;uniform vec4 md;uniform vec2 mw;uniform vec4 act[8];uniform vec4 zone[2];uniform vec4 drop[6];uniform float hmax;uniform float iceK;
float N(vec2 p){return texture(nz,p).r;}
float mound(vec2 p){vec2 d=p-md.xy;float v=dot(d,md.zw),u=dot(d,vec2(-md.w,md.z));
 if(mw.y<.004||abs(u)>mw.x*1.5||v<-.12||v>.8)return 0.;
 float w=1.-smoothstep(mw.x*.72,mw.x*1.35,abs(u)+(N(p*.5)-.5)*.22);float f=v<0.?smoothstep(-.10,.02,v):1.-smoothstep(.02,.34+mw.y*.9,v+(N(p*.9+.3)-.5)*.16);
 return mw.y*w*f*(.72+.56*N(p*1.1));}
float H(vec2 p){return texture(hm,guv(p)).r+mound(p);}
float Hd(vec2 p,float ds){return H(p)+(N(p*.62)-.5)*(.012+ds*.075)+(N(p*1.9+.4)-.5)*(.004+ds*.030);}
float shadowAct(vec3 p){float s=1.;for(int i=0;i<8;i++){vec4 a=act[i];if(a.z<=0.)continue;vec2 e=a.xy-p.xy;float hl=dot(sun.xy,sun.xy);float t=dot(e,sun.xy)/hl;
 if(t>0.){float d=length(p.xy+sun.xy*t-a.xy),z=p.z+sun.z*t;s*=1.-(1.-smoothstep(a.z*.62,a.z*1.12+t*.04,d))*(1.-smoothstep(a.w-.45,a.w+.05,z));}}return s;}
float contact(vec2 p){float s=1.;for(int i=0;i<8;i++){vec4 a=act[i];if(a.z<=0.)continue;float d=length(p-a.xy)/a.z;s*=1.-.5*exp(-d*d*1.1);}return s;}
void main(){
 vec2 uv=vec2(P.x/${VW.toFixed(2)}+.5,.5-(P.y-${CY.toFixed(3)})/${VH.toFixed(2)});
 vec3 sky=mix(sky1,sky0,V.y);vec4 b=vec4(0.);float zo=0.;
 if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){b=texture(bg,uv);if(mx>0.)b=mix(b,texture(bg2,uv),mx);float q=texture(zm,uv).r;zo=q*q*9.;}
 float bl=1.-smoothstep(.0,.55,length((P-vec2(0.,-6.))/vec2(15.,5.)));sky*=1.-.0*bl;
 vec3 col=L(b.rgb+sky*(1.-b.a));float zv=zo;
 vec2 g0=gxy(P,0.);
 if(b.a>.5&&max(abs(g0.x),abs(g0.y))<9.3){
  // 光線を上からたどって雪の表面を探す
  float zt=hmax,st=.058,z=zt,pz=zt,hit=-1.;float ph=0.;
  for(int i=0;i<18;i++){float h=H(gxy(P,z));if(h>=z){hit=z;break;}pz=z;ph=h;z-=st;if(z<zo-.03||z<-.05)break;}
  vec2 p;float h;
  if(hit>=0.){float a=hit,c=pz;for(int i=0;i<4;i++){float m=.5*(a+c);if(H(gxy(P,m))>=m)a=m;else c=m;}z=a;p=gxy(P,z);h=H(p);}else{z=0.;p=g0;h=H(p);}
  vec4 t=texture(hm,guv(p));float mo=mound(p);float ds=clamp(t.b+smoothstep(.01,.08,mo),0.,1.);
  vec2 l=guv(p);vec3 A=L(texture(la,l).rgb),T=L(texture(lt,l).rgb);if(mx>0.){A=mix(A,L(texture(la2,l).rgb),mx);T=mix(T,L(texture(lt2,l).rgb),mx);}
  vec3 S=max(T-A,0.);
  float sa=shadowAct(vec3(p,z)),ct=contact(p);
  float cover=smoothstep(.006,.05,h*(.45+1.1*N(p*1.3)));
  bool vis=z>=zo-.045;cover*=smoothstep(-.045,-.005,z-zo);
  if(zo<.07){ // 石畳: 動くものの影と、雪ぎわの暗がり
   float ao=1.;for(int i=0;i<4;i++){float an=float(i)*1.5708+.6;ao-=.16*smoothstep(.0,.3,H(p+vec2(cos(an),sin(an))*.13)-.02);}
   float sh=sa;for(int i=1;i<6;i++){vec3 q=vec3(p,.01)+sun*(float(i)*.11);sh=min(sh,1.-smoothstep(0.,.07,H(q.xy)-q.z));}
   col*=(A+S*sh)/max(T,vec3(.004))*ct*max(ao,.35);
  }
  if(vis&&cover>.01){
   float e=.034;float hx=Hd(p+vec2(e,0.),ds)-Hd(p-vec2(e,0.),ds),hy=Hd(p+vec2(0.,e),ds)-Hd(p-vec2(0.,e),ds);
   vec3 n=normalize(vec3(-hx,-hy,2.*e));
   float ao=1.;for(int i=0;i<5;i++){float an=float(i)*1.2566+.3;ao-=.15*smoothstep(0.,.34,H(p+vec2(cos(an),sin(an))*.2)-h);}
   float sh=sa;for(int i=1;i<8;i++){vec3 q=vec3(p,z+.012)+sun*(float(i)*.085);sh=min(sh,1.-smoothstep(0.,.055,H(q.xy)-q.z));}
   float nl=clamp((dot(n,sun)*.86+.14)/(sun.z*.86+.14),0.,1.55);
   vec2 gl=vec2(dot(texture(la,l+vec2(.017,0.)).rgb-texture(la,l-vec2(.017,0.)).rgb,vec3(.4)),dot(texture(la,l+vec2(0.,.017)).rgb-texture(la,l-vec2(0.,.017)).rgb,vec3(.4)));
   float amb=(.70+.30*n.z)*(1.+clamp(dot(n.xy,gl)*7.,-.3,.45));
   vec3 snow=(A*amb*ao+S*nl*mix(sh,1.,.05))*ct;
   snow+=A*vec3(.03,.06,.10)*(1.-n.z)*ao; // 雪の中を通る青い光
   float ty=t.g;float w=smoothstep(.35,.95,ty)*(1.-smoothstep(1.2,1.8,ty)),ic=smoothstep(1.25,1.85,ty)*(1.-smoothstep(.02,.1,mo));
   vec3 vd=normalize(vec3(-cE,-cE,sE*S2)),hv=normalize(sun+vd);float sp=pow(max(dot(n,hv),0.),40.);
   snow=mix(snow,snow*vec3(.83,.89,.965),w);snow+=S*sp*.35*w*sh;
   vec3 ni=normalize(n+vec3(N(p*.7)-.5,N(p*.7+.5)-.5,0.)*.35);float cr=smoothstep(.46,.5,N(p*.55+.2))*smoothstep(.54,.5,N(p*.55+.2));
   vec3 ice=(A*1.25+S*sh*.75)*mix(vec3(.60,.80,.95),vec3(.86,1.,1.08),N(p*.42))+S*sh*pow(max(dot(ni,hv),0.),90.)*1.6+A*pow(1.-max(dot(ni,vd),0.),3.)*1.2+(A+S*sh)*cr*.35;
   snow=mix(snow,ice,ic*.88);
   vec2 gc=mod(floor(p*70.),1024.);vec3 h3=fract(vec3(gc.xyx)*.1031);h3+=dot(h3,h3.yzx+33.33);float r=fract((h3.x+h3.y)*h3.z);float tw=fract(r*91.+time*.12+N(p*.21)*2.);
   snow+=(S*sh*1.8+A*.35)*step(.988,r)*smoothstep(.35,.5,tw)*smoothstep(.65,.5,tw)*(1.-w)*wet;
   col=mix(col,snow,cover);zv=max(z,zo);
  }
  // 落ちてくる大雪玉の影: 近づくほど濃く、くっきり
  if(vis||zo<.07)for(int i=0;i<6;i++){vec4 k=drop[i];if(k.w<=0.)continue;float r=length(p-k.xy)/k.z;float so=mix(.75,.12,k.w);col*=1.-(.30+.55*k.w)*(1.-smoothstep(1.-so*.7,1.+so*.6,r));}
  for(int i=0;i<2;i++){vec4 k=zone[i];if(k.w<=0.)continue;vec2 d=p-k.xy;float r=length(d),an=atan(d.y,d.x);float ln=smoothstep(.075,.045,abs(r-k.z))*(i==0?smoothstep(-.2,.1,sin(an*14.+time*2.)):1.);float fil=(1.-smoothstep(k.z*.2,k.z,r))*.0+step(r,k.z)*.10;
   vec3 kc=i==0?vec3(1.,.62,.05):vec3(.95,.10,.08);if(vis||zo<.07)col=mix(col,kc*(.35+dot(A+S,vec3(.33))),(ln*.9+fil)*k.w);}
 }
 vec2 c=V-.5;col*=1.-dot(c,c)*.28;
 o=vec4(D(col),1.);gl_FragDepth=clamp(1.-(max(zv,0.)+.5)/12.,0.,1.);
}`;
const VS_SPR = HEAD + `in vec2 q;uniform vec4 cam,rect,box;out vec2 uv,P;void main(){vec2 t=q*.5+.5;P=box.xy+t*box.zw;uv=vec2(rect.x+t.x*rect.z,rect.y+(1.-t.y)*rect.w);gl_Position=vec4((P-cam.xy)/(cam.zw*.5),0.,1.);}`;
const FS_SPR = HEAD + `in vec2 uv,P;out vec4 o;uniform sampler2D tex,lt,la,lt2,la2;uniform vec4 foot;uniform vec4 fl;uniform float mx,al,foot2;
void main(){vec4 c=texture(tex,uv);if(c.a<.02)discard;c.rgb/=c.a;vec2 l=guv(foot.xy);vec3 T=L(texture(lt,l).rgb);if(mx>0.)T=mix(T,L(texture(lt2,l).rgb),mx);
 float fz=(P.y-foot.w)/cE;vec3 k=T/.80;k=max(k,vec3(.13,.15,.22));k=mix(k,vec3(dot(k,vec3(.33))),.12);
 vec3 x=L(c.rgb)*k;x=mix(x,fl.rgb,fl.a);o=vec4(D(x)*c.a,c.a)*al;gl_FragDepth=clamp(1.-(max(fz,0.)+foot.z+.5+foot2)/12.,0.,1.);}`;
// 転がる玉: ビー玉の中のもようを光線でたどり、育つほど雪がおおう
const VS_SPH = HEAD + `in vec2 q;uniform vec4 cam,ctr;out vec2 d;void main(){d=q*1.12;vec2 P=vec2((ctr.x-ctr.y)/S2,(ctr.x+ctr.y)/S2*sE+ctr.z*cE)+d*ctr.w;gl_Position=vec4((P-cam.xy)/(cam.zw*.5),0.,1.);}`;
const FS_SPH = HEAD + `in vec2 d;out vec4 o;uniform vec4 ctr;uniform mat3 M;uniform float cov,mx,fl;uniform vec3 sun;uniform sampler2D nz,lt,la,lt2,la2;
float N3(vec3 p){vec3 w=abs(normalize(p));w=w*w;w/=w.x+w.y+w.z;return texture(nz,p.yz).r*w.x+texture(nz,p.zx+.37).r*w.y+texture(nz,p.xy+.71).r*w.z;}
void main(){
 const vec3 Rr=vec3(1.,-1.,0.)/S2;vec3 U=vec3(sE/S2,sE/S2,cE),F=vec3(-cE/S2,-cE/S2,sE);
 float rr=length(d);vec3 e=normalize(d.x*Rr+d.y*U+.0001);float edge=1.+(N3(transpose(M)*e*.62)-.5)*.11*cov;float aw=fwidth(rr)*1.2;float al=1.-smoothstep(edge-aw,edge,rr);if(al<.01)discard;
 vec2 dd=d/edge;float h=sqrt(max(0.,1.-dot(dd,dd)));vec3 n=normalize(dd.x*Rr+dd.y*U+h*F),l=transpose(M)*n;
 vec2 uv=guv(ctr.xy);vec3 A=L(texture(la,uv).rgb),T=L(texture(lt,uv).rgb);if(mx>0.){A=mix(A,L(texture(la2,uv).rgb),mx);T=mix(T,L(texture(lt2,uv).rgb),mx);}vec3 S=max(T-A,0.);
 float k=N3(l*.62),k2=N3(l*1.7+.2);vec3 g=vec3(N3((l+vec3(.05,0.,0.))*.62)-k,N3((l+vec3(0.,.05,0.))*.62)-k,N3((l+vec3(0.,0.,.05))*.62)-k)*5.+vec3(N3((l+vec3(.02,0.,0.))*1.7+.2)-k2,N3((l+vec3(0.,.02,0.))*1.7+.2)-k2,N3((l+vec3(0.,0.,.02))*1.7+.2)-k2)*3.;
 vec3 ns=normalize(n-M*g*.24);float nl=clamp((dot(ns,sun)*.86+.14)/(sun.z*.86+.14),0.,1.5);float ao=.48+.52*smoothstep(-.95,.15,n.z);
 vec3 snow=A*(.74+.26*ns.z)*ao+S*nl+A*vec3(.03,.06,.10)*(1.-n.z);
 // ガラス玉
 vec3 rd=refract(-F,n,.68),p=l,rl=transpose(M)*rd;vec3 gc=vec3(0.);float den=0.;for(int i=0;i<12;i++){p+=rl*.13;if(dot(p,p)>1.)break;float a=p.z*2.6;vec2 q=vec2(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a));float w=smoothstep(.16,.02,abs(q.y))*smoothstep(.82,.5,length(p));vec3 c=q.x>.22?vec3(.95,.13,.10):q.x>-.22?vec3(1.,.74,.10):vec3(.05,.32,.86);gc+=(1.-den)*w*c*.6;den+=(1.-den)*w*.6;}
 vec3 hv=normalize(sun+F);float fr=pow(1.-max(dot(n,F),0.),3.);vec3 base=vec3(.42,.72,.80)*(A+S*.5)*(.55+.75*smoothstep(-.2,-1.,dot(n,sun)));
 vec3 glass=mix(base,gc/max(den,.01)*(A*1.1+S*.7),den*.92)+S*pow(max(dot(n,hv),0.),220.)*5.+(A+S*.4)*smoothstep(.93,.97,dot(n,normalize(vec3(-.5,.15,.85))))*.8+A*fr*1.3;
 float m=smoothstep(1.-cov-.10,1.-cov+.06,k*.62+k2*.38+(.5-.5*0.)*0.+cov*.12);vec3 c=mix(glass,snow,m);c=mix(c,vec3(1.),fl);
 o=vec4(D(c)*al,al);gl_FragDepth=clamp(1.-(max(ctr.z+n.z*ctr.w,0.)+.5+.05)/12.,0.,1.);}`;
const VS_PAR = HEAD + `in vec2 q;in vec4 a;in vec4 b;uniform vec4 cam;uniform sampler2D lt,la,lt2,la2;uniform float mx;out vec2 uv;out vec3 li,am;out float al,ty,sd,zz;
void main(){float s=sin(b.z),c=cos(b.z);vec2 r=vec2(q.x*c-q.y*s,q.x*s+q.y*c)*a.w*.5;vec2 P=vec2((a.x-a.y)/S2,(a.x+a.y)/S2*sE+a.z*cE)+r;gl_Position=vec4((P-cam.xy)/(cam.zw*.5),0.,1.);
 uv=q;al=b.x;ty=b.y;sd=b.w;zz=a.z;vec2 l=clamp(guv(a.xy),.09,.91);am=L(textureLod(la,l,0.).rgb);li=L(textureLod(lt,l,0.).rgb);if(mx>0.){am=mix(am,L(textureLod(la2,l,0.).rgb),mx);li=mix(li,L(textureLod(lt2,l,0.).rgb),mx);}am=max(am,vec3(.03,.04,.07));li=max(li,am);}`;
const FS_PAR = HEAD + `in vec2 uv;in vec3 li,am;in float al,ty,sd,zz;out vec4 o;uniform sampler2D puff;uniform vec3 sun;
void main(){float r=length(uv);vec3 c;float a;vec3 sv=vec3((sun.x-sun.y)/S2,(sun.x+sun.y)/S2*sE+sun.z*cE,-(sun.x+sun.y)/S2*cE+sun.z*sE);vec2 ls=vec2(-.35,.94);
 if(ty<.5){vec2 t=(uv*.5+.5)*.5+vec2(mod(floor(sd*4.),2.),floor(sd*2.))*.5;vec4 p=texture(puff,t);a=p.a*al;c=mix(am*1.25+li*.12,li*1.22,clamp(.80+.55*dot(uv,ls)+(p.r-.5)*1.3,0.,1.));}
 else if(ty>4.5){a=al*pow(max(0.,1.-r),1.6);c=am*.35;}
 else if(ty<1.5){float lump=.78+.16*sin(atan(uv.y,uv.x)*3.+sd*20.)+.07*sin(atan(uv.y,uv.x)*7.+sd*51.);a=al*(1.-smoothstep(lump-.14,lump,r));vec3 n=normalize(vec3(uv,sqrt(max(.05,1.-r*r))));float d=clamp(dot(n,sv)*.85+n.y*.25+.1,0.,1.);c=mix(am*.8,li*1.08,d);}
 else if(ty<2.5){a=al*(1.-smoothstep(.25,1.,r));c=mix(am,li,.6)*1.15+.02;}
 else if(ty<3.5){float m=max(abs(uv.x)*1.7+abs(uv.y)*.7,abs(uv.y));a=al*(1.-smoothstep(.75,.85,m));c=li*vec3(.6,.86,1.)*(.8+.6*step(0.,uv.x*.6+uv.y*.3));}
 else{float s=max(0.,1.-abs(uv.x)*(1.+abs(uv.y)*9.))*max(0.,1.-abs(uv.y)*(1.+abs(uv.x)*9.));a=al*smoothstep(.1,.6,s);c=vec3(1.,.72,.16);}
 if(a<.004)discard;o=vec4(D(c)*a,a);gl_FragDepth=clamp(1.-(max(zz,0.)+.5+(ty<.5?.30:ty>4.5?.03:.06))/12.,0.,1.);}`;

function Renderer(cv) {
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const prog = (v, f, at) => {
    const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b); at.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getShaderInfoLog(a) + gl.getShaderInfoLog(b) + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const x = gl.getActiveUniform(p, i).name; u[x.replace('[0]', '')] = gl.getUniformLocation(p, x); } return { p, u };
  };
  const PS = prog(VS_SCENE, FS_SCENE, ['q']), PP = prog(VS_SPR, FS_SPR, ['q']), PA = prog(VS_PAR, FS_PAR, ['q', 'a', 'b']), PB = prog(VS_SPH, FS_SPH, ['q']);
  const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const v0 = gl.createVertexArray(); gl.bindVertexArray(v0); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const MAXP = 1500, pd = new Float32Array(MAXP * 8), pb = gl.createBuffer(), v1 = gl.createVertexArray(); gl.bindVertexArray(v1); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, pd.byteLength, gl.DYNAMIC_DRAW); for (const i of [1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, (i - 1) * 16); gl.vertexAttribDivisor(i, 1); }
  const par = (f, w) => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, w); };
  const tex = (img, { mip = 0, rep = 0, pre = 0, r8 = 0 } = {}) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!pre); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    if (r8) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D); par(mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, rep ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); return t;
  };
  // 継ぎ目のないノイズ
  const mkNoise = () => {
    const n = 256, o = new Float32Array(n * n); let amp = 1, tot = 0;
    for (let f = 8; f <= 64; f *= 2) { const g = new Float32Array(f * f).map(Math.random); for (let y = 0; y < n; y++)for (let x = 0; x < n; x++) { const fx = x / n * f, fy = y / n * f, ix = fx | 0, iy = fy | 0; let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = g[iy * f + ix], b = g[iy * f + (ix + 1) % f], c = g[((iy + 1) % f) * f + ix], d = g[((iy + 1) % f) * f + (ix + 1) % f]; o[y * n + x] += amp * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v); } tot += amp; amp *= .55; }
    const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n); for (let i = 0; i < n * n; i++) { const k = Math.max(0, Math.min(1, (o[i] / tot - .5) * 1.9 + .5)) * 255; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = k; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0); NOISE = d.data; return tex(c, { mip: 1, rep: 1 });
  };
  let NOISE; const nz = mkNoise();
  // 雪けむりの粒: 4種類のもやの形
  const puff = (() => {
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n);
    for (let j = 0; j < n; j++)for (let i = 0; i < n; i++) { const u = (i % 128) / 64 - 1, v = (j % 128) / 64 - 1, r = Math.hypot(u, v), k = (i >> 7) * 71 + (j >> 7) * 133; const a = NOISE[(((j + k) & 255) * 256 + ((i * 1 + k) & 255)) * 4] / 255, b = NOISE[(((j * 3 + k) & 255) * 256 + ((i * 3 + k * 2) & 255)) * 4] / 255; let e = Math.max(0, 1 - r * (1.02 + (a - .5) * .5)); e = e * e * (3 - 2 * e); const q = (j * n + i) * 4; d.data[q] = d.data[q + 1] = d.data[q + 2] = 255 * (a * .6 + b * .4); d.data[q + 3] = 255 * Math.min(1, e * (.35 + 1.0 * (a * .55 + b * .45))); }
    x.putImageData(d, 0, 0); return tex(c);
  })();
  const hm = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, hm); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, G, G, 0, gl.RGBA, gl.FLOAT, null); par(gl.LINEAR, gl.CLAMP_TO_EDGE);
  const bind = (P, n, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[n], i); };
  const lights = (P, s, i) => { bind(P, 'lt', s.a.lt, i); if (P.u.la) bind(P, 'la', s.a.la, i + 1); bind(P, 'lt2', (s.b || s.a).lt, i + 2); if (P.u.la2) bind(P, 'la2', (s.b || s.a).la, i + 3); gl.uniform1f(P.u.mx, s.mx); };
  const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  return {
    gl, tex, free(o) { for (const k in o) if (o[k] instanceof WebGLTexture) gl.deleteTexture(o[k]); },
    upload(d, y0, y1) { gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, hm); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, G, y1 - y0, gl.RGBA, gl.FLOAT, d, y0 * G * 4); },
    draw(s) {
      const W = cv.width, Hh = cv.height, vh = s.vw * Hh / W, cam = [s.cA, s.cB, s.vw, vh]; gl.viewport(0, 0, W, Hh);
      let sun = sunDir(s.la), k0 = SKY[s.la]; if (s.mx > 0 && s.lb) { sun = mix3(sun, sunDir(s.lb), s.mx); const l = Math.hypot(...sun); sun = sun.map(v => v / l); k0 = [mix3(k0[0], SKY[s.lb][0], s.mx), mix3(k0[1], SKY[s.lb][1], s.mx)]; }
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.depthMask(true);
      gl.useProgram(PS.p); gl.bindVertexArray(v0); gl.uniform4fv(PS.u.cam, cam); bind(PS, 'bg', s.a.bg, 0); bind(PS, 'bg2', (s.b || s.a).bg, 1); bind(PS, 'zm', s.mx > .5 && s.b ? s.b.zm : s.a.zm, 2); bind(PS, 'hm', hm, 3); bind(PS, 'nz', nz, 4); lights(PS, s, 5);
      gl.uniform1f(PS.u.time, s.time); gl.uniform1f(PS.u.wet, 1); gl.uniform3fv(PS.u.sun, sun); gl.uniform3fv(PS.u.sky0, k0[0]); gl.uniform3fv(PS.u.sky1, k0[1]); gl.uniform4fv(PS.u.md, s.md); gl.uniform2fv(PS.u.mw, s.mw); gl.uniform4fv(PS.u.act, s.act); gl.uniform4fv(PS.u.zone, s.zone); gl.uniform4fv(PS.u.drop, s.drop); gl.uniform1f(PS.u.hmax, s.hmax);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
      if (s.sph.length) { gl.useProgram(PB.p); gl.uniform4fv(PB.u.cam, cam); gl.uniform3fv(PB.u.sun, sun); bind(PB, 'nz', nz, 4); lights(PB, s, 5); for (const q of s.sph) { gl.uniform4f(PB.u.ctr, q.x, q.y, q.z ?? q.r, q.r); gl.uniformMatrix3fv(PB.u.M, false, q.M); gl.uniform1f(PB.u.cov, q.cov); gl.uniform1f(PB.u.fl, q.fl || 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
      gl.depthMask(false);
      gl.useProgram(PP.p); gl.uniform4fv(PP.u.cam, cam); lights(PP, s, 5);
      for (const q of s.spr.sort((a, b) => (b.x + b.y) - (a.x + a.y))) { const f = q.f, m = q.k / q.at.ppm, z = q.z || 0, A = toA(q.x, q.y), B = toB(q.x, q.y, z); bind(PP, 'tex', q.at.t, 0); gl.uniform4f(PP.u.rect, f[0] / q.at.w, f[1] / q.at.h, f[2] / q.at.w, f[3] / q.at.h); gl.uniform4f(PP.u.box, A + f[4] * m, B + (q.up || 0) * cE - (f[5] + f[3]) * m, f[2] * m, f[3] * m); gl.uniform4f(PP.u.foot, q.x, q.y, z, B); gl.uniform4fv(PP.u.fl, q.fl || [0, 0, 0, 0]); gl.uniform1f(PP.u.al, q.al ?? 1); gl.uniform1f(PP.u.foot2, q.lift ?? .2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      const n = Math.min(MAXP, s.np); if (n) { gl.useProgram(PA.p); gl.bindVertexArray(v1); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pd, 0, n * 8); gl.uniform4fv(PA.u.cam, cam); gl.uniform3fv(PA.u.sun, sun); bind(PA, 'puff', puff, 0); lights(PA, s, 5); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    }, pd, MAXP
  };
}
