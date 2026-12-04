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
  let fly = null, frameMark = () => {}, sizeMark = () => {}, refreshMark = () => {};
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
      let slotR = null;   // hero slot rect in page coords, cached; refreshed on resize/fonts/themechange
      sizeMark = () => {
        w = slot.offsetWidth || w; fly.style.width = fly.style.height = `${w}px`;
        const r = slot.getBoundingClientRect();
        slotR = { left: r.left + scrollX, top: r.top + scrollY, width: r.width };
      };
      refreshMark = sizeMark;
      new ResizeObserver(sizeMark).observe(slot);
      sizeMark();
      frameMark = (q) => {
        const e = ease(q);
        if (!slotR) sizeMark();
        const from = { left: slotR.left - scrollX, top: slotR.top - scrollY, width: slotR.width }, L = logo();
        const lr = L ? L.getBoundingClientRect() : null;
        const toW = lr ? lr.width * ratio : from.width;
        const toX = lr ? lr.left + lr.width / 2 - toW / 2 : from.left, toY = lr ? lr.top + lr.height / 2 - toW / 2 : from.top;
        /* up first, then along the top edge, then it shrinks into the mark slot: the climb happens while
           the headline fades, the glide happens above the page, and the word lands after it */
        const ey = ease(clamp(q / 0.4)), ex = ease(clamp((q - 0.12) / 0.5)), ek = ease(clamp(q / 0.55));
        const k = (1 + (toW / (from.width || w || 1) - 1) * ek);
        const x = from.left + (toX - from.left) * ex, y = from.top + (toY - from.top) * ey;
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

  /* the hero's "last AI" flies into the top bar's wordmark slot (wide screens only) */
  const hword = document.querySelector(".hero .h-word");
  const bword = document.querySelector(".top .b-word");
  const wide = matchMedia("(min-width: 761px)");
  let wfly = null, wordOn = false;
  const textRect = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect(); };
  if (fly && hword && bword && root.classList.contains("wf")) {
    try {
      wfly = document.createElement("div");
      wfly.className = "fly-word";
      wfly.setAttribute("aria-hidden", "true");
      wfly.append(hword.cloneNode(true));
      document.body.append(wfly);
    } catch (err) { if (wfly) wfly.remove(); wfly = null; }
  }
  /* The bar's links sit centred while the hero is in view and slide to their
     own place as you scroll down (the portfolio's mechanism). The shift is
     layout-only: offsetLeft ignores any transform a frame puts on the group. */
  const navBar = document.querySelector(".top-in");
  const navLinks = document.querySelector(".top-nav");
  let navShift = 0;
  const spaceNav = () => {
    if (!navBar || !navLinks) return;
    navShift = (navBar.clientWidth - navLinks.offsetWidth) / 2 - (navLinks.offsetLeft - navBar.offsetLeft);
  };
  spaceNav();
  addEventListener("resize", spaceNav);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(spaceNav);

  const setWord = () => {
    const on = !!wfly && wide.matches;
    root.classList.toggle("wf", on); root.classList.toggle("wf-live", on);
    if (wfly) wfly.hidden = !on;
    wordOn = on;
    if (!on) for (const v of ["--dockw", "--hf"]) root.style.removeProperty(v);
    if (!on && navLinks) navLinks.style.transform = "";
  };
  setWord();
  wide.addEventListener("change", () => { setWord(); wm = null; queue(); });
  if (!wfly) root.classList.remove("wf", "wf-live");
  /* rects are read once here (page coords for the hero word, viewport coords for the sticky bar word),
     not every frame; refreshed on resize, fonts.ready and themechange */
  let wm = null;
  const measureWord = () => {
    if (!wfly || !wordOn) { wm = null; return; }
    const cs = getComputedStyle(hword);
    wfly.style.fontSize = cs.fontSize;
    wfly.style.color = cs.color;
    const fr = textRect(hword), tr = textRect(bword);
    wm = { fl: fr.left + scrollX, ft: fr.top + scrollY, fw: fr.width, fh: fr.height, tl: tr.left, tt: tr.top, tw: tr.width, th: tr.height };
  };
  const frameWord = (q) => {
    if (!wm) measureWord();
    if (!wm) return;
    const ew = ease(clamp((q - 0.3) / 0.7));
    const sx = 1 + (wm.fw ? wm.tw / wm.fw - 1 : 0) * ew, sy = 1 + (wm.fh ? wm.th / wm.fh - 1 : 0) * ew;
    const fx = wm.fl - scrollX, fy = wm.ft - scrollY;
    const x = fx + (wm.tl - fx) * ew, y = fy + (wm.tt - fy) * ew;
    wfly.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    root.style.setProperty("--dockw", clamp((q - 0.9) / 0.1).toFixed(3));
    root.style.setProperty("--hf", clamp(q / 0.3).toFixed(3));
  };

  /* studio labels: fallback driver for --p when the browser has no view() timelines */
  const studio = root.classList.contains("js-story") ? document.querySelector("[data-story]") : null;
  let studioR = null;   // page-coords rect, cached
  const fallback = (vh) => {
    if (!studio) return;
    if (!studioR) { const b = studio.getBoundingClientRect(); studioR = { top: b.top + scrollY, height: b.height }; }
    const top = studioR.top - scrollY;
    studio.style.setProperty("--p", clamp(((vh - top) - 0.1 * studioR.height) / (0.75 * studioR.height || 1)).toFixed(4));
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
    const q = clamp(scrollY / (innerHeight * 0.45));
    if (navLinks) {
      if (root.classList.contains("wf")) {
        const e = q * q * q * (q * (q * 6 - 15) + 10);   // smootherstep
        navLinks.style.transform = `translate3d(${(navShift * (1 - e)).toFixed(2)}px, 0, 0)`;
      } else {
        navLinks.style.transform = "";
      }
    }
    try { if (fly) frameMark(q); } catch (err) { /* keep the page usable */ }
    try { if (wfly && wordOn) frameWord(q); } catch (err) { wfly.remove(); wfly = null; setWord(); }
    fallback(innerHeight);
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  addEventListener("scroll", queue, { passive: true });
  const refresh = () => { wm = null; studioR = null; refreshMark(); spaceNav(); queue(); };
  addEventListener("resize", refresh);
  document.addEventListener("themechange", refresh);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
  addEventListener("load", refresh);
  /* late layout shifts (images, fonts, wrapping) invalidate the cached rects */
  { const ro = new ResizeObserver(refresh); ro.observe(document.body); if (slot) ro.observe(slot); const h1 = hword && hword.closest("h1"); if (h1) ro.observe(h1); }
  root.classList.contains("wf") && root.classList.add("wf-live");
  frame();
})();
