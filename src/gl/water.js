import { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector4 } from "three";

export const RIPPLES = 6;

/** Height of the water surface (0 bottom .. 1 top of screen) at horizontal position x. */
export const WATERLINE_GLSL = /* glsl */ `
uniform vec2 uRes;
uniform float uT, uLevel, uSwell;
float waterline(float x){
  float ax = x * uRes.x / uRes.y;
  return uLevel + uSwell * (
    sin(ax*1.9 + uT*.9) * .026 + sin(ax*4.3 - uT*1.35) * .011 + sin(ax*9.7 + uT*2.3) * .0035);
}`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uVid;
uniform float uVidAspect, uDepth, uAir;
uniform vec4 uRip[${RIPPLES}];
${WATERLINE_GLSL}

vec2 cover(vec2 uv){
  float a = uRes.x / uRes.y;
  vec2 s = a > uVidAspect ? vec2(1., uVidAspect / a) : vec2(a / uVidAspect, 1.);
  return (uv - .5) * s + .5;
}
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
float caustic(vec2 p){
  vec2 q = p; float c = 0.;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    q += vec2(sin(q.y*1.7 + uT*.6 + fi), cos(q.x*1.9 - uT*.5 + fi*1.7)) * .55;
    c += 1. / (1. + 22. * abs(sin(q.x + q.y*.6)));
  }
  return c / 3.;
}
float bubbles(vec2 p, float scale, float speed){
  p *= scale; p.y -= uT * speed;
  p.x += sin(p.y*1.4 + uT*.7) * .12;
  vec2 id = floor(p), f = fract(p) - .5;
  float h = hash(id);
  if (h < .8) return 0.;
  vec2 o = (vec2(hash(id+7.), hash(id+13.)) - .5) * .6;
  float r = .04 + .11 * hash(id+3.), d = length(f - o);
  return smoothstep(r, r*.8, d) * (.18 + .9 * smoothstep(r*.55, r, d));
}
void main(){
  vec2 uv = vUv; float asp = uRes.x / uRes.y;

  // rings spreading from the pointer
  vec2 push = vec2(0.);
  for (int i = 0; i < ${RIPPLES}; i++) {
    float age = uT - uRip[i].z; if (age < 0. || age > 2.2) continue;
    vec2 dv = (uv - uRip[i].xy) * vec2(asp, 1.); float dist = length(dv) + 1e-4;
    float w = (dist - age * .26) * 26.;
    push += dv / dist * sin(w) * exp(-w*w*.09) * (1. - age/2.2) * .011 * uRip[i].w;
  }

  float surf = waterline(uv.x);
  float d = surf - uv.y;

  float below = smoothstep(-.0015, .0015, d);
  vec3 air = vec3(0.), water = vec3(0.);

  // Each half is only worked out where it shows; this is what keeps small GPUs at 60fps.
  if (below < 1. && uAir > 0.) {
    // the footage, bent like a lens right at the surface
    float lens = exp(-max(-d, 0.) * 26.) * smoothstep(-.12, .05, uLevel);
    air = texture2D(uVid, cover(uv + push + vec2(0., lens * .05))).rgb;
    air *= mix(.42, 1., smoothstep(-.05, .62, uv.y)) * mix(1., .5, smoothstep(.74, 1., uv.y));
  }
  if (below > 0.) {
    float depth = clamp(d * .75 + uDepth * .55, 0., 1.);
    vec2 wob = vec2(noise(uv*5. + uT*.35), noise(uv*5. + 9. - uT*.3)) - .5;
    vec3 ghost = texture2D(uVid, cover(vec2(uv.x, 1. - uv.y*.6) + wob*.09 + push)).rgb;
    water = mix(vec3(.16,.60,.55), vec3(.035,.29,.31), smoothstep(0., .45, depth));
    water = mix(water, vec3(.012,.115,.15), smoothstep(.35, 1., depth));
    water += (ghost - .35) * .28 * (1. - depth);
    float ang = (uv.x - .62) / (1.75 - uv.y) + push.x*3.;
    float rays = noise(vec2(ang*13. + uT*.12, uT*.16)) * noise(vec2(ang*27. - uT*.09, 4. + uT*.1));
    water += vec3(.42,.72,.60) * smoothstep(.22,.85,rays) * (.18 + .82*smoothstep(-.1,1.,uv.y)) * .55;
    float glow = exp(-max(d,0.)*3.2);
    if (glow > .04) water += vec3(.45,.8,.68) * pow(caustic(uv*vec2(asp,1.6)*5. + push*20.), 2.2) * glow * .55;
    vec2 bp = uv * vec2(asp, 1.);
    water += vec3(.7,.95,.88) * (bubbles(bp, 9., .9) + .7*bubbles(bp + 3.7, 16., 1.5) + .4*bubbles(bp + 8.1, 27., 1.9)) * .3;
  }
  vec3 col = mix(air * uAir, water, below);
  float a = mix(uAir, 1., below);

  // meniscus: bright lip on top, dark line just beneath
  float lip = smoothstep(.0085, 0., abs(d - .002)) * smoothstep(-.08, 0., uLevel);
  float under = smoothstep(.03, 0., abs(d - .022));
  col = mix(col, col * .62, under * below);
  col = mix(col, vec3(.90,.99,.95), lip * .8); a = max(a, lip * .8);
  col += (hash(uv*uRes + uT) - .5) / 255. * 1.5;
  gl_FragColor = vec4(col, a);
}`;

/** Full-screen pass: footage above the waterline, sea below it. */
export function createWater(texture) {
  const uniforms = {
    uRes: { value: { x: 1, y: 1 } },
    uT: { value: 0 },
    uLevel: { value: -0.3 },
    uSwell: { value: 1 },
    uVid: { value: texture },
    uVidAspect: { value: 16 / 9 },
    uDepth: { value: 0 },
    uAir: { value: 1 },
    uRip: { value: Array.from({ length: RIPPLES }, () => new Vector4(0, 0, -10, 0)) },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: FRAG,
    transparent: true, premultipliedAlpha: true, depthTest: false, depthWrite: false,
  });
  const geometry = new PlaneGeometry(2, 2);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new Scene();
  scene.add(mesh);
  let next = 0;
  return {
    scene,
    camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1),
    uniforms,
    ripple(x, y, strength) {
      uniforms.uRip.value[next].set(x, y, uniforms.uT.value, strength);
      next = (next + 1) % RIPPLES;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
