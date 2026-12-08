// The release files are resolved at load time so the buttons never point at a
// version that has been replaced. If GitHub's API refuses (rate limit, offline),
// every button falls back to the release page it already links to.

const REPO = "TheSyrianDev/LastAI";
const API = `https://api.github.com/repos/${REPO}/releases?per_page=1`;

// The Omarchy package is its own build, so the plain Arch package must not match
// it: both end in .pkg.tar.zst and only the name separates them.
const MATCH = {
  appimage: (n) => n.endsWith(".AppImage"),
  deb: (n) => n.endsWith("amd64.deb"),
  rpm: (n) => n.endsWith("-x86_64.rpm"),
  omarchy: (n) => n.includes("-omarchy-") && n.endsWith(".pkg.tar.zst"),
  pkg: (n) => n.endsWith(".pkg.tar.zst") && !n.includes("omarchy"),
  zip: (n) => n.endsWith(".zip") && n.includes("windows"),
  mac: (n) => (n.endsWith(".zip") && n.includes("macos")) || n.endsWith(".dmg"),
};

function bytes(n) {
  if (!n) return "";
  const mb = n / 1e6;
  return `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

function formatDate(iso) {
  if (!iso) return T("unknown", "غير معروف");
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return T("unknown", "غير معروف");
  return d.toLocaleDateString(AR ? "ar-SY-u-nu-latn" : undefined, { day: "numeric", month: "short", year: "numeric" });
}

function detectOS() {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  if (/Windows/i.test(ua)) return "windows";
  if (/Mac OS X|Macintosh/i.test(ua)) return "macos";
  if (/Linux|X11/i.test(ua)) return "linux";
  return "other";
}

const AR = document.documentElement.lang === "ar";
const T = (en, ar) => (AR ? ar : en);

const OS_LABEL = {
  linux: T("Linux · the script checks your distribution", "لينكس · السكربت يتعرّف على توزيعتك"),
  windows: "Windows",
  macos: "macOS",
  android: T("Android: no build for this", "أندرويد: لا نسخة له"),
  other: T("Unrecognised system", "نظام غير معروف"),
};

function markSystem() {
  const os = detectOS();
  document.body.dataset.os = os;

  const out = document.getElementById("detect-os");
  if (out) out.textContent = OS_LABEL[os] ?? os;

  const row = document.querySelector(`.dl-row[data-os="${os}"]`);
  if (row) {
    row.dataset.detected = "true";
    const flag = row.querySelector("[data-flag-for]");
    if (flag) {
      flag.textContent = T("your system", "نظامك");
      flag.dataset.detected = "true";
    }
  }
}

async function release() {
  const versionOut = document.getElementById("detect-version");
  const dateOut = document.getElementById("detect-date");

  let rel;
  try {
    const response = await fetch(API, { headers: { Accept: "application/vnd.github+json" } });
    if (!response.ok) throw new Error(String(response.status));
    const list = await response.json();
    rel = list?.[0];
  } catch {
    if (versionOut) versionOut.textContent = T("on the release page", "في صفحة الإصدار");
    if (dateOut) dateOut.textContent = T("unknown", "غير معروف");
    return;
  }

  if (!rel?.assets) return;

  if (versionOut) versionOut.textContent = (rel.tag_name ?? "").replace(/^v/, "");
  if (dateOut) dateOut.textContent = formatDate(rel.published_at);

  for (const [key, matches] of Object.entries(MATCH)) {
    const asset = rel.assets.find((a) => matches(a.name));
    if (!asset) continue;

    const link = document.querySelector(`a[data-asset="${key}"]`);
    if (!link) continue;

    link.href = asset.browser_download_url;
    const size = bytes(asset.size);
    if (size) {
      const tag = document.createElement("span");
      tag.className = "dl-size";
      tag.textContent = size;
      link.append(" ", tag);
    }
    link.setAttribute("download", "");
  }
}

function copies() {
  for (const button of document.querySelectorAll(".copy")) {
    button.addEventListener("click", async () => {
      const holder = button.closest(".cmd");
      const value = holder?.dataset.copy ?? "";
      try {
        await navigator.clipboard.writeText(value);
        button.textContent = T("Copied", "نُسخ");
        button.dataset.copied = "true";
        setTimeout(() => {
          button.textContent = T("Copy", "نسخ");
          delete button.dataset.copied;
        }, 1800);
      } catch {
        button.textContent = T("Select it", "حدّده");
        window.getSelection?.()?.selectAllChildren(holder.querySelector("code"));
      }
    });
  }
}

markSystem();
release();
copies();
