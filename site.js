/* Small and boring on purpose: theme, reveals, copy. No framework, no build. */
(function () {
  "use strict";

  var root = document.documentElement;
  var button = document.querySelector(".theme-toggle");

  function paintTheme() {
    var dark = root.dataset.theme === "dark";
    if (button) {
      button.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
      button.setAttribute("title", dark ? "Switch to light theme" : "Switch to dark theme");
      var name = button.querySelector(".theme-name");
      if (name) name.textContent = dark ? "Dark" : "Light";
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", dark ? "#0b120e" : "#f2ead6");
  }

  if (button) {
    button.addEventListener("click", function () {
      var next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try {
        localStorage.setItem("lastai-site-theme", next);
      } catch (e) {}
      paintTheme();
    });
    paintTheme();
  }

  /* The menu is a small-screen panel; Escape closes it and returns focus. */
  var menu = document.querySelector(".menu-toggle");
  var nav = document.getElementById("site-nav");

  if (menu && nav) {
    var setMenu = function (open) {
      menu.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) nav.dataset.open = "true";
      else delete nav.dataset.open;
    };

    menu.addEventListener("click", function () {
      var open = menu.getAttribute("aria-expanded") !== "true";
      setMenu(open);
      if (open) {
        var first = nav.querySelector("a");
        if (first) first.focus();
      }
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) setMenu(false);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        menu.focus();
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 760) setMenu(false);
    });
  }

  /* Show which section is in view, once the reader is inside the page. */
  var sectionLinks = Array.prototype.slice.call(
    document.querySelectorAll('.site-nav a[href^="#"]')
  );
  var sections = sectionLinks
    .map(function (link) {
      return document.querySelector(link.getAttribute("href"));
    })
    .filter(Boolean);

  if (sections.length && "IntersectionObserver" in window) {
    var spy = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          sectionLinks.forEach(function (link) {
            if (link.getAttribute("href") === "#" + entry.target.id) {
              link.setAttribute("aria-current", "true");
            } else {
              link.removeAttribute("aria-current");
            }
          });
        });
      },
      { rootMargin: "-30% 0px -60% 0px", threshold: 0 }
    );
    sections.forEach(function (section) {
      spy.observe(section);
    });
  }

  /* If the 3D canvas is removed, put the drawing back instead of leaving a hole. */
  var stage = document.querySelector(".plate-stage");
  if (stage && "MutationObserver" in window) {
    new MutationObserver(function () {
      if (!stage.querySelector(".stage-canvas")) {
        stage.classList.remove("is-3d", "is-rendered");
      }
    }).observe(stage, { childList: true });
  }

  /* Reveal once, then stop watching. The CSS only hides things when JS is on. */
  var targets = document.querySelectorAll("[data-reveal]");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (reduce) {
    var schematic = document.querySelector(".schematic");
    if (schematic && typeof schematic.pauseAnimations === "function") schematic.pauseAnimations();
  }

  if (reduce || !("IntersectionObserver" in window)) {
    targets.forEach(function (el) {
      el.classList.add("in");
    });
  } else {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          var siblings = el.parentElement ? Array.prototype.slice.call(el.parentElement.children) : [];
          var index = Math.max(0, siblings.indexOf(el));
          el.style.transitionDelay = Math.min(index * 55, 220) + "ms";
          el.classList.add("in");
          observer.unobserve(el);
        });
      },
      { rootMargin: "0px 0px -10% 0px", threshold: 0.05 }
    );
    targets.forEach(function (el) {
      observer.observe(el);
    });
  }

  /* Copy the command block; fall back to selecting it. */
  document.querySelectorAll(".copy").forEach(function (copy) {
    copy.addEventListener("click", function () {
      var value = copy.dataset.copy || "";
      var done = function () {
        copy.textContent = "Copied";
        copy.dataset.copied = "true";
        setTimeout(function () {
          copy.textContent = "Copy";
          delete copy.dataset.copied;
        }, 1800);
      };
      var fallback = function () {
        copy.textContent = "Select it";
        var pre = copy.closest(".cmd") && copy.closest(".cmd").querySelector("code");
        if (pre && window.getSelection) {
          var range = document.createRange();
          range.selectNodeContents(pre);
          window.getSelection().removeAllRanges();
          window.getSelection().addRange(range);
        }
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(done, fallback);
      } else {
        fallback();
      }
    });
  });
})();
