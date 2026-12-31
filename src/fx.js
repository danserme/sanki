import * as THREE from 'three';
import { uTime } from './materials.js';

/* Endless snowfall: a box of flakes that wraps around the camera. */
export function makeSnowfall(count) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(count * 3); for (let i = 0; i < p.length; i++) p[i] = Math.random();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime, uCam: { value: new THREE.Vector3() }, uScale: { value: 700 }, uLit: { value: new THREE.Color(1, .7, .42) } },
    vertexShader: `uniform float uTime,uScale; uniform vec3 uCam; varying float vA; varying float vW;
      void main(){ vec3 B=vec3(46.,24.,46.); vec3 q=position*B; float k=position.x*7.+position.z*13.;
        q.y-=uTime*(1.3+fract(k)*1.1); q.x+=sin(uTime*.7+k*9.)*.7+uTime*.8; q.z+=cos(uTime*.5+k*5.)*.6;
        vec3 w=mod(q-uCam+B*.5,B)-B*.5+uCam; vec4 mv=viewMatrix*vec4(w,1.); float d=-mv.z;
        vA=smoothstep(.8,3.,d)*smoothstep(24.,12.,d); vW=fract(k*3.1); gl_PointSize=clamp((.035+.035*fract(k*1.7))*uScale/max(d,.5),1.4,16.); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uLit; varying float vA,vW; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(mix(vec3(.5,.62,.85),uLit,vW)*smoothstep(1.,.2,r)*vA*.5,1.); }`,
  });
  const q = new THREE.Points(g, m); q.frustumCulled = false; q.renderOrder = 8; return q;
}

/* Snow dust kicked up by runners, landings and smashed snowmen. */
export class Spray {
  constructor(scene, n = 420) {
    this.n = n; this.k = 0; this.v = new Float32Array(n * 3); this.life = new Float32Array(n);
    const g = new THREE.BufferGeometry(); this.p = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.a = new THREE.BufferAttribute(new Float32Array(n * 2), 2);
    g.setAttribute('position', this.p); g.setAttribute('aA', this.a);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uScale: { value: 700 } },
      vertexShader: `attribute vec2 aA; uniform float uScale; varying float vA; void main(){ vec4 mv=viewMatrix*vec4(position,1.); vA=aA.x; gl_PointSize=min(130.,aA.y*uScale/max(.8,-mv.z)); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(.72,.73,.80,smoothstep(1.,.0,r)*vA*.42); }` });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 7; scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, spread, size, count) {
    for (let i = 0; i < count; i++) { const k = this.k = (this.k + 1) % this.n, r = () => (Math.random() - .5) * spread; this.p.setXYZ(k, x + r() * .12, y + Math.random() * .08, z + r() * .12); this.v[k * 3] = vx + r(); this.v[k * 3 + 1] = vy + Math.random() * spread * .5; this.v[k * 3 + 2] = vz + r(); this.life[k] = 1; this.a.setXY(k, 1, size * (.5 + Math.random())); }
  }
  update(dt) {
    for (let k = 0; k < this.n; k++) if (this.life[k] > 0) {
      this.life[k] -= dt * 1.5; const l = Math.max(0, this.life[k]), i = k * 3, dr = Math.exp(-2.2 * dt);
      this.v[i] *= dr; this.v[i + 1] = this.v[i + 1] * dr - 4.2 * dt; this.v[i + 2] *= dr;
      this.p.setXYZ(k, this.p.getX(k) + this.v[i] * dt, this.p.getY(k) + this.v[i + 1] * dt, this.p.getZ(k) + this.v[i + 2] * dt); this.a.setXY(k, l * l, this.a.getY(k) + dt * .28);
    }
    this.p.needsUpdate = this.a.needsUpdate = true;
  }
}

