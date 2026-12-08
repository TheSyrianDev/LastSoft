// Small behaviour for the Last AI site: the narrow-screen menu, the reveal of
// the map, the mark that watches the pointer, the department steps lighting
// up in turn, and copy buttons on code blocks.
// Everything works without this file; it only adds polish.

// Words this file writes into the page, in the page's language (the Arabic pages live under ar/).
const AR = document.documentElement.lang === "ar";
const SAY = AR
  ? { menu: "القائمة", close: "إغلاق", copy: "نسخ", copied: "نُسخ", select: "حدّده", toLight: "التبديل إلى الوضع الفاتح", toDark: "التبديل إلى الوضع الداكن",
      prefs: "التفضيلات", prefsText: "اختر كيف تريد أن ترى الموقع. «تلقائي» يتبع نظامك.", theme: "الوضع", auto: "تلقائي", light: "فاتح", dark: "داكن",
      lang: "اللغة", save: "حفظ" }
  : { menu: "Menu", close: "Close", copy: "Copy", copied: "Copied", select: "Select it", toLight: "Switch to light theme", toDark: "Switch to dark theme",
      prefs: "Preferences", prefsText: "Pick how you want to see the site. Auto follows your system.", theme: "Theme", auto: "Auto", light: "Light", dark: "Dark",
      lang: "Language", save: "Save" };
