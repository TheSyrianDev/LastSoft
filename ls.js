// Small behaviour for the Last AI site: the narrow-screen menu, the
// node-by-node reveal of the flow diagram, and copy buttons on code blocks.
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

  // Reveal: the diagram's five stops appear in order, once.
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
