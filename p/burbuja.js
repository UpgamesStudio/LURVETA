// Película de jabón de verdad: el color sale del grosor de la película (interferencia), que se adelgaza al estirarla y se abre desde el dedo al reventar.
window.Pelicula = () => {
  const lz = document.createElement('canvas'), gl = lz.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' }); if (!gl) return null;
  const V = `#version 300 es
  in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`, F = `#version 300 es
  precision highp float;out vec4 o;
  uniform float alto,k,r,T,q,eje,t,H,sem,cuerpo,dia,halo;uniform vec2 c,med,D,g,hc;uniform vec3 tA,tB,tF;
  float arco(vec2 v,vec2 m,float s){v/=s;vec2 d=abs(v-vec2(0.,-.15))-vec2(.5,.62);float caja=length(max(d,0.))+min(max(d.x,d.y),0.);return 1.-smoothstep(-.34,.3,min(caja,length(v-vec2(0.,.5))-.5));}
  void main(){
    vec2 p0=vec2(gl_FragCoord.x,alto-gl_FragCoord.y)/k-c,p=p0,e=vec2(cos(eje),sin(eje));float pa=dot(p,e);p=e*pa/(1.+q)+(p-e*pa)*(1.+q);
    vec2 u=p;float s=r*.74;for(int i=0;i<10;i++){vec2 w=u-g;u=p-D*exp(-dot(w,w)/(2.*s*s));}
    vec2 m=max(abs(u)-med+r,0.)*sign(u),n=m/r;float rho=length(n),aa=max(fwidth(rho),1e-4),cub=clamp(.5-(rho-1.)/aa,0.,1.),rh=min(rho,1.),pil=step(r*1.25,med.x);
    vec2 f=pil>.5?vec2(u.x/r*.45,n.y):n;
    float flujo=sin(f.x*3.7+t*.55+1.4*sin(f.y*4.3-t*.38+sem))+.6*sin(f.y*6.1+t*.31+f.x*2.6+sem*2.)+.35*sin(length(f-vec2(.3,-.2))*9.-t*.6);
    float gr=(330.+120.*f.y+34.*flujo)*(1.-.62*T),ct=sqrt(1.-rh*rh/1.77);
    vec3 I=.5-.5*cos(6.28318*2.66*gr*ct/vec3(640.,545.,455.));float lum=dot(I,vec3(.3,.55,.15));I=mix(mix(vec3(lum),I,.5),tF*(.2+lum),.7);
    vec3 B=mix(tA,tB,smoothstep(-.95,.95,f.y+.3*n.x));B*=1.-.3*pow(rh,5.);B+=tA*.27*exp(-pow(length(n-vec2(pil>.5?.55:.28,.58))/.36,2.));
    float ab=cuerpo,af=(.03+.82*pow(1.-sqrt(1.-rh*rh*.995),1.45))*(1.-.35*T)*mix(1.,.8,dia);
    vec3 P=mix(I,I*vec3(.62,.44,.34)+vec3(.24,.1,.04),dia*.75);vec3 col=B*ab*(1.-af)+P*af+I*.035*ab;float al=ab+(1.-ab)*af;
    vec2 v=vec2(dot(n,normalize(vec2(1.,-1.)))*1.,rh-.78);float luz=arco(v,vec2(0.),.155)*step(0.,dot(n,vec2(-1.,-1.)))*(.62-1.3*clamp(.07-v.y,0.,.4));
    vec2 w2=vec2(dot(n,normalize(vec2(1.,-1.))),rh-.88);luz+=arco(vec2(w2.x,-w2.y),vec2(0.),.085)*step(0.,dot(n,vec2(1.,1.)))*.28;
    luz+=pil*.34*exp(-pow((n.y+.74)/.07,2.))*smoothstep(0.,r*.5,med.x-abs(u.x));
    luz*=1.-.3*T;col=col*(1.-luz)+vec3(1.,.96,.88)*luz;al=al+(1.-al)*luz;
    float ab2=cub;
    if(H>0.){float an=atan(p0.y-hc.y,p0.x-hc.x),he=length(p0-hc)-H*(1.+.05*sin(an*5.+sem*3.)+.035*sin(an*11.-sem));float borde=exp(-max(he,0.)/3.2);ab2*=clamp(he/1.4,0.,1.);col=mix(col,vec3(1.,.95,.86),borde*.85);al=mix(al,1.,borde*.8);}
    float res=halo*exp(-max(rho-1.,0.)*r/15.)*(1.-cub);if(H>0.)res*=max(0.,1.-H/(r*1.2));
    o=vec4(col*ab2+tA*res,al*ab2+res);
  }`;
  const sh = (ty, x) => { const s = gl.createShader(ty); gl.shaderSource(s, x); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, V)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, F)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  const u = {}, U = n => u[n] ||= gl.getUniformLocation(pr, n); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.SCISSOR_TEST);
  return { lz, viva: () => !gl.isContextLost(), pinta(W, Ha, k, lista, t) {
    const w = Math.ceil(W * k), h = Math.ceil(Ha * k); if (lz.width < w || lz.height < h) { lz.width = Math.max(lz.width, w); lz.height = Math.max(lz.height, h); }
    gl.viewport(0, 0, lz.width, lz.height); gl.scissor(0, 0, lz.width, lz.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform1f(U('alto'), lz.height); gl.uniform1f(U('k'), k); gl.uniform1f(U('t'), t);
    for (const b of lista) {
      const mx = (b.med[0] + 34 + Math.abs(b.D[0])) * 1.12, my = (b.med[1] + 34 + Math.abs(b.D[1])) * 1.12, x = Math.max(0, (b.c[0] - mx) * k | 0), y = Math.max(0, lz.height - (b.c[1] + my) * k | 0); gl.scissor(x, y, Math.ceil(2 * mx * k), Math.ceil(2 * my * k));
      for (const n of ['r', 'T', 'q', 'eje', 'H', 'sem', 'cuerpo', 'dia', 'halo']) gl.uniform1f(U(n), b[n]); for (const n of ['c', 'med', 'D', 'g', 'hc']) gl.uniform2f(U(n), b[n][0], b[n][1]); gl.uniform3fv(U('tA'), b.tA); gl.uniform3fv(U('tB'), b.tB); gl.uniform3fv(U('tF'), b.tF); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return [0, 0, w, h];
  } };
};
