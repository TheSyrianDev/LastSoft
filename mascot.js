// The Last AI mark, live: the same rounded ball and painted eyes as the Blender
// render (LastAI/brand/3d/mark.py), built in three.js so the head turns and the
// eyes slide toward the pointer. The <img> inside [data-mark] stays as the
// fallback: without WebGL, or with reduced motion, nothing here runs.
//
// He is a small jelly creature with a state machine:
//   idle   eyes follow the pointer, he blinks and breathes, the dot bobs.
//          Hover leans him toward the pointer, press squishes him, drag pulls
//          him like jelly, release wobbles him back. Click the dot: it boings
//          and he is happy (^ ^).
//   sleep  after T.SLEEP_AFTER seconds with no pointer, key or scroll: eyes close
//          to lines, he sinks and breathes slowly, z's rise, the dot drifts off.
//          Once settled the loop drops to T.SLEEP_FPS.
//   wake   any input: eyes pop, he notices the dot is gone, shakes his head,
//          looks left, right, up, spots it, it floats home, happy bounce.
//          Touching the dot while it is away brings it straight back.
import * as THREE from "./vendor/three.module.min.js";

const host = document.querySelector("[data-mark]");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Once he has flown into the top bar (the scroll story scales him down toward
// the logo slot), the eyes stop following the pointer: the hero is where he
// looks around, the top bar is just the mark.
const docked = () => {
  const w = host.getBoundingClientRect().width;
  return w > 0 && w < host.offsetWidth * 0.6;
};

// Tunables: every timing and feel number lives here. Times are in seconds.
const T = {
  SLEEP_AFTER: 12,          // no pointer, key or scroll for this long: he dozes off
  DRIFT_DELAY: 1.6,         // asleep this long before the dot lets go
  DRIFT_TIME: 8,            // the dot's slow float to its far spot
  SLEEP_FPS: 12,            // frame rate once asleep and the dot has settled
  BLINK: [2.5, 6], BLINK_LEN: 0.14,
  BREATH: 3.4, BREATH_AMP: 0.014,               // awake breathing: period, squash
  SLEEP_BREATH: 5.6, SLEEP_BREATH_AMP: 0.03,    // asleep breathing
  PRESS_SQUASH: 0.2,        // how far a press flattens him (fraction of height)
  DRAG_START: 6,            // px of movement before a press becomes a drag
  DRAG_REACH: 1.1,          // longest pull, in scene units (the face is 3.8 wide)
  DRAG_STRETCH: 0.2,        // stretch along the pull at full reach
  TIP_PULL: 0.32,           // extra jelly bulge of the side being pulled
  HAPPY: 1.3,               // how long ^ ^ lasts
  HOP: 3.2,                 // the little happy jump, as an upward kick
  // looking: the eyes slide on the face, the head turns a little, later
  TURN: 0.32,               // how much of the look the head turns with
  TURN_SEARCH: 0.62,        // ...while he searches for the dot
  SACCADE: [1.8, 4.5], SACCADE_LEN: [0.22, 0.45], SACCADE_SIZE: [0.5, 0.38],   // idle glances: every, how long, how far
  // wake-up script, phase lengths
  SURPRISE: 0.45, SHAKE: 0.8, LOOK_EACH: 0.62, SPOT: 0.5, RETURN_MAX: 2.6,
};

// Brand geometry, in mark.py's units (1 = 10 logo grid units).
const HALF = 1.9;                 // face is 38 units wide
const N = 2.4;                    // superellipsoid exponent: rounded square
const HEAD = [-0.5, -0.5];        // face centre on the 64 grid
const SLOT = [1.7, 1.7, 0.6];     // kumquat dot: x, y, radius
const AWAY = [-2.0, 2.3, 0.72];   // where the dot drifts while he sleeps: x, y, scale
const EYES = [[-0.54, 0.09], [0.44, 0.09]];   // pill centres, relative to the face
const EYE = [0.3, 0.55, 0.2997];              // half width, half height, corner radius
const YAW = 28, PITCH = 18;       // degrees of head turn at a full look
const SLIDE = [0.56, 0.5];        // how far the eyes slide on the face at a full look
const VIEW = 3.2;                 // half size of the orthographic view
const EDGE = VIEW - 0.08;         // nothing round may cross this

const PALETTE = {
  dark: { face: "#b2c27c", eye: "#15251c" },
  light: { face: "#15251c", eye: "#f2ead6" },
};
const KUMQUAT = "#ff6a10";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);