const otherLang = () => {
  const m = location.pathname.match(/^(.*?\/LastSoft\/)(ar\/)?(.*)$/) || ["", "/", "", location.pathname.replace(/^\//, "")];
  return m[1] + (m[2] ? "" : "ar/") + m[3] + location.hash;
};

(function () {
  // Menu on narrow screens.
  const top = document.querySelector(".top");
  const menu = document.querySelector(".menu-btn");
  if (top && menu) {
    const set = (open) => {
      menu.setAttribute("aria-expanded", String(open));
      menu.textContent = open ? SAY.close : SAY.menu;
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
      if (frame || mark.dataset.live !== undefined) return;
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
        button.textContent = SAY.copied;
        button.dataset.copied = "";
      } catch {
        button.textContent = SAY.select;
        getSelection().selectAllChildren(holder.querySelector("code"));
      }
      setTimeout(() => {
        button.textContent = SAY.copy;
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
      line.setAttribute("pathLength", "1");
      line.setAttribute("points", `${sx},${sy} ${ex},${sy} ${dx},${dy}`);
      const dot = document.createElementNS(NS, "circle");
      dot.setAttribute("cx", dx); dot.setAttribute("cy", dy); dot.setAttribute("r", 7);
      svg.append(line, dot);
    });
  };
  new ResizeObserver(draw).observe(stage);
  document.fonts?.ready.then(draw);
})();

// Theme switch. Same key as the portfolio: tsd-theme is "light" or "dark", and no key means follow the system.
// The page follows the system until a choice is saved; the header button and Preferences save one.
(() => {
  const root = document.documentElement;
  const sys = matchMedia("(prefers-color-scheme: dark)");
  const sources = [...document.querySelectorAll('source[media*="prefers-color-scheme"], meta[name="theme-color"][media]')];
  sources.forEach((el) => (el.dataset.media = el.getAttribute("media")));
  const get = () => { try { return localStorage.getItem("tsd-theme"); } catch { return null; } };
  const put = (v) => { try { v == null ? localStorage.removeItem("tsd-theme") : localStorage.setItem("tsd-theme", v); } catch {} };
  const saved = () => { const v = get(); return v === "light" || v === "dark" ? v : null; };
  const current = () => root.dataset.theme || (sys.matches ? "dark" : "light");
  const sync = () => {
    const forced = root.dataset.theme;
    sources.forEach((el) => {
      const wantsDark = el.dataset.media.includes("dark");
      el.setAttribute("media", !forced ? el.dataset.media : (forced === "dark") === wantsDark ? "all" : "not all");
    });
    document.querySelectorAll("[data-theme-toggle]").forEach((b) =>
      b.setAttribute("aria-label", current() === "dark" ? SAY.toLight : SAY.toDark));
    document.dispatchEvent(new CustomEvent("themechange", { detail: current() }));
  };
  document.querySelectorAll("[data-theme-toggle]").forEach((b) =>
    b.addEventListener("click", () => {
      root.dataset.theme = current() === "dark" ? "light" : "dark";
      put(root.dataset.theme);
      sync();
    }));
  /* Preferences preview: "auto" (null) follows the system again, light or dark is fixed */
  document.addEventListener("themeset", (e) => {
    const t = e.detail;
    root.dataset.theme = t === "light" || t === "dark" ? t : (sys.matches ? "dark" : "light");
    sync();
  });
  sys.addEventListener("change", () => { if (!saved()) { root.dataset.theme = sys.matches ? "dark" : "light"; sync(); } });
  sync();
})();

// Preferences: one choice, colour mode (Auto, Light, Dark). Opened from the footer's "Preferences" button.
// It is not shown on a first visit: the portfolio already asks. Saving sets tsd-prefs to "1".
(() => {
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };

  /* Glass thumb on a segmented choice. Hold: it lifts and grows. Drag: it follows on a spring and
     stretches with its speed, so it wobbles. Release: it settles and snaps to the nearest option.
     Clicks and arrow keys still go through the radios; the thumb follows their change event. */
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const thumb = (seg) => {
    const t = document.createElement("i");
    t.className = "seg-thumb";
    t.setAttribute("aria-hidden", "true");
    seg.prepend(t);
    const labels = [...seg.querySelectorAll("label")];
    const inputs = labels.map((l) => l.querySelector("input"));
    let x = 0, v = 0, goal = 0, w = 0, s = 1, sv = 0, held = false, raf = 0, last = 0, grab = 0;
    const box = (l) => [l.offsetLeft, l.offsetWidth];
    const draw = () => {
      const st = still.matches ? 0 : Math.min(0.3, Math.abs(v) / 2600);
      t.style.width = w + "px";
      t.style.transform = `translateX(${x}px) scale(${s * (1 + st)}, ${s * (1 - st * 0.55)})`;
    };
    const frame = (now) => {
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      const lift = held ? 1.14 : 1;
      if (still.matches) { x = goal; v = 0; s = lift; sv = 0; }
      else {
        v += (560 * (goal - x) - 26 * v) * dt; x += v * dt;
        sv += (700 * (lift - s) - 20 * sv) * dt; s += sv * dt;
      }
      draw();
      const moving = held || Math.abs(goal - x) > 0.3 || Math.abs(v) > 2 || Math.abs(lift - s) > 0.002 || Math.abs(sv) > 0.02;
      raf = moving ? requestAnimationFrame(frame) : 0;
    };
    const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
    const snap = (jump) => {
      const i = Math.max(0, inputs.findIndex((n) => n.checked));
      [goal, w] = box(labels[i]);
      if (jump) { x = goal; v = 0; draw(); } else kick();
    };
    /* goal is where the finger put the thumb; x lags behind it on the spring, so a quick tap would miss */
    const nearest = () => {
      let best = 0, d = Infinity;
      labels.forEach((l, i) => { const [a, b] = box(l), e = Math.abs(a + b / 2 - (goal + w / 2)); if (e < d) { d = e; best = i; } });
      return best;
    };
    const lo = () => Math.min(...labels.map((l) => l.offsetLeft));
    const hi = () => Math.max(...labels.map((l) => l.offsetLeft + l.offsetWidth)) - w;
    seg.addEventListener("change", () => snap(false));
    seg.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      held = true;
      seg.classList.add("held");
      seg.setPointerCapture(e.pointerId);
      const r = seg.getBoundingClientRect();
      const px = e.clientX - r.left - seg.clientLeft;
      /* grabbed outside the thumb: it jumps under the finger */
      grab = px >= x && px <= x + w ? px - x : w / 2;
      goal = Math.min(hi(), Math.max(lo(), px - grab));
      kick();
    });
    seg.addEventListener("pointermove", (e) => {
      if (!held) return;
      const r = seg.getBoundingClientRect();
      goal = Math.min(hi(), Math.max(lo(), e.clientX - r.left - seg.clientLeft - grab));
    });
    const drop = () => {
      if (!held) return;
      held = false;
      seg.classList.remove("held");
      const n = inputs[nearest()];
      if (!n.checked) { n.checked = true; n.dispatchEvent(new Event("change", { bubbles: true })); }
      n.focus({ preventScroll: true });
      snap(false);
    };
    seg.addEventListener("pointerup", drop);
    seg.addEventListener("pointercancel", drop);
    /* with the pointer captured the label never gets the click; the drop above already chose */
    seg.addEventListener("click", (e) => { if (e.detail) e.preventDefault(); });
    new ResizeObserver(() => snap(true)).observe(seg);
    return () => snap(true);
  };
  const thumbs = [];

  let dlg = null;
  const build = () => {
    dlg = document.createElement("dialog");
    dlg.className = "prefs";
    dlg.setAttribute("aria-labelledby", "prefs-title");
    const opt = (value, label) => `<label><input type="radio" name="theme" value="${value}">${label}</label>`;
    dlg.innerHTML = `<form method="dialog" class="prefs-in">
      <div><h2 id="prefs-title">${SAY.prefs}</h2><p>${SAY.prefsText}</p></div>
      <fieldset><legend>${SAY.theme}</legend><div class="seg">${opt("auto", SAY.auto)}${opt("light", SAY.light)}${opt("dark", SAY.dark)}</div></fieldset>
      <fieldset><legend>${SAY.lang}</legend><div class="seg"><label><input type="radio" name="lang" value="en">English</label><label lang="ar"><input type="radio" name="lang" value="ar">العربية</label></div></fieldset>
      <button class="prefs-go" type="submit" value="ok">${SAY.save}</button>
    </form>`;
    document.body.append(dlg);
    dlg.querySelectorAll(".seg").forEach((seg) => thumbs.push(thumb(seg)));
    const form = dlg.querySelector("form");
    /* preview the colour mode while choosing */
    form.addEventListener("change", (e) => {
      if (e.target.name !== "theme") return;
      document.dispatchEvent(new CustomEvent("themeset", { detail: e.target.value }));
    });
    form.addEventListener("submit", () => {
      const theme = form.theme.value;
      set("tsd-theme", theme === "auto" ? null : theme);
      set("tsd-prefs", "1");
      document.dispatchEvent(new CustomEvent("themeset", { detail: theme }));
      const lang = form.lang.value;
      set("tsd-lang", lang);
      if ((lang === "ar") !== AR) location.href = otherLang();
    });
    /* Escape keeps whatever is saved: put the preview back */
    dlg.addEventListener("cancel", () => {
      document.dispatchEvent(new CustomEvent("themeset", { detail: get("tsd-theme") || "auto" }));
    });
  };
  const open = () => {
    if (!dlg) build();
    const f = dlg.querySelector("form");
    f.theme.value = get("tsd-theme") || "auto";
    f.lang.value = AR ? "ar" : "en";
    dlg.showModal();
    thumbs.forEach((sync) => sync());
    dlg.querySelector(".prefs-go").focus();
  };
  document.querySelectorAll("[data-prefs-open]").forEach((b) => b.addEventListener("click", open));
  /* the header's language button: remember the choice, else the saved language would send the visitor back */
  document.querySelectorAll("[data-lang-switch]").forEach((a) => a.addEventListener("click", () => set("tsd-lang", a.dataset.langSwitch)));
})();

