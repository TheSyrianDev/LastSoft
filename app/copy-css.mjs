// The legacy React app's CSS lives in app/legacy/ (the live site no longer
// uses it); Vite's root is app/src, so copy it in before every build.
import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
for (const file of ["style.css", "themes.css"]) {
  copyFileSync(join(here, "legacy", file), join(here, "src", file));
  console.log(`copied ${file}`);
}
