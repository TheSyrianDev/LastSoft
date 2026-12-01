// The Last AI mark, live: the same rounded ball and painted eyes as the Blender
// render (LastAI/brand/3d/mark.py), built in three.js so the head turns and the
// eyes slide toward the pointer. The <img> inside [data-mark] stays as the
// fallback: without WebGL, or with reduced motion, nothing here runs.
import * as THREE from "./vendor/three.module.min.js";

const host = document.querySelector("[data-mark]");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Brand geometry, in mark.py's units (1 = 10 logo grid units).
const HALF = 1.9;                 // face is 38 units wide
const N = 2.4;                    // superellipsoid exponent: rounded square
const HEAD = [-0.5, -0.5];        // face centre on the 64 grid
const SLOT = [1.7, 1.7, 0.6];     // kumquat dot: x, y, radius
const EYES = [[-0.54, 0.09], [0.44, 0.09]];   // pill centres, relative to the face
const EYE = [0.3, 0.55, 0.2997];              // half width, half height, corner radius
const YAW = 28, PITCH = 18;       // degrees at the edge of the screen
const SLIDE = [0.28, 0.2];        // how far the eyes move inside the face

const PALETTE = {
  dark: { face: "#b2c27c", eye: "#15251c" },
  light: { face: "#15251c", eye: "#f2ead6" },
};
const KUMQUAT = "#ff6a10";

function ballGeometry() {
  const g = new THREE.SphereGeometry(1, 160, 96);
  const p = g.attributes.position, n = g.attributes.normal;
  const v = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = Math.pow(Math.abs(v.x) ** N + Math.abs(v.y) ** N + Math.abs(v.z) ** N, 1 / N);
    v.divideScalar(k).multiplyScalar(HALF);
    p.setXYZ(i, v.x, v.y, v.z);
    // the surface's own normal: the gradient of |x|^n + |y|^n + |z|^n
    m.set(Math.sign(v.x) * Math.abs(v.x) ** (N - 1), Math.sign(v.y) * Math.abs(v.y) ** (N - 1), Math.sign(v.z) * Math.abs(v.z) ** (N - 1)).normalize();
    n.setXYZ(i, m.x, m.y, m.z);
  }
  return g;
}

function headMaterial(u) {
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.55, clearcoat: 0.1, clearcoatRoughness: 0.4, specularIntensity: 0.5 });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLocal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvLocal = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vLocal;
uniform vec3 uEye; uniform vec2 uShift; uniform float uBlink;
float pill(vec2 p, vec2 c, vec2 h, float r) {
  vec2 q = abs(p - c) - (h - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
vec2 eh = vec2(${EYE[0]}, ${EYE[1]} * uBlink);
float er = min(${EYE[2]}, eh.y);
vec2 sp = vLocal.xy - uShift;
float d = min(pill(sp, vec2(${EYES[0][0]}, ${EYES[0][1]}), eh, er), pill(sp, vec2(${EYES[1][0]}, ${EYES[1][1]}), eh, er));
float w = fwidth(d) * 0.8 + 0.002;
float eyeMask = (1.0 - smoothstep(-w, w, d)) * step(0.0, vLocal.z);
diffuseColor.rgb = mix(diffuseColor.rgb, uEye, eyeMask);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.75, eyeMask);");
  };
  return mat;
}

