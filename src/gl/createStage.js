import {
  AmbientLight, BackSide, DirectionalLight, LinearFilter, Mesh, NeutralToneMapping, NoColorSpace, PerspectiveCamera,
  PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, VideoTexture, WebGLRenderer,
} from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { stage } from "../lib/stage.js";
import { clamp, lerp, smooth, span } from "../lib/math.js";
import { createBoard } from "./board.js";
import { createWater } from "./water.js";
import { poseAt, resolveJourney } from "./journey.js";
import { site } from "../lib/site.js";

const FOV = 26;
const CAM_Z = 10;

/** Small studio sky, baked once, that gives the resin something to reflect. */
function bakeSky(renderer) {
  const scene = new Scene();
  const mat = new ShaderMaterial({
    side: BackSide,
    vertexShader: "varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: `varying vec3 d; void main(){
      vec3 c = mix(vec3(.95,.62,.38), vec3(.62,.82,.86), smoothstep(-.05,.55,d.y));
      c = mix(vec3(.05,.17,.19), c, smoothstep(-.25,.05,d.y));
      c *= mix(1., .22, smoothstep(.1, .95, d.z)); // dark in front, bright at the rims
      c += vec3(5.) * smoothstep(.09,.03,abs(d.x-.55)) * smoothstep(.0,.4,d.z) * smoothstep(-.6,.2,d.y);
      c += vec3(2.2,2.,1.7) * smoothstep(.16,.05,abs(d.x+.7)) * smoothstep(-.4,.4,d.z);
      gl_FragColor = vec4(c,1.); }`,
  });
  const geo = new SphereGeometry(5, 48, 24);
  scene.add(new Mesh(geo, mat));
  const pmrem = new PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.02);
  pmrem.dispose(); mat.dispose(); geo.dispose();
  return target;
}

const loadImage = (src) =>
  new Promise((ok) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => ok(null); // a board without its logo is still a board
    i.src = src;
  });

export async function createStage({ canvas, video, onReady, onLost, onWarm }) {
  const mark = site.property.logoMark ? await loadImage(site.property.logoMark) : null;
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;

  const texture = new VideoTexture(video);
  texture.colorSpace = NoColorSpace; // the shader works directly in display colour
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  const water = createWater(texture);
  const u = water.uniforms;

  const scene = new Scene();
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40);
  camera.position.z = CAM_Z;
  const sky = bakeSky(renderer);
  scene.environment = sky.texture;
  const sun = new DirectionalLight("#fff0de", 2.3);
  sun.position.set(3, 4, 6);
  scene.add(sun, new AmbientLight("#cfe8e6", 0.25));
  const board = createBoard(mark, { uRes: u.uRes, uT: u.uT, uLevel: u.uLevel, uSwell: u.uSwell });
  board.group.rotation.order = "ZXY"; // spin about the board's own axis first, then lean
  scene.add(board.group);

  const viewH = 2 * CAM_Z * Math.tan((FOV * Math.PI) / 360);
  let [w, h, dpr] = [0, 0, Math.min(window.devicePixelRatio || 1, window.innerWidth < 768 ? 1.5 : 1.75)];
  let stops = [];
  let dive = { top: 0, len: 1 };

  function resize(force) {
    const [nw, nh] = [canvas.clientWidth, canvas.clientHeight];
    if (!force && nw === w && nh === h) return;
    [w, h] = [nw, nh];
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    u.uRes.value.x = canvas.width;
    u.uRes.value.y = canvas.height;
  }
  function measure() {
    resize();
    stops = resolveJourney({ w, h });
    const el = document.getElementById("home");
    if (el) {
      const r = el.getBoundingClientRect();
      dive = { top: r.top + window.scrollY, len: Math.max(1, r.height - window.innerHeight) };
    }
  }

  let last = { x: 0, y: 0 };
  const onPointer = (e) => {
    if (window.scrollY > dive.top + dive.len) return;
    const [x, y] = [e.clientX / window.innerWidth, 1 - e.clientY / window.innerHeight];
    const moved = Math.hypot(x - last.x, y - last.y);
    if (moved < 0.05) return;
    last = { x, y };
    water.ripple(x, y, clamp(moved * 9, 0.4, 1.4));
  };
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("resize", measure);
  ScrollTrigger.addEventListener("refresh", measure);
  const lost = (e) => { e.preventDefault(); onLost?.(); };
  canvas.addEventListener("webglcontextlost", lost);
  measure();

  // Compile the board while the visitor is still reading the hero, so it never stutters in.
  let warm = false;
  let blank = false;
  board.textures.forEach((t) => renderer.initTexture(t));
  renderer.compileAsync(scene, camera).then(() => {
    // Drivers finish compiling on the first real draw, so do one now and wipe it before it is shown.
    board.group.scale.setScalar(0.4);
    renderer.render(scene, camera);
    renderer.clear();
    blank = false;
    warm = true;
  }).catch(() => { warm = true; }).then(onWarm);

  const pose = {};
  let announced = false;
  let pictured = false; // the video has given its first picture: before that, the water would be black
  let slow = 0;

  /** If the device can't keep up, trade resolution for smoothness. */
  function adapt(dt) {
    slow = clamp(slow + (dt > 24 ? 1 : -0.5), 0, 60);
    if (slow >= 14 && dpr > 0.8) {
      dpr = Math.max(0.75, dpr * 0.75);
      slow = 0;
      resize(true);
    }
  }

  function frame(time, dt) {
    if (document.hidden) return;
    const y = window.scrollY;
    const p = (y - dive.top) / dive.len;
    u.uT.value = time;

    pictured ||= texture.version > 0 || (!("requestVideoFrameCallback" in video) && video.readyState >= 2);
    const showWater = p < 0.985 && (pictured || p > 0.6);
    if (showWater) {
      const drain = smooth(span(p, 0.74, 0.96));
      u.uLevel.value = p < 0.6 ? lerp(-0.2, 1.25, smooth(span(p, 0.05, 0.42))) : lerp(1.25, -0.2, drain);
      u.uAir.value = p < 0.55 ? 1 : 0; // once submerged, "above" becomes daylight on the page
      u.uDepth.value = smooth(span(p, 0.2, 0.55)) * (1 - 0.8 * drain);
      if (video.videoWidth) u.uVidAspect.value = video.videoWidth / video.videoHeight;
    } else u.uLevel.value = -1;
    u.uSwell.value += (clamp(0.55 + stage.swell * 0.4, 0.6, 2) - u.uSwell.value) * 0.03;

    stage.spin += stage.spinVelocity;
    stage.spinVelocity *= 0.95;
    const inPicker = !stage.dragging;
    if (inPicker && Math.abs(stage.spinVelocity) < 0.002) stage.spin *= 0.97;

    poseAt(stops, y, pose);
    const size = pose.len * board.scaleAt(stage.shape);
    const showBoard = warm && stops.length > 0 && Math.abs(pose.y) < 0.5 + size * 0.62 && Math.abs(pose.x) * w < w * 0.5 + size * h * 0.55;

    if (!showWater && !showBoard) {
      if (!blank) renderer.clear();
      blank = true;
      return;
    }
    blank = false;
    renderer.clear();
    if (showWater) renderer.render(water.scene, water.camera);
    if (showBoard) {
      board.setShape(stage.shape);
      const g = board.group;
      g.scale.setScalar(size * viewH);
      g.position.set(pose.x * viewH * camera.aspect, (pose.y + Math.sin(time * 0.8) * 0.006) * viewH, 0);
      g.rotation.set(
        pose.rx + Math.sin(time * 0.6) * 0.03,
        pose.ry + stage.shape * Math.PI * 2 + stage.spin + Math.sin(time * 0.5) * 0.1,
        pose.rz + Math.sin(time * 0.7) * 0.012,
      );
      sun.color.setHSL(lerp(0.09, 0.45, u.uDepth.value * (showWater ? 1 : 0)), 0.7, 0.86);
      renderer.clearDepth();
      renderer.render(scene, camera);
    }
    adapt(dt);
    if (!announced && warm && showWater) {
      announced = true;
      onReady?.();
    }
  }
  gsap.ticker.add(frame);

  return () => {
    gsap.ticker.remove(frame);
    window.removeEventListener("pointermove", onPointer);
    window.removeEventListener("resize", measure);
    ScrollTrigger.removeEventListener("refresh", measure);
    canvas.removeEventListener("webglcontextlost", lost);
    board.dispose(); water.dispose(); texture.dispose(); sky.dispose();
    renderer.dispose();
  };
}