// The mark in the header follows the pointer with its eyes, like the big one.
(function () {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const marks = [...document.querySelectorAll(".brand svg")].map((svg) => ({
    svg, eyes: svg.querySelector(".b-eyes"), face: svg.querySelector(".b-face"),
  })).filter((m) => m.eyes && m.face);
  if (!marks.length) return;
  let frame = 0, idle = 0;
  const look = (x, y) => {
    for (const m of marks) {
      const r = m.svg.getBoundingClientRect();
      const fx = r.left + r.width * 0.42, fy = r.top + r.height * 0.58;
      const dx = Math.max(-1, Math.min(1, (x - fx) / (innerWidth * 0.4)));
      const dy = Math.max(-1, Math.min(1, (y - fy) / (innerHeight * 0.5)));
      m.eyes.style.transform = `translate(${(dx * 4).toFixed(2)}px, ${(dy * 3.5).toFixed(2)}px) rotate(${(-dx * 6).toFixed(1)}deg)`;
      m.face.style.transform = `translate(${(dx * 1.2).toFixed(2)}px, ${(dy * 0.8).toFixed(2)}px)`;
    }
  };
  addEventListener("pointermove", (e) => {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; look(e.clientX, e.clientY); });
    clearTimeout(idle);
    // back to its resting glance toward the dot after a while
    idle = setTimeout(() => marks.forEach((m) => { m.eyes.style.transform = m.face.style.transform = ""; }), 3000);
  }, { passive: true });
  marks.forEach((m) => {
    for (const el of [m.eyes, m.face]) {
      el.style.transformOrigin = "27px 37px";
      el.style.transition = "transform 260ms cubic-bezier(.2,.8,.2,1)";
    }
  });
})();

/* the top bar is clear over the hero and frosts once the page scrolls */
(() => {
  const r = document.documentElement;
  const on = () => { const s = scrollY > 8; if (s !== ("scrolled" in r.dataset)) s ? (r.dataset.scrolled = "") : delete r.dataset.scrolled; };
  addEventListener("scroll", on, { passive: true }); on();
})();

/* the world backdrop: scroll progress 0..1 as --sp (colour changes slowly down the page) */
(() => {
  if (!document.querySelector(".world")) return;
  const r = document.documentElement;
  let q = 0, max = 1;
  const measure = () => { max = Math.max(1, r.scrollHeight - innerHeight); };   // cached: read on resize/fonts/themechange/load, not per scroll
  const set = () => { q = 0; r.style.setProperty("--sp", Math.min(1, Math.max(0, scrollY / max)).toFixed(4)); };
  const remeasure = () => { measure(); set(); };
  addEventListener("scroll", () => { if (!q) q = requestAnimationFrame(set); }, { passive: true });
  addEventListener("resize", remeasure);
  addEventListener("load", remeasure);
  document.addEventListener("themechange", remeasure);
  document.fonts?.ready.then(remeasure);
  if ("ResizeObserver" in window) new ResizeObserver(remeasure).observe(document.body);
  // no point animating the backdrop in a hidden tab
  document.addEventListener("visibilitychange", () => r.toggleAttribute("data-hidden", document.hidden));
  remeasure();
})();
