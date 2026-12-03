/* Fig. 1, as a small working model.
   The team is drawn as an exploded assembly: a lead puck at the top, four
   department plates on a descending ring, and the workers each plate runs.
   Every connection is a split axle with a ferrule at the cut, so the figure
   reads as a thing taken apart for the drawing rather than a cloud of dots.
   The parts are solid, lit geometry; the page colour shows through only where
   the assembly has gaps. Drag to turn it, scroll to dolly in, double click to
   put it back. The static SVG underneath stays in the page as the no-WebGL
   fallback; it is hidden only once the renderer is running. */

import * as THREE from "./vendor/three.module.js";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const plate = document.querySelector(".plate");
const stage = document.querySelector(".plate-stage");
const canvas = document.querySelector(".stage-canvas");
const schematic = document.querySelector(".schematic");

function random(min, max) {
  return min + Math.random() * (max - min);
}

/* ------------------------------------------------------------ svg dispatch */

/* Used when WebGL is unavailable: give the flat figure its own current and let
   each department dispatch to its own workers on its own rhythm. */
function animateWires() {
  if (!schematic) return;
  const wires = schematic.querySelector(".wires");
  const workerPaths = Array.from(schematic.querySelectorAll(".wires .to-worker"));
  if (!wires || !workerPaths.length) return;

  const dispatch = document.createElementNS("http://www.w3.org/2000/svg", "g");
  dispatch.setAttribute("class", "dispatch");
  dispatch.setAttribute("aria-hidden", "true");

  const pulses = document.createElementNS("http://www.w3.org/2000/svg", "g");
  pulses.setAttribute("class", "worker-pulses");
  pulses.setAttribute("aria-hidden", "true");

  Array.from(wires.querySelectorAll("path")).forEach((path) => {
    const flow = path.cloneNode(false);
    flow.style.animationDuration = random(3.2, 5.6).toFixed(2) + "s";
    flow.style.animationDelay = "-" + random(0, 4).toFixed(2) + "s";
    dispatch.appendChild(flow);
  });

  /* One dot per wire: one message between a leader and a worker, here too. */
  workerPaths.forEach((path) => {
    const dur = random(2.1, 4.4);
    const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    dot.setAttribute("r", "2.6");
    const motion = document.createElementNS("http://www.w3.org/2000/svg", "animateMotion");
    motion.setAttribute("dur", dur.toFixed(2) + "s");
    motion.setAttribute("begin", (-random(0, dur)).toFixed(2) + "s");
    motion.setAttribute("repeatCount", "indefinite");
    motion.setAttribute("path", path.getAttribute("d"));
    dot.appendChild(motion);
    pulses.appendChild(dot);
  });

  wires.after(dispatch, pulses);

  pulses.querySelectorAll("animateMotion").forEach((motion) => {
    const dur = parseFloat(motion.getAttribute("dur")) || 3;
    motion.setAttribute("begin", (-random(0, dur)).toFixed(2) + "s");
  });
  schematic.querySelectorAll(".pulses animateMotion").forEach((motion) => {
    const dur = parseFloat(motion.getAttribute("dur")) || 3;
    motion.setAttribute("begin", (-random(0, dur)).toFixed(2) + "s");
  });

  if (reduced && typeof schematic.pauseAnimations === "function") {
    schematic.pauseAnimations();
  }
}

/* ------------------------------------------------------------- the assembly */

/* A lead holding a goal in mind, four departments, and a nest of workers in
   each, plus a sub-department under code. The graph is a volume, not a row:
   the departments descend around the ring like a screw thread, so no two of
   them stack on the same spot in the frame whichever way the figure turns. */
const RING = 206;
const DEPARTMENTS = [
  { id: "assets", label: "ASSETS", note: "TEXTURES", angle: 24, y: 104 },
  { id: "think", label: "THINK", note: "PLAYTEST", angle: 116, y: 56 },
  { id: "plan", label: "PLAN", note: "LEVELS", angle: 204, y: 4 },
  { id: "code", label: "CODE", note: "ENGINE", angle: 288, y: -52 },
];

