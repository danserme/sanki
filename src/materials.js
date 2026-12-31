import * as THREE from 'three';
import { paintMurals } from './murals.js';

export const uTime = { value: 0 };
const NOISE = /* glsl */`
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
`;

export const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
export const glow = new THREE.MeshBasicMaterial({ vertexColors: true });

/* Snow: packed ruts on the road, soft drifts outside, glitter near the camera. */
export const snow = new THREE.MeshLambertMaterial({ color: 0xffffff });
snow.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = uTime;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 aR; varying vec3 vR;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=aR;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vR; uniform float uTime;${NOISE}
      float snowH(vec2 q, float road){ return mix(vn(q*1.3)*.5+vn(q*4.1)*.22, vn(q*vec2(5.,.35))*.22+vn(q*vec2(9.,1.6))*.1+vn(q*7.)*.05, road); }`)
    .replace('#include <color_fragment>', `
      vec2 q=vec2(vR.y,vR.x); float e=abs(vR.y)-vR.z; float road=1.-smoothstep(-1.6,-.3,e);
      float near=exp(-vViewPosition.z*.035);
      float rut=0.; for(int i=0;i<4;i++){ float c=(float(i)-1.5)*vR.z*.43; c+=sign(c)*.0+.25*sin(vR.x*.05+float(i)); rut+=smoothstep(.34,.08,abs(vR.y-c)); }
      vec3 fresh=vec3(.82,.88,.93), packed=vec3(.50,.56,.62);
      diffuseColor.rgb=mix(fresh,packed,road*(.55+.45*vn(q*vec2(1.1,.12))));
      diffuseColor.rgb*=1.-.3*rut*road*(.6+.4*vn(q*vec2(3.,.4)));
      diffuseColor.rgb*=.9+.2*vn(q*.55);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float E=.06; float h0=snowH(q,road); vec2 g=vec2(snowH(q+vec2(E,0.),road)-h0,snowH(q+vec2(0.,E),road)-h0)/E*near;
        vec3 dx=normalize(dFdx(vViewPosition)), dy=normalize(dFdy(vViewPosition));
        normal=normalize(normal-(dx*g.x+dy*g.y)*.33); }`)
    .replace('#include <opaque_fragment>', `
      { vec2 g=q*22.; float s=h21(floor(g)); vec2 o=fract(g)-.5; float tw=fract(s*37.+dot(normalize(vViewPosition),vec3(17.,29.,11.)));
        float sp=step(.975,s)*smoothstep(.5,.1,length(o))*smoothstep(.72,1.,tw)*near*near;
        outgoingLight+=outgoingLight*sp*14.; }
      #include <opaque_fragment>`);
};

