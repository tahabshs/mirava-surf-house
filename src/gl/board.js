import {
  BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, ExtrudeGeometry,
  Group, Matrix4, Mesh, MeshPhysicalMaterial, Shape, SRGBColorSpace, Vector3,
} from "three";
import { halfWidth, rocker, shapeAt, thickness } from "./boardShape.js";
import { WATERLINE_GLSL } from "./water.js";

const ROWS = 110;
const COLS = 56; // vertices around the cross-section; first half deck, second half bottom
const UV_HALF = 0.14; // half-width that maps to the texture edge

const INK = "#04222b";
const DECKS = [
  { base: "#f3efe2", band: INK, line: "#f2703d", bottom: "#ffb071" },
  { base: "#ffb071", band: INK, line: "#f3efe2", bottom: "#f3efe2" },
  { base: "#eaf3ee", band: "#1c7f72", line: INK, bottom: "#1c7f72" },
];

function drawDeck(index, mark) {
  const d = DECKS[index];
  const c = document.createElement("canvas");
  const [W, H] = [c.width, c.height] = [512, 2048];
  const g = c.getContext("2d");
  const y = (t) => H * (1 - t); // t: 0 tail .. 1 nose
  const band = (a, b, color) => { g.fillStyle = color; g.fillRect(0, y(b), W, H * (b - a)); };
  band(0, 1, d.base);
  if (index === 0) {
    band(0.8, 1, d.band);
    band(0.775, 0.788, d.line);
    band(0.752, 0.758, d.line);
    band(0, 0.1, d.band);
    band(0.115, 0.122, d.line);
  } else if (index === 1) {
    band(0.42, 0.7, d.band);
    band(0.395, 0.408, d.line);
    band(0.712, 0.725, d.line);
  } else {
    g.fillStyle = d.band;
    g.beginPath();
    g.moveTo(0, y(0.62)); g.lineTo(W / 2, y(0.84)); g.lineTo(W, y(0.62));
    g.lineTo(W, y(0.4)); g.lineTo(W / 2, y(0.62)); g.lineTo(0, y(0.4));
    g.fill();
    // traction pad
    g.fillStyle = d.line;
    g.fillRect(W * 0.22, y(0.2), W * 0.56, H * 0.15);
    g.fillStyle = "rgba(255,255,255,.09)";
    for (let i = 0; i < 16; i++) g.fillRect(W * 0.22, y(0.195 - i * 0.009), W * 0.56, 4);
  }
  // wooden stringer
  g.fillStyle = "rgba(96,58,30,.55)";
  g.fillRect(W / 2 - 1.5, 0, 3, H);
  // the logo keeps its own colours, so it always sits on a dark band
  const at = [0.878, 0.56, 0.56][index];
  const w = [205, 250, 0][index];
  if (mark && w) g.drawImage(mark, W / 2 - w / 2, y(at) - (w * mark.height) / mark.width / 2, w, (w * mark.height) / mark.width);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function finGeometry() {
  const s = new Shape();
  s.moveTo(0, 0);
  s.bezierCurveTo(0.002, 0.03, -0.018, 0.062, -0.045, 0.078);
  s.bezierCurveTo(-0.038, 0.05, -0.046, 0.02, -0.052, 0);
  s.lineTo(0, 0);
  const g = new ExtrudeGeometry(s, { depth: 0.0016, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: 14 });
  g.translate(0.026, 0, -0.0008);
  // chord runs nose to tail, height points away from the deck
  g.applyMatrix4(new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(-1, 0, 0)));
  return g;
}

