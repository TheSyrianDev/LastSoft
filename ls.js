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

  // The mark in the hero looks toward the pointer and blinks now and then.
  const bot = document.querySelector("[data-bot]");
  if (bot && !still) {
    const look = bot.querySelector("[data-look]");
    const eyes = bot.querySelector("[data-eyes]");
    let frame = 0;
    window.addEventListener("pointermove", (e) => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const r = bot.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width * 0.42);
        const dy = e.clientY - (r.top + r.height * 0.56);
        const d = Math.hypot(dx, dy) || 1;
        const reach = Math.min(1, d / 400);
        look.style.transform = `translate(${(dx / d) * 4 * reach}px, ${(dy / d) * 3.2 * reach}px)`;
      });
    }, { passive: true });
    const blink = () => {
      eyes.classList.remove("is-blink");
      void eyes.getBBox();
      eyes.classList.add("is-blink");
      setTimeout(blink, 2600 + Math.random() * 3800);
    };
    setTimeout(blink, 1800);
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
