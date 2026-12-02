/* The flow: what ties the page together while you scroll.
   - the mascot: it starts in the hero (live, and still interactive) and, as you
     scroll, flies and shrinks into the logo slot in the top bar, and back when
     you scroll up. It is the same live canvas (a shared element), moved into a
     fixed layer; the top-bar logo image only takes over if the mascot is not live.
   - the studio labels play in as the diorama scrolls into view.
   Everything else is plain CSS on one continuous backdrop. Browsers with CSS
   scroll-driven animations (animation-timeline: view()) drive --p and the
   reveals in home.css; elsewhere this does (html.js-story).
   Reduced motion (no html.flow-on): nothing here runs. The mascot stays in the
   hero and the normal logo shows in the top bar. If anything below throws, the
   mascot is put back in the hero and the normal logo shows. */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains("flow-on")) return;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (q) => q * q * q * (q * (q * 6 - 15) + 10);   // smootherstep

  /* the mascot flies into the logo slot */
  const slot = document.getElementById("mark-slot");
  const art = slot && slot.querySelector(".mark-art");
  let fly = null, frameMark = () => {}, sizeMark = () => {};
  const ratio = 800 / 600;   // the render fills about 75% of its square; the logo image fills all of its own
  if (art) {
    try {
      fly = document.createElement("div");
      fly.className = "fly";
      fly.setAttribute("aria-hidden", "true");
      fly.append(art);
      document.body.append(fly);
      root.classList.add("has-fly");
      const logo = () => [...document.querySelectorAll(".top .brand-mark")].find((i) => i.offsetParent) || null;
      let w = 1;
      sizeMark = () => { w = slot.offsetWidth || w; fly.style.width = fly.style.height = `${w}px`; };
      new ResizeObserver(sizeMark).observe(slot);
      sizeMark();
      frameMark = (sy, vh) => {
        const q = clamp(sy / (vh * 0.5));
        const e = ease(q);
        const from = slot.getBoundingClientRect(), L = logo();
        const lr = L ? L.getBoundingClientRect() : null;
        const toW = lr ? lr.width * ratio : from.width;
        const toX = lr ? lr.left + lr.width / 2 - toW / 2 : from.left, toY = lr ? lr.top + lr.height / 2 - toW / 2 : from.top;
        /* sideways first, then up: it reaches the logo's column before it climbs into the bar,
           so it never sweeps across the nav links */
        const ex = ease(clamp(q / 0.55)), ey = ease(clamp((q - 0.25) / 0.75)), ek = ease(clamp(q * 1.8));
        const k = (1 + (toW / w - 1) * ek);
        /* it rides the page until it is level with the logo column, then climbs straight into the bar
           from below, so it never crosses the wordmark or the nav links */
        const top0 = from.top + sy, base = top0 - sy * (1 - ex);
        const x = from.left + (toX - from.left) * ex, y = base + (toY - base) * ey;
        fly.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${k.toFixed(4)})`;
        const live = art.dataset.live !== undefined;
        root.style.setProperty("--dock", live ? "0" : clamp((e - 0.85) / 0.15).toFixed(3));
        if (q > 0.04) fly.setAttribute("data-away", ""); else fly.removeAttribute("data-away");
      };
    } catch (err) {
      if (fly) { slot.append(art); fly.remove(); fly = null; }
      root.classList.remove("has-fly");
    }
  }

  /* studio labels: fallback driver for --p when the browser has no view() timelines */
  const studio = root.classList.contains("js-story") ? document.querySelector("[data-story]") : null;
  const fallback = (vh) => {
    if (!studio) return;
    const b = studio.getBoundingClientRect();
    studio.style.setProperty("--p", clamp(((vh - b.top) - 0.1 * b.height) / (0.75 * b.height)).toFixed(4));
  };
  if (studio) {
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -12% 0px" });
    document.querySelectorAll("[data-rv]").forEach((el) => io.observe(el));
  }

  let queued = false;
  const frame = () => {
    queued = false;
    try { if (fly) frameMark(scrollY, innerHeight); } catch (err) { /* keep the page usable */ }
    fallback(innerHeight);
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", queue);
  document.addEventListener("themechange", queue);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  frame();
})();