/** One continuous board whose outline can morph between SHAPES. */
export function createBoard(mark, waterUniforms) {
  const group = new Group();
  const geo = new BufferGeometry();
  const pos = new Float32Array((ROWS + 1) * COLS * 3);
  const uv = new Float32Array((ROWS + 1) * COLS * 2);
  geo.setAttribute("position", new BufferAttribute(pos, 3));
  geo.setAttribute("uv", new BufferAttribute(uv, 2));

  const deckIdx = [];
  const bottomIdx = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const n = (c + 1) % COLS;
      const [a, b, d, e] = [r * COLS + c, r * COLS + n, (r + 1) * COLS + c, (r + 1) * COLS + n];
      (c < COLS / 2 ? deckIdx : bottomIdx).push(a, d, b, b, d, e);
    }
  geo.setIndex([...deckIdx, ...bottomIdx]);
  geo.addGroup(0, deckIdx.length, 0);
  geo.addGroup(deckIdx.length, bottomIdx.length, 1);

  // Whatever part of the board is under the waterline takes on the colour of the water.
  const submerge = (material) => {
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, waterUniforms);
      sh.fragmentShader = sh.fragmentShader
        .replace("void main() {", `${WATERLINE_GLSL}\nvoid main() {`)
        .replace(
          "#include <dithering_fragment>",
          `#include <dithering_fragment>
          vec2 suv = gl_FragCoord.xy / uRes;
          float below = smoothstep(-.004, .004, waterline(suv.x) - suv.y);
          vec3 wet = gl_FragColor.rgb * vec3(.34,.70,.68) + vec3(.0,.05,.06);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, wet, below * .9);`,
        );
    };
    return material;
  };

  const gloss = { roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07, envMapIntensity: 0.8 };
  const decks = DECKS.map((_, i) => drawDeck(i, mark));
  const deckMat = submerge(new MeshPhysicalMaterial({ ...gloss, map: decks[0] }));
  const bottomMat = submerge(new MeshPhysicalMaterial({ ...gloss, color: DECKS[0].bottom }));
  const finMat = submerge(new MeshPhysicalMaterial({ ...gloss, color: INK, side: DoubleSide }));
  const body = new Mesh(geo, [deckMat, bottomMat]);
  body.frustumCulled = false;
  group.add(body);

  const finGeo = finGeometry();
  const fins = [0, 1, 2].map(() => {
    const pivot = new Group();
    pivot.add(new Mesh(finGeo, finMat));
    group.add(pivot);
    return pivot;
  });

  const bottomColors = DECKS.map((d) => new Color(d.bottom));
  let built = -1;

  function setShape(index) {
    const near = Math.round(index);
    if (deckMat.map !== decks[near]) {
      deckMat.map = decks[near];
      bottomMat.color.copy(bottomColors[near]);
    }
    if (Math.abs(index - built) < 0.0005) return;
    built = index;
    const s = shapeAt(index);
    let p = 0;
    let q = 0;
    for (let r = 0; r <= ROWS; r++) {
      const t = 0.5 - 0.5 * Math.cos((Math.PI * r) / ROWS);
      const w = halfWidth(s, t);
      const h = Math.min(thickness(s, t), w * 0.6);
      const z = rocker(s, t);
      for (let c = 0; c < COLS; c++) {
        const a = (c / COLS) * Math.PI * 2;
        const x = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.8) * w;
        const lift = Math.sin(a);
        pos[p++] = x;
        pos[p++] = t - 0.5;
        pos[p++] = z + Math.sign(lift) * Math.pow(Math.abs(lift), lift > 0 ? 0.85 : 0.6) * h;
        uv[q++] = 0.5 + x / (2 * UV_HALF);
        uv[q++] = t;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.uv.needsUpdate = true;
    geo.computeVertexNormals();

    // longboard: one big centre fin. shortboard: three small ones.
    const thruster = Math.min(1, Math.max(0, index - 0.4) / 0.9);
    fins.forEach((f, i) => {
      const side = i - 1;
      const t = side ? 0.16 : 0.085;
      const x = side * halfWidth(s, t) * 0.66;
      f.position.set(x, t - 0.5, rocker(s, t) - thickness(s, t) * 0.8);
      const k = side ? thruster : 1.25 - thruster * 0.4;
      f.scale.setScalar(Math.max(0.0001, k));
      f.visible = k > 0.01;
      f.rotation.set(0, side * 0.14, side * 0.05);
    });
  }
  setShape(0);

  return {
    group,
    textures: decks,
    setShape,
    scaleAt: (i) => shapeAt(i).scale,
    dispose() {
      geo.dispose(); finGeo.dispose();
      [deckMat, bottomMat, finMat, ...decks].forEach((x) => x.dispose());
    },
  };
}
