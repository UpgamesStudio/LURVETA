// Las puertas: seis cuartos de verdad, calculados en la tarjeta gráfica. Cada pared tiene su arco con grosor; la cámara los cruza.
// No hay fotos: todo se dibuja a la resolución de la pantalla, así que nada se estira, se corta ni deja filos. Sin librerías.
window.Puertas = (lienzo, noche) => {   // con «noche», la cámara ya está afuera, frente a la casa encendida
  'use strict';
  const gl = lienzo.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const D = 7, TH = .5, LEJOS = 5;   // largo de cada cuarto, grosor del muro y distancia a la que se mira cada puerta
  const VS = `#version 300 es
in vec2 p;void main(){gl_Position=vec4(p,0,1);}`;
  const FS = `#version 300 es
precision highp float;
uniform vec2 C;uniform float F,T,Q;uniform vec3 O,B;uniform vec3 col[5];uniform vec4 sol[5];uniform float ax[5];uniform vec2 giro;
out vec4 sale;
const float AM=.52,SO=.62,D=7.,TH=.5,RA=1.05,ES=1.95,HT=5.2;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ruido(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y);}
float yeso(vec2 p){return ruido(p*1.1)*.5+ruido(p*2.7+7.)*.3+ruido(p*9.+3.)*.2;}
float arco(vec2 p,float r,float e){p.x=abs(p.x);return p.y>e?length(p-vec2(0,e))-r:p.x-r;}
// El sol entra por ventanas de arco en la pared izquierda y deja manchas en el piso y en los muros
float sol_(vec3 p,vec4 s){float a=p.x+6.5;float y=p.y+.40*a,z=p.z-.42*a;float per=s.z;float c=mod(z-s.y,per)-per*.5;float d=arco(vec2(c,y),s.w,3.1);d=max(d,.35-y);float pen=.03+.016*a;return smoothstep(pen,-pen,d);}
vec3 bola(vec3 p,vec3 n,vec3 base){vec3 l=B-p;float d=dot(l,l);return base*vec3(1.,.56,.22)*Q*(max(dot(n,l),0.)/sqrt(d)*.75+.25)/(d+.35);}
vec3 muro(int i,vec3 p){
  vec3 b=col[i];float t=yeso(p.xy+float(i)*13.);b*=.90+.2*t;
  float amb=.20+.13*smoothstep(0.,4.2,p.y)+.10*smoothstep(-5.,3.,p.x);
  amb*=1.-.42*exp(-max(p.y,0.)*2.6);
  float d=arco(vec2(p.x-ax[i],p.y),RA,ES);amb*=1.-.20*exp(-max(d,0.)*5.);
  vec3 c=b*amb*AM+b*vec3(1.,.74,.46)*sol[i].x*SO*sol_(p,sol[i]);
  c+=b*vec3(1.,.66,.36)*.16*exp(-(HT-p.y)*1.1);
  float z=smoothstep(.17,.15,p.y);c*=1.-.28*z;c+=b*.05*smoothstep(.012,0.,abs(p.y-.16))*(1.-z);
  return c+bola(p,vec3(0,0,-1),b);
}
vec3 piso(int i,vec3 p,float pie){
  int k=min(i,4);vec3 b=mix(vec3(.50,.40,.31),col[k],.50);b*=.92+.16*yeso(p.xz*.8+float(i)*5.);
  vec2 q=abs(fract(vec2(p.x/1.9+.31,p.z/1.9))-.5)*1.9;float j=.95-max(q.x,q.y);b*=1.-.30*smoothstep(.012+pie,.0,j)/(1.+pie*40.);
  float amb=.25;float zi=float(i)*D;if(i<5)amb*=1.-.40*exp(-max(zi-p.z,0.)*1.9);amb*=1.-.35*exp(-max(p.z-(zi-D+TH),0.)*1.9);
  vec3 c=b*amb*AM;if(i<5)c+=b*vec3(1.,.76,.50)*sol[k].x*SO*sol_(p,sol[k]);
  return c+bola(p,vec3(0,1,0),b);
}
vec3 canto(int i,vec3 p,vec3 n){
  vec3 b=mix(col[i],i<4?col[i+1]:vec3(.16,.20,.38),.35);b*=.92+.16*yeso(vec2(p.z*2.+p.y,p.y+p.x));
  float u=clamp((p.z-float(i)*D)/TH,0.,1.);float amb=.16+.16*max(-n.x,0.)+.07*max(n.x,0.)+.05*u;amb*=1.-.35*exp(-max(p.y,0.)*2.6);
  vec3 c=b*amb*AM;if(i<4&&n.x<0.)c+=b*vec3(1.,.74,.46)*sol[i+1].x*SO*.5*sol_(p+vec3(0,0,TH),sol[i+1]);
  return c+bola(p,n,b);
}
// Afuera: cielo, la casa encendida y el agua
vec3 cielo(vec3 rd,float px,float es){
  float y=rd.y/length(rd.xz);vec3 c=mix(vec3(.088,.115,.27),vec3(.018,.026,.085),smoothstep(0.,.62,y));c+=vec3(.16,.085,.085)*exp(-max(y,0.)*9.);
  vec2 a=vec2(atan(rd.x,rd.z),y)*26.;vec2 k=floor(a);float h=h1(k+3.7);
  if(es>.5&&h>.72&&y>.0){vec2 o=vec2(h1(k+9.1),h1(k+1.3))*.7+.15;float r=(.55+1.1*h1(k+5.))*px*26.;float d=length(fract(a)-o);
    c+=vec3(.95,.95,1.)*smoothstep(r*1.5,r*.3,d)*(.25+.75*h1(k+2.2))*(.8+.2*sin(T*1.1+h*60.))*smoothstep(.0,.12,y);}
  return c*.66;
}
const vec2 CU=vec2(.9578,.2874);   // por dónde corre la fachada
vec3 casa(vec3 ro,vec3 rd,float px,float es){
  vec3 c=cielo(rd,px,es);vec2 n=vec2(-CU.y,CU.x),P=vec2(0.,float(5)*D+6.5);
  float t=dot(P-ro.xz,n)/dot(rd.xz,n);if(t<0.)return c;vec3 q=ro+rd*t;float U=dot(q.xz-P,CU),a=t*px*1.2;
  float alto=smoothstep(3.95+a,3.95-a,q.y);if(alto<=0.)return c;
  float per=3.05,id=floor(U/per),x=U-per*(id+.5);float d=arco(vec2(x,q.y),1.02,1.85);
  vec3 w=vec3(.115,.145,.30)*(.62+.25*yeso(vec2(U,q.y)*.8))*(1.-.3*exp(-max(q.y,0.)*2.));w=mix(w,vec3(.016,.022,.055),smoothstep(3.5-a,3.5+a,q.y));
  w+=vec3(.55,.20,.08)*.30*exp(-max(d,0.)*3.4)*step(q.y,3.5);
  // adentro: otro muro, más al fondo, con su arco
  float t2=dot(P+n*1.9-ro.xz,n)/dot(rd.xz,n);vec3 q2=ro+rd*t2;float U2=dot(q2.xz-P,CU),x2=U2-per*(id+.5);float g=h1(vec2(id,4.));
  vec3 f=mix(vec3(.78,.27,.11),vec3(.50,.11,.06),g)*(.55+.5*exp(-abs(q2.y-1.6)*.7));float d2=arco(vec2(x2+.25,q2.y),.58,1.35);
  f=mix(f,mix(vec3(1.05,.52,.24),vec3(.22,.05,.04),step(.5,h1(vec2(id,8.)))),smoothstep(a,-a,d2));
  if(q2.y<0.){float tf=-ro.y/rd.y;vec3 pf=ro+rd*tf;f=vec3(.55,.20,.09)*(.5+.3*smoothstep(0.,1.9,dot(pf.xz-P,n)));}
  w=mix(w,f,smoothstep(a,-a,d));
  return mix(c,w*.74,alto);
}
// Un rayo cruza los cuartos; cada borde se mezcla según cuánto píxel cubre, para que no haya dientes ni filos
vec3 traza(vec3 ro,vec3 rd,float px,bool rebote,out float tp){
  vec3 c=vec3(0);float paso=1.;tp=-1.;float tf=rd.y<0.?-ro.y/rd.y:1e9;float tc=rd.y>0.?(HT-ro.y)/rd.y:1e9;int fin=5;
  for(int i=0;i<5;i++){
    float zi=float(i)*D,ti=(zi-ro.z)/rd.z,tb=(zi+TH-ro.z)/rd.z;if(tb<=0.)continue;
    if(ti>0.){
      if(tf<ti){tp=tf;fin=i;if(!rebote)c+=paso*piso(i,ro+rd*tf,tf*px);return c;}
      if(tc<ti){vec3 p=ro+rd*tc;float v=abs(fract(p.z/1.4)-.5);return c+paso*col[i]*(.04+.05*smoothstep(.16,.2,v));}
      vec3 p=ro+rd*ti;float a=smoothstep(-.7,.7,arco(vec2(p.x-ax[i],p.y),RA,ES)/(ti*px));
      if(a>0.){c+=paso*a*muro(i,p);paso*=1.-a;if(paso<.01)return c;}
    }
    if(tf<tb){tp=tf;if(!rebote)c+=paso*piso(i+1,ro+rd*tf,tf*px);return c;}
    vec3 p=ro+rd*tb;float a=smoothstep(-.7,.7,arco(vec2(p.x-ax[i],p.y),RA,ES)/(tb*px));
    if(a>0.){ // dónde toca el canto del arco
      vec3 n;float x=rd.x>0.?1.:-1.,th=(ax[i]+x*RA-ro.x)/rd.x;vec3 h=ro+rd*th;
      if(h.y>ES||abs(rd.x)<1e-4){vec2 m=vec2(ro.x-ax[i],ro.y-ES),v=rd.xy;float A=dot(v,v),Bq=dot(m,v),Cq=dot(m,m)-RA*RA;th=(-Bq+sqrt(max(Bq*Bq-A*Cq,0.)))/A;h=ro+rd*th;n=vec3(-(h.xy-vec2(ax[i],ES))/RA,0);}else n=vec3(-x,0,0);
      h.z=clamp(h.z,zi,zi+TH);c+=paso*a*canto(i,h,n);paso*=1.-a;if(paso<.01)return c;
    }
  }
  // afuera: una terraza de piedra y después el agua
  float zt=4.*D+TH+2.6;
  if(tf<1e8){vec3 p=ro+rd*tf;
    if(p.z<zt){tp=tf;if(!rebote){vec3 b=vec3(.045,.055,.11)*(.85+.3*yeso(p.xz));vec2 q=abs(fract(vec2(p.x/1.9+.31,p.z/1.9))-.5)*1.9;b*=1.-.3*smoothstep(.02+tf*px,0.,.95-max(q.x,q.y))/(1.+tf*px*40.);b+=vec3(.20,.08,.04)*exp(-max(p.z-4.*D-TH,0.)*1.2);c+=paso*(b+bola(p,vec3(0,1,0),vec3(.13)));}return c;}
    if(rebote)return c;
    vec2 nn=vec2(-CU.y,CU.x);float tc2=dot(vec2(0.,5.*D+6.5)-ro.xz,nn)/dot(rd.xz,nn);if(tc2>0.&&tc2<tf)return c+paso*casa(ro,rd,px,0.);
    float le=exp(-tf*.03);float w=(ruido(vec2(p.x*1.3,p.z*3.6-T*.35))+ruido(vec2(p.x*2.9+T*.2,p.z*8.))*.5-.75)*le;
    vec3 r2=normalize(vec3(rd.x+w*.03,-rd.y+w*.05,rd.z));r2.y=abs(r2.y);float fr=.35+.5*pow(1.-max(-rd.y/length(rd),0.),4.);
    vec3 a=casa(p,r2,px*1.6,0.);return c+paso*(vec3(.010,.016,.045)+a*fr*.95);
  }
  return c+paso*casa(ro,rd,px,rebote?0.:1.);
}
void main(){
  vec2 f=vec2(gl_FragCoord.x-C.x,gl_FragCoord.y-C.y);vec3 rd=normalize(vec3(f/F,1.));
  rd.xz=vec2(rd.x*giro.x+rd.z*giro.y,rd.z*giro.x-rd.x*giro.y);float px=1./F;float tp,t2;
  vec3 c=traza(O,rd,px,false,tp);
  if(tp>0.){vec3 p=O+rd*tp;float cs=-rd.y;float k=.07+.42*pow(1.-cs,3.5);vec2 w=(vec2(ruido(p.xz*3.1),ruido(p.xz*3.1+20.))-.5)*.02;vec3 r=normalize(vec3(rd.x+w.x,-rd.y,rd.z+w.y));
    vec3 e=traza(p+vec3(0,.001,0),r,px*2.5,true,t2);c=mix(c,e,k);}
  // la bolita del menú, encendida: va adelante y te guía
  vec3 m=B-O;float s=dot(m,rd);if(s>.1){float d=length(m-rd*s);float R=.055;vec3 h=vec3(1.,.60,.24);c+=h*Q*(.030/(d*d*5.+.02))*.45;c=mix(c,vec3(1.,.80,.52)*1.5,smoothstep(R+s*px,R-s*px,d)*min(1.,Q*1.4));}
  c=1.-exp(-c*1.5);c=pow(c,vec3(.4545));c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.06);
  c+=(h1(gl_FragCoord.xy+fract(T)*61.)-.5)/255.*1.6;sale=vec4(c,1);
}`;
  const pr = gl.createProgram(), par = gl.getExtension('KHR_parallel_shader_compile'), U = {};
  const piezas = [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].map(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(pr, x); return x; });
  gl.linkProgram(pr);
  const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
  // Las paredes de su casa, en orden: arena, cal, vino, ocre y terracota. Sol: fuerza, lugar, separación y ancho de las ventanas
  const AX = [0, .35, -.15, .3, 0], COL = ['#c99a68', '#d8ccb4', '#6a1f1c', '#c4743a', '#b8492f'], SOL = [[.8, .9, 2.7, .74], [.8, 2.2, 7, 2.3], [1.3, 1.1, 7, 1.25], [.8, 1.6, 3.4, 1.0], [.6, .4, 2.9, .5]];
  function prepara() {
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(piezas.map(x => gl.getShaderInfoLog(x)).join(' ')); return false; }
    gl.useProgram(pr); const u = n => gl.getUniformLocation(pr, n); for (const n of ['C', 'F', 'T', 'Q', 'O', 'B', 'giro']) U[n] = u(n);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const lp = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(u('col'), COL.flatMap(lin)); gl.uniform4fv(u('sol'), SOL.flat()); gl.uniform1fv(u('ax'), AX); return true;
  }
  const lista = new Promise(ok => { const mira = () => par && !gl.getProgramParameter(pr, par.COMPLETION_STATUS_KHR) ? setTimeout(mira, 30) : ok(prepara()); setTimeout(mira, par ? 30 : 0); });

  let w = 0, h = 0, z = 0, mira = 0;
  const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sv = (a, b, x) => { x = lim((x - a) / (b - a)); return x * x * x * (x * (x * 6 - 15) + 10); }, mez = (a, b, t) => a + (b - a) * t;
  function camara(ancho) {
    const n = Math.min(4, Math.floor(z + 1e-6)), t = z - n, off = ancho ? .85 : .42, fin = D * 4 + TH + 1.1;
    const zc = z <= 4 ? z * D - LEJOS : mez(4 * D - LEJOS, fin, z - 4), pasa = z <= 4 ? LEJOS / D : LEJOS / (fin - 4 * D + LEJOS);
    const sig = n < 4 ? AX[n + 1] - off : (ancho ? -.4 : .1), xc = t < pasa ? mez(AX[n] - off, AX[n], sv(0, pasa * .96, t)) : mez(AX[n], sig, sv(pasa, 1, t));
    return [xc, 1.5, zc];
  }
  function bolita(c) {   // flota en el umbral que sigue y, al llegar afuera, sobre el agua
    const adel = c[2] + mez(LEJOS + .25, LEJOS + .25, 0), i = lim((adel - .25) / D, 0, 4), n = Math.floor(i), t = i - n, x = mez(AX[n], AX[Math.min(4, n + 1)], sv(0, 1, t));
    return [z > 4 ? mez(0, 1.1, sv(4.3, 5, z)) : x, 1.28 + .1 * Math.sin(reloj * 1.3) + .15 * Math.sin(Math.PI * t), adel + (z > 4 ? sv(4, 5, z) * 1.5 : 0)];
  }
  let reloj = 0;
  const manda = (x, y, F, c, b, g) => { gl.viewport(0, 0, lienzo.width, lienzo.height); gl.uniform2f(U.C, x, y); gl.uniform1f(U.F, F); gl.uniform1f(U.T, reloj); gl.uniform1f(U.Q, .55); gl.uniform3f(U.O, ...c); gl.uniform3f(U.B, ...b); gl.uniform2f(U.giro, Math.cos(g), Math.sin(g)); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const api = {
    lista,
    get z() { return z; }, set z(v) { z = v; },
    mira(v) { mira = v; }, reloj(v) { reloj = v; },
    tam(dpr) { const r = [lienzo.clientWidth, lienzo.clientHeight]; w = r[0]; h = r[1]; const a = Math.max(1, Math.round(w * dpr)), b = Math.max(1, Math.round(h * dpr)); if (lienzo.width !== a || lienzo.height !== b) { lienzo.width = a; lienzo.height = b; } },
    pinta() {
      if (!w) return; const ancho = w >= 1000, k = lienzo.width / w, W = lienzo.width, H = lienzo.height;
      if (noche) { const [g, f, y, x] = noche(ancho), t = reloj * .5; return manda(W * .5, H * (1 - y), W * f, [x, 1.5, D * 4 + TH + 1.1], [x + 4.6 * Math.sin(g + .12) + .25 * Math.sin(t * .31), 1.2 + .08 * Math.sin(t * 1.9), D * 4 + TH + 1.1 + 4.6 * Math.cos(g + .12)], g); }
      const F = (ancho ? Math.min(h * 1.02, w * .66) : Math.min(h * .585, w * 1.2)) * k, c = camara(ancho);
      c[2] += mira * .9; const b = bolita(camara(ancho)), g = (ancho ? .03 : 0) * Math.sin(Math.min(1, z % 1) * Math.PI);
      manda(W * (ancho ? .675 : .5), H * (1 - (ancho ? .56 : .335)), F, c, b, g);
    },
  };
  return api;
};