/* Panel housing. Windows are drawn per-pixel from (metres along, metres up, seed, style). */
export const facade = new THREE.MeshLambertMaterial({ color: 0xffffff });
facade.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = uTime;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 aF; varying vec4 vF;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF=aF;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec4 vF; uniform float uTime;${NOISE}
      float bx(vec2 p, vec2 a, vec2 b, vec2 w){ vec2 l=smoothstep(a-w,a+w,p)*(1.-smoothstep(b-w,b+w,p)); return l.x*l.y; }`)
    .replace('#include <color_fragment>', `
      vec3 lampOut=vec3(0.);
      { float seed=vF.z, st=vF.w; bool blind=st<0.; st=abs(st);
        vec2 S=vec2(3.2,2.8), p=vec2(vF.x,vF.y-.9);
        vec2 w=max(fwidth(vF.xy)*.7,vec2(.006));
        vec2 c=floor(p/S), f=p-c*S;
        float hs=h21(vec2(seed,3.7));
        vec3 wall = st<1.5 ? mix(vec3(.50,.47,.43),vec3(.56,.50,.40),hs) : mix(vec3(.42,.45,.50),vec3(.55,.53,.50),hs);
        wall*=.88+.18*h21(c+seed)+.1*vn(vF.xy*3.);
        if(st>1.5){ // joints between concrete panels, tarred by hand
          vec2 j=min(f,S-f); float jt=max(1.-smoothstep(.02,.05+w.x,j.x),1.-smoothstep(.02,.05+w.y,j.y));
          wall*=1.-.5*jt*min(1.,.05/max(w.x,w.y));
        } else { // silicate brick
          vec2 b=vF.xy/vec2(.26,.088); float fade=1.-smoothstep(.010,.032,w.y); b.x+=.5*mod(floor(b.y),2.);
          vec2 bf=fract(b); wall*=1.-.22*fade*max(step(bf.y,.16),step(bf.x,.06));
        }
        wall*=1.-.35*smoothstep(3.,0.,vF.y);
        if(!blind && vF.y>.9){
          float col=mod(c.x,5.); bool stair=col>1.5&&col<2.5;
          vec2 g=f; vec2 cc=c; if(stair){ g=vec2(f.x,mod(p.y+1.4,S.y)); cc.y=floor((p.y+1.4)/S.y); }
          vec2 lo=stair?vec2(1.,.95):vec2(.62,.82), hi=stair?vec2(2.2,1.95):vec2(2.58,2.32);
          if(!stair&&(col<.5||col>3.5)){ hi.x=2.2; lo.x=.95; }
          float win=bx(g,lo,hi,w), hole=bx(g,lo-.07,hi+.07,w);
          float r=h21(cc*1.31+seed*7.1), r2=h21(cc*2.17+seed*3.3+9.), r3=h21(cc+seed+31.);
          float lit=stair?step(.12,h21(vec2(c.x,seed)))*.55:step(r,.50);
          vec2 u=(g-lo)/(hi-lo);
          float m=stair?.5:.36; vec2 fw=.028+w;
          float bars=max(smoothstep(fw.x,fw.x*.4,abs(u.x-m)*(hi.x-lo.x)),smoothstep(fw.y,fw.y*.4,abs(u.y-.72)*(hi.y-lo.y))*step(u.x,m));
          vec3 k = r2<.42?vec3(1.,.60,.22):r2<.66?vec3(1.,.72,.36):r2<.78?vec3(1.,.45,.16):r2<.87?vec3(.95,.86,.62):r2<.93?vec3(.62,.95,.62):vec3(1.,.38,.34);
          if(stair) k=vec3(.92,.80,.42);
          float tv=0.; if(!stair&&r3>.93){ tv=1.; lit=1.; k=vec3(.28,.46,1.)*(.55+.45*vn(vec2(uTime*4.+r*90.,r*7.))); }
          float cur=0.; // curtains: open, half drawn or tulle
          if(!stair){ float open=r3<.35?.12:r3<.7?.27:.5; cur=smoothstep(open+.03,open-.03,min(u.x,1.-u.x)); }
          float fold=.72+.28*sin(u.x*62.+r*9.)*(1.-smoothstep(.02,.08,w.x));
          float body=mix(1.12-.45*u.y*0.-.3*(1.-u.y),.52*fold,cur);
          body+=.9*exp(-14.*dot(u-vec2(.5,.93),(u-vec2(.5,.93))*vec2(1.,2.)))*(1.-cur)*(1.-tv);
          float plant=(!stair&&r2>.55)?smoothstep(.0,.05,.26*vn(vec2(u.x*9.+r*30.,2.))+.04-u.y):0.;
          body*=1.-.75*plant;
          lampOut=k*body*lit*win*(1.-.85*bars)*(.55+.75*r)*1.25;
          vec3 glass=mix(vec3(.035,.05,.085),vec3(.10,.14,.22),u.y);
          wall=mix(wall,vec3(.62,.64,.66),hole); wall=mix(wall,mix(glass,vec3(.5),bars),win);
          wall=mix(wall,vec3(.85,.9,.98),bx(g,vec2(lo.x-.1,lo.y-.17),vec2(hi.x+.1,lo.y-.05),w)*(stair?0.:1.));
        }
        diffuseColor.rgb=wall; }`)
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=lampOut;');
};

/* Lamp light hanging in the frozen air. */
const FOGFADE = 'float fogK=exp(-vDist*vDist*.0000112);';
export const beam = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `attribute vec3 color; varying vec3 vC,vN,vV; varying float vDist;
    void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vC=color; vN=normalMatrix*normal; vV=-mv.xyz; vDist=-mv.z; gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vC,vN,vV; varying float vDist;
    void main(){ ${FOGFADE} float k=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(vC*k*k*k*fogK*smoothstep(1.5,9.,vDist),1.); }`,
});
export const halo = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uScale: { value: 700 }, uTime },
  vertexShader: `attribute vec3 color; attribute vec2 aS; uniform float uScale,uTime; varying vec3 vC; varying float vDist;
    void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vDist=-mv.z; float b=aS.y>0.?step(.45,fract(uTime*aS.y)):1.;
      vC=color*b; gl_PointSize=min(420.,aS.x*uScale/max(1.,vDist)); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vC; varying float vDist;
    void main(){ ${FOGFADE} float r=length(gl_PointCoord-.5)*2.; float a=pow(max(0.,1.-r),3.)*.55+pow(max(0.,1.-r),14.)*1.6; gl_FragColor=vec4(vC*a*fogK*smoothstep(.6,5.,vDist),1.); }`,
});

/* Neon signs + a tiled mural share one canvas atlas. */
export const SIGNS = {};
let signTex;
export function buildSigns() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 1024;
  const g = cv.getContext('2d'); g.textBaseline = 'middle';
  const words = [
    // Street signs are in Belarusian
    ['bread', 'Хлеб', 1], ['milk', 'Малако', 1], ['cafe', 'Кавярня «Космас»', 1], ['food', 'Гастраном', 1], ['cinema', 'Кінатэатр', 1],
    ['books', 'Кнігі', 1], ['flowers', 'Кветкі', 1], ['ny', 'З Новым годам!', 1],
    ['glory', 'СЛАВА ПРАЦЫ', 0], ['peace', 'МІРУ — МІР', 0], ['chem', 'НАФТАХІМ', 0], ['press', 'САЮЗДРУК', 0], ['prod', 'ПРАДУКТЫ', 0],
    ['stop0', 'вул. Маладзёжная', 0], ['stop1', 'пл. Будаўнікоў', 0], ['stop2', 'Палац культуры', 0], ['stop3', 'Паліклініка', 0], ['stop4', 'Універмаг', 0],
  ];
  let x = 0, y = 0;
  for (const [id, text, script] of words) {
    g.font = script ? '68px "Marck Script"' : '600 48px Montserrat';
    const w = Math.ceil(g.measureText(text).width) + 28;
    if (x + w > 1024) { x = 0; y += 88; }
    g.shadowColor = '#fff'; g.shadowBlur = 9; g.fillStyle = '#fff'; g.fillText(text, x + 14, y + 44);
    SIGNS[id] = { u0: x / 1024, u1: (x + w) / 1024, v0: 1 - (y + 86) / 1024, v1: 1 - (y + 2) / 1024, ratio: w / 84 };
    x += w + 4;
  }
  signTex = new THREE.CanvasTexture(cv); signTex.colorSpace = THREE.SRGBColorSpace; signTex.anisotropy = 4;
  sign.map = signTex;
  mural.emissiveMap = mural.map = new THREE.CanvasTexture(paintMurals()); mural.map.colorSpace = THREE.SRGBColorSpace; mural.map.anisotropy = 8;
}
export const sign = new THREE.MeshBasicMaterial({ transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide });
export const mural = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: .13 });