/* Late dusk, sodium haze over the roofs, and the refinery that never sleeps. */
export function makeSky() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { uTime },
    vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec3 vP; uniform float uTime;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 d=normalize(vP); float y=max(d.y,-.12);
        vec3 c=mix(vec3(.052,.074,.135),vec3(.012,.022,.062),smoothstep(-.02,.55,y));
        c+=vec3(.15,.062,.03)*exp(-max(y+.03,0.)*8.)*(.65+.35*d.z*-1.);
        c+=vec3(.10,.035,.05)*exp(-abs(y-.12)*14.)*smoothstep(.1,-1.,d.z)*.7;
        vec2 q=d.xz/(abs(d.y)+.22); float cl=n(q*1.5+uTime*.008)*.6+n(q*4.+uTime*.012)*.3+n(q*9.)*.1; cl=smoothstep(.45,.85,cl);
        c=mix(c,c*1.5+vec3(.02,.013,.012),cl*.8);
        vec2 g=floor(vec2(atan(d.z,d.x)*160.,d.y*170.)); c+=step(.9975,h(g))*h(g+3.)*.5*smoothstep(.2,.5,d.y)*(1.-cl);
        gl_FragColor=vec4(c,1.); }`,
  })); dome.renderOrder = -10; g.add(dome);

  const far = new THREE.Group(); g.add(far); far.position.set(70, -38, -620); // the refinery on the horizon
  const dark = new THREE.MeshBasicMaterial({ color: 0x0c1120, fog: false, depthTest: false }), dots = [], cols = [], S = [];
  const put = (x, y, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dark); m.position.set(x, y + h / 2, 0); m.renderOrder = -8; far.add(m); };
  const dot = (x, y, c, s, b = 0) => { dots.push(x, y, 1); cols.push(...c); S.push(s, b); };
  let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 90; i++) { const x = -420 + i * 9.6, h = 38 + r() * 22; put(x, 0, 11, h); for (let k = 0; k < 5; k++) if (r() < .6) dot(x + r() * 9 - 4, 30 + r() * (h - 30), r() < .8 ? [1, .6, .25] : [.7, .9, 1], 6 + r() * 5); }
  const stack = (x, h, w) => { put(x, 0, w, h); for (let y = h; y > 60; y -= 34) dot(x, y, [1, .08, .03], 15, .35); };
  stack(-90, 178, 7); stack(-60, 150, 6); stack(48, 196, 8); stack(150, 132, 6); stack(0, 122, 3.2);
  for (const [x, h] of [[90, 92], [106, 104], [122, 86], [-130, 96], [-20, 84]]) { put(x, 0, 7, h); for (let y = 40; y < h; y += 9) dot(x + r() * 6 - 3, y, [1, .75, .42], 7); }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3)); dg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); dg.setAttribute('aS', new THREE.Float32BufferAttribute(S, 2));
  const dm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime, uScale: { value: 700 } },
    vertexShader: `attribute vec3 color; attribute vec2 aS; uniform float uTime,uScale; varying vec3 vC; void main(){ vC=color*(aS.y>0.?.35+.65*step(.4,fract(uTime*aS.y+position.x)):1.); vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=aS.x*uScale/-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*(pow(max(0.,1.-r),6.)*1.6),1.); }` });
  const dp = new THREE.Points(dg, dm); dp.renderOrder = -7; dp.frustumCulled = false; far.add(dp);
  const flame = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime },
    vertexShader: `varying vec2 v; void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 v; uniform float uTime; float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float t=uTime; vec2 p=v; p.x-=(n(vec2(p.y*6.-t*3.,t))-.5)*.2*max(0.,p.y+.05)*2.+max(0.,p.y)*.35; float y=p.y/.34; float w=.055*(1.-y)*(1.+y*2.2); float f=smoothstep(w,w*.2,abs(p.x))*step(0.,y)*step(y,1.)*(1.-y*.6);
        float g=exp(-length(v-vec2(.03,.1))*4.6)*(.72+.28*n(vec2(t*5.,1.))); g*=smoothstep(1.,.6,length(v)); gl_FragColor=vec4(vec3(2.6,1.15,.3)*f+vec3(1.,.36,.10)*g*.62,1.); }` }));
  flame.position.set(0, 122, 2); flame.renderOrder = -6; far.add(flame);
  g.userData = { far, dots: dm };
  return g;
}

export const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime, uCold: { value: 0 }, uSpeed: { value: 0 }, uAspect: { value: 1.7 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime,uCold,uSpeed,uAspect; varying vec2 vUv;
    float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
    float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    void main(){ vec2 c=vUv-.5; float r=dot(c,c); vec2 o=c*r*(.012+.02*uSpeed);
      vec3 k=vec3(texture2D(tDiffuse,vUv-o).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv+o).b);
      k*=1.-r*1.05;
      // Frost creeping in from the edges as warmth runs out
      vec2 q=vUv*vec2(uAspect,1.); float e=max(abs(c.x),abs(c.y))*2.; float cr=n(q*9.)*.5+n(q*23.)*.3+n(q*61.)*.2; float ridge=1.-abs(n(q*vec2(44.,31.)+n(q*19.)*2.2)*2.-1.);
      float fr=smoothstep(1.25-uCold*.75,1.5-uCold*.6,e+cr*.45); k=mix(k,vec3(.50,.62,.78)*(.35+.65*ridge*ridge+.2*cr),fr*.72*min(1.,uCold*1.6));
      k+=(fract(sin(dot(floor(gl_FragCoord.xy)+fract(uTime*.37)*vec2(311.,173.),vec2(12.9898,78.233)))*43758.5453)-.5)*.022; gl_FragColor=vec4(k,1.); }`,
};
