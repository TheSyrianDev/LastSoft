// Small behaviour for the Last AI site: the narrow-screen menu, the reveal of
// the map, the mark that watches the pointer, the department steps lighting
// up in turn, and copy buttons on code blocks.
// Everything works without this file; it only adds polish.

(function () {
  // Menu on narrow screens.
  const top = document.querySelector(".top");
  const menu = document.querySelector(".menu-btn");
  if (top && menu) {
    const set = (open) => {
      menu.setAttribute("aria-expanded", String(open));
      menu.textContent = open ? "Close" : "Menu";
      if (open) top.dataset.open = "";
      else delete top.dataset.open;
    };
    menu.addEventListener("click", () => set(menu.getAttribute("aria-expanded") !== "true"));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
        set(false);
        menu.focus();
      }
    });
    top.querySelectorAll(".top-nav a").forEach((a) => a.addEventListener("click", () => set(false)));
  }

  // Reveal: the map's zones appear in order, once.
  const stops = [...document.querySelectorAll("[data-reveal]")].slice(0, 5);
  const show = (el) => el.classList.add("is-in");
  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    stops.forEach(show);
  } else {
    const seen = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const i = stops.indexOf(entry.target);
        entry.target.style.transitionDelay = `${Math.max(0, i) * 90}ms`;
        show(entry.target);
        seen.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -10% 0px" });
    stops.forEach((el) => seen.observe(el));
  }

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The 3D mark in the hero leans a little toward the pointer.
  const mark = document.querySelector("[data-mark]");
  if (mark && !still) {
    let frame = 0;
    window.addEventListener("pointermove", (e) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const r = mark.getBoundingClientRect();
        const dx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / innerWidth));
        const dy = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / innerHeight));
        mark.style.setProperty("--tx", `${(dx * 14).toFixed(1)}px`);
        mark.style.setProperty("--ty", `${(dy * 10).toFixed(1)}px`);
        mark.style.setProperty("--rz", `${(dx * 4).toFixed(2)}deg`);
      });
    }, { passive: true });
  }

  // Department steps: while the list is on screen, light each step in turn.
  const run = document.querySelector("[data-run]");
  if (run) {
    const steps = [...run.children];
    if (still || !("IntersectionObserver" in window)) {
      steps.forEach((li) => li.classList.add("is-on"));
    } else {
      let i = 0, timer = 0;
      const tick = () => {
        steps.forEach((li, n) => li.classList.toggle("is-on", n === i));
        i = (i + 1) % steps.length;
      };
      new IntersectionObserver(([entry]) => {
        clearInterval(timer);
        if (entry.isIntersecting) { tick(); timer = setInterval(tick, 1800); }
      }, { threshold: 0.4 }).observe(run);
    }
  }

  // Copy buttons on multi-line code blocks (the downloads page binds its own).
  document.querySelectorAll(".code .copy").forEach((button) => {
    button.addEventListener("click", async () => {
      const holder = button.closest(".code");
      try {
        await navigator.clipboard.writeText(holder.dataset.copy || "");
        button.textContent = "Copied";
        button.dataset.copied = "";
      } catch {
        button.textContent = "Select it";
        getSelection().selectAllChildren(holder.querySelector("code"));
      }
      setTimeout(() => {
        button.textContent = "Copy";
        delete button.dataset.copied;
      }, 1800);
    });
  });
})();

// Diorama leader lines: from each label's rule, along it, then to the object.
// Dots are in the render's own pixels (2400 x 1150), so they hold at any width.
(() => {
  const stage = document.querySelector(".dio-stage");
  if (!stage) return;
  const svg = stage.querySelector(".dio-lines");
  const NS = "http://www.w3.org/2000/svg";
  const draw = () => {
    svg.replaceChildren();
    const box = stage.getBoundingClientRect();
    if (!box.width || getComputedStyle(svg).display === "none") return;
    const kx = 2400 / box.width, ky = 1150 / box.height;
    stage.querySelectorAll(".dio-labels li[data-dot]").forEach((li) => {
      const rule = li.querySelector("b").getBoundingClientRect();
      const right = li.classList.contains("r");
      const sx = ((right ? rule.left : rule.right) - box.left) * kx;
      const sy = (rule.bottom - box.top) * ky;
      const [dx, dy] = li.dataset.dot.split(",").map(Number);
      const ex = Number(li.dataset.elbow);
      const line = document.createElementNS(NS, "polyline");
      line.setAttribute("points", `${sx},${sy} ${ex},${sy} ${dx},${dy}`);
      const dot = document.createElementNS(NS, "circle");
      dot.setAttribute("cx", dx); dot.setAttribute("cy", dy); dot.setAttribute("r", 7);
      svg.append(line, dot);
    });
  };
  new ResizeObserver(draw).observe(stage);
  document.fonts?.ready.then(draw);
})();