function start() {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  } catch {
    return;   // no WebGL: the still render stays
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NoToneMapping;          // brand colours as specified

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-3.2, 3.2, 3.2, -3.2, 0.1, 100);   // the 64 grid, like the render
  cam.position.set(0, 0, 30);

  // soft warm studio light, after mark.py's key, fill and rim
  scene.add(new THREE.HemisphereLight(0xfff6ea, 0x8a8478, 1.15));
  const key = new THREE.DirectionalLight(0xfff7eb, 1.9); key.position.set(-4, 6, 9);
  const fill = new THREE.DirectionalLight(0xf2f7ff, 0.75); fill.position.set(7, 0, 8);
  const rim = new THREE.DirectionalLight(0xffffff, 1.1); rim.position.set(3, 5, -6);
  scene.add(key, fill, rim);

  const uniforms = {
    uEye: { value: new THREE.Color() },
    uShift: { value: new THREE.Vector2() },
    uBlink: { value: 1 },
  };
  const head = new THREE.Mesh(ballGeometry(), headMaterial(uniforms));
  head.position.set(HEAD[0], HEAD[1], 0);
  scene.add(head);

  const slotMat = new THREE.MeshPhysicalMaterial({ color: KUMQUAT, roughness: 0.45, clearcoat: 0.15, emissive: KUMQUAT, emissiveIntensity: 0.35 });
  const slot = new THREE.Mesh(new THREE.SphereGeometry(SLOT[2], 64, 32), slotMat);
  slot.position.set(SLOT[0], SLOT[1], 2.2);
  scene.add(slot);

  const paint = () => {
    const dark = document.documentElement.dataset.theme
      ? document.documentElement.dataset.theme === "dark"
      : host.dataset.scheme !== "theme" || matchMedia("(prefers-color-scheme: dark)").matches;
    const pal = PALETTE[host.dataset.scheme === "theme" && !dark ? "light" : "dark"];
    head.material.color.set(pal.face);
    uniforms.uEye.value.set(pal.eye);
    wake();
  };

  // where it wants to look (-1..1, right and down) and where it is looking now
  const want = { x: 0.35, y: -0.25 }, now = { x: 0.35, y: -0.25 };
  let lastMove = 0, blinkAt = performance.now() + 2500, raf = 0, prev = 0, visible = true;

  const aim = (cx, cy) => {
    const r = host.getBoundingClientRect();
    const mx = r.left + r.width * 0.42, my = r.top + r.height * 0.55;   // the face, not the dot
    want.x = Math.max(-1, Math.min(1, (cx - mx) / (innerWidth * 0.45)));
    want.y = Math.max(-1, Math.min(1, (cy - my) / (innerHeight * 0.55)));
    lastMove = performance.now();
    wake();
  };
  addEventListener("pointermove", (e) => aim(e.clientX, e.clientY), { passive: true });
  addEventListener("pointerdown", (e) => aim(e.clientX, e.clientY), { passive: true });

  const size = () => {
    const w = host.clientWidth;
    renderer.setSize(w, w, false);
    wake();
  };

  function tick(t) {
    raf = 0;
    const dt = Math.min(0.05, (t - (prev || t)) / 1000); prev = t;
    // no pointer for a while: let it look around on its own
    if (t - lastMove > 4000) {
      const s = t / 1000;
      want.x = 0.55 * Math.sin(s * 0.45) + 0.15 * Math.sin(s * 1.3);
      want.y = 0.35 * Math.sin(s * 0.7 + 1) - 0.1;
    }
    const k = 1 - Math.exp(-dt * 7);
    now.x += (want.x - now.x) * k;
    now.y += (want.y - now.y) * k;

    head.rotation.set(THREE.MathUtils.degToRad(PITCH * now.y), THREE.MathUtils.degToRad(YAW * now.x), THREE.MathUtils.degToRad(-3 * now.x));
    uniforms.uShift.value.set(SLIDE[0] * now.x, -SLIDE[1] * now.y);
    slot.position.y = SLOT[1] + Math.sin(t / 900) * 0.05;

    // blink every few seconds: 140 ms closed-open
    const b = t - blinkAt;
    if (b > 0) {
      uniforms.uBlink.value = b < 140 ? Math.max(0.08, Math.abs(1 - b / 70)) : 1;
      if (b >= 140) blinkAt = t + 2500 + Math.random() * 3500;
    }

    renderer.render(scene, cam);
    if (!host.dataset.live) { host.dataset.live = "1"; }
    if (visible && !document.hidden) raf = requestAnimationFrame(tick);
  }
  function wake() { if (!raf && visible && !document.hidden) { prev = 0; raf = requestAnimationFrame(tick); } }

  canvas.className = "mark-live";
  host.append(canvas);
  size();
  new ResizeObserver(size).observe(host);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }).observe(host);
  document.addEventListener("visibilitychange", wake);
  document.addEventListener("themechange", paint);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paint);
  paint();
}

if (host && !still) {
  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });
}