// A damped spring: x chases t. z < 1 overshoots and wobbles.
const spring = (x, k, z) => ({ x, v: 0, t: x, k, z });
function stepSpring(s, dt) {
  const a = s.k * (s.t - s.x) - 2 * s.z * Math.sqrt(s.k) * s.v;
  s.v += a * dt;
  s.x += s.v * dt;
}
const tune = (s, k, z) => { s.k = k; s.z = z; };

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
    // eyes are painted from the undeformed position, so they ride the jelly
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLocal;\nuniform float uTime, uJig; uniform vec3 uPull;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vLocal = position;
transformed += normal * uJig * 0.035 * (sin(position.y * 1.1 - uTime * 15.0) + 0.6 * sin(position.x * 1.3 + uTime * 11.0));
float pl = length(uPull);
if (pl > 1e-4) { float f = max(dot(normalize(position), uPull / pl), 0.0); transformed += uPull * f * f * f; }`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec3 vLocal;
uniform vec3 uEye; uniform vec2 uShift; uniform float uLid, uWide, uHappy;
float pill(vec2 p, vec2 c, vec2 h, float r) {
  vec2 q = abs(p - c) - (h - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// a happy eye: an arch, like ^
float arch(vec2 p, vec2 c, float R, float th) {
  vec2 q = p - c;
  if (q.y < 0.0) return length(vec2(abs(q.x) - R, q.y)) - th;
  return abs(length(q) - R) - th;
}
float eye(vec2 p, vec2 c, vec2 h, float r) {
  return mix(pill(p, c, h, r), arch(p, c + vec2(0.0, -0.13), 0.25, 0.07), uHappy);
}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
vec2 eh = vec2(${EYE[0]} * uWide, ${EYE[1]} * uLid);
float er = min(${EYE[2]}, eh.y);
vec2 sp = vLocal.xy - uShift;
float d = min(eye(sp, vec2(${EYES[0][0]}, ${EYES[0][1]}), eh, er), eye(sp, vec2(${EYES[1][0]}, ${EYES[1][1]}), eh, er));
float w = fwidth(d) * 0.8 + 0.002;
float eyeMask = (1.0 - smoothstep(-w, w, d)) * step(0.0, vLocal.z);
diffuseColor.rgb = mix(diffuseColor.rgb, uEye, eyeMask);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.75, eyeMask);");
  };
  return mat;
}

// one soft "z", drawn once and tinted per theme
function zTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.font = "700 96px ui-rounded, system-ui, sans-serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText("z", 64, 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
  const cam = new THREE.OrthographicCamera(-VIEW, VIEW, VIEW, -VIEW, 0.1, 100);   // the 64 grid, like the render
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
    uLid: { value: 1 },
    uWide: { value: 1 },
    uHappy: { value: 0 },
    uTime: { value: 0 },
    uJig: { value: 0 },
    uPull: { value: new THREE.Vector3() },
  };
  const head = new THREE.Mesh(ballGeometry(), headMaterial(uniforms));
  head.matrixAutoUpdate = false;          // composed by hand: squash and pull in screen space
  scene.add(head);

  const slotMat = new THREE.MeshPhysicalMaterial({ color: KUMQUAT, roughness: 0.45, clearcoat: 0.15, emissive: KUMQUAT, emissiveIntensity: 0.35 });
  const slot = new THREE.Mesh(new THREE.SphereGeometry(SLOT[2], 64, 32), slotMat);
  slot.position.set(SLOT[0], SLOT[1], 2.2);
  scene.add(slot);

  const zMap = zTexture();
  const zs = [0, 1, 2].map(() => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: zMap, transparent: true, opacity: 0, depthWrite: false }));
    s.visible = false;
    scene.add(s);
    return s;
  });

  const paint = () => {
    const dark = document.documentElement.dataset.theme
      ? document.documentElement.dataset.theme === "dark"
      : host.dataset.scheme !== "theme" || matchMedia("(prefers-color-scheme: dark)").matches;
    const pal = PALETTE[host.dataset.scheme === "theme" && !dark ? "light" : "dark"];
    head.material.color.set(pal.face);
    uniforms.uEye.value.set(pal.eye);
    for (const z of zs) z.material.color.set(pal.face);
    kick();
  };

  // ---- motion state -------------------------------------------------------
  const sp = {
    lookX: spring(0.35, 170, 0.7), lookY: spring(-0.25, 170, 0.7),   // the eyes, -1..1, right and down: quick
    turnX: spring(0.1, 20, 0.85), turnY: spring(-0.08, 20, 0.85),     // the head follows, slower and less
    jump: spring(0, 110, 0.32),                                       // happy hop, scene units
    leanX: spring(0, 90, 0.7), leanY: spring(0, 90, 0.7),             // head nudge toward a hovering pointer
    squash: spring(0, 240, 0.17),                                     // + stretches up, - flattens
    pullX: spring(0, 170, 0.2), pullY: spring(0, 170, 0.2),           // drag pull, scene units
    sink: spring(0, 60, 1),                                           // sleepy slump
    lid: spring(1, 160, 0.55), wide: spring(1, 140, 0.6), happy: spring(0, 220, 1),
    ballX: spring(SLOT[0], 30, 0.42), ballY: spring(SLOT[1], 30, 0.42), ballS: spring(1, 60, 0.5),
    hop: spring(0, 95, 0.28),                                         // the dot's boing
    zv: spring(0, 3, 1),                                              // z's visibility
  };
  const springs = Object.values(sp);
  const want = { x: 0.35, y: -0.25 };          // where the pointer asks him to look
  let state = "idle", phase = "", t0 = 0, p0 = 0, far = false;
  let lastAct = performance.now() / 1000, blinkAt = lastAct + 2.5, happyUntil = 0, jig = 0;
  let press = null, hover = "", cursor = "";
  let sacAt = lastAct + 2, sacEnd = 0, sacX = 0, sacY = 0;   // idle glances
  const ptr = { x: 0, y: 0, in: false };       // last pointer, scene units
  const geo = { hx: HEAD[0], hy: HEAD[1], sx: 1, sy: 1, bx: SLOT[0], by: SLOT[1], br: SLOT[2] };
  let raf = 0, timer = 0, prev = 0, visible = true;

  const toScene = (cx, cy) => {
    const r = canvas.getBoundingClientRect();         // includes the scroll story's scale and translate
    if (!r.width) return null;
    return { x: ((cx - r.left) / r.width * 2 - 1) * VIEW, y: (1 - (cy - r.top) / r.height * 2) * VIEW };
  };
  const onBall = (p, pad = 1.25) => p && Math.hypot(p.x - geo.bx, p.y - geo.by) < geo.br * pad + 0.08;
  const onHead = (p) => {
    if (!p) return false;
    const u = Math.abs(p.x - geo.hx) / (HALF * geo.sx * 1.02), v = Math.abs(p.y - geo.hy) / (HALF * geo.sy * 1.02);
    return u ** N + v ** N <= 1;
  };
  const ballAway = () => Math.hypot(sp.ballX.x - SLOT[0], sp.ballY.x - SLOT[1]) > 0.45;

  const aim = (cx, cy) => {
    if (docked()) { want.x = 0; want.y = 0; return; }
    const r = host.getBoundingClientRect();
    const mx = r.left + r.width * 0.42, my = r.top + r.height * 0.55;   // the face, not the dot
    want.x = clamp((cx - mx) / (innerWidth * 0.45), -1, 1);
    want.y = clamp((cy - my) / (innerHeight * 0.55), -1, 1);
  };

  const setCursor = (c) => { if (c !== cursor) { cursor = c; canvas.style.cursor = c; } };

  // ---- the state machine ----------------------------------------------------
  const now = () => performance.now() / 1000;

  function toSleep() {
    state = "sleep"; t0 = now();
    tune(sp.lid, 5, 1); sp.lid.t = 0.07;
    tune(sp.sink, 4, 1); sp.sink.t = -0.16;
    sp.wide.t = 1; sp.happy.t = 0; sp.leanX.t = sp.leanY.t = 0;
    tune(sp.ballX, 6, 1); tune(sp.ballY, 6, 1); tune(sp.ballS, 6, 1);
    setCursor("");
  }

  function toWake() {
    state = "wake"; t0 = now();
    far = ballAway();
    tune(sp.lid, 320, 0.3); sp.lid.t = 1.25; sp.lid.v += 6;     // eyes pop
    sp.wide.t = 1.14;
    tune(sp.sink, 90, 0.5); sp.sink.t = 0;
    sp.squash.v += 3.2; jig = Math.max(jig, 0.5);              // a startled stretch
    sp.zv.t = sp.zv.x = sp.zv.v = 0;                             // the z's pop
    // the dot freezes where it is until he finds it
    sp.ballX.t = sp.ballX.x; sp.ballY.t = sp.ballY.x; sp.ballS.t = sp.ballS.x;
    tune(sp.ballX, 20, 1); tune(sp.ballY, 20, 1);
    go("surprise");
  }

  function go(p) {
    phase = p; p0 = now();
    if (p === "shake") { sp.lid.t = 1; sp.wide.t = 1.04; }
    if (p === "spot") { sp.lid.t = 1.2; sp.wide.t = 1.12; sp.squash.v += 1.6; }
    if (p === "return") {
      tune(sp.ballX, 30, 0.6); tune(sp.ballY, 30, 0.6); tune(sp.ballS, 40, 0.6);
      sp.ballX.t = SLOT[0]; sp.ballY.t = SLOT[1]; sp.ballS.t = 1;
      sp.lid.t = 1.1; sp.wide.t = 1.08;
    }
    if (p === "happy") { cheer(); sp.hop.v += 4; }
  }

  function toIdle() {
    state = "idle"; phase = "";
    tune(sp.lid, 160, 0.55); sp.lid.t = 1; sp.wide.t = 1;
    tune(sp.sink, 60, 1); sp.sink.t = 0;
    tune(sp.ballX, 30, 0.42); tune(sp.ballY, 30, 0.42); tune(sp.ballS, 40, 0.5);
    sp.ballS.t = 1;
    lastAct = now(); blinkAt = lastAct + 1.5;
  }

  function cheer() {
    happyUntil = now() + T.HAPPY;
    sp.happy.t = 1;
    sp.squash.v += 2.4; sp.jump.v += T.HOP; jig = Math.max(jig, 0.5);
  }

  // anything at all from the visitor
  function poke() {
    lastAct = now();
    if (state === "sleep") toWake();
    kick();
  }

  // the dot was touched while it was away: straight back, and he is glad
  function fetchBall() {
    if (state === "sleep") toWake();
    if (state === "wake" && phase !== "return" && phase !== "happy") { go("return"); cheer(); }
  }

  // ---- input -----------------------------------------------------------------
  const onMove = (e) => {
    aim(e.clientX, e.clientY);
    if (docked()) { ptr.in = false; hover = ""; setCursor(""); poke(); return; }
    const p = toScene(e.clientX, e.clientY);
    ptr.in = !!p && Math.abs(p.x) < VIEW && Math.abs(p.y) < VIEW;
    if (p) { ptr.x = p.x; ptr.y = p.y; }
    hover = !ptr.in ? "" : onBall(p) ? "ball" : onHead(p) ? "head" : "";
    if (ptr.in && onBall(p, 1.6) && ballAway()) fetchBall();   // reaching for the lost dot
    if (press) {
      if (!press.drag && Math.hypot(e.clientX - press.cx, e.clientY - press.cy) > T.DRAG_START) {
        press.drag = true;
        sp.squash.t = 0; sp.lid.t = 1.15; sp.wide.t = 1.1;
      }
      if (press.drag && p) {
        let dx = p.x - press.x, dy = p.y - press.y;
        const l = Math.hypot(dx, dy), m = T.DRAG_REACH * Math.tanh(l / T.DRAG_REACH / 1.4) * 1.4;  // soft limit
        if (l > 1e-4) { dx *= Math.min(1, m / l); dy *= Math.min(1, m / l); }
        sp.pullX.t = dx; sp.pullY.t = dy;
      }
    }
    setCursor(press ? "grabbing" : state === "sleep" ? "" : hover === "ball" ? "pointer" : hover === "head" ? "grab" : "");
    poke();
  };
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerdown", (e) => { aim(e.clientX, e.clientY); poke(); }, { passive: true });
  for (const ev of ["keydown", "wheel", "scroll", "touchstart"]) addEventListener(ev, poke, { passive: true });

  canvas.addEventListener("pointerdown", (e) => {
    if (e.button > 0 || docked()) return;
    const p = toScene(e.clientX, e.clientY);
    const ball = onBall(p), body = !ball && onHead(p);
    poke();
    if (ball) {
      if (ballAway()) fetchBall();
      else { sp.hop.v += 7; sp.ballS.v -= 2; cheer(); }
      return;
    }
    if (!body) return;                       // empty canvas: only wakes and aims
    if (e.pointerType === "mouse") e.preventDefault();   // no text selection while squishing
    press = { id: e.pointerId, cx: e.clientX, cy: e.clientY, x: p.x, y: p.y, drag: false };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    sp.squash.t = -T.PRESS_SQUASH; sp.lid.t = 0.45; sp.wide.t = 1.12;
    happyUntil = 0; sp.happy.t = 0;          // no smile while being squished
    setCursor("grabbing");
  });
  const release = (e) => {
    if (!press || (e && e.pointerId !== press.id)) return;
    try { canvas.releasePointerCapture(press.id); } catch {}
    const tapped = !press.drag && e && e.type === "pointerup";
    press = null;
    sp.squash.t = 0; sp.squash.v += 1; sp.pullX.t = sp.pullY.t = 0;
    if (state === "idle") { sp.lid.t = 1; sp.wide.t = 1; }
    jig = 1;
    if (tapped && state === "idle") cheer();   // a click on him: ^ ^ and a hop. After a drag: wobble only
    setCursor(hover === "head" ? "grab" : "");
    kick();
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);    // touch turned into a page scroll
  canvas.addEventListener("lostpointercapture", release);
  canvas.style.touchAction = "pan-y pinch-zoom";       // vertical swipes still scroll the page
  canvas.style.webkitTapHighlightColor = "transparent";

  const size = () => {
    const w = host.clientWidth;
    renderer.setSize(w, w, false);
    kick();
  };

  // ---- per frame -----------------------------------------------------------
  const M = new THREE.Matrix4(), D = new THREE.Matrix4(), Q = new THREE.Matrix4(), R = new THREE.Matrix4();
  const E = new THREE.Euler(), q = new THREE.Quaternion(), pv = new THREE.Vector3();

  function update(t, dt) {
    if (docked()) { want.x = 0; want.y = 0; }
    const asleep = state === "sleep", st = t - t0, pt = t - p0;

    if (state === "idle" && !press && t - lastAct > T.SLEEP_AFTER) toSleep();
    if (state === "idle" && happyUntil && t > happyUntil) { happyUntil = 0; sp.happy.t = 0; }

    // where to look
    let lx = want.x, ly = want.y, shake = 0, roll = 0, nod = 0;
    let gain = T.TURN;
    const toBall = () => { gain = T.TURN_SEARCH; lx = clamp((sp.ballX.x - geo.hx) / 1.6, -1, 1); ly = clamp(-(sp.ballY.x + sp.hop.x - geo.hy) / 1.6, -1, 1); };
    if (asleep) {
      lx = -0.12; ly = 0.55; gain = 0.7;   // eyes and head droop together
      nod = 0.05 * Math.sin(t * 2 * Math.PI / T.SLEEP_BREATH);
      roll = 0.09;
      const u = clamp((st - T.DRIFT_DELAY) / T.DRIFT_TIME, 0, 1), e = smooth(u);
      sp.ballX.t = lerp(SLOT[0], AWAY[0], e) + 0.12 * Math.sin(t * 0.8) * e;
      sp.ballY.t = lerp(SLOT[1], AWAY[1], e) + 0.35 * Math.sin(Math.PI * e) + 0.07 * Math.sin(t * 1.7) * e;
      sp.ballS.t = lerp(1, AWAY[2], e);
      sp.zv.t = st > 1.8 ? 1 : 0;
    } else if (state === "wake") {
      if (phase === "surprise") { lx = 0; ly = -0.2; if (pt > T.SURPRISE) go(far ? "shake" : "return"); }
      else if (phase === "shake") {
        const k = Math.min(1, pt / T.SHAKE);
        shake = 0.42 * Math.sin(k * Math.PI * 6) * (1 - k) ** 0.7;
        roll = 0.08 * Math.sin(k * Math.PI * 6 + 0.6) * (1 - k);
        lx = 0; ly = -0.1;
        if (k >= 1) go("look");
      } else if (phase === "look") {
        const i = Math.floor(pt / T.LOOK_EACH);
        const at = [[-1, -0.1], [1, -0.2], [0.1, -1]][Math.min(i, 2)];   // left, right, up
        lx = at[0]; ly = at[1]; gain = T.TURN_SEARCH;
        if (i >= 3) go("spot");
      } else if (phase === "spot") { toBall(); if (pt > T.SPOT) go("return"); }
      else if (phase === "return") {
        toBall();
        const d = Math.hypot(sp.ballX.x - SLOT[0], sp.ballY.x - SLOT[1]);
        if ((d < 0.05 && Math.abs(sp.ballX.v) + Math.abs(sp.ballY.v) < 0.3) || pt > T.RETURN_MAX) go(far || happyUntil ? "happy" : "done");
      } else if (phase === "happy") { lx = want.x * 0.4; ly = -0.3; if (pt > T.HAPPY) { sp.happy.t = 0; toIdle(); } }
      else toIdle();
    }
    if (state === "idle" && !press) {
      if (hover && ptr.in) {
        sp.leanX.t = clamp((ptr.x - geo.hx) * 0.06, -0.14, 0.14);
        sp.leanY.t = clamp((ptr.y - geo.hy) * 0.06, -0.14, 0.14);
        sp.wide.t = 1.1; sp.lid.t = 1.12;
      } else if (!happyUntil) { sp.leanX.t = sp.leanY.t = 0; sp.wide.t = 1; sp.lid.t = 1; }
      sp.ballX.t = SLOT[0] + 0.025 * Math.sin(t * 0.9);
      sp.ballY.t = SLOT[1] + 0.05 * Math.sin(t * 1.1);
    }
    if (state !== "sleep") sp.zv.t = 0;

    // idle glances: now and then the eyes flick somewhere and come back
    if (state === "idle" && !press && !happyUntil && t - lastAct > 0.7) {
      if (t > sacAt) {
        sacX = (Math.random() * 2 - 1) * T.SACCADE_SIZE[0]; sacY = (Math.random() * 2 - 1) * T.SACCADE_SIZE[1];
        sacEnd = t + lerp(T.SACCADE_LEN[0], T.SACCADE_LEN[1], Math.random());
        sacAt = t + lerp(T.SACCADE[0], T.SACCADE[1], Math.random());
      }
      if (t < sacEnd) { lx += sacX; ly += sacY; }
    } else sacEnd = 0;

    // eyes lead, the head turns after them and only partly
    const el = Math.hypot(lx, ly);
    if (el > 1) { lx /= el; ly /= el; }
    sp.lookX.t = lx; sp.lookY.t = ly;
    sp.turnX.t = lx * gain; sp.turnY.t = ly * gain;

    // fixed small steps: stable springs at any frame rate
    for (let n = Math.ceil(dt / (1 / 240)), h = dt / n; n > 0; n--) for (const s of springs) stepSpring(s, h);
    jig *= Math.exp(-dt * 2.6);

    // blink, awake and not busy
    let blink = 1;
    if (state === "idle" && !press && !happyUntil) {
      const b = t - blinkAt;
      if (b > 0) {
        blink = b < T.BLINK_LEN ? Math.max(0.08, Math.abs(1 - b / (T.BLINK_LEN / 2))) : 1;
        if (b >= T.BLINK_LEN) blinkAt = t + lerp(T.BLINK[0], T.BLINK[1], Math.random());
      }
    }

    // breathing rides on the squash spring
    const br = asleep ? T.SLEEP_BREATH_AMP * Math.sin(t * 2 * Math.PI / T.SLEEP_BREATH)
                      : T.BREATH_AMP * Math.sin(t * 2 * Math.PI / T.BREATH);
    const s = clamp(sp.squash.x + br, -0.3, 0.3);
    const sy = 1 + s, sxz = 1 / Math.sqrt(sy);

    // drag pull: stretch along the pull, thinner across, volume kept. The reach
    // is soft-limited per direction so the stretched body (and its overshoot)
    // never crosses the canvas edge: he sits low-left, so that side gets less.
    let px = sp.pullX.x, py = sp.pullY.x, pl = Math.hypot(px, py);
    if (pl > 1e-4) {
      const dx = px / pl, dy = py / pl, rim = 1.9 + 0.1 * Math.abs(dx * dy) * 2;   // face radius that way
      const room = (EDGE - 0.06 - (HEAD[0] * dx + HEAD[1] * dy) - rim) / (rim * T.DRAG_STRETCH / T.DRAG_REACH + 0.28 + T.TIP_PULL);
      const lim = clamp(room, 0.15, T.DRAG_REACH * 1.2), l2 = lim * Math.tanh(pl / lim);
      px *= l2 / pl; py *= l2 / pl; pl = l2;
    }
    D.identity();
    let ax = 1, ay = 1;
    if (pl > 1e-4) {
      const dx = px / pl, dy = py / pl;
      const a = 1 + T.DRAG_STRETCH * Math.min(pl, T.DRAG_REACH * 1.2) / T.DRAG_REACH, b = 1 / Math.sqrt(a);
      D.set(b + (a - b) * dx * dx, (a - b) * dx * dy, 0, 0,
            (a - b) * dx * dy, b + (a - b) * dy * dy, 0, 0,
            0, 0, b, 0,
            0, 0, 0, 1);
      ax = b + (a - b) * Math.abs(dx); ay = b + (a - b) * Math.abs(dy);
    }

    const hx = HEAD[0] + sp.leanX.x + px * 0.28;
    const hy = HEAD[1] + sp.leanY.x + sp.sink.x + (sy - 1) * HALF + py * 0.28 + Math.max(0, sp.jump.x);   // squash keeps his base on the ground
    E.set(THREE.MathUtils.degToRad(PITCH * sp.turnY.x) + nod, THREE.MathUtils.degToRad(YAW * sp.turnX.x) + shake, THREE.MathUtils.degToRad(-6 * sp.turnX.x) + roll);
    R.makeRotationFromEuler(E);
    Q.makeScale(sxz, sy, sxz);
    M.makeTranslation(hx, hy, 0).multiply(D).multiply(Q).multiply(R);
    head.matrix.copy(M);
    head.matrixWorldNeedsUpdate = true;
    // the pulled side bulges a little more, in the head's own frame
    q.setFromEuler(E).invert();
    uniforms.uPull.value.copy(pv.set(px, py, 0).applyQuaternion(q).multiplyScalar(T.TIP_PULL));

    // the eyes, kept on the face: a round limit, so diagonals do not reach the corners
    let ex = sp.lookX.x, ey = sp.lookY.x;
    const en = Math.hypot(ex, ey);
    if (en > 1) { const k = (1 + Math.tanh((en - 1) * 3) / 3) / en; ex *= k; ey *= k; }   // overshoot, softly
    uniforms.uShift.value.set(SLIDE[0] * ex, -SLIDE[1] * ey);
    uniforms.uLid.value = Math.max(0.05, sp.lid.x * blink);
    uniforms.uWide.value = clamp(sp.wide.x, 0.85, 1.2) * (1 - 0.14 * Math.min(1, Math.abs(ex)));   // turned toward the rim, they foreshorten
    uniforms.uHappy.value = clamp(sp.happy.x, 0, 1);
    uniforms.uTime.value = t;
    uniforms.uJig.value = jig;

    // the dot, kept inside the canvas
    const bs = Math.max(0.3, sp.ballS.x), r = SLOT[2] * bs;
    const st2 = clamp(1 + sp.hop.v * 0.025, 0.85, 1.18);
    const bx = clamp(sp.ballX.x, -EDGE + r, EDGE - r);
    const by = clamp(sp.ballY.x + sp.hop.x, -EDGE + r * st2, EDGE - r * st2);
    slot.position.set(bx, by, 2.2);
    slot.scale.set(bs / Math.sqrt(st2), bs * st2, bs / Math.sqrt(st2));

    // z's: three drift up from the top of his head, one after another
    const zv = clamp(sp.zv.x, 0, 1);
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i], k = ((t / 3.3) + i / zs.length) % 1;
      z.visible = zv > 0.01;
      if (!z.visible) continue;
      z.position.set(hx + 1.35 + k * 0.75 + 0.08 * Math.sin(k * 9 + i), hy + 1.7 + k * 1.05, 2.6);
      z.scale.setScalar(0.34 + k * 0.3);
      z.material.opacity = zv * 0.9 * Math.sin(Math.PI * k);
    }

    geo.hx = hx; geo.hy = hy; geo.sx = sxz * ax; geo.sy = sy * ay;
    geo.bx = bx; geo.by = by; geo.br = r;
  }

  // settled sleep: nothing fast is moving, a dozen frames a second is plenty
  // docked in the top bar he is just the mark: same low rate, refreshed on scroll
  let dockedNow = false;
  const syncDocked = () => { const d = docked(); if (d !== dockedNow) { dockedNow = d; kick(); } };
  addEventListener("scroll", syncDocked, { passive: true });
  addEventListener("resize", syncDocked);
  const resting = () => !press && (dockedNow || (state === "sleep" && now() - t0 > T.DRIFT_DELAY + T.DRIFT_TIME + 1.5));

  function tick() {
    raf = 0;
    const t = now();
    const dt = Math.min(0.1, t - (prev || t - 1 / 60)); prev = t;
    update(t, dt);
    renderer.render(scene, cam);
    if (!host.dataset.live) { host.dataset.live = "1"; }
    schedule();
  }
  let lost = false;
  function schedule() {
    if (lost || raf || timer || !visible || document.hidden) return;
    if (resting()) timer = setTimeout(() => { timer = 0; raf = requestAnimationFrame(tick); }, 1000 / T.SLEEP_FPS);
    else raf = requestAnimationFrame(tick);
  }
  // something changed: render now, at full rate
  function kick() {
    if (timer && !resting()) { clearTimeout(timer); timer = 0; }
    if (!raf && !timer) prev = 0;
    schedule();
  }

  // GPU reset: drop the canvas and let the <img> render show again
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    lost = true;
    if (raf) cancelAnimationFrame(raf);
    if (timer) clearTimeout(timer);
    raf = timer = 0;
    canvas.remove();
    delete host.dataset.live;
  });
  canvas.className = "mark-live";
  host.append(canvas);
  size();
  new ResizeObserver(size).observe(host);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; kick(); }).observe(host);
  document.addEventListener("visibilitychange", () => { prev = 0; kick(); });
  document.addEventListener("themechange", paint);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paint);
  paint();
}

if (host && !still) {
  if (document.readyState === "complete") start();
  else addEventListener("load", start, { once: true });
}