const WORKER_STEPS = [
  { spread: -0.24, y: -58, radius: 252 },
  { spread: 0.0, y: -40, radius: 266 },
  { spread: 0.26, y: -66, radius: 244 },
];

const NODES = {
  lead: { label: "LEAD", x: 0, y: 208, z: 0, kind: "lead" },
};

const EDGES = [];

DEPARTMENTS.forEach((dept, index) => {
  const angle = (dept.angle * Math.PI) / 180;
  NODES[dept.id] = {
    label: dept.label,
    note: dept.note,
    kind: "dept",
    x: Math.cos(angle) * RING,
    y: dept.y,
    z: Math.sin(angle) * RING,
    angle: dept.angle,
  };
  EDGES.push({ a: "lead", b: dept.id, radius: 1.7, gap: 24 });
  WORKER_STEPS.forEach((step, k) => {
    const workerAngle = angle + step.spread;
    const id = dept.id + "w" + (k + 1);
    NODES[id] = {
      kind: "worker",
      x: Math.cos(workerAngle) * step.radius,
      y: dept.y + step.y,
      z: Math.sin(workerAngle) * step.radius,
    };
    EDGES.push({ a: dept.id, b: id, radius: 1.1, gap: 8 });
  });
});

NODES.sub = { label: "SUB", x: 6, y: -132, z: -52, kind: "sub", note: "NESTED" };
NODES.s1 = { x: 52, y: -186, z: -104, kind: "worker" };
NODES.s2 = { x: -48, y: -182, z: -84, kind: "worker" };
EDGES.push(
  { a: "code", b: "sub", radius: 1.3, gap: 12 },
  { a: "sub", b: "s1", radius: 1.0, gap: 6 },
  { a: "sub", b: "s2", radius: 1.0, gap: 6 }
);

/* Turning around the middle of the graph's box keeps it in the frame at every
   angle. */
const PIVOT = (() => {
  const box = new THREE.Box3();
  Object.values(NODES).forEach((node) =>
    box.expandByPoint(new THREE.Vector3(node.x, node.y, node.z))
  );
  return box.getCenter(new THREE.Vector3());
})();

const UP = new THREE.Vector3(0, 1, 0);

/* A 96 × 62 × 13 plate with a real bevel, rather than a box: the edge catches
   the key light and gives the assembly a machined silhouette. */
function roundedSlab(width, depth, height, radius) {
  const w = width / 2;
  const d = depth / 2;
  const r = Math.min(radius, w, d);
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d);
  shape.quadraticCurveTo(w, -d, w, -d + r);
  shape.lineTo(w, d - r);
  shape.quadraticCurveTo(w, d, w - r, d);
  shape.lineTo(-w + r, d);
  shape.quadraticCurveTo(-w, d, -w, d - r);
  shape.lineTo(-w, -d + r);
  shape.quadraticCurveTo(-w, -d, -w + r, -d);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: Math.min(1.6, height * 0.28),
    bevelSize: Math.min(1.4, radius * 0.24),
    bevelSegments: 2,
    curveSegments: 8,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.center();
  return geometry;
}

