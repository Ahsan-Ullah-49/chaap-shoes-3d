import * as THREE from 'three'

// One plane carries every ground. Height comes from three places: the ground photo's own relief,
// the letters pressed into the sand, and the real sole of each shoe. Light does the rest.
const vert = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vW;
void main(){
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vW = (modelMatrix * vec4(position, 1.)).xyz;
}`

const frag = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uAlb;
uniform sampler2D uHgt, uSole, uRim, uWord;
uniform vec3 uEdge; uniform vec4 uOrg;
uniform float uPress[20];
uniform vec4 uFeet[8];
uniform vec4 uTrail;            // origin z, sole index, first slot, last slot
uniform vec4 uWordBox;          // centre x, centre z, width, depth
uniform float uWordOn, uTime, uWind;
uniform vec4 uNew;              // a new ground spreading from a landing: centre x, centre z, radius, which
uniform vec3 uSun, uSunCol, uAmb, uFog; uniform vec2 uFogR;
varying vec3 vW;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>

const vec4 AMP = vec4(.05, .035, .085, .012);
const vec4 SINK = vec4(.17, .13, .20, .12);
int gK; vec4 gM; float gLod;

vec4 pick(int k){ return vec4(k==0, k==1, k==2, k==3); }

// q: x across, y along. Returns depth below ground, and pressed amount.
vec2 stamp(vec2 q, float side, vec4 m, float press, float sink){
  if (press <= .001 || abs(q.x) > .74 || abs(q.y) > 1.64) return vec2(0.);
  vec2 uv = vec2(q.x * side / 1.5 + .5, q.y / 3.3 + .5);
  float s = dot(textureLod(uSole, uv, gLod), m), d = press * sink;
  float r = dot(textureLod(uRim, uv, 0.), m), inside = smoothstep(.4, .62, r);
  float h = -max(0., d - s * .3) * inside + (1. - inside) * r * d * .55;
  return vec2(h, inside * press);
}

float gPressed;
// Found once per pixel, then reused by every height lookup around it: which print is near,
// whether the letters are near, and how the wind bends here.
vec4 gAt, gSm; vec2 gCS; float gSide, gSink, gBend, gFar; bool gWord;
void take(vec2 p, vec2 c, float rot, float side, float press, vec4 m, float sink){
  if (press <= .001) return;
  vec2 cs = vec2(cos(rot), sin(rot)), q = p - c;
  q = vec2(cs.x * q.x - cs.y * q.y, cs.y * q.x + cs.x * q.y);
  if (abs(q.x) < 1.1 && abs(q.y) < 2.) { gAt = vec4(c, press, 1.); gCS = cs; gSide = side; gSm = m; gSink = sink; }
}
void survey(vec2 p, float dist){
  gAt = vec4(0.); gSm = gM; gCS = vec2(1., 0.); gSide = 1.; gSink = 0.;
  float sink = dot(SINK, gM);
  if (dist < 70.) {
    float u = uOrg[gK] - p.y - 2.6, slot = floor(u / 5.2 + .5);
    if (slot > -.5 && slot < 4.5) { float sd = mod(slot, 2.) < .5 ? 1. : -1.; take(p, vec2(sd * .85, uOrg[gK] - 2.6 - slot * 5.2), 0., sd, uPress[gK * 5 + int(slot)], gM, sink); }
    if (uTrail.w >= 0.) {
      float n = floor((uTrail.x - p.y) / 5.2 + .5);
      if (n >= uTrail.z && n <= uTrail.w) { float sd = mod(n, 2.) < .5 ? 1. : -1.; take(p, vec2(sd * .85, uTrail.x - n * 5.2), 0., sd, clamp(uTrail.w - n, 0., 1.), pick(int(uTrail.y)), sink); }
    }
    vec4 f = uFeet[gK * 2], g = uFeet[gK * 2 + 1];
    vec2 df = p - f.xy, dg = p - g.xy;
    if (f.w > .001 && (g.w <= .001 || dot(df, df) < dot(dg, dg))) take(p, f.xy, f.z, 1., f.w, gM, sink); else take(p, g.xy, g.z, -1., g.w, gM, sink);
  }
  vec2 w = abs(p - uWordBox.xy) / uWordBox.zw; gWord = gK == 0 && uWordOn > 0. && max(w.x, w.y) < .56;
  gFar = 1. - smoothstep(14., 46., dist);
  gBend = gK == 0 || gK == 2 ? dot(texture(uHgt, p * .011), gM) : 0.;
}
float H(vec2 p){
  float base = dot(texture(uHgt, p * .1, .8), gM) - .5, word = 0., rip = 0.;
  vec2 st = vec2(0.);
  if (gAt.w > 0.) { vec2 q = p - gAt.xy; st = stamp(vec2(gCS.x * q.x - gCS.y * q.y, gCS.y * q.x + gCS.x * q.y), gSide, gSm, gAt.z, gSink); }
  if (gWord) { vec2 w = (p - uWordBox.xy) / uWordBox.zw + .5; if (w.x > 0. && w.x < 1. && w.y > 0. && w.y < 1.) word = textureLod(uWord, w, 0.).r * uWordOn; }
  // Wind ripples on sand, long soft drifts on snow.
  if (gK == 0) { float a = p.x * .35 - p.y * 2.3 + gBend * 16.; rip = (sin(a) + .35 * sin(a * 2. + 1.)) * .062 * gFar; }
  else if (gK == 2) rip = sin(p.x * .5 + p.y * .28 + gBend * 9.) * .1;
  float calm = 1. - .8 * max(st.y, smoothstep(.1, .8, word));
  gPressed = max(st.y, word * .8);
  return (base * dot(AMP, gM) + rip) * calm + st.x - word * .3;
}

float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }

void main(){
  vec2 p = vW.xz;
  gK = p.y > uEdge.x ? 0 : p.y > uEdge.y ? 1 : p.y > uEdge.z ? 2 : 3;
  float ring = 9.;
  if (uNew.z > 0.) { ring = length(p - uNew.xy) - uNew.z + (texture(uHgt, p * .05).r - .5) * min(6., uNew.z * .5); if (ring < 0.) gK = int(uNew.w); }
  gM = pick(gK);
  vec3 toCam = cameraPosition - vW; float dist = length(toCam); vec3 V = toCam / dist;
  float px = length(fwidth(p)) * .7;
  gLod = max(0., log2(px * 310.));
  survey(p, dist);
  // One parallax step so the prints read as holes, not pictures of holes.
  float h0 = H(p);
  p += clamp(V.xz / max(V.y, .3), -2., 2.) * h0 * .9 * step(dist, 40.);
  float e = max(.012, px * .9);
  float h = H(p), pressed = gPressed;
  float hx = H(p + vec2(e, 0.)), hz = H(p + vec2(0., e));
  vec3 N = normalize(vec3(h - hx, e, h - hz));
  // Relief shadows: walk a short way towards the sun and see if the ground is in the way.
  float sh = 1., tanE = uSun.y / length(uSun.xz); vec2 sd = normalize(uSun.xz);
  float ndl = max(dot(N, uSun), 0.), shade = getShadowMask();
  if (dist < 24. && ndl * shade > .01 && (gAt.w > 0. || gWord || gK == 0)) for (int i = 1; i <= 4; i++) {
    float t = float(i) * float(i) * .042;
    sh = min(sh, 1. - smoothstep(0., .035, H(p + sd * t) - h - t * tanE - .004));
  }
  vec3 alb = texture(uAlb, vec3(p * .1, float(gK))).rgb;
  float macro = dot(texture(uHgt, p * .017), vec4(.25));
  alb *= .8 + macro * .42;
  vec3 tint = gK == 0 ? vec3(1.62, 1.5, 1.3) : gK == 1 ? vec3(1.12, .74, .66) : gK == 2 ? vec3(1.02, 1.05, 1.1) : vec3(4.3, 4.15, 3.85);
  alb = min(alb * tint, vec3(.93));
  if (gK == 2) alb = mix(alb, vec3(.60, .65, .73), .75);
  if (gK == 0) alb = mix(alb, vec3(.62, .45, .27), .35);
  alb *= 1. - pressed * (gK == 2 ? .06 : gK == 3 ? .16 : gK == 1 ? .38 : .34);
  float lit = ndl * sh * shade;
  vec3 col = alb * (uSunCol * lit + uAmb * (.62 + .38 * N.y) * (1. - pressed * .15));
  // Wet clay and wet cement hold a highlight. Snow and sand glint grain by grain.
  vec3 Hv = normalize(uSun + V); float nh = max(dot(N, Hv), 0.);
  if (gK == 1 || gK == 3) {
    float wet = gK == 1 ? smoothstep(.45, .7, macro + pressed * .3) * .4 + .08 : .13;
    float fr = pow(1. - max(dot(N, V), 0.), 4.);
    col += wet * (uSunCol * pow(nh, 70.) * lit * 1.5 + uFog * fr * .5);
  } else {
    vec2 g = floor(p * 46.); float s = hash(g);
    float tw = smoothstep(.985, 1., fract(s * 7. + dot(V.xz, vec2(3.1, 5.3)) + uTime * .02));
    col += step(.965, s) * tw * lit * uSunCol * (gK == 2 ? .7 : .28) * smoothstep(24., 6., dist);
  }
  // Loose grain moving over the surface.
  if (gK == 0 || gK == 2) {
    vec2 w = vec2(p.x * .16 + uTime * .32, p.y * .7 + sin(p.x * .4) * .3);
    float a = texture(uHgt, w * .22).r * texture(uHgt, w * .13 + vec2(uTime * .02, .4)).b;
    float d = smoothstep(.34, .62, a) * uWind * (1. - pressed * .7);
    col = mix(col, (uSunCol * .32 + uAmb * .5) * (gK == 0 ? vec3(.98, .8, .58) : vec3(.95)), d * .3);
  }
  // A thin cut between grounds, like two samples laid side by side.
  vec3 ed = abs(vec3(p.y) - uEdge); float cut = min(ed.x, min(ed.y, ed.z));
  col *= mix(.45, 1., smoothstep(.0, .05 + px, cut));
  col *= mix(.55, 1., smoothstep(.0, .12 + px, abs(ring)));
  col = mix(col, uFog, smoothstep(uFogR.x, uFogR.y, dist));
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

export function makeGround(tex: {
  alb: THREE.Texture
  hgt: THREE.Texture
  sole: THREE.Texture
  rim: THREE.Texture
  word: THREE.Texture
}) {
  const u = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    uAlb: { value: tex.alb },
    uHgt: { value: tex.hgt },
    uSole: { value: tex.sole },
    uRim: { value: tex.rim },
    uWord: { value: tex.word },
    uEdge: { value: new THREE.Vector3() },
    uOrg: { value: new THREE.Vector4() },
    uPress: { value: new Array(20).fill(0) as number[] },
    uFeet: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
    uTrail: { value: new THREE.Vector4(0, 0, 0, -1) },
    uNew: { value: new THREE.Vector4() },
    uWordBox: { value: new THREE.Vector4(0, -12, 18, 7) },
    uWordOn: { value: 0 },
    uTime: { value: 0 },
    uWind: { value: 1 },
    uSun: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color() },
    uAmb: { value: new THREE.Color() },
    uFog: { value: new THREE.Color() },
    uFogR: { value: new THREE.Vector2(26, 90) },
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: vert,
    fragmentShader: frag,
    lights: true,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), mat)
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.renderOrder = 1 // after the shoes, so hidden ground is never shaded
  return { mesh, u }
}
