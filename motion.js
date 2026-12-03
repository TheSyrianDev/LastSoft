/* One dealt moment: the turn loop draws as the section is read. The hero's
   entrance is CSS; everything else answers the pointer. */
import { animate, scroll } from "./vendor/motion.mjs";

const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const section = document.querySelector("#team");
const progress = document.querySelector(".loop-progress");

if (!reduce && section && progress) {
  try {
    document.documentElement.classList.add("motion");
    scroll(
      animate(progress, { scaleY: [0, 1] }, { ease: "linear" }),
      { target: section, offset: ["start end", "end start"] }
    );
  } catch (error) {
    document.documentElement.classList.remove("motion");
    progress.style.transform = "none";
  }
}