function boot() {
  if (!plate || !stage || !canvas) return;
  if (!window.WebGLRenderingContext) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch (error) {
    canvas.remove();
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const root = document.documentElement;
  const css = (name, fallback) =>
    getComputedStyle(root).getPropertyValue(name).trim() || fallback;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 1, 5000);
  const zoom = { near: 780, far: 1560, value: 1120, target: 1120 };
  let frameScale = 1;
  camera.position.set(0, 45, zoom.value);
  camera.lookAt(0, 0, 0);

  /* Rotating the pivot, with the graph's centroid parked at its origin, keeps
     the figure centred at every angle. */
  const pivot = new THREE.Group();
  const assembly = new THREE.Group();
  assembly.position.set(-PIVOT.x, -PIVOT.y, -PIVOT.z);
  pivot.add(assembly);
  scene.add(pivot);

  /* --- materials ------------------------------------------------------- */

  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: "#15251c",
    roughness: 0.56,
    metalness: 0.14,
  });
  const plateMaterial = new THREE.MeshStandardMaterial({
    color: "#e7dfcb",
    roughness: 0.72,
    metalness: 0.04,
  });
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: "#b2c27c",
    roughness: 0.42,
    metalness: 0.24,
  });
  const dotMaterial = new THREE.MeshStandardMaterial({
    color: "#ff6a10",
    roughness: 0.38,
    metalness: 0.12,
    emissive: "#ff6a10",
    emissiveIntensity: 0.18,
  });
  const rodMaterial = new THREE.MeshStandardMaterial({
    color: "#15251c",
    roughness: 0.34,
    metalness: 0.55,
    transparent: true,
    opacity: 0.42,
  });
  const ringMaterial = new THREE.MeshStandardMaterial({
    color: "#b2c27c",
    roughness: 0.38,
    metalness: 0.3,
    transparent: true,
    opacity: 0.58,
  });

  /* --- light ----------------------------------------------------------- */
  /* A warm key from the upper left, a cool fill from the right and a lichen
     rim from behind. No shadows: a painted contact shadow below the figure
     is cheaper and quieter than a shadow map at this size. */
  const hemi = new THREE.HemisphereLight(0xf6f0e2, 0x1a251e, 1.1);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff2dd, 2.4);
  key.position.set(-320, 420, 340);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.75);
  fill.position.set(360, 120, 220);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xb2c27c, 1.1);
  rim.position.set(40, 160, -420);
  scene.add(rim);
  const ambient = new THREE.AmbientLight(0xffffff, 0.18);
  scene.add(ambient);

  /* --- contact shadow and floor ring ---------------------------------- */
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = shadowCanvas.height = 256;
  {
    const g = shadowCanvas.getContext("2d");
    const grad = g.createRadialGradient(128, 128, 8, 128, 128, 128);
    grad.addColorStop(0, "rgba(0,0,0,0.55)");
    grad.addColorStop(0.42, "rgba(0,0,0,0.24)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
  }
  const shadowMaterial = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(shadowCanvas),
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(780, 320), shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, PIVOT.y - 244, 0);
  scene.add(shadow);

  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(296, 297.2, 160),
    new THREE.MeshBasicMaterial({
      color: "#b2c27c",
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.y = PIVOT.y - 242;
  scene.add(floorRing);

  /* --- the parts ------------------------------------------------------- */

  const dots = {};
  const slotDot = (parent, x, y, z, size = 2.4) => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 12), dotMaterial);
    dot.position.set(x, y, z);
    parent.add(dot);
    return dot;
  };

  /* The lead: a puck with a recessed plate and one gold indicator. */
  {
    const lead = new THREE.Group();
    lead.position.set(0, 208, 0);
    assembly.add(lead);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(30, 30, 18, 56), bodyMaterial);
    lead.add(body);

    const top = new THREE.Mesh(new THREE.CylinderGeometry(22, 22, 3.4, 56), plateMaterial);
    top.position.y = 9.2;
    lead.add(top);

    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(30.4, 1.3, 8, 72), ringMaterial);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 2.2;
    lead.add(rimRing);

    dots.lead = slotDot(lead, 0, 12.4, 0, 4.2);
  }

  /* Departments: a plate with a small raised tab, four screw heads, and a
     gold slot on the outer edge. The tab points radially outward so the
     ring reads as an assembly, not a scatter. */
  DEPARTMENTS.forEach((dept) => {
    const node = NODES[dept.id];
    const angle = (dept.angle * Math.PI) / 180;
    const holder = new THREE.Group();
    holder.position.set(node.x, node.y, node.z);
    /* Local +Z ends up pointing away from the centre. */
    holder.rotation.y = -angle + Math.PI / 2;
    assembly.add(holder);

    const body = new THREE.Mesh(roundedSlab(96, 62, 13, 6), bodyMaterial);
    holder.add(body);

    const tab = new THREE.Mesh(roundedSlab(26, 26, 3, 3), accentMaterial);
    tab.position.set(0, 8.4, 15);
    holder.add(tab);

    dots[dept.id] = slotDot(holder, 0, 10.8, 15, 3.2);

    const screw = new THREE.CylinderGeometry(2.1, 2.1, 1.2, 16);
    [
      [-38, 6.9, -21],
      [38, 6.9, -21],
      [-38, 6.9, 21],
      [38, 6.9, 21],
    ].forEach(([x, y, z]) => {
      const head = new THREE.Mesh(screw, rodMaterial);
      head.position.set(x, y, z);
      holder.add(head);
    });
  });

  /* Workers: a pin with a collar and a gold cap. */
  Object.entries(NODES).forEach(([id, node]) => {
    if (node.kind !== "worker") return;
    const worker = new THREE.Group();
    worker.position.set(node.x, node.y, node.z);
    assembly.add(worker);

    const body = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 10, 24), bodyMaterial);
    worker.add(body);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(7.1, 0.9, 6, 24), ringMaterial);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 2.6;
    worker.add(collar);

    dots[id] = slotDot(worker, 0, 6.8, 0, 2.3);
  });

  /* The nested sub-department under code. */
  {
    const sub = new THREE.Group();
    sub.position.set(NODES.sub.x, NODES.sub.y, NODES.sub.z);
    assembly.add(sub);

    const body = new THREE.Mesh(roundedSlab(64, 44, 10, 5), bodyMaterial);
    sub.add(body);

    const tab = new THREE.Mesh(roundedSlab(18, 18, 2.6, 2.6), accentMaterial);
    tab.position.set(0, 6.2, 10);
    sub.add(tab);

    dots.sub = slotDot(sub, 0, 8.2, 10, 2.6);
  }

  /* --- axles ----------------------------------------------------------- */
  /* Every link is two rods with a gap and a ferrule at each cut. The gap is
     the hand-off: the part of the drawing that says "this comes apart". */
  function addRod(a, b, radius, gap) {
    const from = new THREE.Vector3(a.x, a.y, a.z);
    const to = new THREE.Vector3(b.x, b.y, b.z);
    const dir = new THREE.Vector3().subVectors(to, from);
    const length = dir.length();
    if (length < 1) return;

    const cut = Math.min(gap / 2 / length, 0.2);
    const segments = [
      [0, 0.5 - cut],
      [0.5 + cut, 1],
    ];
    segments.forEach(([t0, t1]) => {
      const p0 = from.clone().addScaledVector(dir, t0);
      const p1 = from.clone().addScaledVector(dir, t1);
      const segmentLength = p0.distanceTo(p1);
      if (segmentLength < 0.4) return;
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, segmentLength, 8),
        rodMaterial
      );
      rod.position.copy(p0).addScaledVector(dir, (t0 + t1) / 2 - t0);
      rod.quaternion.setFromUnitVectors(UP, dir.clone().normalize());
      assembly.add(rod);
    });

    if (gap > 0) {
      [0.5 - cut, 0.5 + cut].forEach((t) => {
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(radius * 2.3, radius * 2.3, 3.6, 14),
          ringMaterial
        );
        collar.position.copy(from).addScaledVector(dir, t);
        collar.quaternion.setFromUnitVectors(UP, dir.clone().normalize());
        assembly.add(collar);
      });
    }
  }

  EDGES.forEach((edge) => {
    addRod(NODES[edge.a], NODES[edge.b], edge.radius, edge.gap);
  });

  /* --- work travelling the axles --------------------------------------- */
  /* One gold bead per link, at its own speed and phase. Down the tree is
     dispatch; up is a result. The arrival lights the destination's slot. */
  const beads = EDGES.map((edge) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 10), dotMaterial);
    assembly.add(mesh);
    return {
      mesh,
      a: NODES[edge.a],
      b: NODES[edge.b],
      t: Math.random(),
      speed: random(0.07, 0.16),
      wait: random(0, 2.6),
      up: Math.random() < 0.3,
    };
  });

  const scratch = new THREE.Vector3();

  function paintBeads() {
    beads.forEach((bead) => {
      if (bead.wait > 0) {
        bead.mesh.visible = false;
        return;
      }
      bead.mesh.visible = true;
      const from = bead.up ? bead.b : bead.a;
      const to = bead.up ? bead.a : bead.b;
      scratch.set(
        from.x + (to.x - from.x) * bead.t,
        from.y + (to.y - from.y) * bead.t,
        from.z + (to.z - from.z) * bead.t
      );
      bead.mesh.position.copy(scratch);
    });
  }

  /* --- theme ----------------------------------------------------------- */
  function applyTheme() {
    const ink = css("--ink", "#15251c");
    const ground = css("--ground", "#f2ead6");
    const ground3 = css("--ground-3", "#e0d6c1");
    const accent = css("--accent", "#b2c27c");
    const signal = css("--accent-2", "#ff6a10");
    const dark = root.dataset.theme === "dark";

    bodyMaterial.color.set(ink);
    plateMaterial.color.set(ground3);
    accentMaterial.color.set(accent);
    dotMaterial.color.set(signal);
    dotMaterial.emissive.set(signal);
    rodMaterial.color.set(ink);
    ringMaterial.color.set(accent);
    shadowMaterial.opacity = dark ? 0.52 : 0.26;
    floorRing.material.color.set(accent);

    hemi.color.set(dark ? ground3 : "#f6f0e2");
    hemi.groundColor.set(dark ? "#050806" : ground);
    hemi.intensity = dark ? 1.4 : 1.1;
    key.intensity = dark ? 2.8 : 2.4;
    rim.intensity = dark ? 1.35 : 1.1;
  }
  new MutationObserver(applyTheme).observe(root, {
    attributes: true,
    attributeFilter: ["data-theme", "style"],
  });

  /* --- size ------------------------------------------------------------ */
  function resize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    /* Narrow screens pull the camera back far enough for the whole ring. */
    frameScale = Math.max(1, 1.28 / camera.aspect);
    camera.position.z = zoom.value * frameScale;
    camera.position.y = 45 * frameScale;
    camera.lookAt(0, 0, 0);
  }
  new ResizeObserver(resize).observe(stage);
  resize();

  /* --- drag to turn, then carry on by itself --------------------------- */
  const YAW0 = 0.9;
  const PITCH0 = 0.2;
  const ORBIT_AMP = 0.42;
  const ORBIT_RATE = (Math.PI * 2) / 34;
  const spin = { yaw: YAW0, pitch: PITCH0, phase: 0, dragging: false, last: 0, vel: 0 };
  let downAt = 0;
  let dragX = 0;
  let dragY = 0;

  stage.addEventListener("pointerdown", (event) => {
    spin.dragging = true;
    spin.last = performance.now();
    spin.vel = 0;
    dragX = event.clientX;
    dragY = event.clientY;
    stage.setPointerCapture && stage.setPointerCapture(event.pointerId);
    stage.classList.add("is-dragging");
  });

  stage.addEventListener("pointermove", (event) => {
    if (!spin.dragging) return;
    const now = performance.now();
    const dt = Math.max(8, now - spin.last) / 1000;
    spin.last = now;
    const dx = event.clientX - dragX;
    const dy = event.clientY - dragY;
    dragX = event.clientX;
    dragY = event.clientY;
    spin.yaw += dx * 0.006;
    spin.pitch = Math.max(-0.2, Math.min(0.8, spin.pitch + dy * 0.004));
    spin.vel = (dx * 0.006) / dt;
    if (reduced) {
      update(0.016);
      renderer.render(scene, camera);
    }
  });

  function release() {
    if (!spin.dragging) return;
    spin.dragging = false;
    downAt = performance.now();
    const ratio = Math.max(-1, Math.min(1, (spin.yaw - YAW0) / ORBIT_AMP));
    spin.phase = Math.asin(ratio);
    if (spin.vel < 0) spin.phase = Math.PI - spin.phase;
    stage.classList.remove("is-dragging");
  }
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("pointerleave", release);

  stage.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      zoom.target = Math.max(
        zoom.near,
        Math.min(zoom.far, zoom.target * (1 + event.deltaY * 0.0014))
      );
      if (reduced) {
        zoom.value = zoom.target;
        camera.position.z = zoom.value * frameScale;
        camera.position.y = 45 * frameScale;
        camera.lookAt(0, 0, 0);
        update(0.016);
        renderer.render(scene, camera);
      }
    },
    { passive: false }
  );

  stage.addEventListener("dblclick", () => {
    zoom.target = 1120;
    spin.yaw = YAW0;
    spin.pitch = PITCH0;
    spin.phase = 0;
  });

  /* --- loop ------------------------------------------------------------ */
  let frameId = 0;
  let visible = true;
  let last = 0;
  let clock = 0;

  function update(dt) {
    clock += dt;

    if (!spin.dragging) {
      const idle = (performance.now() - downAt) / 1000;
      if (idle > 1.2) {
        spin.phase += dt * ORBIT_RATE;
        const wanted = YAW0 + Math.sin(spin.phase) * ORBIT_AMP;
        spin.yaw += (wanted - spin.yaw) * Math.min(1, dt * 1.4);
        spin.pitch += (PITCH0 - spin.pitch) * Math.min(1, dt * 1.2);
      }
    }
    pivot.rotation.y = spin.yaw;
    pivot.rotation.x = spin.pitch;

    if (Math.abs(zoom.target - zoom.value) > 0.4) {
      zoom.value += (zoom.target - zoom.value) * Math.min(1, dt * 8);
    }
    camera.position.z = zoom.value * frameScale;
    camera.position.y = 45 * frameScale;
    camera.lookAt(0, 0, 0);

    beads.forEach((bead) => {
      if (bead.wait > 0) {
        bead.wait -= dt;
        return;
      }
      bead.t += bead.speed * dt;
      if (bead.t >= 1) {
        bead.t = 0;
        bead.wait = random(0.5, 2.4);
        /* Light the destination slot for a moment. */
        const arrival = bead.up ? bead.a : bead.b;
        const id = Object.keys(NODES).find((key) => NODES[key] === arrival);
        const dot = id ? dots[id] : null;
        if (dot) dot.userData.pulse = 1;
        return;
      }
    });

    paintBeads();

    Object.values(dots).forEach((dot) => {
      const pulse = dot.userData.pulse || 0;
      if (pulse <= 0) return;
      dot.scale.setScalar(1 + pulse * 0.9);
      dot.userData.pulse = Math.max(0, pulse - dt * 2.4);
      if (dot.userData.pulse === 0) dot.scale.setScalar(1);
    });

    /* The whole assembly breathes a little, never the parts against their
       axles. */
    assembly.position.y = -PIVOT.y + Math.sin(clock * 0.4) * 1.8;
  }

  function frame(now) {
    frameId = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    update(dt);
    renderer.render(scene, camera);
  }

  function start() {
    if (frameId || reduced) return;
    last = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  function stop() {
    cancelAnimationFrame(frameId);
    frameId = 0;
  }

  new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      if (visible && !document.hidden) start();
      else stop();
    },
    { threshold: 0.05 }
  ).observe(plate);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else if (visible) start();
  });

  stage.classList.add("is-3d");
  applyTheme();
  update(0.016);
  renderer.render(scene, camera);

  /* A shader that fails to compile leaves a transparent canvas, not an
     exception. Sample the first frame before trusting the 3D layer; if it is
     empty, leave the drawing underneath in place. */
  try {
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth;
    const h = gl.drawingBufferHeight;
    const pixel = new Uint8Array(4);
    let drawn = false;
    for (const fx of [0.5, 0.35, 0.65]) {
      for (const fy of [0.5, 0.35, 0.65]) {
        gl.readPixels(Math.round(w * fx), Math.round(h * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        if (pixel[3] > 0) drawn = true;
      }
    }
    if (drawn) stage.classList.add("is-rendered");
  } catch (e) {
    /* No readable buffer: keep the static drawing. */
  }

  if (reduced) {
    zoom.value = zoom.target;
    update(0.016);
    renderer.render(scene, camera);
  } else {
    start();
  }
}

animateWires();
boot();
