import { store } from "./storage.js";
import { api } from "./api.js";
import { Player, TRANS_AUDIO, transAudioFolder } from "./player.js";
import { t as i18nT } from "./i18n.js";
const t = i18nT || window.t || ((key, fallback) => fallback || key);
/* =====================================================
   ICONS (inline SVG, stroke-based, currentColor)
   ===================================================== */
const ICONS = {
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
  bookmark: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>`,
  bookmarkFilled: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z"/></svg>`,
  play: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l11-7z"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>`,
  prev: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M18 6v12L9 12z"/><rect x="6" y="6" width="2" height="12"/></svg>`,
  next: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6v12l9-6z"/><rect x="16" y="6" width="2" height="12"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  menu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/></svg>`,
  close: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="5" x2="19" y2="19"/><line x1="19" y1="5" x2="5" y2="19"/></svg>`,
  user: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>`,
  volume: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9v6h4l5 5V4l-5 5H5z"/><path d="M17 9a4 4 0 0 1 0 6"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6"/></svg>`,
  tafsir: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="9" y1="12" x2="15" y2="12"/></svg>`,
};

/* =====================================================
   STATE
   ===================================================== */
const state = {
  surahs: [],
  quran: {},
  audio: {},
  user: null,
  authChecked: false,
  bookmarks: [], // [{id?, surahNumber, surahName, ayahNumber, createdAt}]
  translationBookmarks: [],
  extraBookmarks: [], // extra_bookmarks rows from API for signed-in users
  qmBookmarks: [], // word_by_word bookmarks from API for signed-in users
  progress: null, // {surahNumber, ayahNumber}
  route: { name: "home" },
};

let player = null;
const app = document.getElementById("app");

/* =====================================================
   DATA LOADING
   ===================================================== */
// Remove the Bismillah from the start of ayah 1 (the app shows it once as a banner instead).
function stripLeadingBismillah(text) {
  const parts = String(text).split(" ");
  const base = (parts[0] || "").replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "");
  return base === "بسم" && parts.length > 4 ? parts.slice(4).join(" ").trim() : text;
}

// Keep waqf signs (words with no letters) attached to the word before them.
function mergeWaqfSigns(tokens) {
  const out = [];
  let lead = ""; // a sign at the very start of an ayah (like the hizb sign) joins the first word
  tokens.forEach((t) => {
    if (!/[\u0621-\u064A\u0671-\u06D3]/.test(t)) {
      if (out.length) out[out.length - 1] += " " + t;
      else lead = lead ? lead + " " + t : t;
    } else {
      out.push(lead ? lead + " " + t : t);
      lead = "";
    }
  });
  return out;
}

// The "ع" sign for an ayah where a ruku ends (data comes from js/data/rukus.json).
function rukuMarkHtml(surah, ayah) {
  const list = (state.rukus && state.rukus[String(surah)]) || [];
  return list.includes(Number(ayah)) ? '<span class="ruku-mark" title="Ruku">ع</span>' : "";
}

async function loadData() {
  const [surahs, quran, audio, rukus] = await Promise.all([
    fetch("js/data/surahs.json").then((r) => r.json()),
    fetch("js/data/quran.json").then((r) => r.json()),
    fetch("js/data/audio.json").then((r) => r.json()),
    fetch("js/data/rukus.json").then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
  ]);
  Object.keys(quran).forEach((k) => {
    if (k === "1" || k === "9" || !quran[k][0]) return;
    quran[k][0].text = stripLeadingBismillah(quran[k][0].text);
  });
  state.surahs = surahs;
  state.quran = quran;
  state.audio = audio;
  state.rukus = rukus;
}

async function loadUserState() {
  try {
    const me = await api.me();
    state.user = me.user;
  } catch (e) {
    state.user = null;
  }
  state.authChecked = true;
  await refreshBookmarksAndProgress();
}

async function refreshBookmarksAndProgress() {
  if (state.user) {
    try {
      const b = await api.getBookmarks();
      state.bookmarks = b.bookmarks || [];
      const extra = Array.isArray(b.extraBookmarks) ? b.extraBookmarks : [];
      state.extraBookmarks = extra;

      state.translationBookmarks = extra
        .filter((item) => item.bookmarkType === "translation_surah" || item.bookmarkType === "translation_parah")
        .map((item) => ({
          id: item.id,
          storageTable: "extra",
          surahNumber: Number(item.surahNumber),
          ayahNumber: Number(item.ayahNumber),
          mode: item.bookmarkType === "translation_parah" ? "para" : "surah",
          modeId: item.bookmarkType === "translation_parah" ? Number(item.parahNumber) : Number(item.surahNumber),
          createdAt: item.createdAt ? new Date(item.createdAt).getTime() : Date.now(),
        }));

      state.qmBookmarks = extra
        .filter((item) => item.bookmarkType === "word_by_word")
        .map((item) => ({
          id: item.id,
          storageTable: "extra",
          surahNumber: Number(item.surahNumber),
          surahName: item.surahName,
          ayahNumber: Number(item.ayahNumber),
          parahNumber: item.parahNumber != null ? Number(item.parahNumber) : null,
          createdAt: item.createdAt || new Date().toISOString(),
        }));
    } catch (e) {
      state.bookmarks = [];
      state.extraBookmarks = [];
      state.translationBookmarks = [];
      state.qmBookmarks = [];
    }
    try {
      const p = await api.getProgress();
      state.progress = p.progress || null;
    } catch (e) {
      state.progress = null;
    }
  } else {
    state.extraBookmarks = [];
    state.qmBookmarks = [];
    state.bookmarks = store.getGuestBookmarks();
    state.translationBookmarks = store.getGuestTranslationBookmarks ? store.getGuestTranslationBookmarks() : [];
    state.progress = store.getGuestProgress();
  }
}

/* =====================================================
   BOOKMARK HELPERS
   ===================================================== */
function isBookmarked(surahNumber, ayahNumber) {
  return state.bookmarks.some((b) => b.surahNumber === surahNumber && b.ayahNumber === ayahNumber);
}

async function toggleBookmark(surahNumber, surahName, ayahNumber) {
  // GUARD 1: Block object payloads marked as translation
  if (typeof surahNumber === "object" && surahNumber !== null) {
    if (surahNumber.source === "translation") return;
    ayahNumber = surahNumber.ayahNumber;
    surahName = surahNumber.surahName;
    surahNumber = surahNumber.surahNumber;
  }

  // GUARD 2: Block execution if currently in translation view or clicked inside translation container
  if (
    window.location.hash.includes("/translation") || 
    (document.activeElement && document.activeElement.closest(".btn-bookmark-trans")) ||
    surahName === "translation"
  ) {
    return;
  }

  const existing = state.bookmarks.find((b) => b.surahNumber === surahNumber && b.ayahNumber === ayahNumber);
  if (state.user) {
    try {
      if (existing) {
        await api.removeBookmark(existing.id);
      } else {
        await api.addBookmark(surahNumber, surahName, ayahNumber);
      }
      await refreshBookmarksAndProgress();
    } catch (e) {
      toast("Couldn't update your bookmark. Please try again.", "error");
      return;
    }
  } else {
    let list = store.getGuestBookmarks();
    if (existing) {
      list = list.filter((b) => !(b.surahNumber === surahNumber && b.ayahNumber === ayahNumber));
    } else {
      list.push({ id: `${surahNumber}:${ayahNumber}`, surahNumber, surahName, ayahNumber, createdAt: new Date().toISOString() });
    }
    store.setGuestBookmarks(list);
    state.bookmarks = list;
  }
  // render(); // Prevent global re-render from jumping position
}

async function saveProgress(surahNumber, ayahNumber) {
  state.progress = { surahNumber, ayahNumber, updatedAt: new Date().toISOString() };
  if (state.user) {
    try {
      await api.setProgress(surahNumber, ayahNumber);
    } catch (e) {
      /* non-fatal */
    }
  } else {
    store.setGuestProgress(state.progress);
  }
}

// Quran-with-Translation reading position tracker
function saveTranslationProgress(mode, number, surahNumber, ayahNumber) {
  if (!surahNumber || !ayahNumber) return;
  store.setTranslationProgress({
    mode: mode === "para" ? "para" : "surah",
    number: Number(number),
    surahNumber: Number(surahNumber),
    ayahNumber: Number(ayahNumber),
    updatedAt: new Date().toISOString(),
  });
}

/* =====================================================
   TOASTS
   ===================================================== */
function toast(message, type = "info") {
  const host = document.getElementById("toast-host");
  const el = document.createElement("div");
  el.className = `toast toast--${type}`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

/* =====================================================
   ROUTER
   ===================================================== */
function parseHash() {
  const hash = location.hash.replace(/^#\/?/, "");
  const [name, param, sub] = hash.split("/");
  if (!name) return { name: "home" };
  if (name === "translation" && !param) {
    return { name: "translation-home" };
  }
  if (name === "translation" && param) {
    return { 
      name: "translation", 
      mode: param || "surah", 
      number: sub ? parseInt(sub, 10) : 1 
    };
  }
  if (name === "surah" && param) return { name: "surah", number: parseInt(param, 10), ayah: sub ? parseInt(sub, 10) : null };
  if (name === "para" && param) return { name: "para", number: parseInt(param, 10) };
  if (name === "quran") return { name: "quran", number: param ? parseInt(param, 10) : 1, ayah: sub ? parseInt(sub, 10) : null }; // Quran word-by-word mode
  if (name === "bookmarks") return { name: "bookmarks" };
  if (name === "direction") return { name: "direction" };
  if (name === "settings") return { name: "settings" };
  if (name === "account") return { name: "account" };
  if (name === "rules") return { name: "rules" };
  return { name: "home" };
}

function navigate(path) {
  location.hash = path;
}

window.addEventListener("hashchange", () => {
  state.route = parseHash();
  render();
  window.scrollTo({ top: 0 });
});

/* =====================================================
   AYAH JUMP (top-bar search pill)
   ===================================================== */
function isAyahJumpRoute(r = state.route || {}) {
  return (
    r.name === "surah" ||
    r.name === "para" ||
    (r.name === "translation" && (r.mode === "surah" || r.mode === "para"))
  );
}

function getAyahRows() {
  const r = state.route || {};
  return Array.from(
    document.querySelectorAll(
      r.name === "translation" ? "#translation-content .translation-row" : "#ayah-list .ayah"
    )
  );
}

function jumpToAyahNumber(raw) {
  const text = String(raw ?? "").trim();
  if (!/^\d+$/.test(text)) return false;

  const n = parseInt(text, 10);
  const rows = getAyahRows();
  const total = rows.length;
  if (!total || n < 1 || n > total) return false;

  const r = state.route || {};
  const isTrans = r.name === "translation";
  const isSurah = r.name === "surah" || r.mode === "surah";

  const el =
    (isSurah && document.getElementById(isTrans ? `trans-ayah-${n}` : `ayah-${n}`)) ||
    rows[n - 1];
  if (!el) return false;

  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const cls = isTrans ? "ayah-highlight" : "is-target";
  el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), isTrans ? 3500 : 2600);
  return true;
}

// Global Scroll-to-Top Button Handler (Survives theme toggles and shell re-renders)
  if (!window.__scrollTopWired) {
    window.__scrollTopWired = true;

    window.addEventListener("scroll", () => {
      const btn = document.getElementById("scroll-top-btn");
      if (!btn) return;
      const route = (state.route && state.route.name) || "home";
      const onListPage = route === "home" || route === "translation-home";
      btn.classList.toggle("is-visible", onListPage && window.scrollY > 150);
    }, { passive: true });

    document.addEventListener("click", (e) => {
      const btn = e.target.closest("#scroll-top-btn");
      if (btn) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

/* =====================================================
   RENDER: SHELL (header + view mount)
   ===================================================== */
function renderShell() {
  const theme = store.getTheme();
  document.getElementById("app").setAttribute("data-theme", theme);

 const ayahJumpHtml = isAyahJumpRoute()
    ? `<label class="ayah-jump" id="ayah-jump" title="Jump to ayah">
          <span class="ayah-jump__icon">${ICONS.search}</span>
          <input type="number" id="ayah-jump-input" class="ayah-jump__input" inputmode="numeric" min="1" step="1" placeholder="Ayah" aria-label="Jump to ayah number" autocomplete="off">
        </label>`
    : "";

  app.innerHTML = `
    <header class="site-header">
      <a href="#/" class="brand"><span class="brand__mark">☾</span> Quran</a>
      <nav class="main-nav" id="main-nav">
        <a href="#/" data-route="home">Home</a>
        <a href="#/translation" data-route="translation">Translated Quran</a>
        <a href="#/bookmarks" data-route="bookmarks">Bookmarks</a>
        <a href="#/direction" data-route="direction">Direction & Prayers</a>
        <a href="#/settings" data-route="settings">Settings</a>
      </nav>
      <div class="header-actions">
        ${ayahJumpHtml}
        <button class="icon-btn" id="theme-toggle" aria-label="Toggle dark mode">${theme === "dark" ? ICONS.sun : ICONS.moon}</button>
        <button class="icon-btn" id="account-btn" aria-label="Account">${ICONS.user}</button>
        <button class="icon-btn nav-toggle" id="nav-toggle" aria-label="Menu">${ICONS.menu}</button>
      </div>
    </header>
    <main class="view" id="view"></main>
    <footer class="site-footer">Default Recitation by Maher Al-Muaiqly · Text: Uthmani script</footer>
    <div class="player glass" id="player-bar"></div>
    <button class="scroll-top-btn" id="scroll-top-btn" aria-label="Scroll to top">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>
    </button>
  `;

  document.getElementById("theme-toggle").addEventListener("click", () => {
  const currentScroll = window.scrollY;
  const next = store.getTheme() === "dark" ? "light" : "dark";
  store.setTheme(next);

  // Update theme dynamically on #app without wiping the DOM
  const appEl = document.getElementById("app");
  if (appEl) appEl.setAttribute("data-theme", next);

  // Update theme toggle icon
  const toggleBtn = document.getElementById("theme-toggle");
  if (toggleBtn) {
    toggleBtn.innerHTML = next === "dark" ? ICONS.sun : ICONS.moon;
  }

  // Settings page: redraw it so the Light/Dark slider follows this button
  if (document.getElementById("theme-segmented")) renderView();

  // Instantly preserve exact scroll position (prevents fallback jumps to old bookmarks/read Ayahs)
  window.scrollTo({
    top: currentScroll,
    behavior: "instant"
  });
});

  document.getElementById("nav-toggle").addEventListener("click", () => {
    document.getElementById("main-nav").classList.toggle("is-open");
  });
  document.getElementById("account-btn").addEventListener("click", () => {
    if (state.user) navigate("/account");
    else openAuthModal();
  });
  document.querySelectorAll("#main-nav a").forEach((a) => {
    a.addEventListener("click", () => document.getElementById("main-nav").classList.remove("is-open"));
  });

  // Ayah jump pill (only exists on Surah / Parah pages)
  const jumpInput = document.getElementById("ayah-jump-input");
  if (jumpInput) {
    let lastJump = 0;
    const runJump = () => {
      if (Date.now() - lastJump < 400) return; 
      if (jumpToAyahNumber(jumpInput.value)) {
        lastJump = Date.now();
        jumpInput.blur();
        jumpInput.value = "";
      }
    };
    jumpInput.addEventListener("focus", () => {
      const total = getAyahRows().length;
      if (total) {
        jumpInput.max = total;
        jumpInput.placeholder = `1–${total}`;
      }
    });
    jumpInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); runJump(); }
    });
    jumpInput.addEventListener("change", runJump);
  }

  renderPlayerBar();
}


/* =====================================================
   RENDER: PLAYER BAR
   ===================================================== */
function renderPlayerBar() {
  const bar = document.getElementById("player-bar");
  bar.innerHTML = `
    <div class="player__meta">
      <div class="player__surah" id="player-surah">Nothing playing</div>
      <div class="player__reciter" id="player-reciter">Maher Al-Muaiqly</div>
    </div>
    <div class="player__controls">
      <button class="player__skipbtn" id="player-prev" aria-label="Previous surah">${ICONS.prev}</button>
      <button class="player__playbtn" id="player-toggle" aria-label="Play">${ICONS.play}</button>
      <button class="player__skipbtn" id="player-next" aria-label="Next surah">${ICONS.next}</button>
    </div>
    <div class="player__progress">
      <span class="player__time" id="player-current">0:00</span>
      <input type="range" min="0" max="100" value="0" class="player__seek" id="player-seek" aria-label="Seek">
      <span class="player__time" id="player-duration">0:00</span>
    </div>
    <div class="player__volume-wrap">
      <span aria-hidden="true">${ICONS.volume}</span>
      <input type="range" min="0" max="1" step="0.05" class="player__volume" id="player-volume" aria-label="Volume">
    </div>
    <div class="player__status" id="player-status"></div>
  `;

  document.getElementById("player-toggle").addEventListener("click", () => player.toggle());
  document.getElementById("player-prev").addEventListener("click", () => player.prev());
  document.getElementById("player-next").addEventListener("click", () => player.next());
  const seek = document.getElementById("player-seek");
  seek.addEventListener("input", (e) => player.seekPercent(Number(e.target.value)));
  const vol = document.getElementById("player-volume");
  vol.value = store.getVolume();
  vol.addEventListener("input", (e) => player.setVolume(Number(e.target.value)));

  player.onUpdate((s) => {
    const barEl = document.getElementById("player-bar");
    if (s.surah) barEl.classList.add("is-visible");
    const meta = player.currentSurahMeta();
    document.getElementById("player-surah").textContent = meta ? `${meta.number}. ${meta.name}` : "Nothing playing";
    document.getElementById("player-reciter").textContent = s.reciter;
    document.getElementById("player-toggle").innerHTML = s.playing ? ICONS.pause : ICONS.play;
    document.getElementById("player-toggle").setAttribute("aria-label", s.playing ? "Pause" : "Play");
    document.getElementById("player-current").textContent = s.currentLabel;
    document.getElementById("player-duration").textContent = s.durationLabel;
    const pct = s.duration ? (s.currentTime / s.duration) * 100 : 0;
    document.getElementById("player-seek").value = pct;
    document.getElementById("player-status").textContent = s.loading ? "Loading…" : s.error ? "" : "";
    if (s.error) toast(s.error, "error");
  });
}
 function renderParahList() {
  const container = document.getElementById("surah-list-container");
  if (!container) return;

  if (!state.parahs || state.parahs.length === 0) {
    container.innerHTML = '<div class="empty-state">No parahs found.</div>';
    return;
  }

  const query = (state.searchQuery || "").toLowerCase().trim();
  const filtered = state.parahs.filter((p) => {
    const numMatch = p.number.toString().includes(query);
    const nameMatch = (p.name || "").toLowerCase().includes(query);
    return numMatch || nameMatch;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">No parahs match your search.</div>`;
    return;
  }

  const list = (typeof window !== "undefined" && window.store && window.store.getTranslationBookmarks ? window.store.getTranslationBookmarks() :
                (typeof window !== "undefined" && window.store && window.store.getGuestTranslationBookmarks ? window.store.getGuestTranslationBookmarks() : null)) ||
                state.translationBookmarks ||
                JSON.parse(localStorage.getItem("translationBookmarks") || "[]");

  container.innerHTML = filtered
    .map((p) => {
      const hasTransBookmark = Array.isArray(list) && list.some((b) => {
        const sNum = Number(b.surahNumber || b.surah);
        const mId = Number(b.modeId || b.id || sNum);
        const matchMode = mId === Number(p.number) && b.mode === "para";
        const matchSurahRange = p.start && p.end && sNum >= Number(p.start.surah) && sNum <= Number(p.end.surah);
        return matchMode || matchSurahRange;
      });

      const bookmarkDotHtml = hasTransBookmark
        ? `<span class="trans-bookmark-dot" title="Translation bookmark saved"></span>`
        : "";

      return `
        <a href="#/para/${p.number}" class="surah-card">
          <div class="surah-card__number">${p.number}</div>
          <div class="surah-card__info">
            <div class="surah-card__name">${p.name} ${bookmarkDotHtml}</div>
            <div class="surah-card__meta">Surah ${p.start.surah}:${p.start.ayah} - Surah ${p.end.surah}:${p.end.ayah}</div>
          </div>
        </a>
      `;
    })
    .join("");
}
function renderSurahList() {
  const container = document.getElementById("surah-list-container");
  if (!container) return;

  if (!state.surahs || state.surahs.length === 0) {
    container.innerHTML = `<div class="empty-state">No surahs found.</div>`;
    return;
  }

  const query = (state.searchQuery || "").toLowerCase().trim();
  const filtered = state.surahs.filter((s) => {
    const numMatch = s.number.toString().includes(query);
    const nameMatch = (s.name || "").toLowerCase().includes(query);
    const englishMatch = (s.englishName || "").toLowerCase().includes(query);
    return numMatch || nameMatch || englishMatch;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="empty-state">${t("home.noResults", "No surahs match your search.")}</div>`;
    return;
  }

  container.innerHTML = filtered
  .map((s) => {
    // Check all possible bookmark stores & local storage fallback
    const list = (typeof window !== "undefined" && window.store && window.store.getTranslationBookmarks ? window.store.getTranslationBookmarks() : null) ||
                 (typeof window !== "undefined" && window.store && window.store.getGuestTranslationBookmarks ? window.store.getGuestTranslationBookmarks() : null) ||
                 state.translationBookmarks || 
                 JSON.parse(localStorage.getItem("translationBookmarks") || "[]");

    const hasTransBookmark = Array.isArray(list) && list.some(
      (b) => Number(b.surahNumber || b.surah) === Number(s.number)
    );

    const bookmarkDotHtml = hasTransBookmark
      ? `<span class="trans-bookmark-dot" title="Translation bookmark saved"></span>`
      : "";

    return `
      <a href="#/surah/${s.number}" class="surah-card">
        <div class="surah-card__number">${s.number}</div>
        <div class="surah-card__info">
          <div class="surah-card__name">${s.englishName} ${bookmarkDotHtml}</div>
          <div class="surah-card__meta">${s.englishNameTranslation} • ${s.numberOfAyahs} Ayahs</div>
        </div>
        <div class="surah-card__arabic">${s.name}</div>
      </a>
    `;
  })
  .join("");
}
/* =========================================================
   RENDER: HOME
   ========================================================= */
function renderHome() {
  const totalSurahs = state.surahs.length;
  const totalParahs = 30;
  const progress = state.progress;
  const progressSurah = progress ? state.surahs.find((s) => s.number === progress.surahNumber) : null;
  const parahResume = progressSurah ? getParahResume() : null;

  // Mode toggle state (surah vs para)
  const browseMode = localStorage.getItem("quran.browseMode") || "surah";
  const isPara = browseMode === "para";

  // Dynamic titles and translations
  const titleText = isPara ? t("home.allParahs", "All Parahs") : t("home.allSurahs", "All Surahs");
  const subText = isPara ? t("home.subtextParahs", "Tap any parah to start reading and listening.") : t("home.subtextSurahs", "Tap any surah to start reading and listening.");
  const toggleBtnText = isPara ? t("home.surahsShort", "Surahs") : t("home.parahsShort", "Parahs");
  const searchPlaceholder = isPara ? t("home.searchParaPlaceholder", "Search by parah number...") : t("home.searchSurahPlaceholder", "Search by name or number...");

  const view = document.getElementById("view");
  view.innerHTML = `
    <section class="hero">
      <div class="hero__kicker">${t("home.kicker", "The Noble Qur'an")}</div>
      <h1 class="hero__title">${t("home.title", "Quran")}</h1>
      <p class="hero__subtitle">${t("home.subtitle", "Read, listen, and continue your journey through the Qur'an.")}</p>
       <div class="hero__actions">
  <button class="btn btn--primary" id="cta-browse">${isPara ? t("home.browseParahs", "Browse Parahs (Juz)") : t("home.browseSurahs", "Browse Surahs")}</button>
  <button class="btn btn--ghost" id="cta-bookmarks-home">${t("home.bookmarks", "Bookmarks")}</button>
</div>
${homeTransCard()}
      <div class="stat-row">
        <div><strong>${isPara ? totalParahs : totalSurahs}</strong> ${isPara ? t("home.totalParahs", "Total Parahs") : t("home.totalSurahs", "Total Surahs")}</div>
        <div><strong>Maher Al-Muaiqly</strong> ${t("home.reciter", "Reciter")}</div>
        <div><strong>6,236</strong> ${t("home.totalAyahs", "Total Ayahs")}</div>
      </div>
      ${
        progressSurah
          ? `<div class="continue-card">
              <div>
                <div class="continue-card__label">${t("home.continueReading", "Continue Reading")}</div>
                <div class="continue-card__title">${parahResume
                  ? `Parah ${parahResume.parahNumber} • ${progressSurah.name}, Ayah ${progress.ayahNumber}`
                  : `${progressSurah.number}. ${progressSurah.name} • Ayah ${progress.ayahNumber}`}</div>
              </div>
              <button class="btn btn--accent" id="cta-continue">${t("home.resume", "Resume")}</button>
            </div>`
          : ""
      }
    </section>

    <section class="section">
      <div class="section__head" style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 1rem;">
        <div>
          <h2 class="section__title">${titleText}</h2>
          <p class="section__sub">${subText}</p>
        </div>
        <div class="trans-toggle-wrap" style="display: flex; flex-direction: column; align-items: flex-end; gap: 0.75rem;">
          <div class="qm-toggle-row">

            <button id="browse-mode-toggle" class="btn btn--accent">${toggleBtnText}</button>
          </div>
          <div class="search-box">
            ${ICONS.search}
            <input type="text" id="surah-search" placeholder="${searchPlaceholder}" aria-label="Search">
          </div>
        </div>
      </div>
      <div class="surah-grid" id="surah-grid"></div>
    </section>
  `;

  // Shared Surah <-> Parah switch (used by the section toggle)
  const flipBrowseMode = () => {
    localStorage.setItem("quran.browseMode", isPara ? "surah" : "para");
    renderHome();
  };

  document.getElementById("cta-browse").addEventListener("click", () => {
    const sec = document.querySelector(".section");
    if (sec) sec.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.getElementById("cta-bookmarks-home").addEventListener("click", () => navigate("/bookmarks"));

  const contBtn = document.getElementById("cta-continue");
  if (contBtn && progressSurah) {
    contBtn.addEventListener("click", () => {
      if (parahResume) {
        state.pendingParahJump = { parah: parahResume.parahNumber, surah: progress.surahNumber, ayah: progress.ayahNumber };
        navigate(`/para/${parahResume.parahNumber}`);
      } else {
        navigate(`/surah/${progress.surahNumber}/${progress.ayahNumber}`);
      }
    });
  }

  // Browse Mode Toggle handler
  const toggleBtn = document.getElementById("browse-mode-toggle");
  if (toggleBtn) toggleBtn.addEventListener("click", flipBrowseMode);

  // Initial Grid render
  if (isPara) {
    renderParaGrid(state.paras || []);
  } else {
    renderSurahGrid(state.surahs || []);
  }

  // Dynamic Search listener
  document.getElementById("surah-search").addEventListener("input", (e) => {
    const q = e.target.value.trim().toLowerCase();
    if (isPara) {
      const filtered = !q
        ? state.paras
        : (state.paras || []).filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              String(p.number) === q ||
              `para ${p.number}`.includes(q) ||
              `juz ${p.number}`.includes(q)
          );
      renderParaGrid(filtered);
    } else {
      const filtered = !q
        ? state.surahs
        : (state.surahs || []).filter(
            (s) =>
              s.name.toLowerCase().includes(q) ||
              (s.englishMeaning && s.englishMeaning.toLowerCase().includes(q)) ||
              String(s.number) === q
          );
      renderSurahGrid(filtered);
    }
  });
}

function renderSurahGrid(list) {
  const grid = document.getElementById("surah-grid");
  if (!grid) return;

  if (!list.length) {
    grid.innerHTML = `<div class="empty-state"><div class="empty-state__icon">☾</div><h3>No surahs found</h3><p>Try a different name or number.</p></div>`;
    return;
  }

  grid.innerHTML = list
    .map((s) => {
      const hasBookmark = state.bookmarks.some((b) => b.surahNumber === s.number);
      return `
        <button class="surah-card" data-num="${s.number}">
          <span class="surah-card__num">${s.number}</span>
          <span class="surah-card__body">
            <span class="surah-card__name">${s.name}</span>
            <span class="surah-card__meta">${s.ayahsCount || s.ayahCount} ayahs • ${s.revelationType}</span>
          </span>
          ${hasBookmark ? `<span class="surah-card__bookmark-dot" title="Has a bookmark"></span>` : ""}
          <span class="surah-card__arabic">${s.arabicName || s.nameArabic}</span>
        </button>
      `;
    })
    .join("");

  grid.querySelectorAll(".surah-card").forEach((el) => {
    el.addEventListener("click", () => navigate(`/surah/${el.dataset.num}`));
  });
}

// Normal Quran parahs: loaded separately (state.normalParas) so Translation mode is never affected
let normalParasPromise = null;
function loadNormalParas() {
  if (Array.isArray(state.normalParas)) return Promise.resolve(state.normalParas);
  if (!normalParasPromise) {
    normalParasPromise = fetch("js/data/paras.json")
      .then((r) => r.json())
      .then((d) => (state.normalParas = Array.isArray(d) ? d : []))
      .catch(() => (state.normalParas = []));
  }
  return normalParasPromise;
}

// NOTE: takes no arguments on purpose. The home screen's search listener still
// passes a list (possibly undefined); it is ignored and the search box is read here.
function renderParaGrid() {
  const grid = document.getElementById("surah-grid");
  if (!grid) return;

  // Not loaded yet: show a loader, fetch once, then draw again
  if (!Array.isArray(state.normalParas)) {
    grid.innerHTML = `<div class="empty-state"><h3>Loading parahs…</h3></div>`;
    loadNormalParas().then(() => {
      if (document.getElementById("surah-grid") === grid) renderParaGrid();
    });
    return;
  }

  // Safe defaults so nothing below can hit "undefined"
  const paras = state.normalParas.filter((p) => p && p.start && p.end);
  const surahs = Array.isArray(state.surahs) ? state.surahs : [];
  const bookmarks = Array.isArray(state.bookmarks) ? state.bookmarks : [];
  const juzMeta = typeof JUZ_META !== "undefined" && Array.isArray(JUZ_META) ? JUZ_META : [];

  const searchEl = document.getElementById("surah-search");
  const q = searchEl ? String(searchEl.value || "").trim().toLowerCase() : "";

  const surahName = (n) => (surahs.find((s) => s.number === n) || {}).name || `Surah ${n}`;

  const items = paras.map((p) => {
    const meta = juzMeta[p.number - 1] || {};
    return {
      p,
      title: meta.name || p.name || `Parah ${p.number}`,
      arabic: meta.arabic || "",
      details:
        meta.ayahs ||
        `${surahName(p.start.surah)} ${p.start.ayah} - ${surahName(p.end.surah)} ${p.end.ayah}`,
    };
  });

  const isNumber = /^\d+$/.test(q); // "5" means Parah 5 only, not every range containing a 5
  const filtered = !q
    ? items
    : isNumber
    ? items.filter((it) => String(it.p.number) === q)
    : items.filter(
        (it) =>
          `parah ${it.p.number}` === q ||
          `para ${it.p.number}` === q ||
          `juz ${it.p.number}` === q ||
          String(it.title).toLowerCase().includes(q) ||
          String(it.p.name || "").toLowerCase().includes(q) ||
          String(it.details).toLowerCase().includes(q)
      );

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="empty-state"><div class="empty-state__icon">☾</div><h3>No parahs found</h3><p>Try a different name or number.</p></div>`;
    return;
  }

  // Bookmark dot: any saved Normal Quran bookmark inside this parah's range
  const hasBookmarkIn = (p) =>
    bookmarks.some((b) => {
      const s = Number(b.surahNumber), a = Number(b.ayahNumber);
      const afterStart = s > p.start.surah || (s === p.start.surah && a >= p.start.ayah);
      const beforeEnd = s < p.end.surah || (s === p.end.surah && a <= p.end.ayah);
      return afterStart && beforeEnd;
    });

  grid.innerHTML = filtered
    .map(
      ({ p, title, arabic, details }) => `
        <button class="surah-card" data-para="${p.number}">
          <span class="surah-card__num">${p.number}</span>
          <span class="surah-card__body">
            <span class="surah-card__name">${title}</span>
            <span class="surah-card__meta">${details}</span>
          </span>
          ${arabic ? `<span class="surah-card__arabic">${arabic}</span>` : ""}
          ${hasBookmarkIn(p) ? `<span class="surah-card__bookmark-dot" title="Bookmark saved"></span>` : ""}
        </button>
      `
    )
    .join("");

  grid.querySelectorAll("[data-para]").forEach((el) => {
    el.addEventListener("click", () => navigate(`/para/${el.dataset.para}`));
  });
}

/* =====================================================
   NORMAL QURAN RECITERS (independent of Translation mode)
   Saved under its own key: "quran.normal_reciter"
   ===================================================== */
const NORMAL_RECITERS = [
  { id: "maher_almuaiqly", name: "Maher Al-Muaiqly", sub: "Default", folder: "MaherAlMuaiqly128kbps" },
  { id: "yasser_aldosari", name: "Sheikh Yasser Al-Dosari", sub: "", folder: "Yasser_Ad-Dussary_128kbps" },
  { id: "sudais", name: "Abdul Rahman Al-Sudais", sub: "", folder: "Abdurrahmaan_As-Sudais_192kbps" },
  { id: "saud_alshuraim",        name: "Saud Al-Shuraim",                           sub: "",                           folder: "Saood_ash-Shuraym_128kbps" },
  { id: "saad_alghamdi", name: "Saad Al-Ghamdi", sub: "", folder: "Ghamadi_40kbps" },
  { id: "abubakr_alshatri", name: "Abu Bakr Al-Shatri", sub: "", folder: "Abu_Bakr_Ash-Shaatree_128kbps" },
  { id: "nasser_alqatami", name: "Nasser Al Qatami", sub: "", folder: "Nasser_Alqatami_128kbps" },
  { id: "hani_rifai", name: "Hani Ar-Rifai", sub: "", folder: "Hani_Rifai_192kbps" },
  { id: "ahmed_alajmi", name: "Ahmed Al-Ajmi", sub: "", folder: "Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net" },
  { id: "minshawi", name: "Mohamed Siddiq El-Minshawi", sub: "", folder: "Minshawy_Murattal_128kbps" },
  { id: "husary", name: "Mahmoud Khalil Al-Husary", sub: "", folder: "Husary_128kbps" },
  { id: "alafasy", name: "Mishary Rashid Alafasy", sub: "", folder: "Alafasy_128kbps" },
  { id: "abdul_basit_mujawwad", name: "Abdul Basit Abdul Samad", sub: "", folder: "Abdul_Basit_Mujawwad_128kbps" },
  { id: "abdul_basit_murattal",  name: "Abdul Basit Abdul Samad",   sub: "Murattal",            folder: "Abdul_Basit_Murattal_192kbps" },
  { id: "minshawi_mujawwad",     name: "Mohamed Siddiq El-Minshawi", sub: "Mujawwad",            folder: "Minshawy_Mujawwad_192kbps" },
  { id: "husary_mujawwad",       name: "Mahmoud Khalil Al-Husary",   sub: "Mujawwad",            folder: "Husary_128kbps_Mujawwad" },
  { id: "husary_muallim",        name: "Mahmoud Khalil Al-Husary",   sub: "Muallim (teaching)",  folder: "Husary_Muallim_128kbps" },
  { id: "aziz_alili",            name: "Aziz Alili",                 sub: "",                    folder: "aziz_alili_128kbps" },
  { id: "karim_mansoori",        name: "Karim Mansoori",             sub: "",                    folder: "Karim_Mansoori_40kbps" },
  { id: "parhizgar",             name: "Parhizgar",                  sub: "",                    folder: "Parhizgar_48kbps" },
  { id: "warsh_ibrahim_dosary",  name: "Ibrahim Al-Dosary",          sub: "Warsh",               folder: "warsh_ibrahim_aldosary_128kbps" },
  { id: "warsh_yassin_jazaery",  name: "Yassin Al-Jazaery",          sub: "Warsh",               folder: "warsh_yassin_al_jazaery_64kbps" },
  { id: "abdullah_matrood",   name: "Abdullah Al-Mattrod",    sub: "", folder: "Abdullah_Matroud_128kbps" },
  { id: "abdullah_juhany",    name: "Abdullah Al-Johany",     sub: "", folder: "Abdullaah_3awwaad_Al-Juhaynee_128kbps" },
  { id: "ali_jaber",          name: "Ali Jaber",              sub: "", folder: "Ali_Jaber_64kbps" },
  { id: "muhammad_ayub",      name: "Muhammad Ayub",          sub: "", folder: "Muhammad_Ayyoub_128kbps" },
  { id: "ali_hudhaify",       name: "Ali Al-Hudhaify",        sub: "", folder: "Hudhaify_128kbps" },
  { id: "khaled_qahtani",     name: "Khaled Al-Qahtani",      sub: "", folder: "Khaalid_Abdullaah_al-Qahtaanee_192kbps" },
  { id: "nabil_rifai",        name: "Nabil Al-Rifai",         sub: "", folder: "Nabil_Rifa3i_48kbps" },
  { id: "mahmoud_banna",      name: "Mahmoud Ali Al-Banna",   sub: "", folder: "mahmoud_ali_al_banna_32kbps" },
  { id: "fares_abbad",        name: "Fares Abbad",            sub: "", folder: "Fares_Abbad_64kbps" },
  { id: "ayman_suwaid",       name: "Ayman Rushdi Suwaid",    sub: "", folder: "Ayman_Sowaid_64kbps" },
  { id: "salah_bukhatir",     name: "Salah Bukhatir",         sub: "", folder: "Salaah_AbdulRahman_Bukhatir_128kbps" },
  { id: "khalifa_tunaiji",    name: "Khalifa Al Taniji",      sub: "", folder: "khalefa_al_tunaiji_64kbps" },
  { id: "abdullah_basfar",    name: "Abdullah Basfer",        sub: "", folder: "Abdullah_Basfar_192kbps" },
  { id: "ali_hajjaj",         name: "Ali Hajjaj Alsouasi",    sub: "", folder: "Ali_Hajjaj_AlSuesy_128kbps" },
  { id: "tablawy",            name: "Mohammad Al-Tablawy",    sub: "", folder: "Mohammad_al_Tablaway_128kbps" },
  { id: "muhammad_jibreel",   name: "Mohammed Jibreel",       sub: "", folder: "Muhammad_Jibreel_128kbps" },
  { id: "yaser_salamah",      name: "Yasser Salamah",         sub: "", folder: "Yaser_Salamah_128kbps" },
  { id: "sahl_yassin",        name: "Sahl Yassin",            sub: "", folder: "Sahl_Yassin_128kbps" },
  { id: "salah_budair",       name: "Salah Albudair",         sub: "", folder: "Salah_Al_Budair_128kbps" },
  { id: "muhsin_qasim",       name: "Abdulmohsen Al-Qasim",   sub: "", folder: "Muhsin_Al_Qasim_192kbps" },
  { id: "ibrahim_akhdar",     name: "Ibrahim Al-Akdar",       sub: "", folder: "Ibrahim_Akhdar_32kbps" },
  { id: "akram_alaqimy",      name: "Akram Alalaqmi",         sub: "", folder: "Akram_AlAlaqimy_128kbps" },
  { id: "ahmad_nuaina",       name: "Ahmad Nuaina",           sub: "", folder: "Ahmed_Neana_128kbps" },
  { id: "muhammad_abdulkareem", name: "Mohammad Abdullkarem", sub: "", folder: "Muhammad_AbdulKareem_128kbps" },
];

const RECITER_PIC = { abdul_basit_mujawwad: "abdul_basit", abdul_basit_murattal: "abdul_basit", minshawi_mujawwad: "minshawi", husary_mujawwad: "husary", husary_muallim: "husary" };
function reciterAvatar(r) {
  if (r.translationFolder) return "";
  const ini = r.name.replace(/^Sheikh\s+/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const pic = RECITER_PIC[r.id] || r.id;
  return `<span class="reciter-option__pic"><b>${ini}</b><img src="assets/reciters/${pic}.jpg" alt="" loading="lazy" onerror="if(this.dataset.f){this.remove()}else{this.dataset.f=1;this.src='assets/reciters/default.jpg'}"></span>`;
}

function transAudioHtml() {
  const cur = store.getTransAudio();
  return `<div class="tr-group">
    <div class="tr-head">Translation recitation<span>Plays after each ayah. Only one can be on.</span></div>
    ${TRANS_AUDIO.map((t) => `
    <div class="reciter-option tr-row" data-tr="${t.id}">
      <button type="button" class="sv-switch" role="switch" aria-checked="${t.id === cur}" aria-label="${t.name}"><span class="sv-knob"></span></button>
      <span class="reciter-option__text">
        <span class="reciter-option__name">${t.name}</span>
        <span class="reciter-option__sub">${t.sub}</span>
      </span>
    </div>`).join("")}
    <div class="tr-head tr-head--2">Reciters</div>
  </div>`;
}

function wireTransAudio(root) {
  const rows = root.querySelectorAll(".tr-row");
  const apply = (id, on) => {
    const cur = store.getTransAudio();
    if (!on && cur !== id) return;
    const next = on ? id : "";
    if (cur !== next) {
      store.setTransAudio(next);
      const t = TRANS_AUDIO.find((x) => x.id === next);
      toast(t ? `Translation recitation: ${t.name}` : "Translation recitation off", "success");
    }
    rows.forEach((r) => r.querySelector(".sv-switch").setAttribute("aria-checked", String(r.dataset.tr === next)));
  };
  rows.forEach((row) => {
    const id = row.dataset.tr;
    const swEl = row.querySelector(".sv-switch");
    const isOn = () => swEl.getAttribute("aria-checked") === "true";
    row.addEventListener("click", (e) => { e.stopPropagation(); apply(id, !isOn()); });
    swEl.addEventListener("click", (e) => { e.stopPropagation(); });

    // same tap-or-slide behaviour as the switches in the Share popup
    let pid = null, x0 = 0, p0 = 0, p = 0, moved = false, travel = 20;
    swEl.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      pid = e.pointerId; swEl.setPointerCapture(pid);
      travel = Math.max(10, swEl.offsetWidth - 48);
      x0 = e.clientX; p0 = isOn() ? 1 : 0; p = p0; moved = false;
      swEl.classList.add("is-press");
    });
    swEl.addEventListener("pointermove", (e) => {
      if (e.pointerId !== pid) return;
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 3) moved = true;
      if (!moved) return;
      p = Math.min(1, Math.max(0, p0 + dx / travel));
      swEl.classList.add("is-drag");
      swEl.style.setProperty("--p", p);
    });
    const end = (e, cancelled) => {
      if (e.pointerId !== pid) return;
      pid = null;
      const next = cancelled ? p0 === 1 : moved ? p > 0.5 : p0 !== 1;
      swEl.classList.remove("is-press");
      if (moved) { swEl.classList.remove("is-drag"); void swEl.offsetWidth; }
      apply(id, next);
      swEl.style.removeProperty("--p");
    };
    swEl.addEventListener("pointerup", (e) => end(e, false));
    swEl.addEventListener("pointercancel", (e) => end(e, true));
    swEl.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); apply(id, !isOn()); } });
  });
}

function getNormalReciter() {
  const id = store.getNormalReciter();
  return NORMAL_RECITERS.find((r) => r.id === id) || NORMAL_RECITERS[0];
}

function openNormalReciterModal() {
  document.querySelectorAll(".reciter-overlay").forEach((el) => el.remove());
  const activeId = getNormalReciter().id;

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay reciter-overlay";
  overlay.innerHTML = `
    <div class="modal reciter-modal" role="dialog" aria-label="Choose reciter">
      <button class="icon-btn modal-close" id="reciter-close" aria-label="Close">${ICONS.close}</button>
      <h2>Choose Reciter</h2>
      <p class="modal-sub">Applies to every surah and parah.</p>
      <div class="reciter-list">
       ${transAudioHtml()}
      ${NORMAL_RECITERS.map((r) => `
          <button type="button" class="reciter-option ${r.id === activeId ? "is-active" : ""}" data-reciter="${r.id}" aria-pressed="${r.id === activeId}">
            ${reciterAvatar(r)}
          <span class="reciter-option__text">
              <span class="reciter-option__name">${r.name}</span>
              ${r.sub ? `<span class="reciter-option__sub">${r.sub}</span>` : ""}
            </span>
            <span class="reciter-option__tick" aria-hidden="true">${TICK_ICON}</span>
          </button>`).join("")}
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  wireTransAudio(overlay);

  const onKey = (e) => { if (e.key === "Escape") close(); };
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
  document.addEventListener("keydown", onKey);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  overlay.querySelector("#reciter-close").addEventListener("click", close);

  overlay.querySelectorAll(".reciter-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      const reciter = NORMAL_RECITERS.find((r) => r.id === btn.dataset.reciter);
      if (!reciter) return;
      store.setNormalReciter(reciter.id);
      player.setReciter(reciter);
      overlay.querySelectorAll(".reciter-option").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      toast(`Reciter: ${reciter.name}${reciter.sub && reciter.sub !== "Default" ? " (" + reciter.sub + ")" : ""}`, "success");
      setTimeout(close, 250);
    });
  });
}

function wireReaderReciterButton() {
  const btn = document.getElementById("reader-reciter-btn");
  if (btn) btn.addEventListener("click", openNormalReciterModal);
}

/* =====================================================
   RENDER: SURAH READER
   ===================================================== */
let readerObserver = null;

function renderReader(number, jumpToAyah) {
  const meta = state.surahs.find((s) => s.number === number);
  const view = document.getElementById("view");
  if (!meta) {
    view.innerHTML = `<div class="empty-state"><h3>Surah not found</h3></div>`;
    return;
  }
  const ayahs = state.quran[String(number)] || [];
  const textSize = store.getTextSize();
  const prev = state.surahs.find((s) => s.number === number - 1);
  const next = state.surahs.find((s) => s.number === number + 1);
  const showBismillah = number !== 1 && number !== 9;

  view.innerHTML = `
    <div class="reader text-size-${textSize}">
      <div class="reader-topbar">
        <button class="btn btn--ghost btn--sm" id="back-home">← All Surahs</button>
        <div class="reader-topbar__actions">
         <button type="button" class="icon-btn" id="reader-reciter-btn" aria-label="Choose reciter" title="Choose reciter">${HEADPHONES_ICON}</button>
          <button class="btn btn--accent btn--sm" id="play-surah">${ICONS.play} Listen</button>
        </div>
      </div>
      <div class="reader-header">
        <div class="reader-header__eyebrow">Surah ${meta.number} of 114</div>
        <div class="reader-header__arabic">${meta.arabicName}</div>
        <div class="reader-header__name">${meta.name} · ${meta.englishMeaning}</div>
        <div class="reader-header__meta">${meta.ayahCount} ayahs · ${meta.revelationType}</div>
      </div>
      ${showBismillah ? `<p class="bismillah">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>` : ""}
      <div id="ayah-list"></div>
      <div class="reader-footer-nav">
        ${prev ? `<a class="nav-link-card" href="#/surah/${prev.number}"><span class="nav-link-card__label">Previous</span><span class="nav-link-card__name">${prev.number}. ${prev.name}</span></a>` : `<span></span>`}
        ${next ? `<a class="nav-link-card nav-link-card--next" href="#/surah/${next.number}"><span class="nav-link-card__label">Next</span><span class="nav-link-card__name">${next.number}. ${next.name}</span></a>` : `<span></span>`}
      </div>
    </div>
  `;

  document.getElementById("back-home").addEventListener("click", () => navigate("/"));
  document.getElementById("play-surah").addEventListener("click", () => {
    const playerBar = document.getElementById("player-bar");
    if (playerBar) {
      playerBar.hidden = false;
      playerBar.style.display = "";
      playerBar.classList.remove("is-hidden", "hidden");
      playerBar.classList.add("is-visible");
    }
    if (typeof renderPlayerBar === "function") {
      renderPlayerBar();
    }
    player.load(number, { autoplay: true });
    if (playerBar) {
      playerBar.classList.add("is-visible");
    }
  });

  const list = document.getElementById("ayah-list");
  list.innerHTML = ayahs
    .map((a) => {
      const bookmarked = isBookmarked(number, a.number);
      return `
      <div class="ayah" data-ayah="${a.number}" id="ayah-${a.number}">
        <span class="ayah__number">${a.number}</span>
        <div class="ayah__main">
          <p class="ayah__arabic">${a.text}${rukuMarkHtml(number, a.number)}</p>
          <div class="ayah__actions">
            <button class="ayah-action ${isBookmarked(number, a.number) ? 'is-active' : ''}" data-action="bookmark" data-ayah="${a.number}" 
             aria-label="${isBookmarked(number, a.number) ? 'Remove bookmark' : 'Bookmark this ayah'}" 
             aria-pressed="${isBookmarked(number, a.number)}">
             ${isBookmarked(number, a.number) ? ICONS.bookmarkFilled : ICONS.bookmark}
           </button>
          </div>
        </div>
      </div>`;
    })
    .join("");

list.querySelectorAll('[data-action="bookmark"]').forEach((btn) => {
    btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const ayahNum = Number(btn.dataset.ayah);

        // 1. Toggle the bookmark and wait for state/API refresh
        await toggleBookmark(number, meta ? meta.name : '', ayahNum);

        // 2. Update progress
        if (typeof saveProgress === "function") {
            saveProgress(number, ayahNum);
        }

        // 3. Find if there are ANY other bookmarked ayahs in this Surah to fall back to
        if (typeof state !== "undefined" && Array.isArray(state.bookmarks)) {
            const otherBookmarkInSurah = state.bookmarks.find(
                (b) => Number(b.surahNumber) === Number(number) && Number(b.ayahNumber) !== Number(ayahNum)
            );
            if (otherBookmarkInSurah) {
                jumpToAyah = otherBookmarkInSurah.ayahNumber;
                // Instantly scroll back to the previously bookmarked ayah
                const fallbackTarget = document.getElementById(`ayah-${jumpToAyah}`);
                if (fallbackTarget) {
                    fallbackTarget.classList.add("is-target");
                    setTimeout(() => fallbackTarget.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
                    setTimeout(() => fallbackTarget.classList.remove("is-target"), 2600);
                }
            }
        }

        // 4. Update button UI styling and icon instantly based on state
        const isNowBookmarked = typeof isBookmarked === "function"
            ? isBookmarked(number, ayahNum)
            : false;

        if (isNowBookmarked) {
            btn.classList.add("is-active");
            btn.innerHTML = ICONS.bookmarkFilled;
            btn.setAttribute("aria-pressed", "true");
            btn.setAttribute("aria-label", "Remove bookmark");
        } else {
            btn.classList.remove("is-active");
            btn.innerHTML = ICONS.bookmark;
            btn.setAttribute("aria-pressed", "false");
            btn.setAttribute("aria-label", "Bookmark this ayah");
        }
    });
});

wireReaderReciterButton();

// Automatically stop Normal Quran audio, clear player state, and hide player bar when leaving a Surah or Parah reader page
window.addEventListener("hashchange", () => {
  const currentHash = window.location.hash;
  if (!currentHash.includes("/surah/") && !currentHash.includes("/para/")) {
    if (typeof player !== "undefined" && player && player.audio) {
      player.audio.pause();
      player.audio.currentTime = 0;
      player.audio.removeAttribute("src"); // Safely removes the source attribute completely
      player.currentSurah = null;
      player.loadedReciter = null;
      player._chain = null;
      player._emit(); // Refresh the player bar state to "Nothing playing"
    }
    const playerBar = document.getElementById("player-bar");
    if (playerBar) {
      playerBar.classList.remove("is-visible");
    }
  }
});

// 1. Normal Quran: Keep player bar visible across Surah Next/Previous transitions even after visiting translation mode
document.addEventListener("click", (e) => {
  const navCard = e.target.closest("a[href*='#/surah/']");
  if (navCard) {
    // Check if we are navigating within normal surahs and normal audio is active
    if (typeof player !== "undefined" && player && player.audio && !player.audio.paused) {
      setTimeout(() => {
        const playerBar = document.getElementById("player-bar");
        if (playerBar) {
          playerBar.hidden = false;
          playerBar.style.display = "";
          playerBar.classList.remove("is-hidden", "hidden");
          playerBar.classList.add("is-visible");
        }
      }, 150);
    }
  }
});



  // Track reading progress as the user scrolls.
  if (readerObserver) readerObserver.disconnect();
  let lastSeen = jumpToAyah || 1;
  readerObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const n = Number(entry.target.dataset.ayah);
          if (n > lastSeen) lastSeen = n;
        }
      });
    },
    { rootMargin: "-40% 0px -40% 0px" }
  );
  list.querySelectorAll(".ayah").forEach((el) => readerObserver.observe(el));
  window.addEventListener(
    "hashchange",
    () => {
      saveProgress(number, lastSeen);
    },
    { once: true }
  );
  // Also save periodically while reading this surah.
  const saveInterval = setInterval(() => saveProgress(number, lastSeen), 5000);
  const clearOnLeave = () => {
    clearInterval(saveInterval);
    saveProgress(number, lastSeen);
    window.removeEventListener("hashchange", clearOnLeave);
  };
  window.addEventListener("hashchange", clearOnLeave, { once: true });

  if (jumpToAyah) {
    const target = document.getElementById(`ayah-${jumpToAyah}`);
    if (target) {
        target.classList.add("is-target");
        setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
        setTimeout(() => target.classList.remove("is-target"), 2600);
    }
    
    // Check if this left-off ayah is bookmarked
    const isTargetBookmarked = typeof isBookmarked === "function" ? isBookmarked(number, jumpToAyah) : false;
    
    // If it's NOT bookmarked, clear jumpToAyah after scrolling so it never acts as a fallback later
    if (!isTargetBookmarked) {
        jumpToAyah = null;
    }
}
}

/* =====================================================
   NORMAL QURAN PARAH READER (#/para/N)
   Separate from renderReader (Surahs) and the Translation reader.
   Same look: topbar, header, ayah rows. No Next/Previous cards.
   ===================================================== */

// --- Parah progress + bookmark markers (Normal Quran only) ---------------
function saveParahProgress(parahNumber, surahNumber, ayahNumber) {
  saveProgress(surahNumber, ayahNumber);
  store.setParahProgress({
    parahNumber: Number(parahNumber),
    surahNumber: Number(surahNumber),
    ayahNumber: Number(ayahNumber),
    updatedAt: new Date().toISOString(),
  });
}

function getParahResume() {
  const p = state.progress;
  const m = store.getParahProgress();
  if (!p || !m) return null;
  if (Number(m.surahNumber) !== Number(p.surahNumber) || Number(m.ayahNumber) !== Number(p.ayahNumber)) return null;
  return m;
}

function markParahBookmark(parahNumber, surahNumber, ayahNumber, on) {
  const map = store.getParahBookmarks() || {};
  const key = `${surahNumber}:${ayahNumber}`;
  if (on) {
    const bm = state.bookmarks.find((b) => b.surahNumber === surahNumber && b.ayahNumber === ayahNumber);
    map[key] = { parah: Number(parahNumber), createdAt: bm ? bm.createdAt || null : null };
  } else {
    delete map[key];
  }
  store.setParahBookmarks(map);
}

function getBookmarkParah(b) {
  const map = store.getParahBookmarks() || {};
  const rec = map[`${b.surahNumber}:${b.ayahNumber}`];
  if (!rec) return null;
  return (rec.createdAt || null) === (b.createdAt || null) ? rec.parah : null;
}

let paraReaderObserver = null;

function renderParaReader(number) {
  const view = document.getElementById("view");
  number = Number(number);

  if (!state.normalParas) {
    view.innerHTML = `<div class="empty-state"><h3>Loading parah…</h3></div>`;
    loadNormalParas().then(() => {
      if (state.route && state.route.name === "para" && Number(state.route.number) === number) {
        renderParaReader(number);
      }
    });
    return;
  }

  const para = state.normalParas.find((p) => Number(p.number) === number);
  if (!para) {
    view.innerHTML = `<div class="empty-state"><h3>Parah not found</h3></div>`;
    return;
  }

  const juz = JUZ_META[number - 1] || {};
  const surahName = (n) => (state.surahs.find((s) => s.number === n) || {}).name || `Surah ${n}`;
  const title = juz.name || para.name || `Parah ${number}`;
  const rangeText = juz.ayahs || `${surahName(para.start.surah)} ${para.start.ayah} - ${surahName(para.end.surah)} ${para.end.ayah}`;
  const textSize = store.getTextSize();

  const blocks = [];
  for (let s = para.start.surah; s <= para.end.surah; s++) {
    const from = s === para.start.surah ? para.start.ayah : 1;
    const to = s === para.end.surah ? para.end.ayah : Infinity;
    const ayahs = (state.quran[String(s)] || []).filter((a) => a.number >= from && a.number <= to);
    if (ayahs.length) blocks.push({ s, from, ayahs });
  }

  const rowHtml = (s, a) => {
    const marked = isBookmarked(s, a.number);
    return `
      <div class="ayah" data-surah="${s}" data-ayah="${a.number}" id="ayah-${s}-${a.number}">
        <span class="ayah__number">${a.number}</span>
        <div class="ayah__main">
          <p class="ayah__arabic">${a.text}${rukuMarkHtml(s, a.number)}</p>
          <div class="ayah__actions">
            <button class="ayah-action ${marked ? "is-active" : ""}" data-action="bookmark" data-surah="${s}" data-ayah="${a.number}"
              aria-label="${marked ? "Remove bookmark" : "Bookmark this ayah"}" aria-pressed="${marked}">
              ${marked ? ICONS.bookmarkFilled : ICONS.bookmark}
            </button>
          </div>
        </div>
      </div>`;
  };

  const bodyHtml = blocks
    .map(({ s, from, ayahs }) => {
      const sMeta = state.surahs.find((x) => x.number === s) || {};
      const showBismillah = from === 1 && s !== 1 && s !== 9;
      return `
        <div class="para-surah-head">
          <div class="para-surah-head__arabic">${sMeta.arabicName || ""}</div>
          <div class="para-surah-head__name">${surahName(s)}${sMeta.englishMeaning ? " · " + sMeta.englishMeaning : ""}</div>
        </div>
        ${showBismillah ? `<p class="bismillah">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</p>` : ""}
        ${ayahs.map((a) => rowHtml(s, a)).join("")}`;
    })
    .join("");

  view.innerHTML = `
    <div class="reader text-size-${textSize}">
      <div class="reader-topbar">
        <button class="btn btn--ghost btn--sm" id="back-home">← All Parahs</button>
        <div class="reader-topbar__actions">
          <button type="button" class="icon-btn" id="reader-reciter-btn" aria-label="Choose reciter" title="Choose reciter">${HEADPHONES_ICON}</button>
          <button class="btn btn--accent btn--sm" id="play-surah">${ICONS.play} Listen</button>
        </div>
      </div>
      <div class="reader-header">
        <div class="reader-header__eyebrow">Parah ${number} of 30</div>
        <div class="reader-header__arabic">${juz.arabic || ""}</div>
        <div class="reader-header__name">${title}</div>
        <div class="reader-header__meta">${rangeText}</div>
      </div>
      <div id="ayah-list">${bodyHtml}</div>
    </div>
  `;

  document.getElementById("back-home").addEventListener("click", () => {
    localStorage.setItem("quran.browseMode", "para");
    navigate("/");
  });

  document.getElementById("play-surah").addEventListener("click", () => {
    const playerBar = document.getElementById("player-bar");
    if (playerBar) {
      playerBar.hidden = false;
      playerBar.style.display = "";
      playerBar.classList.remove("is-hidden", "hidden");
      playerBar.classList.add("is-visible");
    }
    if (typeof renderPlayerBar === "function") renderPlayerBar();
    player.load(para.start.surah, { autoplay: true });
    if (playerBar) playerBar.classList.add("is-visible");
  });

  wireReaderReciterButton();

  const list = document.getElementById("ayah-list");
  const rows = Array.from(list.querySelectorAll(".ayah"));
  let lastIdx = -1;

  // Same scroll/highlight timing as the Surah reader (80 ms scroll, 2600 ms highlight)
  const scrollToAyah = (s, a) => {
    const target = document.getElementById(`ayah-${s}-${a}`);
    if (!target) return null;
    target.classList.add("is-target");
    setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
    setTimeout(() => target.classList.remove("is-target"), 2600);
    return target;
  };

  // Bookmark buttons (same rules as the Surah reader, plus remembers the Parah)
  list.querySelectorAll('[data-action="bookmark"]').forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.stopPropagation();
      const s = Number(btn.dataset.surah);
      const a = Number(btn.dataset.ayah);
      await toggleBookmark(s, surahName(s), a);
      const on = isBookmarked(s, a);
      markParahBookmark(number, s, a, on);
      saveParahProgress(number, s, a);

      if (state.user) {
        try {
          const existingParahBm = (state.extraBookmarks || []).find(
            (b) =>
              b.bookmarkType === "normal_parah" &&
              Number(b.parahNumber) === Number(number) &&
              Number(b.surahNumber) === s &&
              Number(b.ayahNumber) === a
          );
          if (on && !existingParahBm) {
            await api.addExtraBookmark({
              bookmarkType: "normal_parah",
              parahNumber: number,
              surahNumber: s,
              surahName: surahName(s),
              ayahNumber: a,
            });
          } else if (!on && existingParahBm) {
            await api.removeBookmark(existingParahBm.id, { extra: true });
          }
          await refreshBookmarksAndProgress();
        } catch (err) {
          /* keep local parah marker working */
        }
      } else if (on && store.addGuestExtraBookmark) {
        store.addGuestExtraBookmark({
          bookmarkType: "normal_parah",
          parahNumber: number,
          surahNumber: s,
          surahName: surahName(s),
          ayahNumber: a,
        });
      }

      // Surah rule: if there is ANY other bookmarked ayah on this page, scroll back to it.
      // (Only bookmarks whose ayah is actually shown in this Parah count.)
      const other = (state.bookmarks || []).find(
        (b) =>
          !(Number(b.surahNumber) === s && Number(b.ayahNumber) === a) &&
          document.getElementById(`ayah-${b.surahNumber}-${b.ayahNumber}`)
      );
      if (other) scrollToAyah(other.surahNumber, other.ayahNumber);

      btn.classList.toggle("is-active", on);
      btn.innerHTML = on ? ICONS.bookmarkFilled : ICONS.bookmark;
      btn.setAttribute("aria-pressed", String(on));
      btn.setAttribute("aria-label", on ? "Remove bookmark" : "Bookmark this ayah");
    });
  });

  // Reading progress (also remembers the Parah, so "Resume" can reopen it)
  if (paraReaderObserver) paraReaderObserver.disconnect();

  // Jump from "Resume" or a Parah bookmark's "Open" (same rules as the Surah reader)
  const jump = state.pendingParahJump;
  state.pendingParahJump = null;
  if (jump && Number(jump.parah) === number) {
    const target = scrollToAyah(Number(jump.surah), Number(jump.ayah));
    if (target) lastIdx = rows.indexOf(target); // progress never moves backwards past the target
  }

  paraReaderObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const i = rows.indexOf(entry.target);
        if (i > lastIdx) lastIdx = i;
      });
    },
    { rootMargin: "-40% 0px -40% 0px" }
  );
  rows.forEach((el) => paraReaderObserver.observe(el));

  const saveNow = () => {
    if (lastIdx < 0) return;
    const el = rows[lastIdx];
    saveParahProgress(number, Number(el.dataset.surah), Number(el.dataset.ayah));
  };
  const saveInterval = setInterval(saveNow, 5000);
  window.addEventListener(
    "hashchange",
    () => {
      clearInterval(saveInterval);
      saveNow();
      const h = window.location.hash;
      if (!h.includes("/surah/") && !h.includes("/para/") && player && player.audio) {
        player.audio.pause();
        player.audio.currentTime = 0;
        player.audio.removeAttribute("src");
        player.currentSurah = null;
        player.loadedReciter = null;
        player._chain = null;
        player._emit();
        const bar = document.getElementById("player-bar");
        if (bar) bar.classList.remove("is-visible");
      }
    },
    { once: true }
  );
}

async function syncTranslationBookmarkApi(action, item, existingRecord = null) {
  if (!state.user) return;
  const isPara = (item.mode || "surah") === "para";
  const bookmarkType = isPara ? "translation_parah" : "translation_surah";
  const surahNum = Number(item.surahNumber);
  const ayahNum = Number(item.ayahNumber);
  const parahNum = isPara ? Number(item.modeId || item.parahNumber || 1) : null;
  const sMeta = (state.surahs || []).find((x) => Number(x.number) === surahNum);

  try {
    if (action === "add") {
      await api.addExtraBookmark({
        bookmarkType,
        surahNumber: surahNum,
        surahName: sMeta ? sMeta.name : null,
        parahNumber: parahNum,
        ayahNumber: ayahNum,
      });
    } else if (action === "remove") {
      const targetId =
        (existingRecord && existingRecord.id) ||
        (
          (state.extraBookmarks || []).find(
            (b) =>
              b.bookmarkType === bookmarkType &&
              Number(b.surahNumber) === surahNum &&
              Number(b.ayahNumber) === ayahNum &&
              (!isPara || Number(b.parahNumber) === parahNum)
          ) || {}
        ).id;
      if (targetId) {
        await api.removeBookmark(targetId, { extra: true });
      }
    }
    await refreshBookmarksAndProgress();
  } catch (err) {
    toast("Couldn't sync translation bookmark.", "error");
  }
}

// --- TRANSLATION BOOKMARKS HELPER ---
function toggleTranslationBookmark(item) {
  if (!state.translationBookmarks) {
    state.translationBookmarks = [];
  }

  const index = state.translationBookmarks.findIndex(
    (b) =>
      Number(b.surahNumber) === Number(item.surahNumber) &&
      Number(b.ayahNumber) === Number(item.ayahNumber) &&
      (b.mode || "surah") === (item.mode || "surah") &&
      Number(b.modeId || item.surahNumber) === Number(item.modeId || item.surahNumber)
  );

  if (index > -1) {
    // --- 1. REMOVING / UNBOOKMARKING AN AYAH ---
    const [removedItem] = state.translationBookmarks.splice(index, 1);
    syncTranslationBookmarkApi("remove", item, removedItem);

    // Find remaining bookmarks in this same Surah
    const remainingBookmarks = state.translationBookmarks.filter(
      (b) => Number(b.surahNumber) === Number(item.surahNumber)
    );

    if (remainingBookmarks.length > 0) {
      // Pick the newly bookmarked / most recent remaining ayah in this Surah
      const targetBookmark = remainingBookmarks[remainingBookmarks.length - 1];
      const fallbackEl = document.getElementById(`trans-ayah-${targetBookmark.ayahNumber}`);
      if (fallbackEl) {
        fallbackEl.classList.add("ayah-highlight");
        fallbackEl.scrollIntoView({ behavior: "smooth", block: "center" });
        setTimeout(() => fallbackEl.classList.remove("ayah-highlight"), 2600);
      }
    }
  } else {
    // --- 2. ADDING / BOOKMARKING A NEW AYAH ---

    // First, find if there was already a bookmarked ayah in this Surah *before* adding this new one
    const previousBookmark = state.translationBookmarks.find(
      (b) => Number(b.surahNumber) === Number(item.surahNumber)
    );

    state.translationBookmarks.push({
      surahNumber: Number(item.surahNumber),
      ayahNumber: Number(item.ayahNumber),
      mode: item.mode || "surah",
      modeId: item.modeId || item.surahNumber,
      createdAt: Date.now(),
    });
    syncTranslationBookmarkApi("add", item);

    // If there was already a previous bookmark in this Surah, fallback/scroll back to it
    if (previousBookmark) {
      const prevEl = document.getElementById(`trans-ayah-${previousBookmark.ayahNumber}`);
      if (prevEl) {
        prevEl.classList.add("is-target");
        setTimeout(() => prevEl.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
        setTimeout(() => prevEl.classList.remove("is-target"), 2600);
      }
    }
  }

  // Save updated state to localStorage
  if (typeof store !== "undefined" && store.setGuestTranslationBookmarks) {
    store.setGuestTranslationBookmarks(state.translationBookmarks);
  }

  if (typeof saveState === "function") {
    saveState();
  } else if (window.store && window.store.saveState) {
    window.store.saveState();
  }
}

/* =====================================================
   BOOKMARK CUSTOM NAMES
   Only the NAME can be changed here. The saved date and the bookmark itself are never touched.
   Names are kept in this browser (works signed in or not). Same cookie rule as bookmarks:
   a guest who has not accepted cookies keeps names for this visit only.
   ===================================================== */
const BM_NAMES_KEY = "quran.bookmarkNames";
let bmNamesMemory = {};

function bmNamesScope() {
  const u = state.user;
  return u ? `user:${u.id || u.email || u.name || "account"}` : "guest";
}

function bmNamesCanPersist() {
  try { return !!state.user || !!store.consentGiven(); } catch (e) { return false; }
}

function bmNamesRead() {
  if (!bmNamesCanPersist()) return bmNamesMemory;
  try {
    const all = JSON.parse(localStorage.getItem(BM_NAMES_KEY) || "{}") || {};
    return all[bmNamesScope()] || {};
  } catch (e) {
    return bmNamesMemory;
  }
}

function bmNamesWrite(map) {
  bmNamesMemory = map;
  if (!bmNamesCanPersist()) return;
  try {
    const all = JSON.parse(localStorage.getItem(BM_NAMES_KEY) || "{}") || {};
    all[bmNamesScope()] = map;
    localStorage.setItem(BM_NAMES_KEY, JSON.stringify(all));
  } catch (e) { /* storage blocked or full: the name stays for this visit only */ }
}

// A saved name only counts while it belongs to the same bookmark (same saved date).
function bmGetCustomName(key, createdAt) {
  const rec = bmNamesRead()[key];
  if (!rec || !rec.name) return "";
  return String(rec.createdAt) === String(createdAt) ? rec.name : "";
}

function bmSetCustomName(key, name, createdAt) {
  const map = { ...bmNamesRead() };
  if (name) map[key] = { name, createdAt: String(createdAt) };
  else delete map[key];
  bmNamesWrite(map);
}

function bmIcon(kind) {
  const a = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  if (kind === "check") return `<svg ${a}><polyline points="20 6 9 17 4 12"/></svg>`;
  if (kind === "x") return `<svg ${a}><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>`;
  return `<svg ${a}><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>`;
}

// The name line of a bookmark row: the name (custom or default) plus the pencil.
// The pencil is tied to the last word so it never drops onto a line of its own.
function bmTitleHtml(b, defaultTitle) {
  const key = `${b.type}:${b.openKey}`;
  const shown = bmGetCustomName(key, b.createdAt) || defaultTitle;
  const cut = shown.lastIndexOf(" ") + 1;
  const tailText = shown.length - cut <= 16 ? shown.slice(cut) : "";
  const headText = shown.slice(0, shown.length - tailText.length);
  const pencil = `<button type="button" class="bookmark-row__edit" data-bm-edit aria-label="Rename bookmark" title="Rename">${bmIcon("pencil")}</button>`;
  return `<div class="bookmark-row__title" data-bm-key="${qmEsc(key)}" data-bm-created="${qmEsc(b.createdAt)}" data-bm-default="${qmEsc(defaultTitle)}"><span class="bookmark-row__name">${qmEsc(headText)}<span class="bookmark-row__tail">${qmEsc(tailText)}${pencil}</span></span></div>`;
}

// Pencil clicked: swap the name for a small edit box (Enter or tick saves, Esc or cross cancels).
function bmStartRename(titleEl) {
  if (!titleEl || titleEl.querySelector("input")) return;
  const key = titleEl.dataset.bmKey;
  const created = titleEl.dataset.bmCreated;
  const fallback = titleEl.dataset.bmDefault || "";
  const nameEl = titleEl.querySelector(".bookmark-row__name");
  const shown = nameEl ? nameEl.textContent : fallback;

  const row = titleEl.closest(".bookmark-row");
  if (row) row.classList.add("is-renaming"); // hides Open/trash while typing so the box has room
  titleEl.innerHTML = `<form class="bookmark-row__form" autocomplete="off">
      <input class="bookmark-row__input" type="text" maxlength="60" value="${qmEsc(shown)}" placeholder="${qmEsc(fallback)}" aria-label="Bookmark name">
      <button type="submit" class="bookmark-row__edit" aria-label="Save name" title="Save">${bmIcon("check")}</button>
      <button type="button" class="bookmark-row__edit" data-bm-cancel aria-label="Cancel" title="Cancel">${bmIcon("x")}</button>
    </form>`;

  const form = titleEl.querySelector("form");
  const input = titleEl.querySelector("input");
  input.focus();
  input.select();

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = input.value.replace(/\s+/g, " ").trim();
    // An empty box (or the original name) puts the default name back.
    bmSetCustomName(key, name && name !== fallback ? name : "", created);
    renderBookmarks();
  });
  titleEl.querySelector("[data-bm-cancel]").addEventListener("click", () => renderBookmarks());
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") renderBookmarks(); });
}

/* =====================================================
   RENDER: BOOKMARKS
   ===================================================== */
function renderBookmarks() {
  const view = document.getElementById("view");
  const quranBookmarks = state.bookmarks || [];
  const translationBookmarks = state.translationBookmarks || [];
  const qmBookmarks = qmGetBookmarks(); // Quran word-by-word mode (its own independent list)
  const totalSaved = quranBookmarks.length + translationBookmarks.length + qmBookmarks.length;

  view.innerHTML = `
    <section class="section">
      <div class="section__head">
        <div>
          <h2 class="section__title">Bookmarks</h2>
          <p class="section__sub">${totalSaved ? `${totalSaved} saved ayah${totalSaved > 1 ? "s" : ""}` : "Ayahs you save while reading show up here."}</p>
        </div>
      </div>
      ${totalSaved === 0 ? `
        <div class="empty-state">
          <div class="empty-state__icon">☾</div>
          <h3>No bookmarks yet</h3>
          <p>Open any surah and tap the bookmark icon next to an ayah.</p>
        </div>
      ` : `
        <div class="bookmarks-group" style="margin-bottom: 2rem;">
          <div class="bookmark-list" id="unified-bookmark-list"></div>
        </div>
      `}
    </section>
  `;

  if (totalSaved === 0) return;

  const unifiedList = document.getElementById("unified-bookmark-list");
  if (unifiedList) {
    const formattedQuran = quranBookmarks.map((b) => ({
      type: 'quran',
      parahNumber: getBookmarkParah(b),
      surahNumber: b.surahNumber,
      ayahNumber: b.ayahNumber,
      surahName: b.surahName,
      createdAt: b.createdAt || Date.now(),
      openKey: `${b.surahNumber}:${b.ayahNumber}`,
      removeKey: `${b.surahNumber}:${b.ayahNumber}`
    }));

    const formattedTrans = translationBookmarks.map((b) => {
      const isPara = b.mode === "para";
      const titleText = isPara ? `Translation Para ${b.modeId} — Ayah ${b.ayahNumber}` : `Translation Surah ${b.surahNumber} — Ayah ${b.ayahNumber}`;
      const key = `${b.surahNumber}:${b.ayahNumber}:${b.mode || 'surah'}:${b.modeId || b.surahNumber}`;
      return {
        type: 'trans',
        surahNumber: b.surahNumber,
        ayahNumber: b.ayahNumber,
        titleText: titleText,
        createdAt: b.createdAt || Date.now(),
        openKey: key,
        removeKey: key
      };
    });

    const formattedQm = qmBookmarks.map((b) => ({
      type: 'qm',
      surahNumber: b.surahNumber,
      ayahNumber: b.ayahNumber,
      titleText: qmBookmarkTitle(b),
      createdAt: b.createdAt || Date.now(),
      openKey: `${b.surahNumber}:${b.ayahNumber}`
    }));

    const allBookmarks = [...formattedQuran, ...formattedTrans, ...formattedQm].sort((a, b) => b.createdAt - a.createdAt);

    unifiedList.innerHTML = allBookmarks.map((b) => {
      if (b.type === 'qm') {
        return `
          <div class="bookmark-row bookmark-row--qm">
            <span class="bookmark-row__num">${b.surahNumber}</span>
            <div class="bookmark-row__body">
              ${bmTitleHtml(b, b.titleText)}
              <div class="bookmark-row__date">Saved ${new Date(b.createdAt).toLocaleDateString()}</div>
            </div>
            <div class="bookmark-row__actions">
              <button class="btn btn--ghost btn--sm" data-open-qm="${b.openKey}">Open</button>
              <button class="ayah-action" data-remove-qm="${b.surahNumber}" aria-label="Remove bookmark">${typeof ICONS !== "undefined" && ICONS.trash ? ICONS.trash : '🗑️'}</button>
            </div>
          </div>
        `;
      }
      if (b.type === 'quran') {
        return `
          <div class="bookmark-row">
            <span class="bookmark-row__num">${b.parahNumber || b.surahNumber}</span>
            <div class="bookmark-row__body">
              ${bmTitleHtml(b, b.parahNumber ? `Parah ${b.parahNumber} • ${b.surahName} - Ayah ${b.ayahNumber}` : `${b.surahName} — Ayah ${b.ayahNumber}`)}
              <div class="bookmark-row__date">Saved ${new Date(b.createdAt).toLocaleDateString()}</div>
            </div>
            <div class="bookmark-row__actions">
              <button class="btn btn--ghost btn--sm" data-open-quran="${b.openKey}" data-parah="${b.parahNumber || ""}">Open</button>
              <button class="ayah-action" data-remove-quran="${b.removeKey}" aria-label="Remove bookmark">${typeof ICONS !== "undefined" && ICONS.trash ? ICONS.trash : '🗑️'}</button>
            </div>
          </div>
        `;
      } else {
        return `
          <div class="bookmark-row bookmark-row--translation">
            <span class="bookmark-row__num">${b.surahNumber}</span>
            <div class="bookmark-row__body">
              ${bmTitleHtml(b, b.titleText)}
              <div class="bookmark-row__date">Saved ${new Date(b.createdAt).toLocaleDateString()}</div>
            </div>
            <div class="bookmark-row__actions">
              <button class="btn btn--ghost btn--sm" data-open-trans="${b.openKey}">Open</button>
              <button class="ayah-action" data-remove-trans="${b.removeKey}" aria-label="Remove bookmark">${typeof ICONS !== "undefined" && ICONS.trash ? ICONS.trash : '🗑️'}</button>
            </div>
          </div>
        `;
      }
    }).join("");

    // Event Listeners for Quran Bookmarks
    unifiedList.querySelectorAll("[data-open-quran]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const [s, a] = btn.dataset.openQuran.split(":");
      const parah = Number(btn.dataset.parah);
      if (parah) {
        state.pendingParahJump = { parah, surah: Number(s), ayah: Number(a) };
        navigate(`/para/${parah}`);
      } else {
        navigate(`/surah/${s}/${a}`);
      }
    });
  });

    unifiedList.querySelectorAll("[data-remove-quran]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const [s, a] = btn.dataset.removeQuran.split(":").map(Number);
        const b = quranBookmarks.find((x) => x.surahNumber === s && x.ayahNumber === a);
        const meta = state.surahs ? state.surahs.find((x) => x.number === s) : null;
        await toggleBookmark(s, meta ? meta.name : (b ? b.surahName : ""), a);
        renderBookmarks();
      });
    });

    // Event Listeners for Quran word-by-word bookmarks
    unifiedList.querySelectorAll("[data-open-qm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [s, a] = btn.dataset.openQm.split(":");
        navigate(`/quran/${s}/${a}`);
      });
    });

    unifiedList.querySelectorAll("[data-remove-qm]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await qmRemoveBookmark(Number(btn.dataset.removeQm));
        renderBookmarks();
      });
    });

    // Event Listeners for Translation Bookmarks
    unifiedList.querySelectorAll("[data-open-trans]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [surahNum, ayahNum, mode, id] = btn.dataset.openTrans.split(":");
        navigate(`/translation/${mode}/${id}?ayah=${ayahNum}`);
      });
    });

    unifiedList.querySelectorAll("[data-remove-trans]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const [surahNum, ayahNum, mode, id] = btn.dataset.removeTrans.split(":");
        const item = { surahNumber: Number(surahNum), ayahNumber: Number(ayahNum), mode, modeId: Number(id) };
        if (typeof toggleTranslationBookmark === "function") {
          await toggleTranslationBookmark(item);
        } else if (window.store && window.store.toggleTranslationBookmark) {
          window.store.toggleTranslationBookmark(item);
        }
        renderBookmarks();
      });
    });
    // Pencil (rename) buttons
    unifiedList.querySelectorAll("[data-bm-edit]").forEach((btn) => {
      btn.addEventListener("click", () => bmStartRename(btn.closest(".bookmark-row__title")));
    });
  }
}
export function getReciterAudioUrl(surahNumber, ayahNumber = null) {
  const selectedReciterId = store.getReciter();
  const reciters = state.reciters || [];
  
  const activeReciter = reciters.find((r) => r.id === selectedReciterId) || {
    server: "https://server12.mp3quran.net/maher/",
    ayahServer: "https://everyayah.com/data/MaherAlMuaiqly128kbps/",
  };

  if (ayahNumber !== null) {
      const paddedSurah = String(surahNumber).padStart(3, '0');
      const paddedAyah = String(ayahNumber).padStart(3, '0');
      
      const cleanServer = activeReciter.ayahServer.replace(/\/+$/, '');
      return `${cleanServer}/${paddedSurah}${paddedAyah}.mp3`;
    }
  
  const paddedSurah = String(surahNumber).padStart(3, "0");
  return `${activeReciter.server}${paddedSurah}.mp3`;
}

/* =========================================================
   RECITERS (Quran with Translation, per-ayah audio)
   One global choice, saved via store.setReciter() -> "quran.reciter"
   ========================================================= */
const RECITERS = [
  { id: "maher_almuaiqly",       name: "Maher Al-Muaiqly",                          sub: "Default",                    folder: "MaherAlMuaiqly128kbps" },
  { id: "yasser_aldosari",       name: "Sheikh Yasser Al-Dosari",                   sub: "",                           folder: "Yasser_Ad-Dussary_128kbps" },
  { id: "sudais",                name: "Abdul Rahman Al-Sudais",                    sub: "",                           folder: "Abdurrahmaan_As-Sudais_192kbps" },
  { id: "saud_alshuraim",        name: "Saud Al-Shuraim",                           sub: "",                           folder: "Saood_ash-Shuraym_128kbps" },
  { id: "saad_alghamdi",         name: "Saad Al-Ghamdi",                            sub: "",                           folder: "Ghamadi_40kbps" },
  { id: "abubakr_alshatri",      name: "Abu Bakr Al-Shatri",                        sub: "",                           folder: "Abu_Bakr_Ash-Shaatree_128kbps" },
  { id: "nasser_alqatami",       name: "Nasser Al Qatami",                          sub: "",                           folder: "Nasser_Alqatami_128kbps" },
  { id: "hani_rifai",            name: "Hani Ar-Rifai",                             sub: "",                           folder: "Hani_Rifai_192kbps" },
  { id: "ahmed_alajmi",          name: "Ahmed Al-Ajmi",                             sub: "",                           folder: "Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net" },
  { id: "minshawi",              name: "Mohamed Siddiq El-Minshawi",                sub: "",                           folder: "Minshawy_Murattal_128kbps" },
  { id: "husary",                name: "Mahmoud Khalil Al-Husary",                  sub: "",                           folder: "Husary_128kbps" },
  { id: "alafasy",               name: "Mishary Rashid Alafasy",                    sub: "",                           folder: "Alafasy_128kbps" },
  { id: "abdul_basit_mujawwad", name: "Abdul Basit Abdul Samad",                    sub: "",                   folder: "Abdul_Basit_Mujawwad_128kbps" },
  { id: "abdul_basit_murattal",  name: "Abdul Basit Abdul Samad",   sub: "Murattal",            folder: "Abdul_Basit_Murattal_192kbps" },
  { id: "minshawi_mujawwad",     name: "Mohamed Siddiq El-Minshawi", sub: "Mujawwad",            folder: "Minshawy_Mujawwad_192kbps" },
  { id: "husary_mujawwad",       name: "Mahmoud Khalil Al-Husary",   sub: "Mujawwad",            folder: "Husary_128kbps_Mujawwad" },
  { id: "husary_muallim",        name: "Mahmoud Khalil Al-Husary",   sub: "Muallim (teaching)",  folder: "Husary_Muallim_128kbps" },
  { id: "aziz_alili",            name: "Aziz Alili",                 sub: "",                    folder: "aziz_alili_128kbps" },
  { id: "karim_mansoori",        name: "Karim Mansoori",             sub: "",                    folder: "Karim_Mansoori_40kbps" },
  { id: "parhizgar",             name: "Parhizgar",                  sub: "",                    folder: "Parhizgar_48kbps" },
  { id: "warsh_ibrahim_dosary",  name: "Ibrahim Al-Dosary",          sub: "Warsh",               folder: "warsh_ibrahim_aldosary_128kbps" },
  { id: "warsh_yassin_jazaery",  name: "Yassin Al-Jazaery",          sub: "Warsh",               folder: "warsh_yassin_al_jazaery_64kbps" },
  { id: "abdullah_matrood",   name: "Abdullah Al-Mattrod",    sub: "", folder: "Abdullah_Matroud_128kbps" },
  { id: "abdullah_juhany",    name: "Abdullah Al-Johany",     sub: "", folder: "Abdullaah_3awwaad_Al-Juhaynee_128kbps" },
  { id: "ali_jaber",          name: "Ali Jaber",              sub: "", folder: "Ali_Jaber_64kbps" },
  { id: "muhammad_ayub",      name: "Muhammad Ayub",          sub: "", folder: "Muhammad_Ayyoub_128kbps" },
  { id: "ali_hudhaify",       name: "Ali Al-Hudhaify",        sub: "", folder: "Hudhaify_128kbps" },
  { id: "khaled_qahtani",     name: "Khaled Al-Qahtani",      sub: "", folder: "Khaalid_Abdullaah_al-Qahtaanee_192kbps" },
  { id: "nabil_rifai",        name: "Nabil Al-Rifai",         sub: "", folder: "Nabil_Rifa3i_48kbps" },
  { id: "mahmoud_banna",      name: "Mahmoud Ali Al-Banna",   sub: "", folder: "mahmoud_ali_al_banna_32kbps" },
  { id: "fares_abbad",        name: "Fares Abbad",            sub: "", folder: "Fares_Abbad_64kbps" },
  { id: "ayman_suwaid",       name: "Ayman Rushdi Suwaid",    sub: "", folder: "Ayman_Sowaid_64kbps" },
  { id: "salah_bukhatir",     name: "Salah Bukhatir",         sub: "", folder: "Salaah_AbdulRahman_Bukhatir_128kbps" },
  { id: "khalifa_tunaiji",    name: "Khalifa Al Taniji",      sub: "", folder: "khalefa_al_tunaiji_64kbps" },
  { id: "abdullah_basfar",    name: "Abdullah Basfer",        sub: "", folder: "Abdullah_Basfar_192kbps" },
  { id: "ali_hajjaj",         name: "Ali Hajjaj Alsouasi",    sub: "", folder: "Ali_Hajjaj_AlSuesy_128kbps" },
  { id: "tablawy",            name: "Mohammad Al-Tablawy",    sub: "", folder: "Mohammad_al_Tablaway_128kbps" },
  { id: "muhammad_jibreel",   name: "Mohammed Jibreel",       sub: "", folder: "Muhammad_Jibreel_128kbps" },
  { id: "yaser_salamah",      name: "Yasser Salamah",         sub: "", folder: "Yaser_Salamah_128kbps" },
  { id: "sahl_yassin",        name: "Sahl Yassin",            sub: "", folder: "Sahl_Yassin_128kbps" },
  { id: "salah_budair",       name: "Salah Albudair",         sub: "", folder: "Salah_Al_Budair_128kbps" },
  { id: "muhsin_qasim",       name: "Abdulmohsen Al-Qasim",   sub: "", folder: "Muhsin_Al_Qasim_192kbps" },
  { id: "ibrahim_akhdar",     name: "Ibrahim Al-Akdar",       sub: "", folder: "Ibrahim_Akhdar_32kbps" },
  { id: "akram_alaqimy",      name: "Akram Alalaqmi",         sub: "", folder: "Akram_AlAlaqimy_128kbps" },
  { id: "ahmad_nuaina",       name: "Ahmad Nuaina",           sub: "", folder: "Ahmed_Neana_128kbps" },
  { id: "muhammad_abdulkareem", name: "Mohammad Abdullkarem", sub: "", folder: "Muhammad_AbdulKareem_128kbps" },
];

const HEADPHONES_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path fill="currentColor" d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>`;
const TICK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;

function getActiveReciter() {
  const id = store.getReciter();
  return RECITERS.find((r) => r.id === id) || RECITERS[0];
}

function getAyahAudioUrl(surahNumber, ayahNumber) {
  const r = getActiveReciter();
  const s = String(surahNumber).padStart(3, "0");
  const a = String(ayahNumber).padStart(3, "0");
  return `https://everyayah.com/data/${r.folder}/${s}${a}.mp3`;
}

function openReciterModal() {
  document.querySelectorAll(".reciter-overlay").forEach((el) => el.remove());
  const activeId = getActiveReciter().id;

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay reciter-overlay";
  overlay.innerHTML = `
    <div class="modal reciter-modal" role="dialog" aria-label="Choose reciter">
      <button class="icon-btn modal-close" id="reciter-close" aria-label="Close">${ICONS.close}</button>
      <h2>Choose Reciter</h2>
      <p class="modal-sub">Applies to every surah and parah.</p>
      <div class="reciter-list">
        ${transAudioHtml()}
      ${RECITERS.map((r) => `
          <button type="button" class="reciter-option ${r.id === activeId ? "is-active" : ""}" data-reciter="${r.id}" aria-pressed="${r.id === activeId}">
           ${reciterAvatar(r)}
          <span class="reciter-option__text">
              <span class="reciter-option__name">${r.name}</span>
              ${r.sub ? `<span class="reciter-option__sub">${r.sub}</span>` : ""}
            </span>
            <span class="reciter-option__tick" aria-hidden="true">${TICK_ICON}</span>
          </button>`).join("")}
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  wireTransAudio(overlay);

  const onKey = (e) => { if (e.key === "Escape") close(); };
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
  document.addEventListener("keydown", onKey);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  overlay.querySelector("#reciter-close").addEventListener("click", close);

  overlay.querySelectorAll(".reciter-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      const reciter = RECITERS.find((r) => r.id === btn.dataset.reciter);
      if (!reciter) return;
      store.setReciter(reciter.id);
      overlay.querySelectorAll(".reciter-option").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      toast(`Reciter: ${reciter.name}${reciter.sub && reciter.sub !== "Default" ? " (" + reciter.sub + ")" : ""}`, "success");
      setTimeout(close, 250);
    });
  });
}

/* =====================================================
   ARABIC FONT SETTING (Settings → Appearance → Arabic font)
   Applies to Normal Quran AND Quran with Translation.
   Saved with store.setArabicFont() (same rules as theme / text size).
   ===================================================== */
const ARABIC_FALLBACK = "'Amiri Quran', 'Scheherazade New', serif"; // always last: nothing can look broken
const ARABIC_SAMPLE = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";

const ARABIC_FONTS = [
  { id: "uthmani", name: "Uthmani script (Default)", family: "Amiri Quran", google: "Amiri+Quran" },
  { id: "indopak", name: "Naskh Script (Noto Naskh Arabic)", family: "Noto Naskh Arabic", google: "Noto+Naskh+Arabic" },
  // Add  file: "assets/fonts/KFGQPC-Hafs-Smart.woff2"  only AFTER you put the file there (until then it looks like the default).
  { id: "kfgqpc", name: "KFGQPC Hafs Smart", family: "KFGQPC Hafs Smart",
    local: ["KFGQPC Uthmanic Script HAFS", "KFGQPC HAFS Uthmanic Script"] },
  // Same here:  file: "assets/fonts/Sini-Script.woff2"
   { id: "sini", name: "ṣīnī (Chinese) script", family: "Sini Script", plain: true,
    fallback: { family: "Aref Ruqaa", google: "Aref+Ruqaa" } },
  { id: "amiri", name: "Amiri", family: "Amiri", google: "Amiri" },
  { id: "amiribold", name: "Amiri Bold", family: "Amiri", google: "Amiri:wght@700", weight: 700 },
  { id: "scheherazade", name: "Scheherazade New", family: "Scheherazade New", google: "Scheherazade+New" },
  { id: "scheherazadebold", name: "Scheherazade New Bold", family: "Scheherazade New", google: "Scheherazade+New:wght@700", weight: 700 },
  { id: "naskh", name: "Noto Naskh Arabic", family: "Noto Naskh Arabic", google: "Noto+Naskh+Arabic" },
  { id: "naskhbold", name: "Noto Naskh Arabic Bold", family: "Noto Naskh Arabic", google: "Noto+Naskh+Arabic:wght@700", weight: 700 },
  { id: "lateef", name: "Lateef", family: "Lateef", google: "Lateef" },
  { id: "harmattan", name: "Harmattan", family: "Harmattan", google: "Harmattan" },
  { id: "notosans", name: "Noto Sans Arabic", family: "Noto Sans Arabic", google: "Noto+Sans+Arabic" },
  { id: "notokufi", name: "Noto Kufi Arabic", family: "Noto Kufi Arabic", google: "Noto+Kufi+Arabic" },
  { id: "plexarabic", name: "IBM Plex Sans Arabic", family: "IBM Plex Sans Arabic", google: "IBM+Plex+Sans+Arabic", plain: true },
  { id: "cairo", name: "Cairo", family: "Cairo", google: "Cairo", plain: true },
  { id: "tajawal", name: "Tajawal", family: "Tajawal", google: "Tajawal", plain: true },
  { id: "elmessiri", name: "El Messiri", family: "El Messiri", google: "El+Messiri", plain: true },
  { id: "almarai", name: "Almarai", family: "Almarai", google: "Almarai", plain: true },
  { id: "mada", name: "Mada", family: "Mada", google: "Mada", plain: true },
  { id: "lalezar", name: "Lalezar", family: "Lalezar", google: "Lalezar", plain: true },
];

const loadedFontCss = new Set(["Amiri+Quran", "Scheherazade+New"]);
const previewFontCss = new Set();

function getArabicFontById(id) {
  return ARABIC_FONTS.find((f) => f.id === id) || ARABIC_FONTS[0];
}

function arabicFontStack(font) {
  return `'${font.family}', ${font.fallback ? `'${font.fallback.family}', ` : ""}${ARABIC_FALLBACK}`;
}

function addFontStylesheet(href, onFail) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.onerror = () => { link.remove(); if (onFail) onFail(); };
  document.head.appendChild(link);
}

function loadGoogleFont(param) {
  if (!param || loadedFontCss.has(param)) return;
  loadedFontCss.add(param);
  addFontStylesheet(`https://fonts.googleapis.com/css2?family=${param}&display=swap`, () => loadedFontCss.delete(param));
}

// Installed-on-device font (local) and/or your own file. With neither, nothing is requested, so no 404 errors.
function loadFontFile(font) {
  if (document.getElementById(`font-face-${font.id}`)) return;
  const sources = (font.local || []).map((n) => `local("${n}")`);
  if (font.file) sources.push(`url("${font.file}") format("woff2")`);
  if (!sources.length) return;
  const style = document.createElement("style");
  style.id = `font-face-${font.id}`;
  style.textContent = `@font-face{font-family:"${font.family}";src:${sources.join(", ")};font-display:swap;}`;
  document.head.appendChild(style);
}

function applyArabicFont(id) {
  const font = getArabicFontById(id);
  const root = document.documentElement;
  try {
    loadFontFile(font);
    loadGoogleFont(font.google);
    if (font.fallback) loadGoogleFont(font.fallback.google);
  } catch (e) {}

  if (font.id === "uthmani") {
    root.style.removeProperty("--quran");
    root.style.removeProperty("--quran-trans");
  } else {
    const stack = arabicFontStack(font);
    root.style.setProperty("--quran", stack);
    root.style.setProperty("--quran-trans", stack);
  }
  root.setAttribute("data-arabic-font", font.id);
  root.setAttribute("data-arabic-plain", font.plain ? "1" : "0");
  if (font.weight) root.setAttribute("data-arabic-weight", "bold"); else root.removeAttribute("data-arabic-weight");
  return font;
}

function loadFontPreview(font) {
  [font.google, font.fallback && font.fallback.google].forEach((param) => {
    if (!param || loadedFontCss.has(param) || previewFontCss.has(param)) return;
    previewFontCss.add(param);
    addFontStylesheet(
      `https://fonts.googleapis.com/css2?family=${param}&text=${encodeURIComponent(ARABIC_SAMPLE)}&display=swap`
    );
  });
}

function openArabicFontModal() {
  document.querySelectorAll(".reciter-overlay").forEach((el) => el.remove());
  const activeId = getArabicFontById(store.getArabicFont()).id;
  ARABIC_FONTS.forEach(loadFontPreview);

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay reciter-overlay";
  overlay.innerHTML = `
    <div class="modal reciter-modal" role="dialog" aria-label="Choose Arabic font">
      <button class="icon-btn modal-close" id="font-close" aria-label="Close">${ICONS.close}</button>
      <h2>Arabic Font</h2>
      <p class="modal-sub">Applies to the Quran.</p>
      <div class="reciter-list">
        ${ARABIC_FONTS.map((f) => `
          <button type="button" class="reciter-option ${f.id === activeId ? "is-active" : ""}" data-font="${f.id}" aria-pressed="${f.id === activeId}">
            <span class="reciter-option__text">
              <span class="reciter-option__name">${f.name}</span>
              <span class="reciter-option__sub font-option__sample" dir="rtl" style="font-family:${arabicFontStack(f)};font-weight:${f.weight || 400}">${ARABIC_SAMPLE}</span>
            </span>
            <span class="reciter-option__tick" aria-hidden="true">${TICK_ICON}</span>
          </button>`).join("")}
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const onKey = (e) => { if (e.key === "Escape") close(); };
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
  document.addEventListener("keydown", onKey);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  overlay.querySelector("#font-close").addEventListener("click", close);

  overlay.querySelectorAll(".reciter-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      const font = applyArabicFont(btn.dataset.font);
      store.setArabicFont(font.id);
      overlay.querySelectorAll(".reciter-option").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      const label = document.getElementById("arabic-font-name");
      if (label) label.textContent = font.name;
      toast(`Arabic font: ${font.name}`, "success");
      setTimeout(close, 250);
    });
  });
}

// Apply saved font early before render
applyArabicFont(store.getArabicFont());


/* =====================================================
   RENDER: SETTINGS
   ===================================================== */
function renderSettings() {
  const theme = store.getTheme();
  const textSize = store.getTextSize();
  const autoplay = store.getAutoplay();
  const consent = store.getCookieConsent();

  const view = document.getElementById("view");
  view.innerHTML = `
    <section class="section">
      <h2 class="section__title">Settings</h2>
    </section>
    <div class="settings-grid">
      <div class="settings-card">
        <h3>Appearance</h3>
        <p>Choose how Quran looks on this device.</p>
        <div class="settings-row">
          <span class="settings-row__label">Theme</span>
          <div class="segmented" id="theme-segmented">
            <button data-v="light" class="${theme === "light" ? "active" : ""}">Light</button>
            <button data-v="dark" class="${theme === "dark" ? "active" : ""}">Dark</button>
          </div>
        </div>
        <div class="settings-row">
          <span class="settings-row__label">Arabic text size</span>
          <div class="segmented" id="size-segmented">
            <button data-v="sm" class="${textSize === "sm" ? "active" : ""}">Small</button>
            <button data-v="md" class="${textSize === "md" ? "active" : ""}">Medium</button>
            <button data-v="lg" class="${textSize === "lg" ? "active" : ""}">Large</button>
          </div>
        </div>
        <div class="settings-row">
          <div>
            <div class="settings-row__label">Arabic font</div>
            <div class="settings-row__desc" id="arabic-font-name">${getArabicFontById(store.getArabicFont()).name}</div>
          </div>
          <button class="btn btn--ghost btn--sm" id="change-arabic-font">Change</button>
        </div>
      </div>

      <div class="settings-card">
        <h3>Audio</h3>
        <p>Recitation by Maher Al-Muaiqly.</p>
        <div class="settings-row">
          <div>
            <div class="settings-row__label">Autoplay next surah</div>
            <div class="settings-row__desc">Continue to the next surah when one finishes.</div>
          </div>
          <button class="switch ${autoplay ? "is-on" : ""}" id="autoplay-switch" role="switch" aria-checked="${autoplay}"></button>
        </div>
      </div>
      
      <div class="settings-card">
        <h3>Privacy</h3>
        <p>Your current choice: <strong>${consent === "accepted" ? "Accepted" : consent === "rejected" ? "Rejected" : "Not set"}</strong></p>
        <div class="settings-row">
          <div>
            <div class="settings-row__label">Cookie & local storage preference</div>
            <div class="settings-row__desc">Controls whether bookmarks and progress are remembered on this device.</div>
          </div>
          <button class="btn btn--ghost btn--sm" id="reopen-cookie">Change</button>
        </div>
      </div>

      <div class="settings-card">
        <h3>Account</h3>
        ${
          state.user
            ? `<p>Signed in as <strong>${state.user.email}</strong>.</p>
               <button class="btn btn--ghost" id="settings-logout">Log out</button>`
            : `<p>Sign in to sync bookmarks and reading progress across devices.</p>
               <button class="btn btn--accent" id="settings-login">Sign in / Sign up</button>`
        }
      </div>
    </div>
  `;

  
  document.querySelectorAll("#theme-segmented button").forEach((b) =>
    b.addEventListener("click", () => {
      store.setTheme(b.dataset.v);
      renderShell();
      renderView();
    })
  );
  document.querySelectorAll("#size-segmented button").forEach((b) =>
    b.addEventListener("click", () => {
      store.setTextSize(b.dataset.v);
      renderView();
    })
  );
  document.getElementById("autoplay-switch").addEventListener("click", (e) => {
    const next = !store.getAutoplay();
    store.setAutoplay(next);
    e.target.classList.toggle("is-on", next);
    e.target.setAttribute("aria-checked", String(next));
  });
  document.getElementById("reopen-cookie").addEventListener("click", showCookieBanner);
  document.getElementById("change-arabic-font").addEventListener("click", openArabicFontModal);
  const logoutBtn = document.getElementById("settings-logout");
  if (logoutBtn) logoutBtn.addEventListener("click", doLogout);
  const loginBtn = document.getElementById("settings-login");
  if (loginBtn) loginBtn.addEventListener("click", openAuthModal);
  }

/* =====================================================
   RENDER: ACCOUNT
   ===================================================== */
function renderAccount() {
  const view = document.getElementById("view");
  if (!state.user) {
    navigate("/");
    return;
  }
  view.innerHTML = `
    <div class="account-card">
      <div class="account-avatar">${state.user.name ? state.user.name[0].toUpperCase() : "U"}</div>
      <h2 style="font-family:var(--serif); font-weight:500;">${state.user.name || "Reader"}</h2>
      <p style="color:var(--muted); margin-bottom:20px;">${state.user.email}</p>
      <p style="color:var(--muted); font-size:.85rem;">${(state.bookmarks ? state.bookmarks.length : 0) + (state.translationBookmarks ? state.translationBookmarks.length : 0) + (typeof qmGetBookmarks === "function" ? qmGetBookmarks().length : (state.qmBookmarks ? state.qmBookmarks.length : 0))} ${((state.bookmarks ? state.bookmarks.length : 0) + (state.translationBookmarks ? state.translationBookmarks.length : 0) + (typeof qmGetBookmarks === "function" ? qmGetBookmarks().length : (state.qmBookmarks ? state.qmBookmarks.length : 0))) === 1 ? "bookmark" : "bookmarks"} saved to your account</p>
      <button class="btn btn--ghost" id="logout-btn" style="margin-top:16px;">Log out</button>
    </div>
  `;
  document.getElementById("logout-btn").addEventListener("click", doLogout);
}

async function doLogout() {
  try {
    await api.logout();
  } catch (e) {
    /* ignore */
  }
  state.user = null;
  await refreshBookmarksAndProgress();
  toast("Signed out.", "success");
  navigate("/");
  renderShell();
  renderView();
}

/* =========================================================
   AUDIO: PER-AYAH PLAYBACK MANAGER
   ========================================================= */

function playAyahAudio(surahNumber, ayahNumber, buttonEl = null) {
  const audioUrl = getReciterAudioUrl(surahNumber, ayahNumber);

  // If already playing the exact same ayah, toggle play/pause
  if (state.activeAyahAudio && state.activeAyahAudio.url === audioUrl) {
    if (state.activeAyahAudio.instance.paused) {
      state.activeAyahAudio.instance.play();
      if (buttonEl) buttonEl.innerHTML = "⏸";
    } else {
      state.activeAyahAudio.instance.pause();
      if (buttonEl) buttonEl.innerHTML = "▶";
    }
    return;
  }

  // Stop any existing playing audio
  if (state.activeAyahAudio && state.activeAyahAudio.instance) {
    state.activeAyahAudio.instance.pause();
    if (state.activeAyahAudio.buttonEl) {
      state.activeAyahAudio.buttonEl.innerHTML = "▶";
    }
  }

  // Clear main surah audio player if playing
  if (state.audio && typeof state.audio.pause === 'function') {
    state.audio.pause();
    state.audio = null;
  }

  // Remove previous highlights
  document.querySelectorAll(".translation-row--active, .ayah-row--active").forEach((el) => {
    el.classList.remove("translation-row--active", "ayah-row--active");
  });

  const audioInstance = new Audio(audioUrl);
  state.activeAyahAudio = {
    url: audioUrl,
    instance: audioInstance,
    surahNumber,
    ayahNumber,
    buttonEl,
  };

  if (buttonEl) buttonEl.innerHTML = "⏸";

  // Smoothly scroll to the active ayah text safely without highlights or borders
  setTimeout(() => {
    const activeEl = document.getElementById(`trans-ayah-${ayahNumber}`) || 
                     document.getElementById(`ayah-${ayahNumber}`) || 
                     document.querySelector(`[data-ayah="${ayahNumber}"]`);
                     
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, 150);

  audioInstance.play().catch(err => {
    console.warn("Audio playback safely caught:", err);
  });

  // Reset button state and row highlight on playback finish
    audioInstance.onended = () => {
      if (buttonEl) buttonEl.innerHTML = "▶";
      
      // Safely find and remove the active class without crashing
      const activeRow = document.querySelector(`[data-ayah="${state.activeAyahAudio}"]`);
      if (activeRow) {
        activeRow.classList.remove("translation-row--active", "ayah-row--active");
      }
      state.activeAyahAudio = null;
    };
}

/* =========================================================
   RENDER: TRANSLATION READER (#/translation)
   ========================================================= */

   // Unconditionally force-update api.getParaTranslation for Parah mode
// Unconditionally force-update api.getParaTranslation for Parah mode
if (typeof api !== "undefined") {
  api.getParaTranslation = async (juzNumber, lang) => {
    const edition = api.translationEdition(lang);
    
    // Fetch Arabic Uthmani text and requested translation in parallel
    const [arabicRes, transRes] = await Promise.all([
      fetch(`https://api.alquran.cloud/v1/juz/${juzNumber}/quran-uthmani`),
      fetch(`https://api.alquran.cloud/v1/juz/${juzNumber}/${edition}`)
    ]);

    const arabicData = await arabicRes.json();
    const transData = await transRes.json();

    if (
      arabicData && (arabicData.code === 200 || arabicData.status === "OK") &&
      transData && (transData.code === 200 || transData.status === "OK")
    ) {
      const arabicAyahs = arabicData.data.ayahs;
      const transAyahs = transData.data.ayahs;

      const ayahs = arabicAyahs.map((a, index) => ({
        surahNumber: a.surah.number,
        ayahNumber: a.numberInSurah,
        arabicText: a.text,
        translationText: transAyahs[index] ? transAyahs[index].text : ""
      }));

      return { ayahs };
    }
    throw new Error("Failed to fetch Juz translation");
  };
}

 const JUZ_META = [
        { name: "Alif Lam Meem", arabic: "آلم", ayahs: "Al-Fatihah 1 - Al-Baqarah 141" },
        { name: "Sayaqool", arabic: "سَيَقُولُ", ayahs: "Al-Baqarah 142 - Al-Baqarah 252" },
        { name: "Tilka 'r-Rusul", arabic: "تِلْكَ الرُّسُلُ", ayahs: "Al-Baqarah 253 - Aal-E-Imran 92" },
        { name: "Lan Tanalu", arabic: "لَنْ تَنَالُوا", ayahs: "Aal-E-Imran 93 - An-Nisa 23" },
        { name: "Wal Muhsanat", arabic: "وَالْمُحْصَنَاتُ", ayahs: "An-Nisa 24 - An-Nisa 147" },
        { name: "La Yuhibbu-Allah", arabic: "لَا يُحِبُّ اللَّهُ", ayahs: "An-Nisa 148 - Al-Ma'idah 81" },
        { name: "Wa Iza Sami'u", arabic: "وَإِذَا سَمِعُوا", ayahs: "Al-Ma'idah 82 - Al-An'am 110" },
        { name: "Wa Lau Annana", arabic: "وَلَوْ أَنَّنَا", ayahs: "Al-An'am 111 - Al-A'raf 87" },
        { name: "Qal Al-Mala'u", arabic: "قَالَ الْمَلَأُ", ayahs: "Al-A'raf 88 - Al-Anfal 40" },
        { name: "Wa A'lamu", arabic: "وَاعْلَمُوا", ayahs: "Al-Anfal 41 - At-Tawbah 92" },
        { name: "Yatazerona", arabic: "يَعْتَذِرُونَ", ayahs: "At-Tawbah 93 - Hud 5" },
        { name: "Wa Ma Min Da'abbatin", arabic: "وَمَا مِنْ دَابَّةٍ", ayahs: "Hud 6 - Yusuf 52" },
        { name: "Wa Ma Ubarri'u", arabic: "وَمَا أُبَرِّئُ", ayahs: "Yusuf 53 - Ibrahim 52" },
        { name: "Rubama", arabic: "رُبَمَا", ayahs: "Al-Hijr 1 - An-Nahl 128" },
        { name: "Subhanallazi", arabic: "سُبْحَانَ الَّذِي", ayahs: "Al-Isra 1 - Al-Kahf 74" },
        { name: "Qala Alam", arabic: "قَالَ أَلَمْ", ayahs: "Al-Kahf 75 - Ta-Ha 135" },
        { name: "Iqtaraba Li-n-Nasi", arabic: "اقْتَرَبَ لِلنَّاسِ", ayahs: "Al-Anbiya 1 - Al-Hajj 78" },
        { name: "Qad Aflaha", arabic: "قَدْ أَفْلَحَ", ayahs: "Al-Mu'minun 1 - Al-Furqan 20" },
        { name: "Wa Qala Allazina", arabic: "وَقَالَ الَّذِينَ", ayahs: "Al-Furqan 21 - An-Naml 55" },
        { name: "A'man Khalaqa", arabic: "أَمَّنْ خَلَقَ", ayahs: "An-Naml 56 - Al-Ankabut 45" },
        { name: "Utlu Ma Ohiya", arabic: "اتْلُ مَا أُوحِيَ", ayahs: "Al-Ankabut 46 - Al-Ahzab 30" },
        { name: "Wa Man Yaqnut", arabic: "وَمَنْ يَقْنُتْ", ayahs: "Al-Ahzab 31 - Ya-Sin 27" },
        { name: "Wa Ma Liya", arabic: "وَمَا لِيَ", ayahs: "Ya-Sin 28 - Az-Zumar 31" },
        { name: "Faman Azlamu", arabic: "فَمَنْ أَظْلَمُ", ayahs: "Az-Zumar 32 - Fussilat 46" },
        { name: "Ilaihi Yuraddu", arabic: "إِلَيْهِ يُرَدُّ", ayahs: "Fussilat 47 - Al-Jathiyah 37" },
        { name: "Ha'a Meem", arabic: "حم", ayahs: "Al-Ahqaf 1 - Qaf 45" },
        { name: "Qala Fama Khatbukum", arabic: "قَالَ فَمَا خَطْبُكُمْ", ayahs: "Az-Zariyat 1 - Al-Hadid 29" },
        { name: "Qad Sami'a-Allah", arabic: "قَدْ سَمِعَ اللَّهُ", ayahs: "Al-Mujadila 1 - At-Tahrim 12" },
        { name: "Tabarakallazi", arabic: "تَبَارَكَ الَّذِي", ayahs: "Al-Mulk 1 - Al-Mursalat 50" },
        { name: "Amma Yatasa'alun", arabic: "عَمَّ يَتَسَاءَلُونَ", ayahs: "An-Naba 1 - An-Nas 6" }
      ];

const TAFSIR_MESSAGES = {
  en: { loading: "Loading tafsir…", empty: "No commentary is available for this ayah in this tafsir.", error: "Couldn't load the tafsir. Tap to close, then try again.", label: "Show tafsir" },
  ur: { loading: "تفسیر لوڈ ہو رہی ہے…", empty: "اس آیت کے لیے اس تفسیر میں کوئی شرح دستیاب نہیں۔", error: "تفسیر لوڈ نہیں ہو سکی۔ بند کر کے دوبارہ کوشش کریں۔", label: "تفسیر دیکھیں" },
  tr: { loading: "Tefsir yükleniyor…", empty: "Bu ayet için bu tefsirde yorum bulunamadı.", error: "Tefsir yüklenemedi. Kapatıp tekrar deneyin.", label: "Tefsiri göster" },
};

function tafsirEscape(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function sanitizeTafsirHtml(raw) {
  let html = String(raw || "");
  if (!/<[a-z][\s\S]*>/i.test(html)) {
    html = tafsirEscape(html).replace(/\n{2,}/g, "</p><p>").replace(/\n/g, "<br>");
    html = `<p>${html}</p>`;
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script,style,iframe,object,embed,link,meta,form,input,button,svg,img,video,audio").forEach((n) => n.remove());
  doc.body.querySelectorAll("*").forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const bad = /^\s*(javascript|data|vbscript):/i.test(attr.value);
      if (name.startsWith("on") || name === "style" || name === "srcdoc" || ((name === "href" || name === "src") && bad)) {
        el.removeAttribute(attr.name);
      }
    });
    if (el.tagName === "A") {
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer");
    }
  });
  return doc.body.innerHTML;
}

async function toggleTafsir(row, open) {
  if (!row) return;
  const panel = row.querySelector(".tafsir-panel");
  const body = panel && panel.querySelector(".tafsir-panel__body");
  if (!panel || !body) return;

  if (!open) {
    const selected = window.getSelection ? String(window.getSelection()).trim() : "";
    if (selected) return;
    panel.dataset.token = ""; 
    row.classList.remove("is-tafsir-open"); 
    return;
  }

  const lang = store.getLanguage ? store.getLanguage() : "en";
  const msg = TAFSIR_MESSAGES[lang] || TAFSIR_MESSAGES.en;
  const token = String(Date.now() + Math.random());
  panel.dataset.token = token;
  panel.setAttribute("dir", isRtlLang(lang) ? "rtl" : "ltr");
  panel.setAttribute("lang", lang);

  body.innerHTML = `<div class="tafsir-panel__status">${msg.loading}</div>`;
  row.classList.add("is-tafsir-open"); 

  try {
    const res = await api.getTafsir(Number(panel.dataset.surah), Number(panel.dataset.ayah), lang);
    if (panel.dataset.token !== token) return; 
    if (res.status === "unavailable") {
  body.innerHTML = `<div class="tafsir-panel__status">${msg.error}</div>`;
  return;
}
    body.innerHTML = res.text
      ? `<div class="tafsir-panel__text">${sanitizeTafsirHtml(res.text)}</div><div class="tafsir-panel__source">${tafsirEscape(res.name)}</div>`
      : `<div class="tafsir-panel__status">${msg.empty}</div>`;
  } catch (err) {
    if (panel.dataset.token !== token) return;
    console.warn("Tafsir load failed:", err);
    body.innerHTML = `<div class="tafsir-panel__status">${msg.error}</div>`;
  }
}

async function renderTranslationReader(mode = "surah", id = 1) {
  const currentLang = store.getLanguage ? store.getLanguage() : "en";
  const view = document.getElementById("view");

// Surah metadata for the rich header + prev/next cards (surah mode only)
  const surahNo = Number(id);
  const surahMeta = mode === "surah" ? (state.surahs || []).find((x) => x.number === surahNo) : null;
  const prevSurah = surahMeta ? (state.surahs || []).find((x) => x.number === surahNo - 1) : null;
  const nextSurah = surahMeta ? (state.surahs || []).find((x) => x.number === surahNo + 1) : null;
  const paraMeta = mode === "para" ? (JUZ_META[Number(id) - 1] || null) : null;

  view.innerHTML = `
    <div class="reader-container">
      <div class="reader-header glass-card" style="display: flex; flex-direction: column; gap: 1rem; position: relative;">
      
      <!-- Top Bar: Back Button Left, Glassy White Language Dropdown Right -->
      <div style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
        <button class="btn btn--ghost" id="btn-back-trans" style="display: flex; align-items: center; white-space: nowrap; width: auto; height: 38px; font-size: 0.8rem; padding: 6px 10px;">← ${t("common.back", "All Surahs")}</button>
        
       <button type="button" class="lang-pill" data-lang-open aria-label="Choose language">${langFlagSvg(currentLang)}<span>${langNativeName(currentLang)}</span></button>
      </div>

     <!-- Centered Title Below -->
      ${surahMeta ? `
      <div class="reader-header__title" style="width: 100%; text-align: center;">
        <div class="reader-header__eyebrow">Surah ${surahMeta.number} of 114 · ${t("translation.title", "Translation Mode")}</div>
        <div class="reader-header__arabic">${surahMeta.arabicName}</div>
        <div class="reader-header__name">${surahMeta.name} · ${surahMeta.englishMeaning}</div>
        <div class="reader-header__meta">${surahMeta.ayahCount} ayahs · ${surahMeta.revelationType}</div>
      </div>` : paraMeta ? `
      <div class="reader-header__title" style="width: 100%; text-align: center;">
        <div class="reader-header__eyebrow">Parah ${Number(id)} of 30 · ${t("translation.title", "Translation Mode")}</div>
        <div class="reader-header__arabic">${paraMeta.arabic}</div>
        <div class="reader-header__name">${paraMeta.name}</div>
        <div class="reader-header__meta">${paraMeta.ayahs}</div>
      </div>` : `
      <div class="reader-header__title" style="width: 100%; text-align: center;">
        <h2 style="margin: 0;">${mode === "para" ? `Para ${id}` : `Surah ${id}`} (${t("translation.title", "Translation Mode")})</h2>
      </div>`}

    </div>
      
      <div id="translation-content" class="translation-list text-size-${store.getTextSize()}" style="min-height: 70vh;">
        <div class="loading-state">${t("common.loading", "Loading translation...")}</div>
      </div>
    </div>

    ${surahMeta ? `
      <div class="reader-footer-nav" id="translation-footer-nav" style="display: flex; justify-content: space-between; gap: 0.75rem; margin: 2rem auto; max-width: 520px; width: 100%;">
        ${prevSurah ? `<a class="nav-link-card" href="#/translation/surah/${prevSurah.number}" style="flex: 1; max-width: 240px; padding: 0.85rem 1rem; border-radius: 12px; text-decoration: none;"><span class="nav-link-card__label">Previous</span><span class="nav-link-card__name">${prevSurah.number}. ${prevSurah.name}</span></a>` : `<span></span>`}
        ${nextSurah ? `<a class="nav-link-card nav-link-card--next" href="#/translation/surah/${nextSurah.number}" style="flex: 1; max-width: 240px; padding: 0.85rem 1rem; border-radius: 12px; text-decoration: none; text-align: right;"><span class="nav-link-card__label">Next</span><span class="nav-link-card__name">${nextSurah.number}. ${nextSurah.name}</span></a>` : `<span></span>`}
      </div>` : ""}
  `;

 // Keep the recitation bar when moving to another surah while audio is playing
  if (mode === "surah" && window.__transShowBar) window.__transShowBar();

    // Moving to another surah stays under /translation/surah/, so stop any running recitation first
  const footerNavEl = document.getElementById("translation-footer-nav");
  if (footerNavEl) {
    footerNavEl.addEventListener("click", (ev) => {
      if (ev.target.closest(".nav-link-card")) {
        // Safely stop any active audio element if it exists globally
        if (typeof window.stopAllAudio === "function") {
          window.stopAllAudio();
        } else if (window.currentAudio) {
          window.currentAudio.pause();
          window.currentAudio = null;
        }
      }
    });
  }

  document.getElementById("btn-back-trans").addEventListener("click", () => navigate("/translation"));
  

// Delegated Listener for Bookmark & Audio Play in Translation Reader
const translationContentEl = document.getElementById("translation-content");
if (translationContentEl && !translationContentEl.dataset.hasListener) {
  translationContentEl.dataset.hasListener = "true";
  
  translationContentEl.addEventListener("click", (e) => {
    const bookmarkBtn = e.target.closest(".btn-bookmark-trans");
    const playBtn = e.target.closest(".btn-play-trans");
   const optionBtn = e.target.closest("button[data-type]");
   if (e.target.closest(".btn-reciter-trans")) {
  e.preventDefault();
  e.stopPropagation();
  openReciterModal();
  return;
}
    // --- 0. TAFSIR: golden icon opens it, clicking the open panel closes it ---
    const tafsirBtn = e.target.closest(".tafsir-trigger");
    const tafsirPanel = e.target.closest(".tafsir-panel");
    if (tafsirBtn || tafsirPanel) {
      if (e.target.closest(".tafsir-panel a")) return; 
      e.preventDefault();
      e.stopPropagation();
      toggleTafsir((tafsirBtn || tafsirPanel).closest(".translation-row"), !!tafsirBtn);
      return;
    }
   // --- 1. HANDLE TRANSLATION BOOKMARK CLICK ---
      if (bookmarkBtn) {
        e.stopPropagation();
        e.stopImmediatePropagation();
        e.preventDefault();

        const surahNumber = parseInt(bookmarkBtn.dataset.surah, 10);
        const ayahNumber = parseInt(bookmarkBtn.dataset.ayah, 10);

        const item = {
          surahNumber: surahNumber,
          ayahNumber: ayahNumber,
          source: "translation",
          mode: mode || "surah",
          modeId: id || surahNumber,
          createdAt: Date.now()
        };

        if (typeof toggleTranslationBookmark === "function") {
        toggleTranslationBookmark(item);
    } else if (window.store && window.store.toggleTranslationBookmark) {
        window.store.toggleTranslationBookmark(item);
    }

    // Instantly toggle the active class and icon on the clicked button without full re-render
    const isNowActive = bookmarkBtn.classList.toggle("is-active");
    bookmarkBtn.setAttribute("aria-pressed", String(isNowActive));
    bookmarkBtn.innerHTML = isNowActive ? ICONS.bookmarkFilled : ICONS.bookmark;
  }

    // --- 2. HANDLE AUDIO PLAY BUTTON CLICK (SLIDE-DOWN MENU TOGGLE) ---
    if (playBtn) {
      const actionsDiv = playBtn.closest(".translation-row__actions");
      const existingMenu = actionsDiv.querySelector(".audio-dropdown-menu");
      
      // Close any other open menus
      translationContentEl.querySelectorAll(".audio-dropdown-menu").forEach((m) => m.remove());
      if (!existingMenu) {
        const surahNumber = playBtn.dataset.surah;
        const ayahNumber = playBtn.dataset.ayah;
        
        const menuHTML = `
       <div class="audio-dropdown-menu glass-card" style="display: inline-flex; align-items: center; gap: 0.6rem; margin-top: 0.6rem; padding: 0.4rem 0.6rem; border-radius: 10px; background: rgba(255, 255, 255, 0.12); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); border: 1px solid var(--border-color, rgba(128, 128, 128, 0.25)); box-shadow: 0 4px 15px rgba(0, 0, 0, 0.1); animation: slideDown 0.2s ease-out;">
        <button class="btn btn--sm audio-option-btn audio-option-btn--primary" data-type="ayah" data-surah="${surahNumber}" data-ayah="${ayahNumber}">▶ Play Ayah</button>
        <button class="btn btn--sm audio-option-btn audio-option-btn--secondary" data-type="surah" data-surah="${surahNumber}" data-ayah="${ayahNumber}">⏭ Play Surah</button>
        </div>
     `;
        actionsDiv.insertAdjacentHTML("beforeend", menuHTML);
      }
      return;
    }

    // --- 3. HANDLE AUDIO SLIDE-DOWN OPTION CLICK ---
   if (optionBtn) {
      e.stopPropagation();
      e.preventDefault();

    // --- ADD THIS AUDIO STOP CHECK HERE ---
  if (window.translationAudio) {
    window.translationAudio.pause();
    window.translationAudio.currentTime = 0;
  }

      const type = optionBtn.dataset.type;
      const surahNumber = parseInt(optionBtn.dataset.surah, 10);
      const ayahNumber = parseInt(optionBtn.dataset.ayah, 10);

      // Global session tracker
      window.currentAudioSession = Date.now();
      const thisSession = window.currentAudioSession;

      let translationAudio = window.translationAudioInstance;
      if (!translationAudio) {
        translationAudio = new Audio();
        window.translationAudioInstance = translationAudio;
      }
      translationAudio.onended = null;

      // Bottom player bar. Kept in a function so it can be rebuilt after a page change.
      let surahTitleEl, toggleBtn, currentEl, durationEl, seekEl, volumeEl, prevBtn, nextBtn;
      let barTitle = "";

      const formatTime = (secs) => {
        if (isNaN(secs)) return "0:00";
        const m = Math.floor(secs / 60);
        const s = Math.floor(secs % 60);
        return `${m}:${s < 10 ? '0' : ''}${s}`;
      };

      const updatePlayButtonState = () => {
        if (!toggleBtn) return;
        Object.assign(toggleBtn.style, {
          width: "44px", height: "44px", borderRadius: "50%", display: "flex",
          alignItems: "center", justifyContent: "center", border: "none",
          cursor: "pointer", flexShrink: "0",
        });
        toggleBtn.innerHTML = translationAudio.paused ? ICONS.play : ICONS.pause;
        const icon = toggleBtn.querySelector("svg");
        if (icon) { icon.setAttribute("width", "14"); icon.setAttribute("height", "14"); }
      };

      const updateTimeline = () => {
        if (surahTitleEl && barTitle) surahTitleEl.textContent = barTitle;
        if (currentEl) currentEl.textContent = formatTime(translationAudio.currentTime);
        if (durationEl && translationAudio.duration) {
          durationEl.textContent = formatTime(translationAudio.duration);
          if (seekEl) seekEl.value = (translationAudio.currentTime / translationAudio.duration) * 100;
        }
        updatePlayButtonState();
      };

      const bindBar = () => {
        const barEl = document.getElementById("player-bar");
        if (barEl) {
          barEl.hidden = false;
          barEl.style.display = "";
          barEl.classList.remove("is-hidden", "hidden");
          barEl.classList.add("is-visible");
        }
        surahTitleEl = document.getElementById("player-surah");
        toggleBtn = document.getElementById("player-toggle");
        currentEl = document.getElementById("player-current");
        durationEl = document.getElementById("player-duration");
        seekEl = document.getElementById("player-seek");
        volumeEl = document.getElementById("player-volume");
        prevBtn = document.getElementById("player-prev");
        nextBtn = document.getElementById("player-next");
        // Put the surah name back before the screen redraws, so it never blinks
        if (surahTitleEl) {
          const titleEl = surahTitleEl;
          new MutationObserver(() => {
            if (window.currentAudioSession === session && titleEl.textContent !== barTitle) {
              titleEl.textContent = barTitle;
            }
          }).observe(titleEl, { childList: true });
        }

        if (surahTitleEl && barTitle) surahTitleEl.textContent = barTitle;
        if (volumeEl) {
          volumeEl.value = translationAudio.volume;
          volumeEl.oninput = (e) => { translationAudio.volume = Number(e.target.value); };
        }
        if (toggleBtn) {
          toggleBtn.onclick = () => {
            if (translationAudio.paused) translationAudio.play();
            else translationAudio.pause();
          };
        }
        if (seekEl) {
          seekEl.oninput = (e) => {
            if (translationAudio.duration) {
              translationAudio.currentTime = (Number(e.target.value) / 100) * translationAudio.duration;
            }
          };
        }
        updateTimeline();
      };

      translationAudio.onplay = updatePlayButtonState;
      translationAudio.onpause = updatePlayButtonState;
      translationAudio.ontimeupdate = updateTimeline;
      bindBar();

      const getAudioUrl = (s, a) => getAyahAudioUrl(s, a);

      // Urdu translation URL: only exists for the 3rd reciter (has translationFolder), else null
      const getUrduUrl = (s, a) => {
        const tf = transAudioFolder();
        if (!tf) return null;
        return `https://everyayah.com/data/${tf}/${String(s).padStart(3, "0")}${String(a).padStart(3, "0")}.mp3`;
      };

      const continuous = type === "surah";   // Play Surah = keep going, Play Ayah = stop after this ayah
      let session = thisSession;
      let curSurah = surahNumber;
      let curAyah = ayahNumber;
      let step = "arabic";                   // "arabic" -> "urdu" (3rd reciter only) -> next ayah / stop

      const playStep = () => {
        if (window.currentAudioSession !== session) return; // stale or stopped
        const url = step === "urdu" ? getUrduUrl(curSurah, curAyah) : getAudioUrl(curSurah, curAyah);
        const sMeta = (state.surahs || []).find((s) => Number(s.number) === Number(curSurah));
        barTitle = `${curSurah}. ${sMeta ? sMeta.name : `Surah ${curSurah}`}${step === "urdu" ? " · Translation" : ""}`;
        if (surahTitleEl) surahTitleEl.textContent = barTitle;
        translationAudio.src = url;
        translationAudio.play().catch((err) => console.log("Audio error:", err));
      };

      const startAyah = (s, a) => {
        curSurah = s;
        curAyah = a;
        step = "arabic";
        playStep();
      };

      // Called once an ayah (including its Urdu part, if any) is completely finished
      const advance = () => {
        if (!continuous) return;
        const max = (state.quran && state.quran[String(curSurah)]) ? state.quran[String(curSurah)].length : 7;
        if (curAyah + 1 > max) {
          // "Autoplay next surah" (Settings), for Play Surah on a surah page
          if (mode === "surah" && store.getAutoplay() && curSurah < 114) {
            const page = parseHash();
            const follow = page.name === "translation" && page.mode === "surah" && page.number === curSurah;
            startAyah(curSurah + 1, 1);
            if (follow) navigate(`/translation/surah/${curSurah}`);
            return;
          }
          window.activeSurahSession = null;
          return;
        }
        startAyah(curSurah, curAyah + 1);
      };

      translationAudio.onended = () => {
        if (window.currentAudioSession !== session) return;
        // Arabic just finished -> play Urdu for the SAME verse (3rd reciter only)
        if (step === "arabic" && getUrduUrl(curSurah, curAyah)) {
          step = "urdu";
          playStep();
          return;
        }
        advance();
      };

      translationAudio.onerror = () => {
        if (window.currentAudioSession !== session) return;
        if (step === "urdu") { advance(); return; } // missing Urdu file: skip it, keep going
        toast("This reciter's audio isn't available for this ayah.", "error");
      };

      window.activeSurahSession = continuous ? session : null;
      startAyah(surahNumber, ayahNumber);

      const bindSkip = () => {
      if (!continuous) {
        // Single-ayah mode: Previous / Next move one ayah
        if (prevBtn) {
          prevBtn.onclick = () => { if (curAyah > 1) startAyah(curSurah, curAyah - 1); };
        }
        if (nextBtn) {
          nextBtn.onclick = () => { startAyah(curSurah, curAyah + 1); };
        }
      } else {
        // Surah mode: Previous / Next move one surah
        if (prevBtn) {
          prevBtn.onclick = () => {
            if (curSurah > 1) {
              session = Date.now();
              window.currentAudioSession = session;
              window.activeSurahSession = session;
              startAyah(curSurah - 1, 1);
            }
          };
        }
        if (nextBtn) {
          nextBtn.onclick = () => {
            if (curSurah < 114) {
              session = Date.now();
              window.currentAudioSession = session;
              window.activeSurahSession = session;
              startAyah(curSurah + 1, 1);
            }
          };
        }
      }

      };
      bindSkip();
      // Called after another surah page loads, while this recitation is still going
      window.__transShowBar = () => {
        if (window.currentAudioSession !== session || translationAudio.ended) return;
        bindBar();
        bindSkip();
      };

      // Close dropdown menu after selection
      const menu = optionBtn.closest(".audio-dropdown-menu");
      if (menu) menu.remove();
      return;
    }
  });
}

// Click anywhere outside an open menu closes it
  if (!window.__audioMenuOutsideClick) window.__audioMenuOutsideClick = true;
  else document.removeEventListener("click", window.__audioMenuOutsideHandler);
  
  window.__audioMenuOutsideHandler = (ev) => {
    if (!ev.target.closest(".audio-dropdown-menu") && !ev.target.closest(".btn-play-trans")) {
      document.querySelectorAll("#translation-content .audio-dropdown-menu").forEach((m) => m.remove());
    }
  };
  document.addEventListener("click", window.__audioMenuOutsideHandler);

// Stop translation recitation when leaving a Surah view
const handleSurahExit = () => {
  const currentHash = window.location.hash;
  
  // If the user leaves the Surah page (e.g. goes back to translation main page or Normal Quran)
  if (!currentHash.includes('/translation/surah/')) {
    if (typeof translationAudio !== 'undefined' && translationAudio) {
      translationAudio.pause();
      translationAudio.currentTime = 0;
    }
    if (window.translationAudioInstance) {
      try { window.translationAudioInstance.pause(); } catch(e) {}
    }
    
    window.currentAudioSession = null;
    window.activeSurahSession = null;

    const transBar = document.getElementById('player-bar');
    if (transBar) {
      transBar.style.display = 'none';
    }
  }
};

// Safely register the listener
try {
  window.removeEventListener('hashchange', handleTranslationNavigation);
  window.removeEventListener('popstate', handleTranslationNavigation);
  window.removeEventListener('hashchange', handleSurahExit);
  window.removeEventListener('popstate', handleSurahExit);
} catch (e) {}

window.addEventListener('hashchange', handleSurahExit);
window.addEventListener('popstate', handleSurahExit);

  let data;
  try {
    data = mode === "para" 
      ? await api.getParaTranslation(id, currentLang) 
      : await api.getSurahTranslation(id, currentLang);
  } catch (e) {
    // Fallback using local state.quran data safely
    const rawAyahs = state.quran[String(id)] || [];
    data = {
      ayahs: rawAyahs.map((a) => ({
        surahNumber: parseInt(id, 10),
        ayahNumber: a.number,
        arabicText: a.text,
        translationText: currentLang === "ur" 
          ? `(اردو ترجمہ) ${a.text}` 
          : `(Translation) Verse text placeholder`
      }))
    };
  }
  if (data && data.ayahs) {
    data.ayahs.forEach((a) => {
      const local = (state.quran[String(a.surahNumber)] || [])[Number(a.ayahNumber) - 1];
      if (local && local.number === Number(a.ayahNumber)) a.arabicText = local.text;
    });
  }
    const contentEl = document.getElementById("translation-content");
    if (!data || !data.ayahs || !data.ayahs.length) {
      contentEl.innerHTML = `<div class="empty-state">No translation data available.</div>`;
      return;
    }

    contentEl.innerHTML = data.ayahs
      .map((ayah) => {
        const isBookmarked = (state.translationBookmarks || []).some(
      (b) => Number(b.surahNumber) === Number(ayah.surahNumber) && Number(b.ayahNumber) === Number(ayah.ayahNumber)
    );
        return `${ayah.ayahNumber === 1 && ayah.surahNumber !== 1 && ayah.surahNumber !== 9 ? `<p class="bismillah">${QM_BISMILLAH}</p>` : ""}
          <div class="translation-row" id="trans-ayah-${ayah.ayahNumber}" data-surah="${ayah.surahNumber}" data-ayah="${ayah.ayahNumber}" style="border-bottom: 1px solid var(--border-color, rgba(128, 128, 128, 0.2)); padding: 1.5rem 1.25rem; background: transparent; box-shadow: none; margin: 0 0.5rem;">
        <!-- Top Meta: Only the Ayah Number Badge -->
        <div class="translation-row__meta">
          <span class="ayah-badge" style="display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 1px solid rgba(223, 177, 128, 0.35); border-radius: 50%; font-size: 0.85rem; color: #8b8884; font-weight: 500;">${ayah.ayahNumber}</span>
        </div>

        <!-- Middle: Arabic Text & Translation -->
        <div class="translation-row__arabic" dir="rtl" style="font-family: 'Amiri Quran', 'Scheherazade New', 'KFGQPC Uthmanic Script HAFS', 'Uthmanic', serif; font-size: 2rem; line-height: 2.4; text-align: right;">${ayah.arabicText}${rukuMarkHtml(ayah.surahNumber, ayah.ayahNumber)}</div>
       <div class="translation-row__text" dir="${isRtlLang(currentLang) ? "rtl" : "ltr"}">${ayah.translationText || ayah.translation || ayah.text || "(Translation) Verse text placeholder"}${api.hasTafsir(currentLang) ? `<button type="button" class="tafsir-trigger" aria-label="Show tafsir" title="Tafsir">${ICONS.tafsir}</button><div class="tafsir-panel" data-surah="${ayah.surahNumber}" data-ayah="${ayah.ayahNumber}"><div class="tafsir-panel__inner"><div class="tafsir-panel__body"></div></div></div>` : ""}</div>
        <!-- Bottom Meta: Bookmark & Audio Play Buttons -->
        <div class="translation-row__actions" style="display: flex; gap: 0.5rem; margin-top: 0.75rem;">
        <button class="ayah-action btn-bookmark-trans ${isBookmarked ? 'is-active' : ''}" data-surah="${ayah.surahNumber}" data-ayah="${ayah.ayahNumber}" aria-label="${isBookmarked ? 'Remove bookmark' : 'Bookmark this ayah'}" aria-pressed="${isBookmarked}">
            ${isBookmarked ? ICONS.bookmarkFilled || "🔖" : ICONS.bookmark || "🔖"}
          </button>
          <button class="ayah-action btn-play-trans" data-surah="${ayah.surahNumber}" data-ayah="${ayah.ayahNumber}" aria-label="Play">
            ${ICONS.play || "▶"}
          </button>
          <button type="button" class="ayah-action btn-reciter-trans" aria-label="Choose reciter" title="Choose reciter">
            ${HEADPHONES_ICON}
          </button>
        </div>
      </div>
        `;
      })
      .join("");

     // --- Auto-scroll & Highlight Target Ayah ---
  const hashQuery = new URLSearchParams(window.location.hash.split("?")[1] || "");
  const targetAyah = Number(hashQuery.get("ayah")) || null;
  const targetSurah = Number(hashQuery.get("surah")) || null;
  const targetSelector = targetAyah
    ? `.translation-row[data-ayah="${targetAyah}"]${targetSurah ? `[data-surah="${targetSurah}"]` : ""}`
    : null;

  if (targetSelector) {
    let attempts = 0;
    const checkAndScroll = setInterval(() => {
      const el = contentEl.querySelector(targetSelector);
      attempts++;
      if (el) {
        clearInterval(checkAndScroll);
        el.classList.add("ayah-highlight");
        setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
        setTimeout(() => el.classList.remove("ayah-highlight"), 3500);
      } else if (attempts > 20) {
        clearInterval(checkAndScroll);
      }
    }, 100);
  }

  // --- Independent reading-position tracking ---
  if (window.__transObserver) window.__transObserver.disconnect();
  if (window.__transSaveTimer) clearInterval(window.__transSaveTimer);
  const transRows = Array.from(contentEl.querySelectorAll(".translation-row"));
  let lastIdx = 0;
  if (targetSelector) {
    const startIdx = transRows.findIndex((r) => r.matches(targetSelector));
    if (startIdx > -1) lastIdx = startIdx;
  }
  window.__transObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const i = transRows.indexOf(entry.target);
          if (i > lastIdx) lastIdx = i;
        }
      });
    },
    { rootMargin: "-40% 0px -40% 0px" }
  );
  transRows.forEach((r) => window.__transObserver.observe(r));
  const persistTransProgress = () => {
    const row = transRows[lastIdx];
    if (row) saveTranslationProgress(mode, id, row.dataset.surah, row.dataset.ayah);
  };
  window.__transSaveTimer = setInterval(persistTransProgress, 5000);
  const onTransLeave = () => {
    clearInterval(window.__transSaveTimer);
    persistTransProgress();
  };
  window.addEventListener("hashchange", onTransLeave, { once: true });

    // Bookmark event listeners
  contentEl.querySelectorAll(".btn-bookmark-trans").forEach((btn) => {
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    e.preventDefault();

    const s = parseInt(btn.dataset.surah, 10);
    const a = parseInt(btn.dataset.ayah, 10);

    const item = {
      surahNumber: s,
      ayahNumber: a,
      source: "translation",
      mode: mode || "surah",
      modeId: id || s,
      createdAt: Date.now()
    };

    // Check if this specific Ayah was already bookmarked BEFORE toggling
    const wasBookmarked = (state.translationBookmarks || []).some(
      (b) => Number(b.surahNumber) === s && Number(b.ayahNumber) === a
    );

    // If it was NOT bookmarked, find if there is a previous bookmark in this Surah
    let previousAyah = null;
    if (!wasBookmarked) {
      const existing = (state.translationBookmarks || []).find(
        (b) => Number(b.surahNumber) === s && Number(b.ayahNumber) !== a
      );
      if (existing) {
        previousAyah = existing.ayahNumber;
      }
    }

    // Toggle bookmark state in local storage & memory
    if (typeof toggleTranslationBookmark === "function") {
    toggleTranslationBookmark(item);
  } else if (window.store && window.store.toggleTranslationBookmark) {
    window.store.toggleTranslationBookmark(item);
  }

   // Sync state array immediately so list views detect the bookmark
  if (window.store && window.store.getTranslationBookmarks) {
    state.translationBookmarks = window.store.getTranslationBookmarks();
  } else if (window.store && window.store.getGuestTranslationBookmarks) {
    state.translationBookmarks = window.store.getGuestTranslationBookmarks();
  }

    // Check updated status
    const nowBookmarked = (state.translationBookmarks || []).some(
      (b) => Number(b.surahNumber) === s && Number(b.ayahNumber) === a
    );

    // Update button directly without reloading or jumping scroll position
    if (nowBookmarked) {
      btn.classList.add("is-active");
      btn.setAttribute("aria-pressed", "true");
      btn.innerHTML = ICONS.bookmarkFilled || ICONS.bookmark;
    } else {
      btn.classList.remove("is-active");
      btn.setAttribute("aria-pressed", "false");
      btn.innerHTML = ICONS.bookmark;
    }

    // If a new bookmark was added and a previous bookmark existed in this Surah, scroll to it smoothly!
    if (!wasBookmarked && nowBookmarked && previousAyah) {
      setTimeout(() => {
        const targetEl = document.getElementById(`trans-ayah-${previousAyah}`);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
          targetEl.classList.add("ayah-highlight");
          setTimeout(() => {
            targetEl.classList.remove("ayah-highlight");
          }, 3500);
        }
      }, 100);
    }
  });
});
// If an ayah was unbookmarked, fall back to the remaining bookmarked ayah in this Surah!
    const currentBookmarks = (window.store && window.store.getTranslationBookmarks ? window.store.getTranslationBookmarks() : null) 
        || state.translationBookmarks 
        || [];
        
   const currentSNum = typeof surahNum !== 'undefined' ? surahNum : (typeof sNum !== 'undefined' ? sNum : state.currentSurah);
        const currentANum = typeof ayahNum !== 'undefined' ? ayahNum : (typeof ayah !== 'undefined' ? ayah : state.currentAyah);

        const isStillBookmarked = currentBookmarks.some(
          (b) => Number(b.surahNumber || b.surah) === Number(currentSNum) && Number(b.ayahNumber || b.ayah) === Number(currentANum)
        );
        if (!isStillBookmarked) {
          // If it was just unbookmarked (i.e. not in current bookmarks anymore)
          const remainingBookmarks = currentBookmarks.filter(
            (b) => Number(b.surahNumber || b.surah) === Number(currentSNum) && Number(b.ayahNumber || b.ayah) === Number(currentANum)
          );
        
        if (remainingBookmarks.length > 0) {
            const nextTarget = remainingBookmarks[remainingBookmarks.length - 1];
            const targetAyahNum = nextTarget.ayahNumber || nextTarget.ayah;
            
            setTimeout(() => {
               const targetEl = document.getElementById(`trans-ayah-${targetAyahNum}`);
                if (targetEl) {
                    targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
                    targetEl.classList.add("ayah-highlight");
                    setTimeout(() => {
                        targetEl.classList.remove("ayah-highlight");
                    }, 3500);
                }
            }, 100);
        }
    }
  } 
function showAudioChoiceModal(surahNumber, ayahNumber) {
  const choice = confirm(
    `Audio Options for Surah ${surahNumber}, Ayah ${ayahNumber}:\n\n` +
    `Click OK to "Play Ayah" (Single Verse)\n` +
    `Click Cancel to "Play Surah" (Continuous from this verse)`
  );

  if (choice) {
    // Play only this Ayah
    if (window.audioPlayer && window.audioPlayer.playAyah) {
      window.audioPlayer.playAyah(surahNumber, ayahNumber);
    }
  } else {
    // Play continuously from this Ayah to the end of the Surah
    if (window.audioPlayer && window.audioPlayer.playSurahFrom) {
      window.audioPlayer.playSurahFrom(surahNumber, ayahNumber);
    }
  }
}
/* =====================================================
   AUTH MODAL
   ===================================================== */
function openAuthModal() {
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay";
  overlay.innerHTML = `
    <div class="modal" role="dialog" aria-label="Sign in">
      <button class="icon-btn modal-close" id="modal-close" aria-label="Close">${ICONS.close}</button>
      <h2>Welcome</h2>
      <p class="modal-sub">Sign in to sync your bookmarks and progress.</p>
      <div class="modal-tabs">
        <button data-tab="login" class="active">Sign in</button>
        <button data-tab="signup">Create account</button>
      </div>
      <div id="modal-error"></div>
      <form id="login-form">
        <div class="field"><label for="login-email">Email</label><input id="login-email" type="email" required autocomplete="email"></div>
        <div class="field"><label for="login-password">Password</label><input id="login-password" type="password" required autocomplete="current-password"></div>
        <button class="btn btn--primary btn--block" type="submit">Sign in</button>
      </form>
      <form id="signup-form" hidden>
        <div class="field"><label for="signup-name">Name</label><input id="signup-name" type="text" required autocomplete="name"></div>
        <div class="field"><label for="signup-email">Email</label><input id="signup-email" type="email" required autocomplete="email"></div>
        <div class="field"><label for="signup-password">Password</label><input id="signup-password" type="password" required minlength="8" autocomplete="new-password"></div>
        <button class="btn btn--primary btn--block" type="submit">Create account</button>
      </form>
      <p class="form-note">Continue without an account — your bookmarks stay saved on this device only.</p>
    </div>
  `;
  document.body.appendChild(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  overlay.querySelector("#modal-close").addEventListener("click", close);

  const tabs = overlay.querySelectorAll(".modal-tabs button");
  const loginForm = overlay.querySelector("#login-form");
  const signupForm = overlay.querySelector("#signup-form");
  tabs.forEach((t) =>
    t.addEventListener("click", () => {
      tabs.forEach((x) => x.classList.remove("active"));
      t.classList.add("active");
      loginForm.hidden = t.dataset.tab !== "login";
      signupForm.hidden = t.dataset.tab !== "signup";
      overlay.querySelector("#modal-error").innerHTML = "";
    })
  );

  function showModalError(msg) {
    overlay.querySelector("#modal-error").innerHTML = `<div class="form-error">${msg}</div>`;
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = overlay.querySelector("#login-email").value.trim();
    const password = overlay.querySelector("#login-password").value;
    try {
      const res = await api.login(email, password);
      state.user = res.user;
      await mergeGuestDataIntoAccount();
      close();
      toast(`Welcome back, ${res.user.name || res.user.email}.`, "success");
      renderShell();
      renderView();
    } catch (err) {
      if (err.message === "NETWORK") showModalError("Can't reach the server. Check that the back-end is running.");
      else showModalError("Incorrect email or password.");
    }
  });

  signupForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = overlay.querySelector("#signup-name").value.trim();
    const email = overlay.querySelector("#signup-email").value.trim();
    const password = overlay.querySelector("#signup-password").value;
    if (password.length < 8) return showModalError("Password must be at least 8 characters.");
    try {
      const res = await api.signup(name, email, password);
      state.user = res.user;
      await mergeGuestDataIntoAccount();
      close();
      toast(`Account created. Welcome, ${name}.`, "success");
      renderShell();
      renderView();
    } catch (err) {
      if (err.message === "NETWORK") showModalError("Can't reach the server. Check that the back-end is running.");
      else showModalError(err.message || "Couldn't create your account.");
    }
  });
}

async function mergeGuestDataIntoAccount() {
  const guestBookmarks = store.getGuestBookmarks();
  for (const b of guestBookmarks) {
    try {
      await api.addBookmark(b.surahNumber, b.surahName, b.ayahNumber);
    } catch (e) {
      /* skip duplicates/errors */
    }
  }

  const guestTrans = store.getGuestTranslationBookmarks ? store.getGuestTranslationBookmarks() : [];
  for (const b of guestTrans) {
    const isPara = (b.mode || "surah") === "para";
    try {
      await api.addExtraBookmark({
        bookmarkType: isPara ? "translation_parah" : "translation_surah",
        surahNumber: Number(b.surahNumber),
        surahName: b.surahName || null,
        parahNumber: isPara ? Number(b.modeId || b.parahNumber || 1) : null,
        ayahNumber: Number(b.ayahNumber),
      });
    } catch (e) {
      /* ignore */
    }
  }

  const guestNormalParah = store.getGuestNormalParahBookmarks ? store.getGuestNormalParahBookmarks() : [];
  for (const b of guestNormalParah) {
    try {
      await api.addExtraBookmark({
        bookmarkType: "normal_parah",
        parahNumber: Number(b.parahNumber),
        surahNumber: Number(b.surahNumber),
        surahName: b.surahName || null,
        ayahNumber: Number(b.ayahNumber),
      });
    } catch (e) {
      /* ignore */
    }
  }

  const guestWbw = store.getGuestWordByWordBookmarks ? store.getGuestWordByWordBookmarks() : [];
  for (const b of guestWbw) {
    try {
      await api.addExtraBookmark({
        bookmarkType: "word_by_word",
        surahNumber: Number(b.surahNumber),
        surahName: b.surahName || null,
        parahNumber: b.parahNumber != null ? Number(b.parahNumber) : null,
        ayahNumber: Number(b.ayahNumber),
      });
    } catch (e) {
      /* ignore */
    }
  }

  const guestProgress = store.getGuestProgress();
  if (guestProgress) {
    try {
      await api.setProgress(guestProgress.surahNumber, guestProgress.ayahNumber);
    } catch (e) {
      /* ignore */
    }
  }

  store.setGuestBookmarks([]);
  if (store.setGuestTranslationBookmarks) store.setGuestTranslationBookmarks([]);
  if (store.setGuestNormalParahBookmarks) store.setGuestNormalParahBookmarks([]);
  if (store.setGuestWordByWordBookmarks) store.setGuestWordByWordBookmarks([]);
  store.setGuestProgress(null);
  await refreshBookmarksAndProgress();
}

/* =====================================================
   COOKIE BANNER
   ===================================================== */
function showCookieBanner() {
  const banner = document.getElementById("cookie-banner");
  banner.hidden = false;
}

function wireCookieBanner() {
  const banner = document.getElementById("cookie-banner");
  const consent = store.getCookieConsent();
  if (consent === null) banner.hidden = false;
  document.getElementById("cookie-accept").addEventListener("click", () => {
    store.setCookieConsent("accepted");
    banner.hidden = true;
    toast("Preference saved.", "success");
  });
  document.getElementById("cookie-reject").addEventListener("click", () => {
    store.setCookieConsent("rejected");
    banner.hidden = true;
    toast("Preference saved. Bookmarks will only last this session.", "info");
  });
}

/* =====================================================
   MAIN VIEW SWITCH
   ===================================================== */
function renderView() {
  document.querySelectorAll("#main-nav a").forEach((a) => a.classList.remove("active"));
  const routeToNav = { home: "home", surah: "home", "translation-home": "translation", translation: "translation", bookmarks: "bookmarks", direction:"direction", settings: "settings" };
  const active = document.querySelector(`#main-nav a[data-route="${routeToNav[state.route.name] || "home"}"]`);
  if (active) active.classList.add("active");

  if (state.route.name === "home") renderHome();
  else if (state.route.name === "surah") renderReader(state.route.number, state.route.ayah);
  else if (state.route.name === "para") renderParaReader(state.route.number);
  else if (state.route.name === "quran") renderQuranMode(state.route.number, state.route.ayah);
  else if (state.route.name === "translation-home") renderTranslationHome();
  else if (state.route.name === "translation") renderTranslationReader(state.route.mode || "surah", state.route.number || 1);
  else if (state.route.name === "bookmarks") renderBookmarks();
   else if (state.route.name === "direction") renderDirection();
  else if (state.route.name === "settings") renderSettings();
  else if (state.route.name === "account") renderAccount();
  else if (state.route.name === "rules") renderRulesPage();
}

function render() {
  renderShell();
  renderView();
}
/* =====================================================
   RENDER: DIRECTION & PRAYER TIMES
   ===================================================== */
// Keep track of the countdown timer globally inside the file so we can clear it
let activeCountdownInterval = null;
let currentCompassStyle = "dial"; 
let activeOrientationListener = null;
let isDirectionPageActive = false; 

function cleanupCompassSensors() {
  isDirectionPageActive = false; 
  if (activeOrientationListener) {
    window.removeEventListener("deviceorientation", activeOrientationListener);
    activeOrientationListener = null;
  }
  if (activeCountdownInterval) {
    clearInterval(activeCountdownInterval);
    activeCountdownInterval = null;
  }
}

async function renderDirection() {
  cleanupCompassSensors();
  isDirectionPageActive = true; 

  const view = document.getElementById("view");
  view.innerHTML = `
    <div class="section" style="max-width: 640px; margin: 0 auto; text-align: center; padding-top: 30px;">
      <h2 class="section__title">Direction & Prayer Times</h2>
      <p class="section__sub">Detecting location & calculating local timings...</p>
    </div>
  `;

  if (!navigator.geolocation) {
    view.innerHTML = `
      <div class="section" style="max-width: 640px; margin: 0 auto; text-align: center; padding-top: 30px;">
        <h2 class="section__title">Direction & Prayer Times</h2>
        <p class="section__sub" style="color: var(--danger);">Geolocation is not supported by your browser.</p>
      </div>
    `;
    return;
  }

  function getAutoParams(lat, lon) {
    let method = 3; 
    let school = 0; 
    if (lat >= 5 && lat <= 38 && lon >= 60 && lon >= 92) {
      method = 1; 
      school = 1; 
    } else if (lat >= 12 && lat <= 32 && lon >= 34 && lon <= 56) {
      method = 4;
      school = 0;
    } else if (lat >= 24 && lat <= 50 && lon >= -125 && lon <= -65) {
      method = 2;
      school = 0;
    }
    return { method, school };
  }

  function format12Hour(timeStr, offsetMinutes = 0) {
    if (!timeStr) return "";
    const cleanTime = timeStr.split(" ")[0];
    const [hStr, mStr] = cleanTime.split(":");
    let date = new Date();
    date.setHours(parseInt(hStr, 10), parseInt(mStr, 10) + offsetMinutes, 0);

    let h = date.getHours();
    const m = String(date.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12;
    h = h ? h : 12;
    return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
  }

  function getCardinalDirection(angle) {
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const index = Math.round(((angle %= 360) < 0 ? angle + 360 : angle) / 45) % 8;
    return directions[index];
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const lat = position.coords.latitude;
      const lon = position.coords.longitude;
      const { method, school } = getAutoParams(lat, lon);

      const now = new Date();
      const isFriday = now.getDay() === 5;
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const dateStr = `${day}-${month}-${year}`;
      const userTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

      try {
        const [timingRes, qiblaRes] = await Promise.all([
          fetch(`https://api.aladhan.com/v1/timings/${dateStr}?latitude=${lat}&longitude=${lon}&method=${method}&school=${school}&timezonestring=${encodeURIComponent(userTimeZone)}`),
          fetch(`https://api.aladhan.com/v1/qibla/${lat}/${lon}`)
        ]);

        const timingData = await timingRes.json();
        const qiblaData = await qiblaRes.json();

        const timings = timingData.data.timings;
        const qiblaAngle = qiblaData.data.direction || 0; 
        const qiblaCardinal = getCardinalDirection(qiblaAngle);

        let isJamaatMode = false;
        let lastVibratedState = false;

        function renderContent() {
          if (!isDirectionPageActive) return; 
          const offsets = isJamaatMode ? { Fajr: 40, Dhuhr: 30, Juma: 45, Asr: 30, Maghrib: 5, Isha: 30 } : { Fajr: 0, Dhuhr: 0, Juma: 15, Asr: 0, Maghrib: 0, Isha: 0 };

          view.innerHTML = `
            <style>
              @media (max-width: 768px) {
                .desktop-compass-select { display: none !important; }
                .mobile-compass-thumbnails { display: flex !important; }
              }
              @media (min-width: 769px) {
                .desktop-compass-select { display: block !important; }
                .mobile-compass-thumbnails { display: none !important; }
              }
            </style>

            <div class="settings-grid" style="padding-top: 20px;">
              <div class="settings-card">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                  <h3 style="margin:0;">Today's Prayer Timings</h3>
                  <button id="toggle-jamaat-btn" style="background: rgba(255, 255, 255, 0.25); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); border: 1.5px solid rgba(0, 0, 0, 0.25); padding: 6px 14px; border-radius: 20px; font-size: 0.8rem; cursor: pointer; color: var(--fg); font-weight: 700; box-shadow: 0 2px 5px rgba(0,0,0,0.05);">
                    ${isJamaatMode ? "Mosque Jama'at" : "Adhan Start"} Mode
                  </button>
                </div>
                <p id="next-prayer-countdown" style="font-size: 0.85rem; color: var(--accent); font-weight: 600; margin-bottom: 20px;">Calculating next prayer...</p>

                <div class="settings-row"><span class="settings-row__label">Fajr</span><span class="settings-row__desc">${format12Hour(timings.Fajr, offsets.Fajr)}</span></div>
                <div class="settings-row"><span class="settings-row__label">Dhuhr</span><span class="settings-row__desc">${format12Hour(timings.Dhuhr, offsets.Dhuhr)}</span></div>
                
                ${isFriday ? `
                  <div class="settings-row" style="background: rgba(46, 125, 50, 0.08); border-radius: 8px; padding: 4px 8px; margin: 2px 0;">
                    <span class="settings-row__label" style="font-weight: 700; color: #2e7d32;">Juma (Friday Prayer)</span>
                    <span class="settings-row__desc" style="font-weight: 700; color: #2e7d32;">${format12Hour(timings.Dhuhr, offsets.Juma)}</span>
                  </div>
                ` : ''}

                <div class="settings-row"><span class="settings-row__label">Asr</span><span class="settings-row__desc">${format12Hour(timings.Asr, offsets.Asr)}</span></div>
                <div class="settings-row"><span class="settings-row__label">Maghrib</span><span class="settings-row__desc">${format12Hour(timings.Maghrib, offsets.Maghrib)}</span></div>
                <div class="settings-row"><span class="settings-row__label">Isha</span><span class="settings-row__desc">${format12Hour(timings.Isha, offsets.Isha)}</span></div>
              </div>

              <div class="settings-card" style="text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: space-between; min-height: 560px; padding: 30px 20px;">
                <div style="width: 100%; display: flex; justify-content: space-between; align-items: center;">
                  <div style="text-align: left;">
                    <h3 style="margin-bottom:2px;">Qibla Direction</h3>
                    <p style="margin: 0; font-size:0.85rem; color: var(--fg-muted);">${qiblaAngle.toFixed(1)}° (${qiblaCardinal}) from True North</p>
                  </div>
                  
                  <select id="compass-style-select" class="desktop-compass-select" style="background: rgba(255, 255, 255, 0.12); backdrop-filter: blur(12px); border: 1px solid rgba(0, 0, 0, 0.18); padding: 6px 12px; border-radius: 20px; font-size: 0.78rem; cursor: pointer; color: var(--fg); font-weight: 600; outline: none;">
                    <option value="dial" ${currentCompassStyle === 'dial' ? 'selected' : ''} style="background: var(--bg-surface); color: var(--fg);">Compass 1 (Standard Dial)</option>
                    <option value="arrow" ${currentCompassStyle === 'arrow' ? 'selected' : ''} style="background: var(--bg-surface); color: var(--fg);">Compass 2 (Minimal Arrow)</option>
                    <option value="classic" ${currentCompassStyle === 'classic' ? 'selected' : ''} style="background: var(--bg-surface); color: var(--fg);">Compass 3 (Dark Glassy)</option>
                  </select>
                </div>
                
                <div id="compass-display-container" style="position: relative; width: 260px; height: 260px; display: flex; flex-direction: column; align-items: center; justify-content: center; margin: 15px 0;">
                  ${getCompassHTML(currentCompassStyle, qiblaAngle)}
                </div>

                <!-- Live phone heading degree and matching cardinal symbol -->
                <div style="margin-top: -5px; margin-bottom: 10px;">
                  <h2 id="live-degree-text" style="font-size: 1.8rem; font-weight: 800; margin: 0; letter-spacing: -0.5px;">0° N</h2>
                </div>

                <div class="mobile-compass-thumbnails" style="display: none; width: 100%; overflow-x: auto; gap: 10px; padding: 6px 0; justify-content: center; align-items: center;">
                  <div class="thumb-btn" data-style="dial" style="min-width: 50px; height: 50px; border-radius: 12px; border: 2px solid ${currentCompassStyle === 'dial' ? '#00aaff' : 'var(--border)'}; background: var(--bg-surface); display: flex; align-items: center; justify-content: center; cursor: pointer;">
                    <svg width="30" height="30" viewBox="0 0 200 200"><circle cx="100" cy="100" r="92" fill="#fff" stroke="#38bdf8" stroke-width="12"/><polygon points="100,2 108,14 92,14" fill="#38bdf8"/></svg>
                  </div>
                  <div class="thumb-btn" data-style="arrow" style="min-width: 50px; height: 50px; border-radius: 12px; border: 2px solid ${currentCompassStyle === 'arrow' ? '#00aaff' : 'var(--border)'}; background: var(--bg-surface); display: flex; align-items: center; justify-content: center; cursor: pointer;">
                    <svg width="30" height="30" viewBox="0 0 200 200"><polygon points="100,10 170,130 100,110 30,130" fill="#f59e0b"/></svg>
                  </div>
                  <div class="thumb-btn" data-style="classic" style="min-width: 50px; height: 50px; border-radius: 12px; border: 2px solid ${currentCompassStyle === 'classic' ? '#00aaff' : 'var(--border)'}; background: var(--bg-surface); display: flex; align-items: center; justify-content: center; cursor: pointer;">
                    <svg width="30" height="30" viewBox="0 0 200 200"><circle cx="100" cy="100" r="95" fill="#121826"/><polygon points="50,15 65,50 50,42" fill="#ffd700"/></svg>
                  </div>
                </div>

                <div style="position: relative; width: 170px; height: 170px;">
                  <div style="position: absolute; bottom: 8px; left: 8%; width: 84%; height: 30px; background: radial-gradient(ellipse at center, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 75%); border-radius: 50%;"></div>
                  <svg viewBox="0 0 160 160" width="100%" height="100%" style="position: absolute; bottom: 10px;">
                    <polygon points="80,138 150,108 80,78 10,108" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5"/>
                    <polygon points="80,22 138,48 80,74 22,48" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1"/>
                    <polygon points="22,48 80,74 80,138 22,112" fill="#050505"/>
                    <polygon points="80,74 138,48 138,112 80,138" fill="#141414"/>
                    <polygon points="80,84 138,58 138,66 80,92" fill="#ffd700"/>
                    <polygon points="22,58 80,84 80,92 22,66" fill="#ca8a04"/>
                    <polygon points="94,98 109,91 109,123 94,130" fill="#facc15" stroke="#a16207" stroke-width="1"/>
                    <line x1="101.5" y1="94.5" x2="101.5" y2="126.5" stroke="#a16207" stroke-width="0.8"/>
                    <circle cx="80" cy="130" r="4.5" fill="#f8fafc" stroke="#475569" stroke-width="1.5"/>
                  </svg>
                </div>
              </div>
            </div>
          `;

          document.getElementById("toggle-jamaat-btn").addEventListener("click", () => {
            isJamaatMode = !isJamaatMode;
            renderContent();
          });

          const desktopSelect = document.getElementById("compass-style-select");
          if (desktopSelect) {
            desktopSelect.addEventListener("change", (e) => {
              currentCompassStyle = e.target.value;
              renderContent();
            });
          }

          document.querySelectorAll(".thumb-btn").forEach(btn => {
            btn.addEventListener("click", (e) => {
              currentCompassStyle = e.currentTarget.getAttribute("data-style");
              renderContent();
            });
          });
        }

        renderContent();

        if (activeCountdownInterval) clearInterval(activeCountdownInterval);

        activeCountdownInterval = setInterval(() => {
          if (!isDirectionPageActive) return; 
          const now = new Date();
          const offsets = isJamaatMode ? { Fajr: 40, Dhuhr: 30, Juma: 45, Asr: 30, Maghrib: 5, Isha: 30 } : { Fajr: 0, Dhuhr: 0, Juma: 15, Asr: 0, Maghrib: 0, Isha: 0 };
          
          let prayerList = [
            { name: "Fajr", time: timings.Fajr, off: offsets.Fajr },
            { name: isFriday ? "Juma" : "Dhuhr", time: timings.Dhuhr, off: isFriday ? offsets.Juma : offsets.Dhuhr },
            { name: "Asr", time: timings.Asr, off: offsets.Asr },
            { name: "Maghrib", time: timings.Maghrib, off: offsets.Maghrib },
            { name: "Isha", time: timings.Isha, off: offsets.Isha }
          ];

          let next = null;
          for (let p of prayerList) {
            const cleanT = p.time.split(" ")[0];
            const [h, m] = cleanT.split(":").map(Number);
            const pDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m + p.off);
            if (pDate > now) {
              next = { name: p.name, time: pDate };
              break;
            }
          }

          if (!next) {
            const cleanT = timings.Fajr.split(" ")[0];
            const [h, m] = cleanT.split(":").map(Number);
            const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, h, m + offsets.Fajr);
            next = { name: "Fajr (Tomorrow)", time: tomorrow };
          }

          const diffMs = next.time - now;
          const hrs = Math.floor(diffMs / 3600000);
          const mins = Math.floor((diffMs % 3600000) / 60000);
          const secs = Math.floor((diffMs % 60000) / 1000);

          const timerEl = document.getElementById("next-prayer-countdown");
          if (timerEl) {
            timerEl.textContent = `Next: ${next.name} in ${hrs}h ${mins}m ${secs}s`;
          }
        }, 1000);

        if (window.DeviceOrientationEvent) {
          activeOrientationListener = (event) => {
            if (!isDirectionPageActive || !document.getElementById("qibla-rotating-element")) {
              if (activeOrientationListener) {
                window.removeEventListener("deviceorientation", activeOrientationListener);
              }
              return;
            }

            let heading = event.alpha;
            if (event.webkitCompassHeading !== undefined && event.webkitCompassHeading !== null) {
              heading = event.webkitCompassHeading;
            } else if (heading !== null && heading !== undefined) {
              heading = 360 - heading;
            }

            if (heading !== null && heading !== undefined) {
              let rotationAngle = qiblaAngle - heading;
              const displayHeading = Math.round((heading % 360 + 360) % 360);
              
              const normalizedDiff = Math.abs((rotationAngle % 360 + 540) % 360 - 180);
              const isAligned = normalizedDiff <= 4;

              const rotatingElem = document.getElementById("qibla-rotating-element");
              if (rotatingElem) {
                rotatingElem.style.transform = `rotate(${rotationAngle}deg)`;
              }

              const liveDegEl = document.getElementById("live-degree-text");
              if (liveDegEl) {
                liveDegEl.textContent = `${displayHeading}° ${getCardinalDirection(displayHeading)}`;
              }

              updateCompassAccuracyState(currentCompassStyle, isAligned);

              if (isAligned && !lastVibratedState) {
                if (navigator.vibrate) navigator.vibrate(100);
                lastVibratedState = true;
              } else if (!isAligned) {
                lastVibratedState = false;
              }
            }
          };

          window.addEventListener("deviceorientation", activeOrientationListener);
        }

      } catch (e) {
        view.innerHTML = `
          <div class="section" style="max-width: 640px; margin: 0 auto; text-align: center; padding-top: 60px;">
            <h2 class="section__title">Direction & Prayer Times</h2>
            <p class="section__sub" style="color: var(--danger);">Failed to load prayer timings. Please check network connection.</p>
          </div>
        `;
      }
    },
    (error) => {
      view.innerHTML = `
        <div class="section" style="max-width: 640px; margin: 0 auto; text-align: center; padding-top: 60px;">
          <h2 class="section__title">Direction & Prayer Times</h2>
          <p class="section__sub" style="color: var(--danger);">Location permission denied. Please allow location access in your browser settings.</p>
        </div>
      `;
    }
  );
}

function getCompassHTML(style, qiblaAngle) {
  if (style === 'dial') {
    return `
      <div id="qibla-rotating-element" style="transform: rotate(0deg); transition: transform 0.3s ease-out; transform-origin: 50% 50%; width: 250px; height: 250px;">
        <svg width="250" height="250" viewBox="0 0 200 200">
          <circle id="compass-outer-ring" cx="100" cy="100" r="90" fill="#ffffff" stroke="#38bdf8" stroke-width="10" />
          <polygon id="compass-ring-pointer" points="100,0 110,12 90,12" fill="#38bdf8" />
          
          <circle cx="100" cy="100" r="78" fill="none" stroke="#cbd5e1" stroke-width="0.8" stroke-dasharray="2 4" />
          
          <text x="100" y="32" text-anchor="middle" fill="#ef4444" font-weight="800" font-size="11">N</text>
          <text x="172" y="104" text-anchor="middle" fill="#0f172a" font-weight="700" font-size="11">E</text>
          <text x="100" y="176" text-anchor="middle" fill="#0f172a" font-weight="700" font-size="11">S</text>
          <text x="28" y="104" text-anchor="middle" fill="#0f172a" font-weight="700" font-size="11">W</text>
          
          <text x="150" y="56" text-anchor="middle" fill="#64748b" font-size="8">60</text>
          <text x="150" y="152" text-anchor="middle" fill="#64748b" font-size="8">120</text>
          <text x="50" y="152" text-anchor="middle" fill="#64748b" font-size="8">240</text>
          <text x="50" y="56" text-anchor="middle" fill="#64748b" font-size="8">300</text>

          <circle cx="100" cy="100" r="18" fill="#0284c7" />
          <rect x="89" y="89" width="22" height="22" fill="#0f172a" rx="2" />
          <rect x="89" y="93" width="22" height="3" fill="#eab308" />
          <rect x="98" y="101" width="6" height="10" fill="#facc15" />

          <polygon points="100,122 112,150 100,142" fill="#10b981" />
          <polygon points="100,122 88,150 100,142" fill="#059669" />
        </svg>
      </div>
    `;
  } else if (style === 'arrow') {
    return `
      <div style="position: relative; width: 230px; height: 230px; display: flex; align-items: center; justify-content: center;">
        <div id="minimal-notch-pointer" style="position: absolute; top: 0; width: 0; height: 0; border-left: 8px solid transparent; border-right: 8px solid transparent; border-top: 12px solid #e0f2fe; transition: border-color 0.3s;"></div>

        <div id="qibla-rotating-element" style="transform: rotate(0deg); transition: transform 0.3s ease-out; transform-origin: 50% 50%; width: 210px; height: 210px;">
          <svg width="210" height="210" viewBox="0 0 200 200">
            <polygon id="minimal-arrow-left" points="100,20 160,120 100,100" fill="#f59e0b" />
            <polygon id="minimal-arrow-right" points="100,20 40,120 100,100" fill="#facc15" />

            <circle cx="100" cy="120" r="22" fill="#0284c7" stroke="#ffffff" stroke-width="2.5" />
            <rect x="88" y="108" width="24" height="24" fill="#0f172a" rx="2" />
            <rect x="88" y="113" width="24" height="3" fill="#eab308" />
            <rect x="98" y="121" width="6" height="11" fill="#facc15" />
          </svg>
        </div>
      </div>
    `;
  } else {
    return `
      <div style="position: relative; width: 250px; height: 250px; display: flex; align-items: center; justify-content: center;">
        <svg width="250" height="250" viewBox="0 0 200 200" style="position: absolute; top: 0; left: 0;">
          <circle cx="100" cy="100" r="95" fill="#121826" stroke="rgba(255, 255, 255, 0.4)" stroke-width="2.5" />
          <circle cx="100" cy="100" r="82" fill="none" stroke="rgba(255, 255, 255, 0.2)" stroke-width="1" stroke-dasharray="2 4" />
          <text x="100" y="27" text-anchor="middle" fill="#ffffff" font-weight="900" font-size="16">N</text>
          <text x="100" y="186" text-anchor="middle" fill="rgba(255,255,255,0.75)" font-weight="700" font-size="14">S</text>
          <text x="180" y="105" text-anchor="middle" fill="rgba(255,255,255,0.75)" font-weight="700" font-size="14">E</text>
          <text x="20" y="105" text-anchor="middle" fill="rgba(255,255,255,0.75)" font-weight="700" font-size="14">W</text>
        </svg>

        <div id="qibla-rotating-element" style="transform: rotate(0deg); transition: transform 0.3s ease-out; transform-origin: 50% 50%; filter: drop-shadow(0px 6px 14px rgba(0,0,0,0.6)); width: 160px; height: 160px;">
          <svg width="160" height="160" viewBox="0 0 100 100">
            <polygon id="classic-qibla-pointer" points="50,8 62,50 50,42" fill="#ffd700" />
            <polygon points="50,8 38,50 50,42" fill="#eab308" />
            <polygon points="50,92 62,50 50,58" fill="#090d16" />
            <polygon points="50,92 38,50 50,58" fill="#1e293b" />
            <circle cx="50" cy="50" r="7" fill="#020617" stroke="#ffffff" stroke-width="2"/>
          </svg>
        </div>
      </div>
    `;
  }
}

function updateCompassAccuracyState(style, isAligned) {
  if (style === 'dial') {
    const ring = document.getElementById("compass-outer-ring");
    const pointer = document.getElementById("compass-ring-pointer");
    if (ring && pointer) {
      ring.setAttribute("stroke", isAligned ? "#22c55e" : "#38bdf8");
      pointer.setAttribute("fill", isAligned ? "#22c55e" : "#38bdf8");
    }
  } else if (style === 'arrow') {
    const arrowLeft = document.getElementById("minimal-arrow-left");
    const arrowRight = document.getElementById("minimal-arrow-right");
    const notch = document.getElementById("minimal-notch-pointer");
    if (arrowLeft && arrowRight) {
      arrowLeft.setAttribute("fill", isAligned ? "#22c55e" : "#f59e0b");
      arrowRight.setAttribute("fill", isAligned ? "#4ade80" : "#facc15");
    }
    if (notch) {
      notch.style.borderTopColor = isAligned ? "#22c55e" : "#e0f2fe";
    }
  } else if (style === 'classic') {
    const pointer = document.getElementById("classic-qibla-pointer");
    if (pointer) {
      pointer.setAttribute("fill", isAligned ? "#22c55e" : "#ffd700");
    }
  }
}

/* =========================================================
   RENDER: TRANSLATION LANDING & GRID (#/translation)
   ========================================================= */

function renderTranslationHome(mode = "surah") {
  const view = document.getElementById("view");
  const isPara = mode === "para";
  // Resume bar for THIS section only: its own saved position, independent of the normal reader
  const tProgress = store.getTranslationProgress ? store.getTranslationProgress() : null;
  const tProgressSurah = tProgress ? state.surahs.find((s) => s.number === Number(tProgress.surahNumber)) : null;
  const tResumeTitle = tProgressSurah
    ? (tProgress.mode === "para"
        ? `Parah ${tProgress.number} • ${tProgressSurah.name}, Ayah ${tProgress.ayahNumber}`
        : `${tProgressSurah.number}. ${tProgressSurah.name} • Ayah ${tProgress.ayahNumber}`)
    : "";
  const tResumePath = tProgressSurah
    ? (tProgress.mode === "para"
        ? `/translation/para/${tProgress.number}?ayah=${tProgress.ayahNumber}&surah=${tProgress.surahNumber}`
        : `/translation/surah/${tProgress.surahNumber}?ayah=${tProgress.ayahNumber}`)
    : "";

  view.innerHTML = `
    <section class="hero">
      <div class="hero__kicker">The Noble Qur'an</div>
      <h1 class="hero__title">Quran with Translation</h1>
      <p class="hero__subtitle">Read, listen, and continue your journey through the translated Qur'an.</p>
      <div class="hero__actions">
        <button class="btn btn--primary" id="btn-toggle-mode">${isPara ? "Browse Parahs (Juz)" : "Browse Surahs"}</button>
        <button class="btn btn--ghost" id="cta-bookmarks">Bookmarks</button>
      </div>
      <div class="stat-row">
        <div><strong>114</strong>Total Surahs</div>
        <div><strong>Maher Al-Muaiqly</strong>Reciter</div>
        <div><strong>6,236</strong>Total Ayahs</div>
      </div>
      ${
        tProgressSurah
          ? `<div class="continue-card">
              <div>
                <div class="continue-card__label">Continue Reading</div>
                <div class="continue-card__title">${tResumeTitle}</div>
              </div>
              <button class="btn btn--accent" id="cta-continue">Resume</button>
            </div>`
          : ""
      }
    </section>

    <section class="section">
      <div class="section__head" style="display: flex; justify-content: space-between; align-items: flex-end; margin-bottom: 1rem;">
        <div>
          <h2 class="section__title">${isPara ? "All Translated Parahs" : "All Translated Surahs"}</h2>
          <p class="section__sub">${isPara ? "Tap any parah to start reading translated verses." : "Tap any surah to start reading translated verses."}</p>
        </div>
        <div class="trans-toggle-wrap" style="display: flex; flex-direction: column; align-items: flex-end; gap: 0.75rem;">
          <button class="btn btn--accent" id="btn-toggle-mode-secondary">
            ${isPara ? "Surahs" : "Parahs"}
          </button>
          <div class="search-box">
            ${ICONS.search}
            <input type="text" id="trans-search" placeholder="${isPara ? "Search by parah number..." : "Search by name or number..."}" aria-label="Search">
          </div>
        </div>
      </div>
      <div class="surah-grid" id="trans-grid"></div>
    </section>
  `;

  document.getElementById("btn-toggle-mode").addEventListener("click", () => {
  const sectionHead = document.querySelector(".section");
  if (sectionHead) {
    sectionHead.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});
  document.getElementById("cta-bookmarks").addEventListener("click", () => navigate("/bookmarks"));
  const contBtn = document.getElementById("cta-continue");
  if (contBtn && tResumePath) {
    contBtn.addEventListener("click", () => navigate(tResumePath));
  }

  renderTranslationGrid(mode, "");
  document.getElementById("trans-search").addEventListener("input", (e) => {
    renderTranslationGrid(mode, e.target.value);
  });

  const btnSec = document.getElementById("btn-toggle-mode-secondary");
if (btnSec) {
  btnSec.addEventListener("click", () => {
    renderTranslationHome(isPara ? "surah" : "para");
  });
}
}

function renderTranslationGrid(mode, query) {
  const container = document.getElementById("trans-grid");
  const q = query.trim().toLowerCase();

  if (mode === "surah") {
    const list = !q
      ? state.surahs
      : state.surahs.filter((s) => s.name.toLowerCase().includes(q) || s.englishMeaning.toLowerCase().includes(q) || String(s.number) === q);

    if (!list.length) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state__icon">☾</div><h3>No surahs found</h3><p>Try a different name or number.</p></div>`;
      return;
    }
    container.innerHTML = list
      .map((s) => {
        const transBookmarks = (typeof window !== "undefined" && window.store && window.store.getTranslationBookmarks ? window.store.getTranslationBookmarks() : null) ||
                               (typeof window !== "undefined" && window.store && window.store.getGuestTranslationBookmarks ? window.store.getGuestTranslationBookmarks() : null) ||
                               state.translationBookmarks || 
                               JSON.parse(localStorage.getItem("translationBookmarks") || "[]");

        const hasTransBookmark = Array.isArray(transBookmarks) && transBookmarks.some(
          (b) => Number(b.surahNumber || b.surah) === Number(s.number)
        );

        const bookmarkDotHtml = hasTransBookmark
          ? `<span class="trans-bookmark-dot" title="Translation bookmark saved"></span>`
          : "";

        return `
          <button class="surah-card" data-num="${s.number}">
            <span class="surah-card__num">${s.number}</span>
            <span class="surah-card__body">
              <span class="surah-card__name">${s.name}</span>
              <span class="surah-card__meta" style="display: flex; justify-content: space-between; align-items: center; width: 100%;">
                <span>${s.ayahCount} ayahs • ${s.revelationType}</span>
                ${bookmarkDotHtml}
              </span>
            </span>
            <span class="surah-card__arabic">${s.arabicName}</span>
          </button>
        `;
      })
      .join("");
    container.querySelectorAll(".surah-card").forEach((el) => {
      el.addEventListener("click", () => navigate(`/translation/surah/${el.dataset.num}`));
    });
  } else {
    const paraList = (state.paras && state.paras.length) ? state.paras : Array.from({ length: 30 }, (_, i) => ({ number: i + 1 }));
    const paras = paraList.filter((p) => !q || String(p.number) === q || (p.name || "").toLowerCase().includes(q));
    if (!paras.length) {
      container.innerHTML = `<div class="empty-state"><div class="empty-state__icon">☾</div><h3>No parahs found</h3><p>Try a different name or number.</p></div>`;
      return;
    }
   

      // Safely grab bookmarks without throwing reference errors
      const savedTransBookmarks = (typeof window !== "undefined" && window.store && window.store.getTranslationBookmarks ? window.store.getTranslationBookmarks() : null) || state.translationBookmarks || [];

      container.innerHTML = paras.map((p, idx) => {
        const meta = JUZ_META[p.number - 1] || JUZ_META[idx] || {};
        const title = p.name || meta.name || ("Para " + p.number);
        const arabic = p.arabicName || meta.arabic || "";
        const details = meta.ayahs || (p.start ? `Surah ${p.start.surah}:${p.start.ayah}` : `Juz ${p.number}`);

        const hasTransBookmark = Array.isArray(savedTransBookmarks) && savedTransBookmarks.some(b => {
          const sNum = Number(b.surahNumber || b.surah);
          const mId = Number(b.modeId || b.id || sNum);
          return (mId === Number(p.number) && b.mode === "para");
        });
        const bookmarkDotHtml = hasTransBookmark ? '<span class="trans-bookmark-dot" title="Translation bookmark saved"></span>' : '';

        return `
          <button class="surah-card" data-num="${p.number}">
            <span class="surah-card__num">${p.number}</span>
            <span class="surah-card__body">
              <span class="surah-card__name">${title}</span>
              <span class="surah-card__meta">${details}</span>
            </span>
            <span class="surah-card__arabic">${arabic}</span>
            ${bookmarkDotHtml}
          </button>
        `;
      }).join("");
    container.querySelectorAll(".surah-card").forEach((el) => {
        el.addEventListener("click", () => {
          const num = el.dataset.num;
          const targetRoute = mode === "para" ? `/translation/para/${num}` : `/translation/surah/${num}`;
          navigate(targetRoute);
        });
      });
  }
}

/* =========================================================
   QURAN WORD-BY-WORD MODE  —  route: #/quran/<surah>/<ayah?>
   Fully independent of Normal Quran and Quran with Translation.
   Never calls saveProgress / saveParahProgress / saveTranslationProgress /
   toggleBookmark / toggleTranslationBookmark.
   ========================================================= */

// Word-by-word source (public Quran.com API). Change here if you ever host the data yourself.
const QM_WBW_API = "https://api.quran.com/api/v4";
// Languages Quran.com has word-by-word meanings for. Any other language shows the English word meanings
// (the full verse translation still comes in the chosen language).
function qmWbwLang(lang) {
  return ["en", "ur", "tr", "bn", "zh", "fr", "hi", "id", "fa", "sd"].includes(lang) ? lang : "en";
}
// Languages written right to left (so new ones display correctly)
function qmDir(lang) {
  return ["ur", "ar", "fa", "ps", "sd", "ug", "ckb", "dv", "he"].includes(lang) ? "rtl" : "ltr";
}

// Word-by-word uses the same language that is selected in Quran with Translation
function qmLang() {
  try { return (store.getLanguage && store.getLanguage()) || "en"; } catch (e) { return "en"; }
}
const QM_WBW_PER_PAGE = 50;        // API maximum per request
const QM_BOOKMARK_KEY = "quran.qm_bookmarks";
const QM_BISMILLAH = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";

// Open Quran resting on a rehal (folding book stand)
const QM_REHAL_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5.6C10.1 4.4 7.3 4.1 3.8 4.6v9.2c3.5-.5 6.3-.2 8.2 1 1.9-1.2 4.7-1.5 8.2-1v-9.2c-3.5-.5-6.3-.2-8.2 1z"/><path d="M12 5.6v9.2"/><path d="M7.2 15.6 16.8 21.2M16.8 15.6 7.2 21.2"/><path d="M6.4 21.2h3.2M14.4 21.2h3.2"/></svg>`;

const qm = {
  token: 0,                 // bumps on every real render; stale async results are dropped
  cache: new Map(),         // surah -> [{ n, words:[{ ar, tr, ur }] }]
  pending: new Map(),       // surah -> in-flight promise
  audioSurah: null,         // surah whose audio was started from this mode
  memoryBookmarks: null,    // used when cookies/local storage are not allowed
  popAnchor: null,          // scroll/width when the ayah popover opened
};

/* ---------- small helpers ---------- */
function qmEsc(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function qmArabicDigits(n) {
  return String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);
}

function qmClampSurah(n) {
  n = Number(n);
  if (!Number.isInteger(n) || n < 1) return 1;
  return Math.min(n, 114);
}

/* ---------- independent bookmark storage (one ayah per surah) ---------- */
// Honours the same cookie choice as the rest of the app: no consent = kept for this session only.
function qmGetBookmarks() {
  if (state.user) {
    return Array.isArray(state.qmBookmarks) ? state.qmBookmarks : [];
  }
  try {
    if (!store.consentGiven()) return qm.memoryBookmarks || [];
    const list = store.getGuestWordByWordBookmarks ? store.getGuestWordByWordBookmarks() : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return qm.memoryBookmarks || [];
  }
}

function qmSetBookmarks(list) {
  qm.memoryBookmarks = list;
  try {
    if (store.consentGiven() && store.setGuestWordByWordBookmarks) {
      store.setGuestWordByWordBookmarks(list);
    }
  } catch (e) { /* storage unavailable: session-only */ }
}

function qmGetSurahBookmark(surahNumber) {
  return qmGetBookmarks().find((b) => Number(b.surahNumber) === Number(surahNumber)) || null;
}

function qmIsBookmarked(surahNumber, ayahNumber) {
  const b = qmGetSurahBookmark(surahNumber);
  return !!b && Number(b.ayahNumber) === Number(ayahNumber);
}

function qmBookmarkTitle(b) {
  const meta = state.surahs.find((s) => s.number === Number(b.surahNumber));
  return `Quran • ${meta ? meta.name : b.surahName || "Surah " + b.surahNumber} — Ayah ${b.ayahNumber}`;
}

// Single-bookmark-per-surah rule: saving another ayah of the same surah replaces the old one.
async function qmToggleBookmark(surahNumber, ayahNumber) {
  surahNumber = Number(surahNumber);
  ayahNumber = Number(ayahNumber);
  const meta = state.surahs.find((s) => s.number === surahNumber);
  const surahName = meta ? meta.name : `Surah ${surahNumber}`;
  const current = qmGetSurahBookmark(surahNumber);
  const isRemoving = !!(current && Number(current.ayahNumber) === ayahNumber);

  if (state.user) {
    try {
      if (isRemoving) {
        if (current && current.id) {
          await api.removeBookmark(current.id, { extra: true });
        }
        toast(`Bookmark removed — ${surahName}, Ayah ${ayahNumber}`, "info");
      } else {
        await api.addExtraBookmark({
          bookmarkType: "word_by_word",
          surahNumber,
          surahName,
          ayahNumber,
        });
        toast(
          current
            ? `Bookmark moved from Ayah ${current.ayahNumber} to Ayah ${ayahNumber} — ${surahName}`
            : `Bookmarked ${surahName} — Ayah ${ayahNumber}`,
          "success"
        );
      }
      await refreshBookmarksAndProgress();
      qmRefreshMarkers(surahNumber);
      return;
    } catch (e) {
      toast("Couldn't update word-by-word bookmark.", "error");
      return;
    }
  }

  let list = qmGetBookmarks().filter((b) => Number(b.surahNumber) !== surahNumber);

  if (isRemoving) {
    toast(`Bookmark removed — ${surahName}, Ayah ${ayahNumber}`, "info");
  } else {
    list.push({ surahNumber, surahName, ayahNumber, createdAt: new Date().toISOString() });
    toast(
      current
        ? `Bookmark moved from Ayah ${current.ayahNumber} to Ayah ${ayahNumber} — ${surahName}`
        : `Bookmarked ${surahName} — Ayah ${ayahNumber}`,
      "success"
    );
  }
  qmSetBookmarks(list);
  qmRefreshMarkers(surahNumber);
}

async function qmRemoveBookmark(surahNumber) {
  surahNumber = Number(surahNumber);
  if (state.user) {
    const existing = (state.qmBookmarks || []).find((b) => Number(b.surahNumber) === surahNumber);
    if (existing && existing.id) {
      try {
        await api.removeBookmark(existing.id, { extra: true });
        await refreshBookmarksAndProgress();
        return;
      } catch (e) {
        toast("Couldn't remove bookmark.", "error");
        return;
      }
    }
  }
  qmSetBookmarks(qmGetBookmarks().filter((b) => Number(b.surahNumber) !== surahNumber));
}

function qmRefreshMarkers(surahNumber) {
  const bm = qmGetSurahBookmark(surahNumber);
  document.querySelectorAll("#qm-words .qm-marker").forEach((el) => {
    const on = !!bm && Number(el.dataset.ayah) === Number(bm.ayahNumber);
    el.classList.toggle("is-bookmarked", on);
    el.setAttribute("aria-label", `Ayah ${el.dataset.ayah}${on ? " (bookmarked)" : ""} — bookmark options`);
  });
}

/* ---------- word-by-word data ---------- */
async function qmFetchJson(url) {
  let cache = null;
  try { if ("caches" in window) cache = await caches.open("quran-wbw-v1"); } catch (e) { cache = null; }
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit) return await hit.json();
    } catch (e) { /* fall through to network */ }
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (cache) { try { await cache.put(url, res.clone()); } catch (e) { /* ignore */ } }
  return res.json();
}

function qmLoadSurah(number, lang = qmLang()) {
  const key = `${lang}:${api.translationEdition(lang)}:${number}`;
  if (qm.cache.has(key)) return Promise.resolve(qm.cache.get(key));
  if (qm.pending.has(key)) return qm.pending.get(key);

  const meta = state.surahs.find((s) => s.number === number);
  const pages = Math.max(1, Math.ceil((meta ? meta.ayahCount : 286) / QM_WBW_PER_PAGE));
  const urls = Array.from({ length: pages }, (_, i) =>
    `${QM_WBW_API}/verses/by_chapter/${number}?language=${qmWbwLang(lang)}&words=true&word_fields=text_uthmani,transliteration&per_page=${QM_WBW_PER_PAGE}&page=${i + 1}`
  );

  const p = Promise.all(urls.map(qmFetchJson))
    .then((results) => {
      const verses = [];
      results.forEach((r) =>
        (r.verses || []).forEach((v) => {
          const n = Number(v.verse_number) || Number(String(v.verse_key || "").split(":")[1]);
          const words = (v.words || [])
            .filter((w) => !w.char_type_name || w.char_type_name === "word")
            .map((w) => ({
              ar: w.text_uthmani || w.text || "",
              tr: (w.transliteration && w.transliteration.text) || "",
              ur: (w.translation && w.translation.text) || "",
            }))
            .filter((w) => w.ar);
            const localAyah = (state.quran[String(number)] || [])[n - 1];
          if (localAyah && localAyah.number === n) {
            const plain = String(localAyah.text).split(" ").filter(Boolean);
            const pick = [plain, mergeWaqfSigns(plain)].find((arr) => arr.length === words.length);
            if (pick) words.forEach((w, i) => { w.ar = pick[i]; });
          }
          if (n && words.length) verses.push({ n, words });
        })
      );
      verses.sort((a, b) => a.n - b.n);
      if (!verses.length) throw new Error("No word data returned");
      qm.cache.set(key, verses);
      return verses;
    })
    .finally(() => qm.pending.delete(key));

  qm.pending.set(key, p);
  return p;
}

// The full ayah translation: the same source Quran with Translation reads from
async function qmLoadTranslation(number, lang) {
  try {
    const data = await api.getSurahTranslation(number, lang);
    const map = new Map();
    ((data && data.ayahs) || []).forEach((a) => {
      const text = a.translationText || a.translation || a.text;
      if (text) map.set(Number(a.ayahNumber), String(text));
    });
    return map.size ? map : null;
  } catch (e) {
    return null;
  }
}

// Offline / API-failure fallback: Arabic words from the bundled quran.json (no transliteration or Urdu)
function qmLocalVerses(number) {
  return (state.quran[String(number)] || []).map((a) => ({
    n: a.number,
    words: String(a.text).split(/\s+/).filter(Boolean).map((ar) => ({ ar, tr: "", ur: "" })),
  }));
}

function qmWordsHtml(number, verses, translations, lang) {
  const dir = qmDir(lang);
  const bm = qmGetSurahBookmark(number);
  return verses
    .map((v) => {
      const words = v.words
        .map(
          (w) => `<span class="qm-word" data-ayah="${v.n}"><span class="qm-word__ar" lang="ar">${qmEsc(w.ar)}</span>${
            w.tr ? `<span class="qm-word__tr" dir="ltr">${qmEsc(w.tr)}</span>` : ""
          }${w.ur ? `<span class="qm-word__ur" lang="${qmWbwLang(lang)}" dir="${qmDir(qmWbwLang(lang))}">${qmEsc(w.ur)}</span>` : ""}</span>`
        )
        .join("");
      const marked = !!bm && Number(bm.ayahNumber) === v.n;
      const text = translations && translations.get(v.n);
      const full = text ? `<div class="qm-trans" lang="${lang}" dir="${dir}">${qmEsc(text)}</div>` : "";
      return `${words}<button type="button" class="qm-marker${marked ? " is-bookmarked" : ""}" id="qm-ayah-${v.n}" data-surah="${number}" data-ayah="${v.n}" aria-haspopup="menu" aria-label="Ayah ${v.n}${marked ? " (bookmarked)" : ""} — bookmark options"><span class="qm-marker__num">${qmArabicDigits(v.n)}</span></button>${rukuMarkHtml(number, v.n)}${full}`;
    })
    .join("");
}

/* ---------- reader ---------- */
function renderQuranMode(number, jumpToAyah) {
  number = qmClampSurah(number);
  const view = document.getElementById("view");

  // Same surah already on screen (e.g. player.load() calls renderView): keep it, don't flash/re-fetch.
  const existing = document.getElementById("qm-reader");
  if (existing && Number(existing.dataset.surah) === number && existing.dataset.lang === qmLang()) {
    qmPatchBrand();
    return;
  }

  const meta = state.surahs.find((s) => s.number === number);
  if (!meta) {
    view.innerHTML = `<div class="empty-state"><h3>Surah not found</h3></div>`;
    return;
  }

  const token = ++qm.token;
  const textSize = store.getTextSize();
  const prev = state.surahs.find((s) => s.number === number - 1);
  const next = state.surahs.find((s) => s.number === number + 1);
  const showBismillah = number !== 1 && number !== 9;

  try { loadGoogleFont("Noto+Nastaliq+Urdu"); } catch (e) { /* Urdu falls back to a system font */ }

  view.innerHTML = `
    <div class="reader qm-reader text-size-${textSize}" id="qm-reader" data-surah="${number}" data-lang="${qmLang()}">
      <div class="reader-topbar">
        <button class="btn btn--ghost btn--sm" id="qm-back">← Home</button>
        <div class="reader-topbar__actions">
          <button type="button" class="icon-btn" id="reader-reciter-btn" aria-label="Choose reciter" title="Choose reciter">${HEADPHONES_ICON}</button>
          <button class="btn btn--accent btn--sm" id="play-surah">${ICONS.play} Listen</button>
        </div>
      </div>
      <div class="reader-header">
        <div class="reader-header__eyebrow">Surah ${meta.number} of 114</div>
        <div class="reader-header__arabic">${meta.arabicName}</div>
        <div class="reader-header__name">${meta.name} · ${meta.englishMeaning}</div>
        <div class="reader-header__meta">${meta.ayahCount} ayahs · ${meta.revelationType}</div>
      </div>
      ${showBismillah ? `<p class="bismillah qm-bismillah">${QM_BISMILLAH}</p>` : ""}
      <div class="qm-notice" id="qm-notice" hidden></div>
      <div class="qm-words" id="qm-words" dir="rtl"><div class="qm-loading" dir="ltr">Loading word-by-word…</div></div>
      <div class="reader-footer-nav" id="qm-footer-nav" hidden>
        ${prev ? `<a class="nav-link-card" href="#/quran/${prev.number}"><span class="nav-link-card__label">Previous</span><span class="nav-link-card__name">${prev.number}. ${prev.name}</span></a>` : `<span></span>`}
        ${next ? `<a class="nav-link-card nav-link-card--next" href="#/quran/${next.number}"><span class="nav-link-card__label">Next</span><span class="nav-link-card__name">${next.number}. ${next.name}</span></a>` : `<span></span>`}
      </div>
    </div>
  `;

  qmPatchBrand();
  document.getElementById("qm-back").addEventListener("click", () => navigate("/"));
  document.getElementById("play-surah").addEventListener("click", () => qmPlay(number));
  wireReaderReciterButton(); // same reciter modal + same saved reciter as Normal Quran

  qmFillWords(number, jumpToAyah, token);
}

async function qmFillWords(number, jumpToAyah, token) {
  let verses;
  let fallback = false;
  const lang = qmLang();
  const translationJob = qmLoadTranslation(number, lang);
  try {
    verses = await qmLoadSurah(number, lang);
  } catch (e) {
    verses = qmLocalVerses(number);
    fallback = true;
  }
  const translations = await translationJob;
  const reader = document.getElementById("qm-reader");
  const host = document.getElementById("qm-words");
  if (token !== qm.token || !reader || !host || Number(reader.dataset.surah) !== number) return; // user already moved on

  host.innerHTML = qmWordsHtml(number, verses, translations, lang);
 const footerNav = document.getElementById("qm-footer-nav");
  if (footerNav) footerNav.hidden = false;

  const notice = document.getElementById("qm-notice");
  if (notice) {
    if (fallback || !translations) {
      notice.hidden = false;
      notice.innerHTML = `<span>${fallback ? "Word-by-word data couldn't be loaded. Showing the Arabic text only." : "The translation couldn't be loaded."}</span> <button type="button" class="btn btn--ghost btn--sm" id="qm-retry">Retry</button>`;
      document.getElementById("qm-retry").addEventListener("click", () => {
        notice.hidden = true;
        host.innerHTML = `<div class="qm-loading" dir="ltr">Loading word-by-word…</div>`;
        qmFillWords(number, null, ++qm.token);
      });
    } else {
      notice.hidden = true;
      notice.innerHTML = "";
    }
  }

  if (jumpToAyah) qmJumpToAyah(Number(jumpToAyah));
}

function qmJumpToAyah(ayah) {
  const words = Array.from(document.querySelectorAll(`#qm-words .qm-word[data-ayah="${ayah}"]`));
  const marker = document.getElementById(`qm-ayah-${ayah}`);
  if (!marker) return;
  const targets = [...words, marker];
  targets.forEach((el) => el.classList.add("is-target"));
  setTimeout(() => (words[0] || marker).scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  setTimeout(() => targets.forEach((el) => el.classList.remove("is-target")), 3200);
}

/* ---------- audio (same player, same reciter modal as Normal Quran) ---------- */
function qmPlay(number) {
  const bar = document.getElementById("player-bar");
  if (bar) {
    bar.hidden = false;
    bar.style.display = "";
    bar.classList.remove("is-hidden", "hidden");
    bar.classList.add("is-visible");
  }
  renderPlayerBar();
  qm.audioSurah = number;
  player.load(number, { autoplay: true });
  if (bar) bar.classList.add("is-visible");
}

function qmStopAudio() {
  if (player && player.audio) {
    player.audio.pause();
    player.audio.currentTime = 0;
    player.audio.removeAttribute("src");
    player.currentSurah = null;
    player.loadedReciter = null;
    player._chain = null;
    player._emit();
  }
  const bar = document.getElementById("player-bar");
  if (bar) bar.classList.remove("is-visible");
  qm.audioSurah = null;
}

/* ---------- ☾ Quran ▾  surah dropdown (this mode only) ---------- */
function qmPatchBrand() {
  const header = document.querySelector(".site-header");
  const brand = header && header.querySelector(".brand");
  if (!header || !brand || brand.classList.contains("qm-brand")) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "qm-brand-btn";
  btn.className = "brand qm-brand";
  btn.setAttribute("aria-haspopup", "listbox");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "qm-surah-menu");
  btn.innerHTML = `<span class="brand__mark">☾</span> Quran <span class="qm-brand__caret" aria-hidden="true">▾</span>`;
  brand.replaceWith(btn);

  const menu = document.createElement("div");
  menu.id = "qm-surah-menu";
  menu.className = "qm-surah-menu";
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-label", "Choose a surah");
  menu.hidden = true;
  menu.innerHTML = state.surahs
    .map((s) => `<button type="button" class="qm-surah-menu__item" role="option" data-surah="${s.number}"><span class="qm-surah-menu__num">${s.number}</span><span class="qm-surah-menu__name">${qmEsc(s.name)}</span><span class="qm-surah-menu__tick" aria-hidden="true">${TICK_ICON}</span></button>`)
    .join("");
  header.appendChild(menu);

  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    qmToggleSurahMenu();
  });
  menu.addEventListener("click", (e) => {
    const item = e.target.closest(".qm-surah-menu__item");
    if (!item) return;
    const n = Number(item.dataset.surah);
    qmCloseSurahMenu();
    const reader = document.getElementById("qm-reader");
    if (reader && Number(reader.dataset.surah) === n) return; // already here
    navigate(`/quran/${n}`);
  });
  qmPatchJump(); // Ayah-jump pill (Quran mode only)
}

/* ---------- Ayah-jump pill for #/quran only (own ids; the Normal/Translation pill is untouched) ---------- */
function qmPatchJump() {
  const actions = document.querySelector(".site-header .header-actions");
  if (!actions || document.getElementById("qm-jump")) return;

  const box = document.createElement("div");
  box.id = "qm-jump";
  box.className = "ayah-jump qm-jump";
  box.title = "Jump to ayah";
  box.innerHTML = `
    <span class="ayah-jump__icon">${ICONS.search}</span>
    <input type="number" id="qm-jump-input" class="ayah-jump__input" inputmode="numeric" min="1" step="1" placeholder="آیت نمبر" aria-label="Jump to ayah number" autocomplete="off">
    <button type="button" id="qm-jump-go" class="qm-jump__go">GO</button>`;
  actions.prepend(box);

  const input = box.querySelector("#qm-jump-input");
  const qmTotal = () => {
    const reader = document.getElementById("qm-reader");
    const meta = reader && state.surahs.find((s) => s.number === Number(reader.dataset.surah));
    return meta ? meta.ayahCount : 0;
  };

  input.addEventListener("focus", () => {
    const total = qmTotal();
    if (total) { input.max = total; input.placeholder = `1–${total}`; }
  });
  input.addEventListener("blur", () => { input.placeholder = "آیت نمبر"; });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); qmRunJump(); }
  });
  box.querySelector("#qm-jump-go").addEventListener("click", qmRunJump);
  // Tapping the search icon (collapsed pill on phones) opens + focuses the input
  box.querySelector(".ayah-jump__icon").addEventListener("click", () => input.focus());
}

function qmRunJump() {
  const input = document.getElementById("qm-jump-input");
  const reader = document.getElementById("qm-reader");
  if (!input || !reader) return;

  const meta = state.surahs.find((s) => s.number === Number(reader.dataset.surah));
  const total = meta ? meta.ayahCount : 0;
  const text = input.value.trim();
  const n = /^\d+$/.test(text) ? parseInt(text, 10) : NaN;

  if (!Number.isInteger(n) || n < 1 || n > total) {
    toast(`Enter an ayah number between 1 and ${total}.`, "error");
    return;
  }
  if (!document.getElementById(`qm-ayah-${n}`)) {
    toast("The surah is still loading — try again in a moment.", "error");
    return;
  }

  input.value = "";
  input.blur();
  qmClosePopover();
  qmCloseSurahMenu();
  qmJumpToAyah(n);
}

function qmToggleSurahMenu() {
  const menu = document.getElementById("qm-surah-menu");
  const btn = document.getElementById("qm-brand-btn");
  if (!menu || !btn) return;
  if (!menu.hidden) { qmCloseSurahMenu(); return; }
  qmClosePopover();
  menu.hidden = false;
  btn.setAttribute("aria-expanded", "true");
  const reader = document.getElementById("qm-reader");
  const current = reader ? Number(reader.dataset.surah) : 0;
  menu.querySelectorAll(".qm-surah-menu__item").forEach((el) => {
    const on = Number(el.dataset.surah) === current;
    el.classList.toggle("is-current", on);
    el.setAttribute("aria-selected", String(on));
    if (on) menu.scrollTop = Math.max(0, el.offsetTop - menu.clientHeight / 2 + el.offsetHeight / 2);
  });
}

function qmCloseSurahMenu() {
  const menu = document.getElementById("qm-surah-menu");
  const btn = document.getElementById("qm-brand-btn");
  if (menu) menu.hidden = true;
  if (btn) btn.setAttribute("aria-expanded", "false");
}

/* ---------- tap an ayah number → glass popover with Bookmark ---------- */
function qmClosePopover() {
  const pop = document.getElementById("qm-popover");
  if (pop) pop.remove();
  document.querySelectorAll(".qm-marker.is-open").forEach((el) => el.classList.remove("is-open"));
}

function qmOpenPopover(marker) {
  qmClosePopover();
  qmCloseSurahMenu();
  const surah = Number(marker.dataset.surah);
  const ayah = Number(marker.dataset.ayah);
  const marked = qmIsBookmarked(surah, ayah);

  const pop = document.createElement("div");
  pop.id = "qm-popover";
  pop.className = "qm-popover";
  pop.setAttribute("role", "menu");
  pop.innerHTML = `
    <div class="qm-popover__title">Ayah ${ayah}</div>
    <button type="button" class="qm-popover__btn" role="menuitem" data-qm-action="bookmark">
      ${marked ? ICONS.bookmarkFilled : ICONS.bookmark}<span>${marked ? "Remove bookmark" : "Bookmark"}</span>
    </button>
    ${api.hasTafsir(qmLang()) ? `<button type="button" class="qm-popover__btn" role="menuitem" data-qm-action="tafsir">
      ${ICONS.tafsir}<span>Tafsir</span>
    </button>` : ""}`;
  // Inside #app so the light/dark theme variables apply
  document.getElementById("app").appendChild(pop);
  marker.classList.add("is-open");

  const r = marker.getBoundingClientRect();
  const w = pop.offsetWidth;
  const h = pop.offsetHeight;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
  const below = r.bottom + 8;
  const top = below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 8) : below;
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
  qm.popAnchor = { y: window.scrollY, w: window.innerWidth };

  const tafsirBtn = pop.querySelector("[data-qm-action='tafsir']");
  if (tafsirBtn) tafsirBtn.addEventListener("click", () => {
    qmClosePopover();
    if (window.__openTafsirSheet) window.__openTafsirSheet(surah, ayah);
  });
  pop.querySelector("[data-qm-action='bookmark']").addEventListener("click", async () => {
    await qmToggleBookmark(surah, ayah);
    qmClosePopover();
  });
}

/* ---------- one-time global wiring ---------- */
function qmWireGlobals() {
  if (window.__qmWired) return;
  window.__qmWired = true;

  // Tap on an ayah number marker
  document.addEventListener("click", (e) => {
    const marker = e.target.closest("#qm-words .qm-marker");
    if (marker) {
      e.stopPropagation();
      if (marker.classList.contains("is-open")) qmClosePopover();
      else qmOpenPopover(marker);
      return;
    }
    // Tap anywhere else closes the popover / dropdown
    if (!e.target.closest("#qm-popover")) qmClosePopover();
    if (!e.target.closest("#qm-surah-menu") && !e.target.closest("#qm-brand-btn")) qmCloseSurahMenu();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { qmClosePopover(); qmCloseSurahMenu(); }
  });

  // The popover is fixed-position, so close it once the page has moved away from the tapped marker
  window.addEventListener("scroll", () => {
    if (qm.popAnchor && Math.abs(window.scrollY - qm.popAnchor.y) > 24) qmClosePopover();
  }, { passive: true });
  window.addEventListener("resize", () => {
    if (qm.popAnchor && window.innerWidth !== qm.popAnchor.w) qmClosePopover();
  });

  // Leaving (or switching surah in) this mode stops audio that was started from it
  window.addEventListener("hashchange", () => {
    qmClosePopover();
    const r = parseHash();
    if (qm.audioSurah !== null && !(r.name === "quran" && qmClampSurah(r.number) === qm.audioSurah)) qmStopAudio();
  });
}
qmWireGlobals();


/* =====================================================
   FLOATING AUTO-SCROLL PILL
   Self-contained: it only reads location.hash, #app[data-theme]
   and #player-bar, and appends its own element to <body>.
   ===================================================== */
(function initAutoScrollPill() {
  const appEl = document.getElementById("app");
  if (!appEl) return;

  const SPEEDS = [12, 20, 30, 45, 65, 90, 125, 170]; // pixels per second
  const DEFAULT_SPEED = 2;                           // starts slow (30 px/s)
  const BOTTOM_FRAMES = 20;                          // ~⅓ s at the page end before stopping

  const ICON = {
    play: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.4-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z"/></svg>`,
    stop: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3"/></svg>`,
    minus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg>`,
    plus: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>`,
    dismiss: `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM7.6 10.8h8.8a1.2 1.2 0 0 1 0 2.4H7.6a1.2 1.2 0 0 1 0-2.4z"/></svg>`,
  };

  const pill = document.createElement("div");
  pill.className = "ap-pill";
  pill.id = "autoscroll-pill";
  pill.hidden = true;
  pill.setAttribute("role", "group");
  pill.setAttribute("aria-label", "Auto-scroll controls");
  pill.innerHTML = `
    <button type="button" class="ap-btn" data-ap="toggle" aria-label="Start auto-scroll" title="Start auto-scroll">${ICON.play}</button>
    <div class="ap-extra" aria-hidden="true">
      <button type="button" class="ap-btn" data-ap="slower" aria-label="Scroll slower" title="Slower">${ICON.minus}</button>
      <button type="button" class="ap-btn" data-ap="faster" aria-label="Scroll faster" title="Faster">${ICON.plus}</button>
    </div>
    <button type="button" class="ap-btn" data-ap="dismiss" aria-label="Hide auto-scroll" title="Hide">${ICON.dismiss}</button>
  `;
  document.body.appendChild(pill);

  const toggleBtn = pill.querySelector('[data-ap="toggle"]');
  const extra = pill.querySelector(".ap-extra");

  let currentKey = null;   // which Surah/Parah we are on (null = not a reader page)
  let dismissed = false;   // user hid the pill for this Surah/Parah
  let scrolling = false;
  let speedIdx = DEFAULT_SPEED;
  let raf = 0, last = 0, acc = 0, bottomFrames = 0;

  // Reader pages only. Returns e.g. "surah/2", "translation/para/5", "quran/1", or null.
  function readerKey() {
    const path = location.hash.replace(/^#\/?/, "").split("?")[0];
    const [name, a, b] = path.split("/");
    if ((name === "surah" || name === "para") && a) return `${name}/${a}`;
    if (name === "quran") return `quran/${a || 1}`;
    if (name === "translation" && (a === "surah" || a === "para")) return `translation/${a}/${b || 1}`;
    return null;
  }

  function setActiveUi(on) {
    pill.classList.toggle("is-active", on);
    extra.setAttribute("aria-hidden", String(!on));
    extra.inert = !on;
    toggleBtn.innerHTML = on ? ICON.stop : ICON.play;
    const label = on ? "Stop auto-scroll" : "Start auto-scroll";
    toggleBtn.setAttribute("aria-label", label);
    toggleBtn.title = label;
  }

  function tick(ts) {
    if (!scrolling) return;
    if (!last) last = ts;
    const dt = Math.min(ts - last, 100); // ignore long gaps (e.g. background tab)
    last = ts;
    acc += (SPEEDS[speedIdx] * dt) / 1000;
    const step = Math.floor(acc);
    if (step >= 1) {
      window.scrollBy({ top: step, left: 0, behavior: "instant" });
      acc -= step;
    }
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    bottomFrames = atBottom ? bottomFrames + 1 : 0;
    if (bottomFrames >= BOTTOM_FRAMES) { stopScroll(); return; } // reached the end
    raf = requestAnimationFrame(tick);
  }

  function startScroll() {
    if (scrolling) return;
    scrolling = true;
    last = 0; acc = 0; bottomFrames = 0;
    setActiveUi(true);
    raf = requestAnimationFrame(tick);
  }

  function stopScroll() {
    scrolling = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    setActiveUi(false);
  }

  function setSpeed(delta) {
    speedIdx = Math.max(0, Math.min(SPEEDS.length - 1, speedIdx + delta));
    const note = `Speed ${speedIdx + 1} of ${SPEEDS.length}`;
    pill.querySelector('[data-ap="slower"]').title = `Slower (${note})`;
    pill.querySelector('[data-ap="faster"]').title = `Faster (${note})`;
  }

  // Visibility, theme and "lift above the recitation bar"
  function sync() {
    pill.hidden = !currentKey || dismissed;

    const theme = appEl.getAttribute("data-theme") || document.documentElement.getAttribute("data-theme") || "light";
    if (pill.dataset.theme !== theme) pill.dataset.theme = theme;

    const bar = document.getElementById("player-bar");
    let bottom = null;
    if (bar && bar.classList.contains("is-visible") && !bar.hidden) {
      const cs = getComputedStyle(bar);
      if (cs.display !== "none") bottom = bar.offsetHeight + (parseFloat(cs.bottom) || 0) + 10;
    }
    if (bottom === null) pill.style.removeProperty("--ap-bottom");
    else pill.style.setProperty("--ap-bottom", bottom + "px");
  }

  function onRoute() {
    const key = readerKey();
    if (key !== currentKey) {      // opened / left / switched to another Surah or Parah
      stopScroll();
      dismissed = false;
      currentKey = key;
    }
    sync();
  }

  pill.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-ap]");
    if (!btn) return;
    const action = btn.dataset.ap;
    if (action === "toggle") (scrolling ? stopScroll : startScroll)();
    else if (action === "faster") setSpeed(1);
    else if (action === "slower") setSpeed(-1);
    else if (action === "dismiss") { stopScroll(); dismissed = true; sync(); }
  });

  // The player bar lives inside #app, which is rebuilt on shell renders:
  // re-attach the observer each time, and re-check theme / position.
  let barObserver = null;
  function watchPlayerBar() {
    if (barObserver) barObserver.disconnect();
    const bar = document.getElementById("player-bar");
    if (!bar) return;
    barObserver = new MutationObserver(sync);
    barObserver.observe(bar, { attributes: true, attributeFilter: ["class", "style", "hidden"] });
  }
  new MutationObserver(() => { watchPlayerBar(); sync(); })
    .observe(appEl, { childList: true, attributes: true, attributeFilter: ["data-theme"] });

  window.addEventListener("hashchange", onRoute);
  window.addEventListener("resize", sync);
  setActiveUi(false);
  setSpeed(0);
  watchPlayerBar();
  onRoute();
})();


/* =====================================================
   COPY BUTTONS (self-contained)
   - Normal Quran (surah + parah): copies the ayah's Arabic
   - Quran with Translation: copies Arabic + translation
     (long-press the button to choose Arabic / Translation)
   - Tafsir box: copies only the tafsir text
   Buttons are added by watching the page, so none of the
   existing render / click code is touched.
   ===================================================== */
(function initCopyButtons() {
  const appEl = document.getElementById("app");
  if (!appEl) return;

  const COPY_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="12" height="12" rx="3.2" fill="currentColor" opacity=".45"/><rect x="9" y="9" width="12" height="12" rx="3.2" fill="currentColor"/></svg>`;
  const LONG_PRESS_MS = 450;

  // Which parts the translation-ayah copy button copies (default: both)
  const parts = { arabic: true, translation: true };
  try { Object.assign(parts, JSON.parse(localStorage.getItem("quran.cp_parts")) || {}); } catch (e) {}

  /* ---------- text helpers ---------- */
  const cleanText = (s) => String(s || "").replace(/[ \t]+/g, " ").trim();

  function arabicOfNormal(ayahEl) {
    const p = ayahEl && ayahEl.querySelector(".ayah__arabic");
    return p ? cleanText(p.textContent) : "";
  }
  function arabicOfTranslation(row) {
    const el = row && row.querySelector(".translation-row__arabic");
    return el ? cleanText(el.textContent) : "";
  }
  function translationOf(row) {
    const el = row && row.querySelector(".translation-row__text");
    if (!el) return "";
    const clone = el.cloneNode(true);
    clone.querySelectorAll(".tafsir-trigger, .tafsir-panel, .cp-btn").forEach((n) => n.remove());
    return cleanText(clone.textContent);
  }
  function tafsirOf(panel) {
    const el = panel && panel.querySelector(".tafsir-panel__text");
    if (!el) return "";
    return String(el.innerText || el.textContent || "").trim();
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall through to the legacy path */ }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  function say(message, type) {
    if (typeof toast === "function") toast(message, type || "success");
  }

  function flash(btn) {
    btn.classList.add("is-copied");
    setTimeout(() => btn.classList.remove("is-copied"), 1200);
  }

  /* ---------- add the buttons ---------- */
  function makeBtn(kind, label, cls) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `${cls} cp-btn`;
    b.dataset.cp = kind;
    b.setAttribute("aria-label", label);
    b.title = label;
    b.innerHTML = COPY_ICON;
    return b;
  }

  function enhance() {
    // Normal Quran (surahs + parahs): left of the bookmark button
    document.querySelectorAll(".ayah__actions:not([data-cp-done])").forEach((box) => {
      box.dataset.cpDone = "1";
      box.insertBefore(makeBtn("plain", "Copy ayah", "ayah-action"), box.firstChild);
    });
    // Quran with Translation: right of the ayah number
    document.querySelectorAll(".translation-row__meta:not([data-cp-done])").forEach((meta) => {
      meta.dataset.cpDone = "1";
      const btn = makeBtn("trans", "Copy ayah (press and hold for options)", "ayah-action");
      const badge = meta.querySelector(".ayah-badge");
      if (badge) badge.after(btn); else meta.appendChild(btn);
    });
    // Tafsir box: top-right corner (placed outside .tafsir-panel__body, which the app re-renders)
    document.querySelectorAll(".tafsir-panel__inner:not([data-cp-done])").forEach((inner) => {
      inner.dataset.cpDone = "1";
      inner.classList.add("cp-host");
      inner.insertBefore(makeBtn("tafsir", "Copy tafsir", "cp-btn--tafsir"), inner.firstChild);
    });
  }

  let queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; enhance(); });
  }
  new MutationObserver((muts) => {
    for (const m of muts) {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (t && t.closest && t.closest("#player-bar")) continue; // ignore the audio bar's updates
      schedule();
      break;
    }
  }).observe(appEl, { childList: true, subtree: true });
  enhance();

  /* ---------- long-press popup (translation ayahs only) ---------- */
  let popOpenedAt = 0;
  let popCleanup = null;

  function closePop() {
    if (popCleanup) { popCleanup(); popCleanup = null; }
    document.querySelectorAll(".cp-pop").forEach((el) => el.remove());
  }

  function openPop(btn) {
    closePop();
    const pop = document.createElement("div");
    pop.className = "cp-pop glass";
    pop.setAttribute("role", "group");
    pop.setAttribute("aria-label", "Choose what to copy");
    const opt = (key, label) => `
      <button type="button" class="cp-opt" role="checkbox" aria-checked="${parts[key]}" data-part="${key}">
        <span class="cp-opt__box" aria-hidden="true"></span><span>${label}</span>
      </button>`;
    pop.innerHTML = opt("arabic", "Arabic") + opt("translation", "Translation");
    document.body.appendChild(pop);

    const r = btn.getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + "px";
    const above = r.top - h - 8;
    pop.style.top = (above >= 8 ? above : r.bottom + 8) + "px";
    popOpenedAt = Date.now();

    pop.addEventListener("click", (e) => {
      const o = e.target.closest(".cp-opt");
      if (!o) return;
      e.stopPropagation();
      const key = o.dataset.part;
      const other = key === "arabic" ? "translation" : "arabic";
      if (parts[key] && !parts[other]) return; // keep at least one ticked
      parts[key] = !parts[key];
      try { localStorage.setItem("quran.cp_parts", JSON.stringify(parts)); } catch (err) {}
      pop.querySelectorAll(".cp-opt").forEach((el) => el.setAttribute("aria-checked", String(parts[el.dataset.part])));
    });

    const onDoc = (e) => {
      if (e.target.closest(".cp-pop")) return;
      if (Date.now() - popOpenedAt < 700) return; // the release of the long-press itself
      closePop();
    };
    const onKey = (e) => { if (e.key === "Escape") closePop(); };
    const onScroll = () => closePop();
    document.addEventListener("click", onDoc, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, { passive: true });
    popCleanup = () => {
      document.removeEventListener("click", onDoc, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll);
    };
  }

  let lpTimer = 0, lpFired = false, lpX = 0, lpY = 0;
  const cancelLp = () => { clearTimeout(lpTimer); lpTimer = 0; };

  document.addEventListener("pointerdown", (e) => {
    const btn = e.target.closest('.cp-btn[data-cp="trans"]'); // never the tafsir button
    if (!btn) return;
    lpFired = false; lpX = e.clientX; lpY = e.clientY;
    cancelLp();
    lpTimer = setTimeout(() => { lpFired = true; lpTimer = 0; openPop(btn); }, LONG_PRESS_MS);
  }, true);
  document.addEventListener("pointermove", (e) => {
    if (lpTimer && Math.hypot(e.clientX - lpX, e.clientY - lpY) > 10) cancelLp();
  }, true);
  document.addEventListener("pointerup", cancelLp, true);
  document.addEventListener("pointercancel", cancelLp, true);
  document.addEventListener("scroll", cancelLp, true);
  document.addEventListener("contextmenu", (e) => {
    if (e.target.closest(".cp-btn")) e.preventDefault(); // no long-press menu / text selection
  }, true);

  /* ---------- the click itself ---------- */
  document.addEventListener("click", async (e) => {
    const btn = e.target.closest(".cp-btn");
    if (!btn) return;
    // Capture phase + stopPropagation: the tafsir box closes when clicked, and the
    // reader's own click handlers must not react to this button.
    e.preventDefault();
    e.stopPropagation();
    if (lpFired) { lpFired = false; return; } // that press opened the popup; don't also copy

    const kind = btn.dataset.cp;
    let text = "", okMsg = "Copied";

    if (kind === "plain") {
      text = arabicOfNormal(btn.closest(".ayah"));
      okMsg = "Ayah copied";
    } else if (kind === "trans") {
      const row = btn.closest(".translation-row");
      const list = [];
      if (parts.arabic) list.push(arabicOfTranslation(row));
      if (parts.translation) list.push(translationOf(row));
      text = list.filter(Boolean).join("\n\n");
      okMsg = parts.arabic && parts.translation ? "Arabic + translation copied" : parts.arabic ? "Arabic copied" : "Translation copied";
      closePop();
    } else if (kind === "tafsir") {
      text = tafsirOf(btn.closest(".tafsir-panel"));
      if (!text) { say("Tafsir isn't loaded yet", "info"); return; }
      okMsg = "Tafsir copied";
    }

    if (!text) { say("Nothing to copy", "info"); return; }
    if (await copyText(text)) { flash(btn); say(okMsg, "success"); }
    else say("Couldn't copy. Please select the text manually.", "error");
  }, true);
})();


/* =====================================================================
   ARABIC RULES GUIDE  (new, self-contained — prefix "rl")
   Tap an ayah number -> small "Arabic rules" option -> glass popup
   -> optional full page at #/rules (with Back).
   It only READS the page; it never touches bookmarks, progress,
   audio, copy buttons or any existing handler.
   ===================================================================== */
const RL = { from: null, fxCleanup: null };

const RL_ICON = {
  expand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`,
  back: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/></svg>`,
};

const RL_SAMPLE = "كُلٌّۭ مِّنْ عِندِ رَبِّنَا"; // 3:7  "كُلٌّ مِّنْ عِندِ رَبِّنَا" (exact text from the app's own data)

const RL_CHIPS = [
  ["fonts", "Fonts & text size"],
  ["stops", "Stop signs"],
  ["places", "Place markers"],
  ["words", "Marks in words"],
  ["rare", "Rare marks"],
  ["quick", "Quick guide"],
];

const RL_TONE_LABEL = { must: "Must stop", go: "Do not stop", choice: "Reciter's choice", special: "Special", info: "Place marker" };

/* ---------- small builders ---------- */
function rlGlyph(mark) { return `<span class="rl-glyph" dir="rtl">\u0640${mark}</span>`; }

function rlCard(c) {
  return `
  <article class="rl-card rl-fx rl-tone--${c.tone}">
    <div class="rl-card__head">
      <div class="rl-card__sym" aria-hidden="true">${c.sym}</div>
      <div class="rl-card__titles">
        <div class="rl-eyebrow">${c.eyebrow}</div>
        <h4 class="rl-card__title">${c.title}</h4>
        ${c.ar ? `<div class="rl-card__ar" dir="rtl">${c.ar}</div>` : ""}
      </div>
    </div>
    <span class="rl-tag rl-tag--${c.tone}">${c.tag || RL_TONE_LABEL[c.tone]}</span>
    <p class="rl-card__text"><b>Meaning.</b> ${c.mean}</p>
    <p class="rl-card__text"><b>How to read.</b> ${c.how}</p>
    ${c.extra || ""}
  </article>`;
}

function rlRow(sym, name, mean, how) {
  return `
  <div class="rl-row rl-fx">
    <div class="rl-row__sym" dir="rtl" aria-hidden="true">${sym}</div>
    <div class="rl-row__body">
      <div class="rl-row__name">${name}</div>
      <p><b>Meaning.</b> ${mean}</p>
      <p><b>How to read.</b> ${how}</p>
    </div>
  </div>`;
}

function rlSection(id, tone, title, lead, body) {
  return `
  <section class="rl-sec" data-rl-sec="${id}">
    <h3 class="rl-sec__title rl-sec__title--${tone}"><span class="rl-dot"></span>${title}</h3>
    <p class="rl-sec__lead">${lead}</p>
    ${body}
  </section>`;
}

/* ---------- the 3 "before you read" pictures (live HTML, no image files) ---------- */
function rlBlocks(spec) {
  // spec items: number = plain word block (flex weight), "h6" = highlighted word, "s" = the stop sign
  return spec.map((x) => {
    if (x === "s") return `<span class="rl-sign" aria-label="stop sign">\u062c</span>`;
    if (typeof x === "string" && x[0] === "h") return `<i class="rl-blk rl-blk--hi" style="flex:${x.slice(1)}">word</i>`;
    return `<i class="rl-blk" style="flex:${x}"></i>`;
  }).join("");
}

function rlFontDemo() {
  return `
  <figure class="rl-fig rl-fontdemo" aria-label="The same words in two Quran fonts">
    <div class="rl-fontrow">
      <span class="rl-fontlabel">Uthmani script (Amiri Quran)</span>
      <span class="rl-fontsample" dir="rtl" style="font-family:'Amiri Quran','Scheherazade New',serif">${RL_SAMPLE}</span>
    </div>
    <div class="rl-fontrow">
      <span class="rl-fontlabel">Scheherazade New</span>
      <span class="rl-fontsample" dir="rtl" style="font-family:'Scheherazade New','Amiri Quran',serif">${RL_SAMPLE}</span>
    </div>
    <ul class="rl-same">
      <li><span class="rl-tick">\u2713</span> Same letters</li>
      <li><span class="rl-tick">\u2713</span> Same sounds</li>
      <li><span class="rl-tick">\u2713</span> Same meaning</li>
    </ul>
    <figcaption>Look at the small marks: in one font a mark can sit a little higher, lower or to the side. The words are the same.</figcaption>
  </figure>`;
}

function rlSizeDemo() {
  return `
  <figure class="rl-fig rl-wrap" aria-label="The same words on more lines or fewer lines">
    <div class="rl-wrap__panel">
      <div class="rl-wrap__title">Large text</div>
      <div class="rl-line">${rlBlocks([3, 2, 3, 2])}</div>
      <div class="rl-line">${rlBlocks([2, 3, 2, 3])}</div>
      <div class="rl-line">${rlBlocks([3, 2, 3])}</div>
      <div class="rl-line">${rlBlocks([2, 2])}</div>
    </div>
    <div class="rl-wrap__panel">
      <div class="rl-wrap__title">Small text</div>
      <div class="rl-line">${rlBlocks([3, 2, 3, 2, 2, 3])}</div>
      <div class="rl-line">${rlBlocks([3, 2, 3, 2, 3])}</div>
      <div class="rl-line">${rlBlocks([2, 2])}</div>
    </div>
    <figcaption>Same words, same order. Only the number of lines changes.</figcaption>
  </figure>`;
}

function rlSignDemo() {
  return `
  <figure class="rl-fig rl-wrap" aria-label="A stop sign moving to the next line">
    <div class="rl-wrap__panel">
      <div class="rl-wrap__title">Large text: no room at the end of the line</div>
      <div class="rl-line">${rlBlocks([3, 2, 3, 2, "h3"])}</div>
      <div class="rl-line">${rlBlocks(["s", 3, 2, 3, 2])}</div>
      <div class="rl-wrap__cap">The sign <b>\u062c</b> belongs to the highlighted word, even though it appears at the start of the next line.</div>
    </div>
    <div class="rl-wrap__panel">
      <div class="rl-wrap__title">Smaller text: it sits beside its own word again</div>
      <div class="rl-line">${rlBlocks([3, 2, 3, "h3", "s", 2, 3])}</div>
      <div class="rl-line">${rlBlocks([3, 2, 3, 2, 3])}</div>
      <div class="rl-wrap__cap">The words and the sign are the same. Only the room on the line changed.</div>
    </div>
  </figure>`;
}

/* ---------- content ---------- */
function rlIntroHtml(withTitle) {
  return `
  <header class="rl-intro rl-fx">
    <div class="rl-eyebrow">Arabic reading guide</div>
    ${withTitle ? `<h2 class="rl-intro__title">Arabic Rules</h2>` : ""}
    <div class="rl-intro__ar" dir="rtl">\u0631\u0645\u0648\u0632 \u0627\u0644\u0648\u0642\u0641 \u0648\u0627\u0644\u062a\u0644\u0627\u0648\u0629</div>
    <p class="rl-intro__p">The small marks above and inside the Arabic text show you where to stop, where to continue and how to read special letters. This guide explains each one, and why the same ayah can look a little different in another font or at another text size.</p>
    <div class="rl-chips" role="navigation" aria-label="Jump to a topic">
      ${RL_CHIPS.map(([id, label]) => `<button type="button" class="rl-chip" data-rl-go="${id}">${label}</button>`).join("")}
    </div>
  </header>`;
}

function rlSajdahList() {
  const list = ["Al-A'raf 7:206", "Ar-Ra'd 13:15", "An-Nahl 16:50", "Al-Isra 17:109", "Maryam 19:58", "Al-Hajj 22:18", "Al-Hajj 22:77", "Al-Furqan 25:60", "An-Naml 27:26", "As-Sajdah 32:15", "Sad 38:24", "Fussilat 41:38", "An-Najm 53:62", "Al-Inshiqaq 84:21", "Al-Alaq 96:19"];
  return `<div class="rl-pills">${list.map((x) => `<span class="rl-pill">${x}</span>`).join("")}</div>
    <p class="rl-card__text rl-small">Scholars differ on the number of sajdah places (some count fourteen) and on the ruling for Sad 38:24 and Al-Hajj 22:77. Follow your own school and your teacher.</p>`;
}

function rlContentHtml(withTitle) {
  const fonts = `
    <article class="rl-card rl-fx rl-tone--info">
      <div class="rl-eyebrow">Note 1</div>
      <h4 class="rl-card__title">Different fonts draw the same words in slightly different shapes</h4>
      <p class="rl-card__text">Some fonts write the small marks (fatha, kasra, shadda, the small letters and the stop signs) in one style and position. Other fonts write the same marks in another style and position. The letters can look thicker, thinner, wider or narrower.</p>
      ${rlFontDemo()}
      <p class="rl-card__text">The ayah is the same ayah in every font. It is pronounced the same and it means the same. If a mark ever looks unclear in one font, go back to the default Uthmani script.</p>
    </article>
    <article class="rl-card rl-fx rl-tone--info">
      <div class="rl-eyebrow">Note 2</div>
      <h4 class="rl-card__title">Making the text bigger or smaller moves the line breaks</h4>
      <p class="rl-card__text">A line holds only so many words. With larger text fewer words fit, so words move to the next line. With smaller text more words fit. Nothing is added or removed.</p>
      ${rlSizeDemo()}
    </article>
    <article class="rl-card rl-fx rl-tone--info">
      <div class="rl-eyebrow">Note 3</div>
      <h4 class="rl-card__title">A stop sign can move away from its word</h4>
      <p class="rl-card__text">A stop sign (for example <b>\u062c</b> or <b>\u0635\u0644\u0649</b>) is written right after the word it belongs to. If that word is the last one that fits on a line, there may be no room left for the sign. The sign then moves to the start of the next line, or it sits a little to the side of its word.</p>
      ${rlSignDemo()}
      <ul class="rl-list">
        <li>The sign always belongs to the word just before it in reading order, even when it appears at the top or right of the next line.</li>
        <li>It does not belong to the first word of the next line.</li>
        <li>If you change the text size, the sign usually returns to sit beside its own word. Its placement was correct both times.</li>
      </ul>
    </article>`;

  const stops = [
    { sym: rlGlyph("\u06d8"), eyebrow: "Waqf lazim", title: "Mandatory stop", ar: "\u0648\u0642\u0641 \u0644\u0627\u0632\u0645", tone: "must", tag: "Must stop",
      mean: "A stop is required here. Reading on would change or confuse the meaning.", how: "Stop and take a breath, then continue from the next word." },
    { sym: rlGlyph("\u06d6"), eyebrow: "Al-wasl awla", title: "Continuing is better", ar: "\u0627\u0644\u0648\u0635\u0644 \u0623\u0648\u0644\u0649", tone: "choice", tag: "Continue preferred",
      mean: "The sentence is not complete in meaning yet, so joining is better.", how: "Read on. You may stop, but then restart from the previous word." },
    { sym: rlGlyph("\u06d7"), eyebrow: "Al-waqf awla", title: "Stopping is better", ar: "\u0627\u0644\u0648\u0642\u0641 \u0623\u0648\u0644\u0649", tone: "choice", tag: "Stop preferred",
      mean: "The sentence is complete in meaning, so a pause suits it.", how: "Stop if you can. You may continue." },
    { sym: rlGlyph("\u06da"), eyebrow: "Waqf ja'iz", title: "Either is fine", ar: "\u0648\u0642\u0641 \u062c\u0627\u0626\u0632", tone: "choice",
      mean: "Stopping and continuing are both allowed, and neither is better.", how: "Choose either one." },
    { sym: rlGlyph("\u06d9"), eyebrow: "La waqf", title: "Do not stop", ar: "\u0644\u0627 \u0648\u0642\u0641", tone: "go", tag: "Do not stop",
      mean: "Stopping here would break the sentence and could change its meaning.", how: "Read straight through. If you run out of breath, go back a word or two and read on. Where this sign comes at the end of an ayah, follow your teacher." },
    { sym: rlGlyph("\u06db"), eyebrow: "Mu'anaqah", title: "Paired stops (stop at one, not both)", ar: "\u0645\u0639\u0627\u0646\u0642\u0629", tone: "special", tag: "Stop at one",
      mean: "The three dots appear twice in one phrase. Both places allow a stop, but only one of them should be used.", how: "Stop at the first or at the second. Read on at the other." },
    { sym: rlGlyph("\u06dc"), eyebrow: "Sakta", title: "Brief pause without breath", ar: "\u0633\u0643\u062a\u0629", tone: "special", tag: "Pause, no breath",
      mean: "A very short pause between two words so the sounds do not merge. It appears in 18:1, 36:52, 69:28, 75:27 and 83:14.", how: "Pause for a moment without taking a breath, then continue. A small seen over the letter \u0635 has a different meaning (see Rare marks)." },
  ].map(rlCard).join("") + `<p class="rl-sec__lead rl-fx">Stopping at the end of an ayah is the practice of the Prophet \ufdfa. It is recommended, but it is not required. The signs above guide you inside an ayah and between ayahs.</p>`;

  const places = [
    { sym: `<span class="rl-glyph" dir="rtl">\u0640\u06e9</span>`, eyebrow: "Place of sajdah", title: "Prostration of recitation", ar: "\u0633\u062c\u062f\u0629 \u062a\u0644\u0627\u0648\u0629", tone: "info", tag: "Prostration",
      mean: "An ayah of prostration (sajdat al-tilawah).", how: "When you recite or hear this ayah, make the prostration according to your school of fiqh.", extra: rlSajdahList() },
    { sym: `<span class="rl-glyph" dir="rtl">\u0640\u06de</span>`, eyebrow: "Rub' al-hizb", title: "Start of a quarter hizb", ar: "\u0631\u0628\u0639 \u0627\u0644\u062d\u0632\u0628", tone: "info", tag: "Place marker",
      mean: "The start of a quarter of a hizb.", how: "Use it to find your place. You do not read it and you do not stop at it." },
    { sym: `<span class="rl-ruku">\u0639</span>`, eyebrow: "Ruku'", title: "End of a ruku' section", ar: "\u0631\u0643\u0648\u0639", tone: "info", tag: "Place marker",
      mean: "The end of a section that is read in one rak'ah of prayer. The gold \u0639 is added by this website to help you read; it is not a letter of the Quran.", how: "Use it to divide your reading or your prayer recitation. Stopping here is not required." },
    { sym: `<span class="rl-end">\u0667</span>`, eyebrow: "Ayah end", title: "End of an ayah", ar: "\u0646\u0647\u0627\u064a\u0629 \u0627\u0644\u0622\u064a\u0629", tone: "info", tag: "Place marker",
      mean: "The end of one ayah. The round ayah number is added by this website.", how: "Stopping here is recommended. Continuing is allowed." },
  ].map(rlCard).join("");

  const words =
    `<div class="rl-group rl-fx">Vowels and sounds</div>` +
    rlRow("\u0628\u064e", "Fatha", "A short \"a\" vowel.", "Open the mouth a little and say \"a\".") +
    rlRow("\u0628\u064f", "Damma", "A short \"u\" vowel.", "Round the lips and say \"u\".") +
    rlRow("\u0628\u0650", "Kasra", "A short \"i\" vowel, written under the letter.", "Say \"i\".") +
    rlRow("\u0628\u064b \u0628\u064c \u0628\u064d", "Tanween", "The sounds \"an\", \"un\" and \"in\" at the end of a word.", "Add the \"n\" sound at the end when you read on. When you stop on the word, you drop the \"n\" sound.") +
    rlRow("\u0628\u0652", "Sukun", "The letter has no vowel.", "Pronounce the letter and join it to the next sound without a vowel.") +
    rlRow("\u0628\u0651", "Shadda", "The letter is doubled.", "Press the letter and say it twice: once without a vowel, once with its vowel.") +
    `<div class="rl-group rl-fx">Long and joined sounds</div>` +
    rlRow("\u0628\u0670", "Dagger alif (small alif)", "A hidden alif that lengthens the vowel.", "Lengthen the \"a\" for about two counts, as in \u0671\u0644\u0652\u0643\u0650\u062a\u064e\u0670\u0628\u064e.") +
    rlRow("\u0671", "Alif wasla (joining alif)", "An alif that is read only at the start of a phrase.", "Say it when you start on this word. Skip it when you join from the word before.") +
    rlRow("\u0627\u0653", "Maddah", "A long vowel that is held longer than normal.", "Hold it for the length of the madd rule that applies, usually four to six counts. Ask your teacher for the rule.") +
    rlRow("\u0623 \u0624 \u0626", "Hamza (above or on a seat)", "A glottal stop, like the catch in the throat before a vowel.", "Say it clearly as a short stop in the throat.") +
    rlRow("\u0647\u064f\u06e5 \u0647\u0650\u06e6", "Small waw and small yeh", "The \"hu\" or \"hi\" at the end of a word is lengthened.", "Lengthen it for about two counts when you read on. Example: \u0628\u0650\u0647\u0650\u06e6.") +
    rlRow("\u0640\u0640\u0640", "Tatweel (stretch)", "A line that only stretches the letter so a mark can sit on it.", "It has no sound. Do not read it.") +
    rlRow("\u064c\u06ed \u064d\u06e2", "Displaced tanween / small meem", "A second tanween sign shifted to the side, or a small meem, after a tanween or a noon. It shows that the sound is joined to the next letter.", "Do not pronounce the tanween clearly. Join it to the next letter. The next letter decides how (merged, hidden, or changed to a meem before \u0628). Learn this rule with a teacher.") +
    `<div class="rl-group rl-fx">Silent letters</div>` +
    rlRow("\u0623\u064f\u0648\u06df\u0644\u064f\u0648\u0627\u06df", "Rounded zero", "A letter that is written but never pronounced.", "Skip the letter, whether you continue or stop.") +
    rlRow("\u0623\u064e\u0646\u064e\u0627\u06e0", "Upright rectangular zero", "A letter that is read only when you stop.", "Skip it when you read on. Say it when you stop on this word.") +
    `<p class="rl-card__text rl-small rl-fx">When one letter carries more than one mark (for example a shadda with a kasra), both are read together: the letter is doubled and it has that vowel.</p>`;

  const rare =
    rlRow("\u0646\u064f\u06e8\u062c\u0650\u0649", "Small high noon \u00b7 Al-Anbiya 21:88", "A noon that is joined into the next letter and is not pronounced clearly.", "Read it joined, as your teacher shows you.") +
    rlRow("\u0645\u064e\u062c\u0652\u0631\u06ea\u0649\u0670\u0647\u064e\u0627", "Imalah mark \u00b7 Hud 11:41", "The fatha on the \u0631 is leaned toward a kasra sound. This is the only place where this is done.", "Lean the vowel toward \"e\", as your teacher shows you.") +
    rlRow("\u062a\u064e\u0623\u0652\u0645\u064e\u06eb\u0646\u0651\u064e\u0627", "Ishmam mark \u00b7 Yusuf 12:11", "The lips are rounded toward a damma as the noon is joined.", "Round the lips while you join the sound, as your teacher shows you.") +
    rlRow("\u0621\u064e\u0627\u06ec\u0639\u0652\u062c\u064e\u0645\u0650\u0649\u0651", "Tas-heel mark \u00b7 Fussilat 41:44", "The second hamza is read in a soft way.", "Soften the second hamza, as your teacher shows you.") +
    rlRow("\u0627\u0644\u0652\u0645\u064f\u0635\u064e\u06e3\u064a\u0652\u0637\u0650\u0631\u064f\u0648\u0646\u064e", "Small seen over \u0635 \u00b7 2:245, 7:69, 52:37", "A small seen near the letter \u0635 shows that the word has a special reading of that letter.", "The exact rule must be learned from a teacher.") +
    `<p class="rl-card__text rl-small rl-fx">The sakta mark \u06dc in the stop signs is a different use of the same sign. There it follows a space and means a short pause.</p>`;

  const quick = `
    <article class="rl-card rl-fx rl-tone--go">
      <ol class="rl-olist">
        <li><span class="rl-glyph" dir="rtl">\u0640\u06d8</span> means stop. <span class="rl-glyph" dir="rtl">\u0640\u06d9</span> means do not stop.</li>
        <li><span class="rl-glyph" dir="rtl">\u0640\u06d6</span> means continuing is better. <span class="rl-glyph" dir="rtl">\u0640\u06d7</span> means stopping is better. <span class="rl-glyph" dir="rtl">\u0640\u06da</span> means either.</li>
        <li><span class="rl-glyph" dir="rtl">\u0640\u06db</span> appears twice in a phrase. Stop at one of the two places only.</li>
        <li><span class="rl-glyph" dir="rtl">\u0640\u06dc</span> means a short pause with no breath.</li>
        <li><span class="rl-glyph" dir="rtl">\u0640\u06e9</span> means a prostration. <span class="rl-glyph" dir="rtl">\u0640\u06de</span> and <span class="rl-ruku rl-ruku--sm">\u0639</span> only mark your place.</li>
        <li><span class="rl-glyph" dir="rtl">\u0640\u06df</span> means skip the letter always. <span class="rl-glyph" dir="rtl">\u0640\u06e0</span> means skip it unless you stop on it.</li>
        <li>A sign at the start of a line belongs to the last word of the line before it.</li>
        <li>A font or a text size changes only the drawing. It never changes the words, the sounds or the meaning.</li>
      </ol>
    </article>
    <article class="rl-card rl-fx rl-tone--special">
      <h4 class="rl-card__title">Learn from a teacher</h4>
      <p class="rl-card__text">This page is a reading aid. The rules of stopping, madd, noon and tanween, and the special readings above are learned by listening to a qualified reciter. Where reciters or schools differ, follow your teacher.</p>
    </article>`;

  return `
    ${rlIntroHtml(withTitle)}
    ${rlSection("fonts", "blue", "Before you read: fonts and text size", "The Arabic text is always the same. Only its drawing changes when you change the font or the text size.", fonts)}
    ${rlSection("stops", "red", "Stop and continue signs (waqf)", "These small signs sit above the text between words. They tell you whether to stop, to continue, or to pause briefly. If you must stop where stopping is not advised, go back a word or two and read on from there.", stops)}
    ${rlSection("places", "teal", "Signs that mark places in the Quran", "These signs do not change how a word is pronounced. They mark a place in the text.", places)}
    ${rlSection("words", "amber", "Marks inside words", "These marks sit on or under the letters and tell you how to pronounce each word. Each one is shown on the letter \u0628.", words)}
    ${rlSection("rare", "violet", "Rare special marks", "These marks appear in one place or a few places in the whole Quran. Learn each of them by listening to a qualified reciter.", rare)}
    ${rlSection("quick", "green", "Quick guide", "Use this short list while you read.", quick)}
  `;
}

/* ---------- navigation inside the guide ---------- */
function rlScrollTo(root, id, scroller) {
  const sec = root.querySelector(`[data-rl-sec="${id}"]`);
  if (!sec) return;
  if (scroller === window) {
    const head = document.querySelector(".site-header");
    const bar = document.querySelector(".rl-pagebar");
    const off = (head ? head.offsetHeight : 68) + (bar ? bar.offsetHeight : 0) + 10;
    window.scrollTo({ top: sec.getBoundingClientRect().top + window.scrollY - off, behavior: "smooth" });
  } else {
    scroller.scrollTo({ top: sec.offsetTop - 6, behavior: "smooth" });
  }
}

/* ---------- smooth scroll effect (cards fade/blur at the top and bottom edges) ---------- */
function rlWireFx(root, scroller, topOffsetFn) {
  if (RL.fxCleanup) RL.fxCleanup();
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isWin = scroller === window;
  let ticking = false;

  function frame() {
    ticking = false;
    const vh = isWin ? window.innerHeight : scroller.clientHeight;
    const viewTop = isWin ? topOffsetFn() : scroller.getBoundingClientRect().top;
    const viewBottom = isWin ? vh : viewTop + vh;
    const zone = Math.min(110, vh * 0.16);
    root.querySelectorAll(".rl-fx").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < viewTop - 200 || r.top > viewBottom + 200) return;
      const pTop = Math.min(1, Math.max(0, (r.bottom - viewTop) / zone));
      const pBot = Math.min(1, Math.max(0, (viewBottom - r.top) / zone));
      const p = Math.min(pTop, pBot);
      el.style.opacity = p.toFixed(3);
      el.style.filter = p >= 0.999 ? "" : `blur(${((1 - p) * 5).toFixed(2)}px)`;
      el.style.transform = pBot >= 0.999 ? "" : `translateY(${((1 - pBot) * 16).toFixed(1)}px)`;
    });
    const bar = document.querySelector(".rl-pagebar");
    if (bar && isWin) bar.classList.toggle("is-stuck", window.scrollY > 6);
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }

  if (reduce) { root.querySelectorAll(".rl-fx").forEach((el) => { el.style.opacity = ""; }); }
  else {
    (isWin ? window : scroller).addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    frame();
  }
  RL.fxCleanup = () => {
    (isWin ? window : scroller).removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
    RL.fxCleanup = null;
  };
}

function rlWireChips(root, scroller) {
  root.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-rl-go]");
    if (!chip) return;
    root.querySelectorAll(".rl-chip").forEach((c) => c.classList.toggle("is-active", c === chip));
    rlScrollTo(root, chip.dataset.rlGo, scroller);
  });
}

/* ---------- popup (same glass modal as "Choose reciter") ---------- */
function rlCloseModal() {
  document.querySelectorAll(".rl-overlay").forEach((el) => el.remove());
  if (RL.fxCleanup) RL.fxCleanup();
}

function rlOpenModal() {
  rlCloseModal();
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay reciter-overlay rl-overlay";
  overlay.innerHTML = `
    <div class="modal reciter-modal rl-modal" role="dialog" aria-label="Arabic rules">
      <div class="rl-modal__head">
        <button type="button" class="icon-btn rl-expand" id="rl-expand" aria-label="Open as full page" title="Open as full page">${RL_ICON.expand}</button>
        <h2>Arabic Rules</h2>
        <button type="button" class="icon-btn modal-close" id="rl-close" aria-label="Close">${ICONS.close}</button>
      </div>
      <div class="rl-scroll rl-root" id="rl-scroll">${rlContentHtml(false)}</div>
    </div>`;
  // Inside #app so the light/dark theme variables apply (same as the word-by-word popover)
  document.getElementById("app").appendChild(overlay);

  const scroller = overlay.querySelector("#rl-scroll");
  const onKey = (e) => { if (e.key === "Escape") close(); };
  const close = () => { document.removeEventListener("keydown", onKey); rlCloseModal(); };
  document.addEventListener("keydown", onKey);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  overlay.querySelector("#rl-close").addEventListener("click", close);
  overlay.querySelector("#rl-expand").addEventListener("click", () => {
    document.removeEventListener("keydown", onKey);
    rlCloseModal();
    RL.from = location.hash || "#/";
    try { sessionStorage.setItem("rl.from", RL.from); } catch (e) {}
    location.hash = "#/rules";
  });
  rlWireChips(scroller, scroller);
  rlWireFx(scroller, scroller, null);
}

/* ---------- full page  (#/rules) ---------- */
function renderRulesPage() {
  const view = document.getElementById("view");
  if (!view) return;
  view.innerHTML = `
    <section class="rl-page rl-root" id="rl-page">
      <div class="rl-pagebar">
        <button type="button" class="rl-back" id="rl-back" aria-label="Back">${RL_ICON.back}<span>Back</span></button>
        <span class="rl-pagebar__title">Arabic Rules</span>
        <span class="rl-pagebar__spacer"></span>
      </div>
      <div class="rl-page__inner">${rlContentHtml(true)}</div>
    </section>`;
  const page = view.querySelector("#rl-page");
  document.getElementById("rl-back").addEventListener("click", () => {
    let from = RL.from;
    if (!from) { try { from = sessionStorage.getItem("rl.from"); } catch (e) {} }
    if (from && history.length > 1) history.back();
    else location.hash = from || "#/";
  });
  rlWireChips(page, window);
  rlWireFx(page, window, () => {
    const head = document.querySelector(".site-header");
    const bar = page.querySelector(".rl-pagebar");
    return (head ? head.offsetHeight : 68) + (bar ? bar.offsetHeight : 0);
  });
}

/* ---------- the small option after tapping an ayah number ---------- */
function rlClosePopover() {
  const pop = document.getElementById("rl-popover");
  if (pop) pop.remove();
}

function rlOpenPopover(anchor, ayah) {
  rlClosePopover();
  const pop = document.createElement("div");
  pop.id = "rl-popover";
  pop.className = "qm-popover rl-popover";
  pop.setAttribute("role", "menu");
  pop.innerHTML = `
    <div class="qm-popover__title">Ayah ${ayah}</div>
    <button type="button" class="qm-popover__btn" role="menuitem" data-rl-open>${RL_ICON.book}<span>Arabic rules</span></button>`;
  document.getElementById("app").appendChild(pop);

  const r = anchor.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
  const below = r.bottom + 8;
  const top = below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 8) : below;
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
  pop.dataset.y = String(window.scrollY);

  pop.querySelector("[data-rl-open]").addEventListener("click", () => { rlClosePopover(); rlOpenModal(); });
}

(function rlWireGlobals() {
  if (window.__rlWired) return;
  window.__rlWired = true;

  // Normal Quran (.ayah__number) and Quran with Translation (.ayah-badge)
  document.addEventListener("click", (e) => {
    const num = e.target.closest("#ayah-list .ayah__number, #translation-content .translation-row .ayah-badge");
    if (num) {
      const row = num.closest(".ayah, .translation-row");
      const ayah = row ? row.dataset.ayah : "";
      const open = document.getElementById("rl-popover");
      if (open && open.dataset.anchor === (row && row.id)) { rlClosePopover(); return; }
      rlOpenPopover(num, ayah);
      const pop = document.getElementById("rl-popover");
      if (pop && row) pop.dataset.anchor = row.id;
      return;
    }
    if (!e.target.closest("#rl-popover")) rlClosePopover();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") rlClosePopover(); });
  window.addEventListener("scroll", () => {
    const pop = document.getElementById("rl-popover");
    if (pop && Math.abs(window.scrollY - Number(pop.dataset.y || 0)) > 24) rlClosePopover();
  }, { passive: true });
  window.addEventListener("hashchange", () => {
    rlClosePopover();
    rlCloseModal();
    const name = (parseHash() || {}).name;
    if (name !== "rules" && RL.fxCleanup) RL.fxCleanup();
  });

  // Word-by-word popover: add our option right under "Bookmark" (nothing in that code is changed)
  const host = document.getElementById("app") || document.body;
  new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (!(n instanceof HTMLElement) || n.id !== "qm-popover" || n.querySelector("[data-rl-open]")) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "qm-popover__btn";
        btn.setAttribute("role", "menuitem");
        btn.setAttribute("data-rl-open", "");
        btn.innerHTML = `${RL_ICON.book}<span>Arabic rules</span>`;
        n.appendChild(btn);
        btn.addEventListener("click", () => { qmClosePopover(); rlOpenModal(); });
        // the popover grew by one row: keep it on screen
        const rect = n.getBoundingClientRect();
        if (rect.bottom > window.innerHeight - 8) {
          const marker = document.querySelector(".qm-marker.is-open");
          const top = marker ? marker.getBoundingClientRect().top - rect.height - 8 : window.innerHeight - 8 - rect.height;
          n.style.top = `${Math.max(8, top)}px`;
        }
      }
    }
  }).observe(host, { childList: true });
})();


/* =====================================================================
   POPUP SCROLL LOCK (new)
   While any ".modal-overlay" popup (reciter, Arabic font, sign in,
   Arabic rules) is open, the page behind it cannot be scrolled.
   It only adds/removes one class on <html>; nothing else is touched.
   ===================================================================== */
(function initModalScrollLock() {
  if (window.__modalLockWired) return;
  window.__modalLockWired = true;
  const root = document.documentElement;
  const sync = () => root.classList.toggle("modal-scroll-lock", !!document.querySelector(".modal-overlay"));
  const mo = new MutationObserver(sync);
  mo.observe(document.body, { childList: true });
  const app = document.getElementById("app");
  if (app) mo.observe(app, { childList: true });
  window.addEventListener("hashchange", sync);
  // iOS Safari: touches on the dark backdrop must not move the page
  document.addEventListener("touchmove", (e) => {
    if (root.classList.contains("modal-scroll-lock") && !e.target.closest(".modal")) e.preventDefault();
  }, { passive: false });
  sync();
})();


/* =====================================================================
   EDGE BLUR FOR THE CHOOSE RECITER / ARABIC FONT LISTS (new)
   Options that slide under the top or the bottom edge of the list get
   soft and blurry (same feel as the Arabic Rules popup). It only sets
   a temporary blur/opacity style on the option buttons.
   ===================================================================== */
(function initPopupEdgeBlur() {
  if (window.__popupBlurWired) return;
  window.__popupBlurWired = true;
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce) return;
  const ZONE = 46;   // px from the edge where the blur grows
  const RAMP = 24;   // px of scrolling before an edge starts blurring (so nothing is blurred at rest)

  function wire(list) {
    if (list.__edgeBlur) return;
    list.__edgeBlur = true;
    let ticking = false;
    const frame = () => {
      ticking = false;
      const box = list.getBoundingClientRect();
      const topStrength = Math.min(1, list.scrollTop / RAMP);
      const botStrength = Math.min(1, Math.max(0, list.scrollHeight - list.clientHeight - list.scrollTop) / RAMP);
      list.querySelectorAll(".reciter-option").forEach((el) => {
        const r = el.getBoundingClientRect();
        const dTop = Math.min(1, Math.max(0, (r.bottom - box.top) / ZONE));
        const dBot = Math.min(1, Math.max(0, (box.bottom - r.top) / ZONE));
        const p = Math.min(1 - (1 - dTop) * topStrength, 1 - (1 - dBot) * botStrength);
        if (p >= 0.995) { el.style.filter = ""; el.style.opacity = ""; return; }
        el.style.filter = `blur(${((1 - p) * 4.5).toFixed(2)}px)`;
        el.style.opacity = (0.25 + 0.75 * p).toFixed(3);
      });
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
    list.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    requestAnimationFrame(frame);
  }

  const scan = () => document.querySelectorAll(".reciter-overlay .reciter-list").forEach(wire);
  const host = [document.body, document.getElementById("app")].filter(Boolean);
  const mo = new MutationObserver(scan);
  host.forEach((h) => mo.observe(h, { childList: true }));
  scan();
})();

/* =====================================================================
   SHARE VERSE  (new)
   - A white share symbol after Copy (Normal Quran + Quran with Translation)
     and a "Share" option under Bookmark (word-by-word).
   - Opens a glass bottom sheet: live preview card, Arabic / translation
     toggles, 20 card styles, and a paper-plane button that sends the card
     as a picture.
   Self-contained: everything lives inside this one function, every class
   starts with "sv-", and no existing render / click / bookmark code is changed.
   Paste this block directly above the BOOT comment of app.js.
   ===================================================================== */
(function svShareVerse() {
  if (window.__svWired) return;
  window.__svWired = true;

  /* ------------------------------------------------------------------
     small helpers
  ------------------------------------------------------------------ */
  const W0 = 1080;                      // card width in "card units" (export size)
  const KEY = { arabic: "sv.arabic", trans: "sv.trans", style: "sv.style" };
  const LANG_NAME = { en: "English", ur: "Urdu", tr: "Turkish" };

  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  const ICON = {
    share: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3.2"/><path d="M8.2 6.9 12 3.1l3.8 3.8"/><path d="M8 10H7a3 3 0 0 0-3 3v5a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-5a3 3 0 0 0-3-3h-1"/></svg>`,
    plane: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7z"/></svg>`,
    close: `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>`,
  };

  function mulberry(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const lin = (c, x0, y0, x1, y1, stops) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    return g;
  };
  const rad = (c, x, y, r0, r1, stops) => {
    const g = c.createRadialGradient(x, y, r0, x, y, r1);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    return g;
  };
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  const arDigits = (n) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[d]);

  /* ------------------------------------------------------------------
     background painters   (drawn in card units: width 1080, height h)
  ------------------------------------------------------------------ */
  function stars(c, w, h, n, seed, maxY, big) {
    const r = mulberry(seed);
    for (let i = 0; i < n; i++) {
      const x = r() * w, y = r() * maxY, s = r();
      const rad_ = s > 0.97 && big ? 2.6 : s > 0.85 ? 1.6 : 1;
      c.fillStyle = `rgba(255,255,255,${0.35 + r() * 0.6})`;
      c.beginPath(); c.arc(x, y, rad_, 0, 7); c.fill();
      if (rad_ > 2) {
        c.fillStyle = rad(c, x, y, 0, 14, [[0, "rgba(255,255,255,.5)"], [1, "rgba(255,255,255,0)"]]);
        c.beginPath(); c.arc(x, y, 14, 0, 7); c.fill();
      }
    }
  }
  function crescent(c, x, y, r, col, glow) {
    if (glow) {
      c.fillStyle = rad(c, x, y, r * 0.4, r * 3.2, [[0, glow], [1, "rgba(255,255,255,0)"]]);
      c.beginPath(); c.arc(x, y, r * 3.2, 0, 7); c.fill();
    }
    c.save();
    c.beginPath(); c.arc(x, y, r, 0, 7); c.clip();
    c.beginPath();
    c.rect(x - r * 2, y - r * 2, r * 4, r * 4);
    c.arc(x + r * 0.42, y - r * 0.06, r * 0.9, 0, 7, true);
    c.fillStyle = col; c.fill("evenodd");
    c.restore();
  }
  function ridge(c, w, baseY, amp, rough, col, seed, detail) {
    const r = mulberry(seed);
    const n = detail || 7, pts = [];
    for (let i = 0; i <= 1 << n; i++) pts.push(0);
    const len = pts.length - 1;
    pts[0] = r() * amp; pts[len] = r() * amp;
    (function sub(a, b, s) {
      if (b - a < 2) return;
      const m = (a + b) >> 1;
      pts[m] = (pts[a] + pts[b]) / 2 + (r() - 0.5) * s;
      sub(a, m, s * rough); sub(m, b, s * rough);
    })(0, len, amp);
    c.beginPath(); c.moveTo(0, baseY + amp * 2);
    for (let i = 0; i <= len; i++) c.lineTo((i / len) * w, baseY - pts[i]);
    c.lineTo(w, baseY + amp * 2); c.closePath();
    c.fillStyle = col; c.fill();
  }
  function pines(c, w, baseY, size, col, seed, gap) {
    const r = mulberry(seed);
    c.fillStyle = col;
    for (let x = -20; x < w + 20; x += gap * (0.7 + r() * 0.7)) {
      const s = size * (0.7 + r() * 0.6);
      for (let k = 0; k < 4; k++) {
        const y = baseY - s * 0.28 * k, hw = s * (0.36 - k * 0.06);
        c.beginPath(); c.moveTo(x - hw, y); c.lineTo(x, y - s * 0.42); c.lineTo(x + hw, y); c.closePath(); c.fill();
      }
      c.fillRect(x - 2, baseY, 4, s * 0.12);
    }
    c.fillRect(0, baseY, w, 400);
  }
  function fog(c, w, y, hh, col) {
    c.fillStyle = lin(c, 0, y - hh, 0, y + hh, [[0, "rgba(255,255,255,0)"], [0.5, col], [1, "rgba(255,255,255,0)"]]);
    c.fillRect(0, y - hh, w, hh * 2);
  }
  function dome(c, cx, baseY, r, fill, rim) {
    c.beginPath();
    c.moveTo(cx - r, baseY);
    c.bezierCurveTo(cx - r, baseY - r * 1.18, cx - r * 0.22, baseY - r * 1.34, cx, baseY - r * 1.62);
    c.bezierCurveTo(cx + r * 0.22, baseY - r * 1.34, cx + r, baseY - r * 1.18, cx + r, baseY);
    c.closePath();
    c.fillStyle = fill; c.fill();
    if (rim) { c.strokeStyle = rim; c.lineWidth = 2.5; c.stroke(); }
  }
  function finial(c, x, y, s, col) {
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 3 * s;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 30 * s); c.stroke();
    c.beginPath(); c.arc(x, y - 16 * s, 5 * s, 0, 7); c.fill();
    crescent(c, x, y - 40 * s, 9 * s, col);
  }
  function minaret(c, x, baseY, hh, w, col, cap, light) {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(x - w / 2, baseY); c.lineTo(x - w * 0.36, baseY - hh * 0.66);
    c.lineTo(x + w * 0.36, baseY - hh * 0.66); c.lineTo(x + w / 2, baseY); c.closePath(); c.fill();
    // balcony
    c.fillRect(x - w * 0.62, baseY - hh * 0.69, w * 1.24, hh * 0.035);
    c.fillRect(x - w * 0.5, baseY - hh * 0.725, w, hh * 0.03);
    // upper shaft
    c.fillRect(x - w * 0.27, baseY - hh * 0.86, w * 0.54, hh * 0.16);
    c.fillRect(x - w * 0.4, baseY - hh * 0.88, w * 0.8, hh * 0.025);
    // cap
    c.beginPath(); c.moveTo(x - w * 0.34, baseY - hh * 0.88);
    c.quadraticCurveTo(x - w * 0.2, baseY - hh * 0.96, x, baseY - hh);
    c.quadraticCurveTo(x + w * 0.2, baseY - hh * 0.96, x + w * 0.34, baseY - hh * 0.88); c.closePath(); c.fill();
    c.strokeStyle = cap || col; c.lineWidth = Math.max(2, w * 0.07);
    c.beginPath(); c.moveTo(x, baseY - hh); c.lineTo(x, baseY - hh - hh * 0.07); c.stroke();
    if (light) {
      c.fillStyle = light;
      for (let k = 0; k < 4; k++) c.fillRect(x - 1.5, baseY - hh * (0.2 + k * 0.13), 3, hh * 0.05);
      c.fillRect(x - w * 0.5, baseY - hh * 0.725, w, 3);
    }
  }
  function arches(c, x, y, w, hh, n, col) {
    c.fillStyle = col;
    const aw = w / n;
    for (let i = 0; i < n; i++) {
      const ax = x + i * aw + aw * 0.2, bw = aw * 0.6;
      c.beginPath(); c.moveTo(ax, y + hh); c.lineTo(ax, y + hh * 0.4);
      c.arc(ax + bw / 2, y + hh * 0.4, bw / 2, Math.PI, 0); c.lineTo(ax + bw, y + hh); c.closePath(); c.fill();
    }
  }
  function kaaba(c, cx, baseY, s) {
    const fw = 230 * s, fh = 255 * s, sw = 96 * s;
    const x0 = cx - (fw + sw) / 2, top = baseY - fh;
    // ground shadow
    c.fillStyle = rad(c, cx, baseY + 6 * s, 10, fw * 1.1, [[0, "rgba(0,0,0,.55)"], [1, "rgba(0,0,0,0)"]]);
    c.save(); c.translate(0, baseY + 6 * s); c.scale(1, 0.14); c.translate(0, -(baseY + 6 * s));
    c.beginPath(); c.arc(cx, baseY + 6 * s, fw * 1.1, 0, 7); c.fill(); c.restore();
    // front
    c.fillStyle = lin(c, x0, top, x0 + fw, baseY, [[0, "#24242a"], [0.5, "#111114"], [1, "#09090b"]]);
    c.fillRect(x0, top, fw, fh);
    // side (receding)
    const sdy = 24 * s, sby = 12 * s;
    c.fillStyle = lin(c, x0 + fw, 0, x0 + fw + sw, 0, [[0, "#17171b"], [1, "#050507"]]);
    c.beginPath(); c.moveTo(x0 + fw, top); c.lineTo(x0 + fw + sw, top + sdy);
    c.lineTo(x0 + fw + sw, baseY - sby); c.lineTo(x0 + fw, baseY); c.closePath(); c.fill();
    // gold belt (kiswah)
    const b0 = 0.19, b1 = 0.19 + 0.15;
    const gold = lin(c, x0, 0, x0 + fw + sw, 0, [[0, "#f0cf7a"], [0.5, "#c99a35"], [1, "#8d6a1e"]]);
    c.fillStyle = gold; c.fillRect(x0, top + fh * b0, fw, fh * (b1 - b0));
    c.beginPath();
    c.moveTo(x0 + fw, top + fh * b0 + sdy * b0 * 0 + sdy * b0);
    c.lineTo(x0 + fw + sw, top + sdy + (fh - sdy - sby) * b0);
    c.lineTo(x0 + fw + sw, top + sdy + (fh - sdy - sby) * b1);
    c.lineTo(x0 + fw, top + fh * b1); c.closePath(); c.fill();
    // belt ornament
    c.fillStyle = "rgba(60,38,0,.55)";
    for (let i = 0; i < 9; i++) {
      const px = x0 + fw * (0.07 + i * 0.105), py = top + fh * (b0 + 0.045);
      rr(c, px, py, fw * 0.07, fh * 0.06, 3 * s); c.fill();
    }
    c.fillStyle = "rgba(255,235,170,.5)";
    c.fillRect(x0, top + fh * b0, fw, 2.2 * s);
    // door
    c.fillStyle = lin(c, 0, baseY - fh * 0.62, 0, baseY - fh * 0.2, [[0, "#f6dc8c"], [1, "#b98a2a"]]);
    rr(c, x0 + fw * 0.66, baseY - fh * 0.6, fw * 0.2, fh * 0.4, 4 * s); c.fill();
    c.strokeStyle = "rgba(70,45,0,.6)"; c.lineWidth = 2 * s;
    rr(c, x0 + fw * 0.69, baseY - fh * 0.56, fw * 0.14, fh * 0.32, 3 * s); c.stroke();
    // bottom gold trim + light edge
    c.fillStyle = "rgba(240,205,120,.55)"; c.fillRect(x0, baseY - 5 * s, fw, 5 * s);
    c.fillStyle = "rgba(255,255,255,.1)"; c.fillRect(x0, top, 2 * s, fh);
  }
  function crowd(c, cx, cy, rx0, rx1, rings, seed, col) {
    const r = mulberry(seed);
    for (let k = 0; k < rings; k++) {
      const rx = rx0 + (rx1 - rx0) * (k / Math.max(1, rings - 1)), ry = rx * 0.15;
      const n = Math.round(rx / 5.5);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.05;
        const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
        c.fillStyle = col;
        c.globalAlpha = (0.35 + 0.55 * (Math.sin(a) > 0 ? 1 : 0.55)) * (0.6 + r() * 0.4);
        c.beginPath(); c.ellipse(x, y - 2.4, 1.9, 3.6, 0, 0, 7); c.fill();
        c.beginPath(); c.arc(x, y - 7, 1.5, 0, 7); c.fill();
      }
    }
    c.globalAlpha = 1;
  }
  function tile8(c, w, h, size, stroke, lw, fill) {
    for (let y = 0; y < h + size; y += size) {
      for (let x = 0; x < w + size; x += size) {
        const cx = x + size / 2, cy = y + size / 2, r = size * 0.42;
        c.save(); c.translate(cx, cy);
        c.strokeStyle = stroke; c.lineWidth = lw;
        for (let k = 0; k < 2; k++) { c.rotate(Math.PI / 4); c.strokeRect(-r / 1.12, -r / 1.12, (2 * r) / 1.12, (2 * r) / 1.12); }
        c.beginPath(); c.arc(0, 0, r * 0.32, 0, 7); c.stroke();
        if (fill) { c.fillStyle = fill; c.beginPath(); c.arc(0, 0, r * 0.1, 0, 7); c.fill(); }
        c.restore();
        c.strokeStyle = stroke; c.lineWidth = lw * 0.7;
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + size * 0.12, y); c.moveTo(x, y); c.lineTo(x, y + size * 0.12); c.stroke();
      }
    }
  }

  const P = {
    sand(c, w, h) {
      c.fillStyle = "#fff8e3"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "rgba(214,178,80,.16)"; c.lineWidth = 2;
      for (let y = 0; y < h + 120; y += 120) for (let x = 0; x < w + 120; x += 120) {
        c.strokeRect(x, y, 120, 120);
        c.beginPath(); c.moveTo(x, y); c.lineTo(x + 120, y + 120); c.moveTo(x + 120, y); c.lineTo(x, y + 120); c.stroke();
      }
      c.fillStyle = rad(c, w / 2, h / 2, 100, Math.max(w, h) * 0.8, [[0, "rgba(255,248,227,.85)"], [1, "rgba(255,248,227,0)"]]);
      c.fillRect(0, 0, w, h);
    },
    white(c, w, h) {
      c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(20,20,30,.075)";
      for (let y = 30; y < h; y += 56) for (let x = 30; x < w; x += 56) { c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill(); }
    },
    violet(c, w, h) {
      c.fillStyle = lin(c, 0, 0, w, h, [[0, "#6a82ee"], [1, "#7a47a4"]]); c.fillRect(0, 0, w, h);
      c.fillStyle = "rgba(255,255,255,.06)";
      for (let y = 40; y < h; y += 60) for (let x = 40; x < w; x += 60) { c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.fill(); }
      c.fillStyle = rad(c, w * 0.85, 0, 0, w * 0.9, [[0, "rgba(255,255,255,.16)"], [1, "rgba(255,255,255,0)"]]); c.fillRect(0, 0, w, h);
    },
    midnight(c, w, h) {
      c.fillStyle = "#191a30"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "rgba(255,255,255,.04)"; c.lineWidth = 2;
      for (let k = -h; k < w; k += 18) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + h, h); c.stroke(); }
      c.fillStyle = rad(c, w / 2, h * 0.35, 0, w * 0.8, [[0, "rgba(212,175,55,.10)"], [1, "rgba(212,175,55,0)"]]); c.fillRect(0, 0, w, h);
    },
    ocean(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#12262d"], [1, "#2d5469"]]); c.fillRect(0, 0, w, h);
      c.strokeStyle = "rgba(255,255,255,.075)"; c.lineWidth = 2.5;
      const s = 118;
      for (let y = 0, row = 0; y < h + s; y += s, row++) for (let x = (row % 2) * (s / 2); x < w + s; x += s) { c.beginPath(); c.arc(x, y, s / 2 - 4, 0, 7); c.stroke(); }
    },

    kaabaNight(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#04050d"], [0.55, "#10143a"], [0.9, "#2b2350"], [1, "#3a2c55"]]); c.fillRect(0, 0, w, h);
      stars(c, w, h, 190, 11, h * 0.62, true);
      crescent(c, w - 74, 84, 30, "#f6efd2", "rgba(255,240,190,.3)");
      const base = h - 98;
      c.fillStyle = lin(c, 0, base - 50, 0, h, [[0, "#1d1b3a"], [1, "#09090f"]]); c.fillRect(0, base - 40, w, h);
      minaret(c, 150, base - 30, 360, 22, "#0a0b17", "#e9c35c", "rgba(255,220,130,.8)");
      minaret(c, w - 150, base - 30, 360, 22, "#0a0b17", "#e9c35c", "rgba(255,220,130,.8)");
      minaret(c, 60, base - 30, 280, 18, "#0c0d1a", "#e9c35c", "rgba(255,220,130,.6)");
      minaret(c, w - 60, base - 30, 280, 18, "#0c0d1a", "#e9c35c", "rgba(255,220,130,.6)");
      c.fillStyle = rad(c, w / 2, base - 130, 10, 360, [[0, "rgba(255,226,150,.30)"], [1, "rgba(255,226,150,0)"]]);
      c.fillRect(0, base - 500, w, 640);
      crowd(c, w / 2, base + 24, 190, 520, 7, 5, "#f3efe4");
      kaaba(c, w / 2 - 20, base + 4, 1);
    },
    kaabaDawn(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#4f4a86"], [0.45, "#d47f8d"], [0.8, "#f7b47b"], [1, "#fbd9a0"]]); c.fillRect(0, 0, w, h);
      const base = h - 98;
      c.fillStyle = rad(c, w * 0.3, base - 40, 0, 560, [[0, "rgba(255,236,176,.95)"], [0.25, "rgba(255,206,130,.5)"], [1, "rgba(255,190,120,0)"]]); c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff1c4"; c.beginPath(); c.arc(w * 0.3, base - 40, 46, 0, 7); c.fill();
      c.fillStyle = "#2c2442"; c.fillRect(0, base - 40, w, h);
      minaret(c, 130, base - 30, 360, 22, "#3a2f56", "#f2c76b");
      minaret(c, w - 130, base - 30, 360, 22, "#3a2f56", "#f2c76b");
      minaret(c, 50, base - 30, 270, 17, "#3f3460", "#f2c76b");
      minaret(c, w - 50, base - 30, 270, 17, "#3f3460", "#f2c76b");
      crowd(c, w / 2, base + 24, 190, 520, 7, 9, "#fff7e6");
      kaaba(c, w / 2 + 20, base + 4, 1);
    },
    nabawi(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#173a47"], [0.42, "#3f6f68"], [0.72, "#e3b36a"], [1, "#f4d189"]]); c.fillRect(0, 0, w, h);
      stars(c, w, h, 60, 3, h * 0.35, false);
      const base = h - 70;
      c.fillStyle = rad(c, w / 2, base - 140, 0, 520, [[0, "rgba(255,225,150,.75)"], [1, "rgba(255,225,150,0)"]]); c.fillRect(0, base - 700, w, 900);
      const dark = "#15292b";
      minaret(c, 120, base, 470, 28, dark, "#e9c35c"); minaret(c, w - 120, base, 470, 28, dark, "#e9c35c");
      minaret(c, 250, base, 380, 24, "#1b3335", "#e9c35c"); minaret(c, w - 250, base, 380, 24, "#1b3335", "#e9c35c");
      c.fillStyle = dark; c.fillRect(0, base - 90, w, 200);
      c.fillStyle = "#1b3335"; c.fillRect(w / 2 - 250, base - 150, 500, 100);
      arches(c, w / 2 - 250, base - 130, 500, 80, 11, "rgba(255,210,120,.55)");
      c.fillStyle = "#1b3335"; c.fillRect(w / 2 - 105, base - 215, 210, 70);
      dome(c, w / 2, base - 210, 98, lin(c, w / 2 - 98, 0, w / 2 + 98, 0, [[0, "#2c8a58"], [0.55, "#43b177"], [1, "#1c6a44"]]), "rgba(255,230,160,.8)");
      finial(c, w / 2, base - 210 - 98 * 1.62, 1.1, "#f0cb6a");
      dome(c, w / 2 - 170, base - 150, 50, "#1b3a3a");
      dome(c, w / 2 + 170, base - 150, 50, "#1b3a3a");
      arches(c, 0, base - 70, w, 70, 26, "rgba(255,210,120,.35)");
    },
    nabawiNight(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#050914"], [0.6, "#0f1d3d"], [1, "#1b3153"]]); c.fillRect(0, 0, w, h);
      stars(c, w, h, 210, 21, h * 0.65, true);
      crescent(c, w - 74, 84, 26, "#f6efd2", "rgba(255,240,190,.26)");
      const base = h - 70;
      c.fillStyle = rad(c, w / 2, base - 220, 0, 480, [[0, "rgba(120,255,190,.32)"], [0.5, "rgba(70,200,140,.12)"], [1, "rgba(70,200,140,0)"]]); c.fillRect(0, base - 750, w, 950);
      const dark = "#070d1a";
      minaret(c, 120, base, 470, 28, dark, "#e9c35c", "rgba(255,220,130,.85)"); minaret(c, w - 120, base, 470, 28, dark, "#e9c35c", "rgba(255,220,130,.85)");
      minaret(c, 250, base, 380, 24, "#0a1122", "#e9c35c", "rgba(255,220,130,.7)"); minaret(c, w - 250, base, 380, 24, "#0a1122", "#e9c35c", "rgba(255,220,130,.7)");
      c.fillStyle = dark; c.fillRect(0, base - 90, w, 200);
      c.fillStyle = "#0a1122"; c.fillRect(w / 2 - 250, base - 150, 500, 100);
      arches(c, w / 2 - 250, base - 130, 500, 80, 11, "rgba(255,205,110,.8)");
      c.fillStyle = "#0a1122"; c.fillRect(w / 2 - 105, base - 215, 210, 70);
      dome(c, w / 2, base - 210, 98, lin(c, w / 2 - 98, 0, w / 2 + 98, 0, [[0, "#1f7a4d"], [0.5, "#3fd28f"], [1, "#145a38"]]), "rgba(190,255,220,.8)");
      finial(c, w / 2, base - 210 - 98 * 1.62, 1.1, "#f4d77f");
      dome(c, w / 2 - 170, base - 150, 50, "#0d1a2c"); dome(c, w / 2 + 170, base - 150, 50, "#0d1a2c");
      arches(c, 0, base - 70, w, 70, 26, "rgba(255,200,100,.55)");
    },
    skyline(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#3a2a5c"], [0.4, "#c9566e"], [0.7, "#f59b4d"], [1, "#ffd27a"]]); c.fillRect(0, 0, w, h);
      const base = h - 60;
      c.fillStyle = rad(c, w * 0.62, base - 200, 0, 640, [[0, "rgba(255,240,190,.95)"], [0.2, "rgba(255,210,120,.55)"], [1, "rgba(255,170,90,0)"]]); c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff4cf"; c.beginPath(); c.arc(w * 0.62, base - 200, 74, 0, 7); c.fill();
      c.fillStyle = "rgba(60,30,60,.85)";
      const r = mulberry(8);
      for (let i = 0; i < 7; i++) { const bx = 120 + r() * 800, by = 160 + r() * 160; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx + 10, by - 8, bx + 20, by); c.quadraticCurveTo(bx + 30, by - 8, bx + 40, by); c.quadraticCurveTo(bx + 30, by - 3, bx + 20, by + 3); c.quadraticCurveTo(bx + 10, by - 3, bx, by); c.fill(); }
      const back = "#7a3f66", mid = "#432a52", front = "#1b1230";
      c.fillStyle = back; c.fillRect(0, base - 40, w, 200);
      dome(c, 220, base - 40, 70, back); dome(c, 860, base - 40, 70, back);
      minaret(c, 340, base - 40, 300, 20, back);
      c.fillStyle = mid; c.fillRect(0, base - 20, w, 200);
      dome(c, w / 2, base - 20, 150, mid); finial(c, w / 2, base - 20 - 150 * 1.62, 1.2, "#f3c46a");
      dome(c, w / 2 - 230, base - 20, 80, mid); dome(c, w / 2 + 230, base - 20, 80, mid);
      minaret(c, 130, base - 20, 440, 26, mid, "#f3c46a"); minaret(c, w - 130, base - 20, 440, 26, mid, "#f3c46a");
      c.fillStyle = front; c.fillRect(0, base + 10, w, 200);
      arches(c, 0, base + 10, w, 50, 20, "rgba(255,190,100,.3)");
    },
    crescent(c, w, h) {
      c.fillStyle = lin(c, 0, 0, w, h, [[0, "#0b1245"], [0.55, "#27347f"], [1, "#5b5aa8"]]); c.fillRect(0, 0, w, h);
      stars(c, w, h, 220, 31, h, true);
      crescent(c, w * 0.5, 178, 92, "#fff4cf", "rgba(255,236,170,.34)");
      [[0.18, 0.09, 10], [0.82, 0.1, 9], [0.3, 0.2, 6], [0.72, 0.22, 7]].forEach(([x, y, s]) => {
        c.fillStyle = "#fff"; c.beginPath();
        for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, rr_ = k % 2 ? s * 0.35 : s * 1.6; c.lineTo(w * x + Math.cos(a) * rr_, h * y + Math.sin(a) * rr_); }
        c.closePath(); c.fill();
      });
      c.fillStyle = "rgba(255,255,255,.09)";
      for (let i = 0; i < 6; i++) { c.beginPath(); c.ellipse(120 + i * 190, h - 110 + (i % 2) * 40, 220, 38, 0, 0, 7); c.fill(); }
      ridge(c, w, h - 40, 40, 0.5, "#0b1033", 77, 6);
    },
    mountain(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#5c4a8d"], [0.4, "#e08aa0"], [0.7, "#ffc08a"], [1, "#ffe3b0"]]); c.fillRect(0, 0, w, h);
      const sy = h - 330;
      c.fillStyle = rad(c, w * 0.7, sy, 0, 460, [[0, "rgba(255,246,210,1)"], [0.25, "rgba(255,226,160,.6)"], [1, "rgba(255,200,140,0)"]]); c.fillRect(0, 0, w, h);
      c.fillStyle = "#fffbe8"; c.beginPath(); c.arc(w * 0.7, sy, 60, 0, 7); c.fill();
      [["#c27b9a", 270, 150, 1], ["#9a6a97", 190, 120, 2], ["#6b5489", 120, 100, 3], ["#3e3567", 55, 70, 4]].forEach(([col, off, amp, sd]) => ridge(c, w, h - off, amp, 0.55, col, sd * 17, 8));
      fog(c, w, h - 230, 60, "rgba(255,220,200,.35)");
      c.fillStyle = "#201a3f"; c.fillRect(0, h - 36, w, 80);
    },
    forest(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#a9c9bd"], [0.5, "#d4e4d2"], [1, "#7fa68a"]]); c.fillRect(0, 0, w, h);
      c.fillStyle = rad(c, w * 0.3, h * 0.3, 0, 420, [[0, "rgba(255,255,230,.85)"], [1, "rgba(255,255,230,0)"]]); c.fillRect(0, 0, w, h);
      ridge(c, w, h - 360, 110, 0.55, "#8cb09b", 5, 8);
      fog(c, w, h - 330, 50, "rgba(235,245,235,.7)");
      ridge(c, w, h - 280, 90, 0.55, "#5f8f77", 9, 8);
      pines(c, w, h - 230, 150, "#3d6b57", 4, 40);
      fog(c, w, h - 200, 46, "rgba(220,238,225,.55)");
      pines(c, w, h - 120, 230, "#244f40", 6, 52);
      pines(c, w, h - 40, 320, "#12342a", 8, 70);
    },
    dunes(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#552b57"], [0.35, "#d9566b"], [0.65, "#fba15a"], [1, "#ffd592"]]); c.fillRect(0, 0, w, h);
      const sy = h - 360;
      c.fillStyle = rad(c, w * 0.35, sy, 0, 520, [[0, "rgba(255,244,200,1)"], [0.25, "rgba(255,214,140,.6)"], [1, "rgba(255,180,100,0)"]]); c.fillRect(0, 0, w, h);
      c.fillStyle = "#fff6d6"; c.beginPath(); c.arc(w * 0.35, sy, 66, 0, 7); c.fill();
      [["#c9744f", 300, 70, 0.0035], ["#a9573f", 220, 90, 0.0028], ["#7d3d34", 140, 80, 0.0042], ["#4b2230", 60, 60, 0.0031]].forEach(([col, off, amp, f], i) => {
        c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) c.lineTo(x, h - off - Math.sin(x * f * 2.3 + i * 2) * amp - Math.sin(x * f * 5.1 + i) * amp * 0.25);
        c.lineTo(w, h); c.closePath(); c.fill();
      });
    },
    sea(c, w, h) {
      const hz = h - 330;
      c.fillStyle = lin(c, 0, 0, 0, hz, [[0, "#2d3a7a"], [0.55, "#c46a8e"], [1, "#ffc98a"]]); c.fillRect(0, 0, w, hz);
      c.fillStyle = lin(c, 0, hz, 0, h, [[0, "#f0a577"], [0.18, "#3b5d86"], [1, "#0f2a4a"]]); c.fillRect(0, hz, w, h - hz);
      c.fillStyle = rad(c, w / 2, hz, 0, 420, [[0, "rgba(255,244,200,.95)"], [0.3, "rgba(255,210,140,.45)"], [1, "rgba(255,180,100,0)"]]); c.fillRect(0, hz - 420, w, 420);
      c.fillStyle = "#fff4cf"; c.beginPath(); c.arc(w / 2, hz, 62, Math.PI, 0); c.fill();
      const r = mulberry(14);
      for (let i = 0; i < 70; i++) {
        const y = hz + 6 + Math.pow(r(), 1.7) * (h - hz - 10), spread = 40 + (y - hz) * 0.9;
        const x = w / 2 + (r() - 0.5) * spread * 2, len = 30 + (y - hz) * 0.6 * r();
        c.fillStyle = `rgba(255,232,170,${0.55 - (y - hz) / (h - hz) * 0.4})`; c.fillRect(x - len / 2, y, len, 2 + (y - hz) / 80);
      }
      c.fillStyle = "rgba(255,255,255,.08)";
      for (let i = 0; i < 22; i++) { const y = hz + 20 + i * 14 + r() * 6; c.fillRect(r() * w * 0.4, y, 120 + r() * 340, 1.6); c.fillRect(w * 0.5 + r() * w * 0.4, y, 120 + r() * 300, 1.6); }
    },
    milky(c, w, h) {
      c.fillStyle = lin(c, 0, 0, w, h, [[0, "#03040c"], [0.5, "#101a3c"], [1, "#2a1f4a"]]); c.fillRect(0, 0, w, h);
      const r = mulberry(99);
      c.save(); c.translate(w * 0.5, h * 0.42); c.rotate(-0.55);
      c.fillStyle = rad(c, 0, 0, 0, w * 0.75, [[0, "rgba(190,170,255,.34)"], [0.5, "rgba(120,110,220,.14)"], [1, "rgba(120,110,220,0)"]]);
      c.scale(1, 0.26); c.beginPath(); c.arc(0, 0, w * 0.8, 0, 7); c.fill(); c.restore();
      for (let i = 0; i < 900; i++) {
        const t = (r() - 0.5) * 2 * w * 0.9, off = (r() + r() + r() - 1.5) * 150;
        const x = w * 0.5 + t * Math.cos(-0.55) - off * Math.sin(-0.55) * 0.9, y = h * 0.42 + t * Math.sin(-0.55) + off * Math.cos(-0.55) * 0.9;
        c.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.7})`; c.beginPath(); c.arc(x, y, r() > 0.96 ? 1.8 : 0.9, 0, 7); c.fill();
      }
      stars(c, w, h, 150, 40, h, true);
      ridge(c, w, h - 36, 60, 0.55, "#06070f", 3, 7);
      pines(c, w, h - 6, 120, "#030409", 12, 46);
    },
    meadow(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#3a84d6"], [0.55, "#78b2e6"], [1, "#bfe0ee"]]); c.fillRect(0, 0, w, h);
      c.fillStyle = rad(c, w * 0.8, h * 0.12, 0, 380, [[0, "rgba(255,255,230,.9)"], [1, "rgba(255,255,230,0)"]]); c.fillRect(0, 0, w, h);
      const r = mulberry(6);
      for (let i = 0; i < 5; i++) {
        const x = r() * w, y = 60 + r() * (h - 560), s = 50 + r() * 60;
        c.fillStyle = "rgba(255,255,255,.38)";
        for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(x + (k - 2.5) * s * 0.42, y + Math.sin(k * 1.7) * s * 0.18, s * (0.28 + (k % 3) * 0.1), 0, 7); c.fill(); }
      }
      [["#9fd07a", 300, 90, 0.0024], ["#6cb35d", 210, 80, 0.0031], ["#3e8f48", 120, 70, 0.0027], ["#27683a", 40, 50, 0.004]].forEach(([col, off, amp, f], i) => {
        c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
        for (let x = 0; x <= w; x += 8) c.lineTo(x, h - off - Math.sin(x * f * 2 + i * 1.9) * amp);
        c.lineTo(w, h); c.closePath(); c.fill();
      });
      const fl = mulberry(12);
      for (let i = 0; i < 70; i++) { c.fillStyle = ["#fff", "#ffd75e", "#ff8fb0"][i % 3]; c.beginPath(); c.arc(fl() * w, h - 20 - fl() * 150, 3.2, 0, 7); c.fill(); }
    },
    snow(c, w, h) {
      c.fillStyle = lin(c, 0, 0, 0, h, [[0, "#6aa6d8"], [0.55, "#cfe4f5"], [1, "#f4f9fd"]]); c.fillRect(0, 0, w, h);
      const peaks = [[w * 0.28, h - 600, 340, "#e9f3fb", "#9db9d3"], [w * 0.72, h - 520, 300, "#e2eef8", "#9ab2cc"], [w * 0.5, h - 700, 420, "#f4f9ff", "#a9c2da"]];
      peaks.forEach(([x, y, hw, lit, sh]) => {
        c.fillStyle = sh; c.beginPath(); c.moveTo(x - hw, h - 200); c.lineTo(x - 20, y + 26); c.lineTo(x, y); c.lineTo(x + 40, y + 60); c.lineTo(x + hw * 1.1, h - 200); c.closePath(); c.fill();
        c.fillStyle = lit; c.beginPath(); c.moveTo(x - hw, h - 200); c.lineTo(x - 20, y + 26); c.lineTo(x, y); c.lineTo(x - 60, h - 200); c.closePath(); c.fill();
      });
      fog(c, w, h - 210, 80, "rgba(255,255,255,.85)");
      ridge(c, w, h - 120, 50, 0.55, "#dbe9f5", 4, 7);
      c.fillStyle = "#f7fbff"; c.fillRect(0, h - 70, w, 90);
      const r = mulberry(23);
      for (let i = 0; i < 110; i++) { c.fillStyle = `rgba(255,255,255,${0.5 + r() * 0.5})`; c.beginPath(); c.arc(r() * w, r() * h, 1.2 + r() * 2.6, 0, 7); c.fill(); }
    },
    blossom(c, w, h) {
      c.fillStyle = lin(c, 0, 0, w, h, [[0, "#f6c9d6"], [0.5, "#f3dcd6"], [1, "#d8b5e0"]]); c.fillRect(0, 0, w, h);
      const r = mulberry(4);
      for (let i = 0; i < 26; i++) {
        const x = r() * w, y = r() * h, s = 20 + r() * 80;
        c.fillStyle = rad(c, x, y, 0, s, [[0, `rgba(255,255,255,${0.22 + r() * 0.2})`], [1, "rgba(255,255,255,0)"]]);
        c.beginPath(); c.arc(x, y, s, 0, 7); c.fill();
      }
      c.strokeStyle = "#5b3b3a"; c.lineCap = "round";
      const branch = (x0, y0, x1, y1, x2, y2, wd) => { c.lineWidth = wd; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke(); };
      branch(w + 20, 40, w * 0.8, 110, w * 0.5, 50, 9);
      branch(w * 0.8, 110, w * 0.74, 170, w * 0.62, 190, 5);
      branch(w * 0.62, 70, w * 0.55, 20, w * 0.44, 12, 4);
      branch(-20, h - 90, w * 0.2, h - 160, w * 0.34, h - 110, 8);
      branch(w * 0.2, h - 160, w * 0.16, h - 230, w * 0.07, h - 250, 4);
      const bl = mulberry(31);
      const flower = (x, y, s) => {
        for (let k = 0; k < 5; k++) { c.save(); c.translate(x, y); c.rotate((k * Math.PI * 2) / 5); c.fillStyle = "rgba(255,243,247,.95)"; c.beginPath(); c.ellipse(0, -s * 0.55, s * 0.36, s * 0.55, 0, 0, 7); c.fill(); c.restore(); }
        c.fillStyle = "#ee9db4"; c.beginPath(); c.arc(x, y, s * 0.22, 0, 7); c.fill();
      };
      for (let i = 0; i < 46; i++) { const t = bl(); flower(w * (0.4 + t * 0.65), 40 + Math.sin(t * 4) * 40 + bl() * 120, 11 + bl() * 14); }
      for (let i = 0; i < 26; i++) { const t = bl(); flower(w * (t * 0.38), h - 110 - bl() * 140, 11 + bl() * 14); }
    },
    emerald(c, w, h) {
      c.fillStyle = lin(c, 0, 0, w, h, [[0, "#0d5a43"], [1, "#042a20"]]); c.fillRect(0, 0, w, h);
      tile8(c, w, h, 150, "rgba(232,200,110,.30)", 2, "rgba(232,200,110,.45)");
      c.fillStyle = rad(c, w / 2, h / 2, 60, Math.max(w, h) * 0.75, [[0, "rgba(8,60,44,.0)"], [1, "rgba(2,20,15,.65)"]]); c.fillRect(0, 0, w, h);
    },
  };

  /* ------------------------------------------------------------------
     the 20 card styles
     ink = Arabic colour, sub = translation colour, ref = reference box
     reserve = free strip at the bottom for the scene (text never covers it)
  ------------------------------------------------------------------ */
  const STYLES = [
    { id: "sand",        name: "Sand & Gold",    paint: P.sand,       ink: "#2b2418", sub: "#3a3125", align: "right",  frame: "gold",     ref: "box",     refBg: "rgba(223,177,60,.16)", refInk: "#2b2418" },
    { id: "white",       name: "Clean White",    paint: P.white,      ink: "#14141a", sub: "#2e2e36", align: "right",  frame: "",         ref: "divider", refInk: "#14141a" },
    { id: "violet",      name: "Violet Dream",   paint: P.violet,     ink: "#ffffff", sub: "rgba(255,255,255,.94)", align: "right", frame: "", ref: "box", refBg: "rgba(255,255,255,.2)", refInk: "#ffffff" },
    { id: "midnight",    name: "Midnight Gold",  paint: P.midnight,   ink: "#ffffff", sub: "rgba(255,255,255,.92)", align: "right", frame: "midnight", ref: "lines", refInk: "#d9b44a", line: "#d9b44a" },
    { id: "ocean",       name: "Deep Teal",      paint: P.ocean,      ink: "#ffffff", sub: "rgba(255,255,255,.92)", align: "right", frame: "", ref: "glass", refInk: "#ffffff" },
    { id: "kaabaNight",  name: "Kaaba at Night", paint: P.kaabaNight, ink: "#fff8e6", sub: "rgba(255,248,230,.92)", align: "center", ref: "pill", refInk: "#ffe9a8", reserve: 330, shade: 0.16 },
    { id: "kaabaDawn",   name: "Kaaba at Dawn",  paint: P.kaabaDawn,  ink: "#ffffff", sub: "rgba(255,255,255,.95)", align: "center", ref: "pill", refInk: "#fff3c8", reserve: 330, shade: 0.34 },
    { id: "nabawi",      name: "Masjid an-Nabawi", paint: P.nabawi,   ink: "#ffffff", sub: "rgba(255,255,255,.95)", align: "center", ref: "pill", refInk: "#ffefb8", reserve: 360, shade: 0.34 },
    { id: "nabawiNight", name: "Green Dome Night", paint: P.nabawiNight, ink: "#f3fff8", sub: "rgba(243,255,248,.92)", align: "center", ref: "pill", refInk: "#b8ffd9", reserve: 360, shade: 0.12 },
    { id: "skyline",     name: "Golden Skyline", paint: P.skyline,    ink: "#ffffff", sub: "rgba(255,255,255,.95)", align: "center", ref: "pill", refInk: "#ffe9a8", reserve: 330, shade: 0.3 },
    { id: "crescent",    name: "Crescent Night", paint: P.crescent,   ink: "#ffffff", sub: "rgba(255,255,255,.92)", align: "center", ref: "pill", refInk: "#ffe9a8", reserve: 140, shade: 0.12, top: 330 },
    { id: "mountain",    name: "Mountain Sunrise", paint: P.mountain, ink: "#ffffff", sub: "rgba(255,255,255,.96)", align: "center", ref: "pill", refInk: "#fff3d0", reserve: 330, shade: 0.34 },
    { id: "forest",      name: "Misty Forest",   paint: P.forest,     ink: "#ffffff", sub: "rgba(255,255,255,.96)", align: "center", ref: "pill", refInk: "#ffffff", reserve: 340, shade: 0.5 },
    { id: "dunes",       name: "Desert Dunes",   paint: P.dunes,      ink: "#ffffff", sub: "rgba(255,255,255,.96)", align: "center", ref: "pill", refInk: "#fff1c8", reserve: 320, shade: 0.32 },
    { id: "sea",         name: "Calm Sea",       paint: P.sea,        ink: "#ffffff", sub: "rgba(255,255,255,.96)", align: "center", ref: "pill", refInk: "#ffeec2", reserve: 340, shade: 0.3 },
    { id: "milky",       name: "Starry Night",   paint: P.milky,      ink: "#ffffff", sub: "rgba(255,255,255,.92)", align: "center", ref: "pill", refInk: "#d6d0ff", reserve: 100, shade: 0.1 },
    { id: "meadow",      name: "Green Meadow",   paint: P.meadow,     ink: "#ffffff", sub: "#ffffff", align: "center", ref: "pill", refInk: "#ffffff", reserve: 300, shade: 0.36 },
    { id: "snow",        name: "Snowy Peaks",    paint: P.snow,       ink: "#10243a", sub: "#1b3550", align: "center", ref: "pillLight", refInk: "#10243a", reserve: 260, shade: 0 },
    { id: "blossom",     name: "Spring Blossom", paint: P.blossom,    ink: "#3a2230", sub: "#4a2f3e", align: "center", ref: "pillLight", refInk: "#3a2230", reserve: 260, shade: 0, top: 130 },
    { id: "emerald",     name: "Emerald Pattern", paint: P.emerald,   ink: "#fff6dc", sub: "rgba(255,246,220,.94)", align: "center", frame: "emerald", ref: "lines", refInk: "#e8c86e", line: "#e8c86e" },
  ];
  // To use a real photo for any style, add   photo: "https://…/your-image.jpg"   to its line above
  // (the image must allow cross-site use, e.g. Unsplash / Wikimedia, or be hosted on your own site).

  /* ------------------------------------------------------------------
     data for the verse that was tapped
  ------------------------------------------------------------------ */
  const transCache = new Map();

  function surahMeta(n) {
    try { return (state.surahs || []).find((s) => Number(s.number) === Number(n)) || null; } catch (e) { return null; }
  }
  function lang() {
    try { return (store.getLanguage && store.getLanguage()) || "en"; } catch (e) { return "en"; }
  }
  function cleanArabicFromDom(el) {
    if (!el) return "";
    const clone = el.cloneNode(true);
    clone.querySelectorAll("button, .ruku, [class*='ruku']").forEach((n) => n.remove());
    return clone.textContent.replace(/\s+/g, " ").trim();
  }
  function arabicFor(surah, ayah, fallbackEl) {
    try {
      const list = state.quran && state.quran[String(surah)];
      const a = list && list[Number(ayah) - 1];
      if (a && Number(a.number) === Number(ayah) && a.text) return String(a.text).replace(/\s+/g, " ").trim();
    } catch (e) {}
    return cleanArabicFromDom(fallbackEl);
  }
  function fetchTranslation(surah, ayah) {
    const lg = lang(), key = surah + ":" + lg + ":" + api.translationEdition(lg);
    if (!transCache.has(key)) {
      const p = Promise.resolve()
        .then(() => api.getSurahTranslation(surah, lg))
        .then((d) => {
          const map = {};
          ((d && d.ayahs) || []).forEach((x) => { map[Number(x.ayahNumber)] = String(x.translationText || x.translation || x.text || "").trim(); });
          return map;
        })
        .catch(() => { transCache.delete(key); return null; });
      transCache.set(key, p);
    }
    return transCache.get(key).then((m) => (m && m[Number(ayah)]) || "");
  }

  /** Gather what the card needs. `mode`: plain | trans | wbw */
  function gather(mode, surah, ayah, el) {
    const meta = surahMeta(surah);
    const d = { mode, surah: Number(surah), ayah: Number(ayah), lang: lang(), arabic: "", translation: "", transPromise: null,
      arabicName: (meta && meta.arabicName) || "", englishName: (meta && meta.name) || "" };
    if (mode === "plain") {
      d.arabic = arabicFor(surah, ayah, el && el.querySelector(".ayah__arabic"));
    } else if (mode === "trans") {
      d.arabic = arabicFor(surah, ayah, el && el.querySelector(".translation-row__arabic"));
      const t = el && el.querySelector(".translation-row__text");
      if (t) {
        const clone = t.cloneNode(true);
        clone.querySelectorAll(".tafsir-trigger, .tafsir-panel, .cp-btn, button").forEach((n) => n.remove());
        d.translation = clone.textContent.replace(/\s+/g, " ").trim();
      }
      if (!d.translation) d.transPromise = fetchTranslation(surah, ayah);
    } else {
      d.arabic = arabicFor(surah, ayah, null);
      d.transPromise = fetchTranslation(surah, ayah);
    }
    return d;
  }

  /* ------------------------------------------------------------------
     fonts
  ------------------------------------------------------------------ */
  function arabicFont() {
    try {
      const f = getArabicFontById(store.getArabicFont());
      return { stack: arabicFontStack(f), weight: f.weight || 400 };
    } catch (e) {
      return { stack: "'Amiri Quran','Scheherazade New',serif", weight: 400 };
    }
  }
  function transFont(lg) {
    if (lg === "ur") return { stack: "'Noto Nastaliq Urdu','Jameel Noori Nastaleeq','Scheherazade New',serif", rtl: true, lh: 2.05, size: 0.92 };
    return { stack: (getComputedStyle(document.body).fontFamily || "system-ui, sans-serif"), rtl: false, lh: 1.55, size: 1 };
  }
  async function loadFonts(af, tf, d) {
    try {
      await Promise.all([
        document.fonts.load(`${af.weight} 40px ${af.stack}`, d.arabic + d.arabicName),
        d.translation ? document.fonts.load(`34px ${tf.stack}`, d.translation) : null,
      ]);
    } catch (e) {}
  }

  /* ------------------------------------------------------------------
     card builder  ->  returns a <canvas>
  ------------------------------------------------------------------ */
  const MARK_ONLY = /^[^\u0621-\u064A\u0671-\u06D3]+$/;
  function arWords(text) {
    const raw = text.split(/\s+/).filter(Boolean), out = [];
    raw.forEach((w) => {
      if (out.length && MARK_ONLY.test(w)) out[out.length - 1] += " " + w; else out.push(w);
    });
    return out;
  }
  function wrap(c, words, maxW) {
    const lines = []; let cur = "";
    words.forEach((w) => {
      const t = cur ? cur + " " + w : w;
      if (!cur || c.measureText(t).width <= maxW) cur = t; else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    return lines;
  }

// Chinese / Japanese have no spaces, so they are cut after any character (not only at spaces)
  const CJK = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/;
  const NO_LINE_START = /[，。、；：！？）」』】》〉,.;:!?)\]}]/;
  function wrapText(c, text, maxW) {
    if (!CJK.test(text)) return wrap(c, text.split(/\s+/), maxW);
    const tokens = text.match(/[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]|[^\s\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]+/g) || [];
    const lines = []; let cur = "", prevCjk = true;
    tokens.forEach((tok) => {
      const isCjk = CJK.test(tok);
      const t = cur ? cur + (!isCjk && !prevCjk ? " " : "") + tok : tok;
      if (!cur || NO_LINE_START.test(tok) || c.measureText(t).width <= maxW) cur = t;
      else { lines.push(cur); cur = tok; }
      prevCjk = isCjk;
    });
    if (cur) lines.push(cur);
    return lines;
  }

  const imgCache = new Map();
  function loadImg(url) {
    if (!imgCache.has(url)) {
      imgCache.set(url, new Promise((res) => {
        const im = new Image(); im.crossOrigin = "anonymous";
        im.onload = () => res(im); im.onerror = () => res(null); im.src = url;
      }));
    }
    return imgCache.get(url);
  }

  async function buildCard(d, opts, st, outW) {
    const af = arabicFont(), tf = transFont(d.lang);
    const showAr = opts.arabic || d.mode === "plain";
    const showTr = d.mode !== "plain" && opts.trans && !!d.translation;
    await loadFonts(af, tf, d);
    const photo = st.photo ? await loadImg(st.photo) : null;

    const scratch = document.createElement("canvas").getContext("2d");
    const pad = st.frame === "midnight" ? 96 : st.frame ? 92 : 84;
    const innerW = W0 - pad * 2 - (st.frame === "midnight" ? 56 : 0);
    const reserve = st.reserve || 0;
    const refText = `${d.arabicName || "سُورَة"} ـ ${arDigits(d.ayah)}`;
    const refH = st.ref === "glass" ? 140 : st.ref === "divider" ? 90 : 92;

    // choose the largest Arabic size that keeps the card reasonably tall
    let fs = 62, aLines = [], aLH = 0, aH = 0;
    const words = arWords(d.arabic);
    const sub = (st.frame === "midnight" ? 0 : 0);
    for (; fs >= 34; fs -= 2) {
      scratch.font = `${af.weight} ${fs}px ${af.stack}`; scratch.direction = "rtl";
      aLines = wrap(scratch, words, innerW - sub);
      aLH = fs * 1.95; aH = aLines.length * aLH;
      if (aH <= (showTr ? 760 : 1000)) break;
    }
    const tfs = Math.round(Math.max(26, Math.min(36, fs * 0.56)) * tf.size);
    let tLines = [], tLH = tfs * tf.lh, tH = 0;
    if (showTr) {
      scratch.font = `${tfs}px ${tf.stack}`; scratch.direction = tf.rtl ? "rtl" : "ltr";
      tLines = wrapText(scratch, d.translation, innerW);
      tH = tLines.length * tLH;
    }
    const gap = showAr && showTr ? 46 : 0;
    const body = (showAr ? aH : 0) + gap + tH + (showAr || showTr ? 54 : 0) + refH;
    const top = st.top || 0;
    const H = Math.max(W0, Math.ceil(pad + top + body + pad + reserve));

    const u = outW / W0;
    const cv = document.createElement("canvas");
    cv.width = Math.round(outW); cv.height = Math.round(H * u);
    const c = cv.getContext("2d");
    c.scale(u, u);

    // background
    st.paint(c, W0, H);
    if (photo) {
      const s = Math.max(W0 / photo.width, H / photo.height);
      c.drawImage(photo, (W0 - photo.width * s) / 2, (H - photo.height * s) / 2, photo.width * s, photo.height * s);
    }
    if (st.shade) {
      c.fillStyle = lin(c, 0, 0, 0, H - reserve, [[0, `rgba(0,0,0,${st.shade * 0.8})`], [0.5, `rgba(0,0,0,${st.shade})`], [1, `rgba(0,0,0,${st.shade * 0.6})`]]);
      c.fillRect(0, 0, W0, H);
    }

    // frames
    if (st.frame === "gold") {
      c.strokeStyle = "#d4af37"; c.lineWidth = 7; rr(c, 22, 22, W0 - 44, H - 44, 46); c.stroke();
    } else if (st.frame === "midnight") {
      c.strokeStyle = "#d4af37"; c.lineWidth = 6; rr(c, 6, 6, W0 - 12, H - 12, 44); c.stroke();
    } else if (st.frame === "emerald") {
      c.strokeStyle = "rgba(232,200,110,.9)"; c.lineWidth = 4; rr(c, 30, 30, W0 - 60, H - 60, 34); c.stroke();
      c.strokeStyle = "rgba(232,200,110,.4)"; c.lineWidth = 2; rr(c, 46, 46, W0 - 92, H - 92, 24); c.stroke();
    }

    // text block, vertically centred in the free area
    const free = H - reserve - top;
    let y = top + Math.max(pad, (free - body) / 2);
    const cx = W0 / 2;
    const ar = st.align === "right";
    c.shadowColor = st.shade || st.reserve ? "rgba(0,0,0,.35)" : "transparent";
    c.shadowBlur = st.shade ? 10 : 0;

    if (showAr) {
      const boxTop = y - 24;
      if (st.frame === "midnight") {
        c.shadowColor = "transparent";
        c.strokeStyle = "rgba(212,175,55,.85)"; c.lineWidth = 2.5;
        rr(c, pad - 6, boxTop, W0 - (pad - 6) * 2, aH + 48, 14); c.stroke();
        c.shadowColor = st.shade ? "rgba(0,0,0,.35)" : "transparent";
      }
      c.font = `${af.weight} ${fs}px ${af.stack}`;
      c.fillStyle = st.ink; c.direction = "rtl"; c.textBaseline = "alphabetic";
      c.textAlign = ar ? "right" : "center";
      const x = ar ? W0 - pad - (st.frame === "midnight" ? 28 : 0) : cx;
      aLines.forEach((ln, i) => c.fillText(ln, x, y + i * aLH + aLH * 0.72));
      y += aH + gap;
    }
    if (showTr) {
      c.font = `${tfs}px ${tf.stack}`; c.fillStyle = st.sub;
      c.direction = tf.rtl ? "rtl" : "ltr";
      const right = tf.rtl && ar;
      c.textAlign = ar ? (tf.rtl ? "right" : "left") : "center";
      const x = ar ? (tf.rtl ? W0 - pad : pad) : cx;
      tLines.forEach((ln, i) => c.fillText(ln, x, y + i * tLH + tLH * 0.74));
      y += tH;
    }
    c.shadowColor = "transparent"; c.shadowBlur = 0;

    // reference (surah – ayah)
    y += showAr || showTr ? 54 : 0;
    c.direction = "rtl"; c.textAlign = "center"; c.textBaseline = "middle";
    const refFont = `${af.weight === 400 ? 700 : af.weight} 36px ${af.stack}`;
    c.font = refFont;
    if (st.ref === "box") {
      c.fillStyle = st.refBg; rr(c, pad, y, W0 - pad * 2, refH - 8, 20); c.fill();
      c.fillStyle = st.refInk; c.fillText(refText, cx, y + (refH - 8) / 2 + 2);
    } else if (st.ref === "divider") {
      c.fillStyle = "rgba(0,0,0,.12)"; c.fillRect(pad, y + 6, W0 - pad * 2, 2);
      c.fillStyle = st.refInk; c.fillText(refText, cx, y + 52);
    } else if (st.ref === "lines") {
      const tw = c.measureText(refText).width;
      c.fillStyle = st.refInk; c.fillText(refText, cx, y + 40);
      c.fillStyle = st.line;
      c.fillRect(pad, y + 40, Math.max(60, (W0 - pad * 2 - tw) / 2 - 36), 3);
      c.fillRect(W0 - pad - Math.max(60, (W0 - pad * 2 - tw) / 2 - 36), y + 40, Math.max(60, (W0 - pad * 2 - tw) / 2 - 36), 3);
    } else if (st.ref === "glass") {
      c.fillStyle = "rgba(255,255,255,.16)"; rr(c, pad, y - 8, W0 - pad * 2, refH, 24); c.fill();
      c.strokeStyle = "rgba(255,255,255,.38)"; c.lineWidth = 2.5; rr(c, pad, y - 8, W0 - pad * 2, refH, 24); c.stroke();
      c.fillStyle = st.refInk; c.fillText(d.arabicName || "", cx, y + 34);
      c.font = `500 32px ${transFont("en").stack}`; c.direction = "ltr";
      c.fillText(`${d.surah}:${d.ayah}`, cx, y + 90);
    } else {
      // pill
      const tw = c.measureText(refText).width + 96;
      const light = st.ref === "pillLight";
      c.fillStyle = light ? "rgba(255,255,255,.62)" : "rgba(0,0,0,.26)";
      rr(c, cx - tw / 2, y + 4, tw, 76, 38); c.fill();
      c.strokeStyle = light ? "rgba(255,255,255,.9)" : "rgba(255,255,255,.34)"; c.lineWidth = 2; rr(c, cx - tw / 2, y + 4, tw, 76, 38); c.stroke();
      c.fillStyle = st.refInk; c.fillText(refText, cx, y + 44);
    }
    return cv;
  }

  /* little swatch for the style row */
  const thumbCache = new Map();
  function thumb(st) {
    if (thumbCache.has(st.id)) return thumbCache.get(st.id);
    const S = 168, cv = document.createElement("canvas");
    cv.width = S; cv.height = S;
    const c = cv.getContext("2d");
    c.save(); c.scale(S / W0, S / W0); st.paint(c, W0, W0); c.restore();
    if (st.shade) { c.fillStyle = `rgba(0,0,0,${st.shade * 0.8})`; c.fillRect(0, 0, S, S); }
    if (st.frame === "gold") { c.strokeStyle = "#d4af37"; c.lineWidth = 3; rr(c, 7, 7, S - 14, S - 14, 14); c.stroke(); }
    if (st.frame === "midnight") { c.strokeStyle = "#d4af37"; c.lineWidth = 3; rr(c, 3, 3, S - 6, S - 6, 12); c.stroke(); }
    if (st.frame === "emerald") { c.strokeStyle = "rgba(232,200,110,.9)"; c.lineWidth = 2; rr(c, 9, 9, S - 18, S - 18, 10); c.stroke(); }
    const ink = st.ink;
    c.fillStyle = ink; c.globalAlpha = 0.95;
    const ay = S * (st.reserve ? 0.27 : 0.36);
    const bars = st.align === "right" ? [[S * 0.2, S * 0.8], [S * 0.28, S * 0.8]] : [[S * 0.22, S * 0.78], [S * 0.3, S * 0.7]];
    bars.forEach(([a, b], i) => { rr(c, a, ay + i * 13, b - a, 5, 2.5); c.fill(); });
    c.globalAlpha = 0.55; rr(c, S * 0.3, ay + 34, S * 0.4, 4, 2); c.fill();
    c.globalAlpha = 1;
    c.fillStyle = st.refInk; c.globalAlpha = 0.9; rr(c, S * 0.33, ay + 52, S * 0.34, 8, 4); c.fill();
    c.globalAlpha = 1;
    const url = cv.toDataURL("image/png");
    thumbCache.set(st.id, url);
    return url;
  }

  /* ------------------------------------------------------------------
     the sheet
  ------------------------------------------------------------------ */
  let S = null;   // the open sheet, if any

  function opts() {
    return { arabic: lsGet(KEY.arabic, "1") !== "0", trans: lsGet(KEY.trans, "0") === "1" };
  }
  function currentStyle() {
    const id = lsGet(KEY.style, STYLES[0].id);
    return STYLES.find((s) => s.id === id) || STYLES[0];
  }

  // small message that sits inside the sheet (the site's own toast would appear behind it)
  function say(msg) {
    if (!S) return;
    const t = document.createElement("div");
    t.className = "sv-toast"; t.setAttribute("role", "status"); t.textContent = msg;
    S.el.appendChild(t);
    requestAnimationFrame(() => t.classList.add("is-in"));
    setTimeout(() => { t.classList.remove("is-in"); setTimeout(() => t.remove(), 260); }, 2000);
  }

  function closeSheet() {
    if (!S) return;
    const s = S; S = null;
    s.el.classList.remove("is-open");
    document.documentElement.classList.remove("sv-lock");
    document.removeEventListener("keydown", s.onKey);
    if (s.cleanup) s.cleanup();
    setTimeout(() => s.el.remove(), 360);
  }

  function openSheet(d) {
    closeSheet();
    const app = document.getElementById("app") || document.body;
    const plain = d.mode === "plain";
    const tl = LANG_NAME[d.lang] || (d.lang === "bn" ? "Bengali" : new Intl.DisplayNames(["en"], { type: "language" }).of(d.lang));
    const o = opts();

    const el = document.createElement("div");
    el.className = "sv-overlay";
    el.innerHTML = `
      <div class="sv-sheet" role="dialog" aria-modal="true" aria-label="Share verse">
        <div class="sv-grab" aria-hidden="true"><i></i></div>
        <div class="sv-head">
          <button type="button" class="sv-iconbtn" data-sv-close aria-label="Close">${ICON.close}</button>
          <h2>Share Verse</h2>
          <button type="button" class="sv-iconbtn" data-sv-send aria-label="Send as picture" title="Send">${ICON.plane}</button>
        </div>
        <div class="sv-body">
          <div class="sv-preview" id="sv-preview"><div class="sv-skel"></div></div>
          ${plain ? "" : `
          <div class="sv-label">INCLUDE</div>
          <div class="sv-rows">
            <div class="sv-row" data-sv-row="arabic"><span>Arabic</span>${sw(o.arabic)}</div>
            <div class="sv-row" data-sv-row="trans"><span>${tl} Translation</span>${sw(o.trans)}</div>
          </div>`}
          <div class="sv-label">STYLE</div>
          <div class="sv-styles" id="sv-styles">
            ${STYLES.map((s) => `<button type="button" class="sv-style" data-sv-style="${s.id}" aria-label="${s.name}" title="${s.name}"><img alt="" src="${thumb(s)}"></button>`).join("")}
          </div>
        </div>
      </div>`;
    function sw(on) {
      return `<button type="button" class="sv-switch" role="switch" aria-checked="${on}"><span class="sv-knob"></span></button>`;
    }
    app.appendChild(el);
    document.documentElement.classList.add("sv-lock");
    requestAnimationFrame(() => el.classList.add("is-open"));

    S = { el, d, token: 0, busy: false, onKey: (e) => { if (e.key === "Escape") closeSheet(); } };
    document.addEventListener("keydown", S.onKey);

    const markStyle = () => {
      const id = currentStyle().id;
      el.querySelectorAll(".sv-style").forEach((b) => b.classList.toggle("is-on", b.dataset.svStyle === id));
    };
    markStyle();
    const active = el.querySelector(".sv-style.is-on");
    if (active) {
      const row = active.parentElement;   // scroll the row sideways only, never the sheet itself
      row.scrollLeft += active.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - active.offsetWidth) / 2;
    }

    // translation for word-by-word (and any row that had none) arrives later
    if (d.transPromise) {
      d.transPromise.then((t) => {
        if (!S || S.d !== d) return;
        d.transPromise = null;
        d.translation = t || "";
        if (!t && opts().trans && !plain) say("Translation isn't available right now");
        render();
      });
    }

    function render() {
      if (!S) return;
      const my = ++S.token, host = el.querySelector("#sv-preview");
      const w = Math.min(W0, Math.round((host.clientWidth || 340) * Math.min(2, window.devicePixelRatio || 1)));
      buildCard(d, opts(), currentStyle(), w).then((cv) => {
        if (!S || my !== S.token) return;
        cv.className = "sv-canvas";
        host.replaceChildren(cv);
      });
    }
    render();

    /* ---- events ---- */
    const setRow = (row, next) => {
      const key = row.dataset.svRow, cur = opts(), other = key === "arabic" ? "trans" : "arabic";
      if (!next && !cur[other]) { say("Keep at least one option on"); return false; }
      lsSet(KEY[key], next ? "1" : "0");
      row.querySelector(".sv-switch").setAttribute("aria-checked", String(next));
      render();
      return true;
    };
    el.addEventListener("click", (e) => {
      if (e.target === el || e.target.closest("[data-sv-close]")) { closeSheet(); return; }
      const send = e.target.closest("[data-sv-send]");
      if (send) { sendCard(send); return; }
      const sb = e.target.closest("[data-sv-style]");
      if (sb) { lsSet(KEY.style, sb.dataset.svStyle); markStyle(); render(); return; }
      const row = e.target.closest("[data-sv-row]");
      if (row && !e.target.closest(".sv-switch")) setRow(row, !opts()[row.dataset.svRow]);   // tap on the label / row
    });

    // the switch itself: tap it, or press and slide it left / right (colour follows the knob)
    el.querySelectorAll(".sv-switch").forEach((swEl) => {
      const row = swEl.closest("[data-sv-row]");
      let id = null, x0 = 0, p0 = 0, p = 0, moved = false, travel = 20;
      swEl.addEventListener("pointerdown", (e) => {
        if (e.button) return;
        id = e.pointerId; swEl.setPointerCapture(id);
        travel = Math.max(10, swEl.offsetWidth - 48);          // = track width - knob width - 2 x inset
        x0 = e.clientX; p0 = swEl.getAttribute("aria-checked") === "true" ? 1 : 0; p = p0; moved = false;
        swEl.classList.add("is-press");
      });
      swEl.addEventListener("pointermove", (e) => {
        if (e.pointerId !== id) return;
        const dx = e.clientX - x0;
        if (Math.abs(dx) > 3) moved = true;
        if (!moved) return;
        p = Math.min(1, Math.max(0, p0 + dx / travel));
        swEl.classList.add("is-drag");
        swEl.style.setProperty("--p", p);
      });
      const end = (e, cancelled) => {
        if (e.pointerId !== id) return;
        id = null;
        const next = cancelled ? p0 === 1 : moved ? p > 0.5 : p0 !== 1;   // tap = flip, slide = nearest side
        swEl.classList.remove("is-press");
        if (moved) { swEl.classList.remove("is-drag"); void swEl.offsetWidth; }
        setRow(row, next);
        swEl.style.removeProperty("--p");                                  // knob glides from where it was let go
      };
      swEl.addEventListener("pointerup", (e) => end(e, false));
      swEl.addEventListener("pointercancel", (e) => end(e, true));
      swEl.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); setRow(row, !opts()[row.dataset.svRow]); } });
    });

    wireDrag(el);
  }

  /* ------------------------------------------------------------------
     swipe down to close (Share and Tafsir sheets)
     The sheet follows the finger from any point. If its content is
     scrolled, a downward swipe scrolls back up first.
  ------------------------------------------------------------------ */
  function wireDrag(el) {
    const sheet = el.querySelector(".sv-sheet");
    const body = el.querySelector(".sv-body");
    let g = null;                 // the gesture in progress
    let swallowClick = false;

    const begin = (target, x, y) => {
      if (target.closest(".sv-switch")) return;          // the switches keep their own slide
      const inBody = !!target.closest(".sv-body");
      g = { x, y, inBody, on: false, dy: 0, lastY: y, lastT: performance.now(), v: 0 };
    };
    // returns true when the sheet (not the page inside it) owns this movement
    const move = (x, y) => {
      if (!g) return false;
      const dx = x - g.x, dy = y - g.y;
      if (!g.on) {
        const down = dy > 0 && dy >= Math.abs(dx);
        if (!down || (g.inBody && body.scrollTop > 0)) {
          if (Math.abs(dx) > 8 || Math.abs(dy) > 8) g = null;   // normal scroll / sideways swipe
          return false;
        }
        if (dy < 6) return true;
        g.on = true;
        g.y = y;                                          // start from here: no jump
        sheet.classList.add("is-drag");
        el.style.transition = "none";
      }
      const now = performance.now();
      g.v = (y - g.lastY) / Math.max(1, now - g.lastT);
      g.lastY = y; g.lastT = now;
      g.dy = Math.max(0, y - g.y);
      sheet.style.transform = `translate3d(0, ${g.dy}px, 0)`;
      el.style.background = `rgba(10,8,4,${0.46 * Math.max(0, 1 - g.dy / sheet.offsetHeight)})`;
      return true;
    };
    const finish = (cancelled) => {
      const d = g; g = null;
      if (!d || !d.on) return;
      const flick = d.v > 0.5 && performance.now() - d.lastT < 100;
      const close = !cancelled && (d.dy > Math.min(140, sheet.offsetHeight * 0.25) || (flick && d.dy > 24));
      sheet.classList.remove("is-drag");
      el.style.transition = "";
      void sheet.offsetWidth;                              // animate from where the finger let go
      sheet.style.transform = "";
      el.style.background = "";
      if (close) closeSheet();
    };

    // phones and tablets
    sheet.addEventListener("touchstart", (e) => {
      if (e.touches.length === 1) begin(e.target, e.touches[0].clientX, e.touches[0].clientY);
      else finish(true);
    }, { passive: true });
    sheet.addEventListener("touchmove", (e) => {
      if (move(e.touches[0].clientX, e.touches[0].clientY) && e.cancelable) e.preventDefault();
    }, { passive: false });
    sheet.addEventListener("touchend", () => finish(false));
    sheet.addEventListener("touchcancel", () => finish(true));

    // mouse (desktop): buttons and selectable tafsir text are left alone
    sheet.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button) return;
      if (e.target.closest("button, .sv-styles, .sv-read")) return;
      begin(e.target, e.clientX, e.clientY);
      const onMove = (ev) => { if (move(ev.clientX, ev.clientY)) ev.preventDefault(); };
      const onUp = () => {
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", onUp);
        swallowClick = !!(g && g.on);
        finish(false);
        setTimeout(() => { swallowClick = false; }, 0);
      };
      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onUp);
    });
    el.addEventListener("click", (e) => { if (swallowClick) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }


  /* ------------------------------------------------------------------
     TAFSIR sheet (word-by-word): Arabic, translation, tafsir
  ------------------------------------------------------------------ */
  function openTafsir(surah, ayah) {
    closeSheet();
    const d = gather("wbw", surah, ayah, null);
    const lg = d.lang;
    const msg = TAFSIR_MESSAGES[lg] || TAFSIR_MESSAGES.en;
    const dir = qmDir(lg);

    const el = document.createElement("div");
    el.className = "sv-overlay";
    el.innerHTML = `
      <div class="sv-sheet" role="dialog" aria-modal="true" aria-label="Tafsir">
        <div class="sv-grab" aria-hidden="true"><i></i></div>
        <div class="sv-head">
          <button type="button" class="sv-iconbtn" data-sv-close aria-label="Close">${ICON.close}</button>
          <h2>Tafsir</h2>
          <span></span>
        </div>
        <div class="sv-body">
          <div class="sv-label">${qmEsc(d.englishName)} ${d.surah}:${d.ayah}</div>
          <div class="sv-read">
            <p class="sv-read__ar" lang="ar" dir="rtl">${qmEsc(d.arabic)}</p>
            <div class="sv-read__tr" lang="${lg}" dir="${dir}">…</div>
          </div>
          <div class="sv-label">TAFSIR</div>
          <div class="sv-read sv-read__tafsir" lang="${lg}" dir="${dir}">${qmEsc(msg.loading)}</div>
        </div>
      </div>`;
    // the Arabic uses the font chosen in Settings
    const font = arabicFont();
    el.querySelector(".sv-read__ar").style.fontFamily = font.stack;
    el.querySelector(".sv-read__ar").style.fontWeight = font.weight;

    (document.getElementById("app") || document.body).appendChild(el);
    document.documentElement.classList.add("sv-lock");
    requestAnimationFrame(() => el.classList.add("is-open"));

    S = { el, d, onKey: (e) => { if (e.key === "Escape") closeSheet(); } };
    document.addEventListener("keydown", S.onKey);
    el.addEventListener("click", (e) => {
      if (e.target === el || e.target.closest("[data-sv-close]")) closeSheet();
    });
    wireDrag(el);

    const trBox = el.querySelector(".sv-read__tr");
    d.transPromise.then((t) => { trBox.textContent = t || "Translation isn't available right now."; });

    const box = el.querySelector(".sv-read__tafsir");
    const note = (text) => { box.innerHTML = `<p class="sv-read__note">${qmEsc(text)}</p>`; };
    Promise.resolve()
      .then(() => api.getTafsir(Number(surah), Number(ayah), lg))
      .then((res) => {
        if (res.status === "unavailable") return note(msg.error);
        if (!res.text) return note(msg.empty);
        box.innerHTML = `${sanitizeTafsirHtml(res.text)}<div class="sv-read__src">${qmEsc(res.name)}</div>`;
      })
      .catch(() => note(msg.error));
  }
  window.__openTafsirSheet = openTafsir;

  async function sendCard(btn) {
    if (!S || S.busy) return;
    S.busy = true; btn.classList.add("is-busy");
    const d = S.d;
    const download = (blob, name) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      closeSheet();
      toast("Picture saved", "success");
    };
    try {
      if (d.transPromise) { try { await d.transPromise; } catch (e) {} }
      const cv = await buildCard(d, opts(), currentStyle(), W0);
      const blob = await new Promise((res) => cv.toBlob(res, "image/png"));
      if (!blob) throw new Error("no image");
      const name = `quran-${d.surah}-${d.ayah}.png`;
      const file = new File([blob], name, { type: "image/png" });

      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: `Quran ${d.surah}:${d.ayah}` });
          closeSheet();                       // sent: close our sheet too
        } catch (err) {
          if (err && err.name === "AbortError") return;   // cancelled: keep the sheet open
          download(blob, name);               // share failed: save the picture instead
        }
      } else {
        download(blob, name);                 // no file sharing on this device
      }
    } catch (e) {
      say("Couldn't create the picture. Please try again.");
    } finally {
      if (S) { S.busy = false; btn.classList.remove("is-busy"); }
    }
  }

  /* ------------------------------------------------------------------
     buttons: where the symbol is placed
  ------------------------------------------------------------------ */
  function makeBtn() {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ayah-action sv-btn";
    b.setAttribute("data-sv-share", "");
    b.setAttribute("aria-label", "Share ayah");
    b.title = "Share ayah";
    b.innerHTML = ICON.share;
    return b;
  }

  function enhance() {
    // Normal Quran (surah + parah): under the ayah number
    document.querySelectorAll("#ayah-list .ayah:not([data-sv-done])").forEach((row) => {
      const num = row.querySelector(":scope > .ayah__number");
      if (!num) return;
      row.dataset.svDone = "1";
      const col = document.createElement("div");
      col.className = "sv-numcol";
      num.before(col);
      col.appendChild(num);
      const btn = makeBtn(); btn.dataset.svKind = "plain";
      col.appendChild(btn);
    });
    // Quran with Translation: after Copy (or after the number if Copy isn't there yet)
    document.querySelectorAll(".translation-row__meta:not([data-sv-done])").forEach((meta) => {
      meta.dataset.svDone = "1";
      const btn = makeBtn(); btn.dataset.svKind = "trans";
      const copy = meta.querySelector(".cp-btn"), badge = meta.querySelector(".ayah-badge");
      if (copy) copy.after(btn); else if (badge) badge.after(btn); else meta.appendChild(btn);
    });
  }
  let queued = false;
  const schedule = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; enhance(); }); };
  const host = document.getElementById("app") || document.body;

  new MutationObserver((muts) => {
    for (const m of muts) {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (t && t.closest && t.closest("#player-bar")) continue;

      // Word-by-word popover: "Share" goes second, right under Bookmark
      for (const n of m.addedNodes) {
        if (!(n instanceof HTMLElement) || n.id !== "qm-popover" || n.querySelector("[data-sv-wbw]")) continue;
        const bm = n.querySelector("[data-qm-action='bookmark']");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "qm-popover__btn";
        btn.setAttribute("role", "menuitem");
        btn.setAttribute("data-sv-wbw", "");
        btn.innerHTML = `${ICON.share.replace('stroke="#fff"', 'stroke="currentColor"')}<span>Share</span>`;
        const above = n.querySelector("[data-qm-action='tafsir']") || bm;
        if (above) above.after(btn); else n.appendChild(btn);
        btn.addEventListener("click", () => {
          const marker = document.querySelector("#qm-words .qm-marker.is-open");
          const surah = marker ? marker.dataset.surah : (state.route && state.route.number);
          const ayah = marker ? marker.dataset.ayah : null;
          try { qmClosePopover(); } catch (e) {}
          if (surah && ayah) openSheet(gather("wbw", surah, ayah, null));
        });
        const rect = n.getBoundingClientRect();
        if (rect.bottom > window.innerHeight - 8) {
          const marker = document.querySelector(".qm-marker.is-open");
          const top = marker ? marker.getBoundingClientRect().top - rect.height - 8 : window.innerHeight - 8 - rect.height;
          n.style.top = `${Math.max(8, top)}px`;
        }
      }
      schedule();
    }
  }).observe(host, { childList: true, subtree: true });
  enhance();

  // tap on the white share symbol (capture phase, so the reader's own handlers don't react)
  document.addEventListener("click", (e) => {
    const b = e.target.closest(".sv-btn");
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const kind = b.dataset.svKind;
    if (kind === "plain") {
      const row = b.closest(".ayah");
      if (!row) return;
      const surah = Number(row.dataset.surah) || Number(state.route && state.route.number);
      openSheet(gather("plain", surah, row.dataset.ayah, row));
    } else {
      const row = b.closest(".translation-row");
      if (!row) return;
      openSheet(gather("trans", row.dataset.surah, row.dataset.ayah, row));
    }
  }, true);

  window.addEventListener("hashchange", closeSheet);
})();


/* =====================================================================
   WORD-BY-WORD: REMEMBER WHERE THE READER STOPPED  (new)
   Saves the surah + ayah the user was reading in the word-by-word Quran and
   makes the home "Quran" button open exactly there. Separate key
   (quran.qm_last); no existing render / progress / bookmark code is touched.
   Paste directly above the BOOT comment of app.js.
   ===================================================================== */
(function qmResume() {
  if (window.__qmResumeWired) return;
  window.__qmResumeWired = true;

  const KEY = "quran.qm_last";
  let mem = null;                                   // used when cookies/storage are not allowed
  const canStore = () => { try { return !!(store.consentGiven && store.consentGiven()); } catch (e) { return true; } };

  function read() {
    if (canStore()) {
      try {
        const v = JSON.parse(localStorage.getItem(KEY) || "null");
        if (v && Number(v.surah) >= 1 && Number(v.surah) <= 114) return { surah: Number(v.surah), ayah: Number(v.ayah) || 1 };
      } catch (e) {}
    }
    return mem;
  }
  function write(surah, ayah) {
    mem = { surah, ayah };
    if (canStore()) { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} }
  }
  function route() {
    const [name, a, b] = location.hash.replace(/^#\/?/, "").split("?")[0].split("/");
    if (name !== "quran") return null;
    return { surah: Math.min(114, Math.max(1, parseInt(a, 10) || 1)), ayah: parseInt(b, 10) || null };
  }
  const hashFor = (s) => `#/quran/${s.surah}${s.ayah > 1 ? "/" + s.ayah : ""}`;

  // 1) opening / changing a surah in this mode
  function onRoute() {
    const r = route();
    if (!r) return;
    if (r.ayah) { write(r.surah, r.ayah); return; }
    const cur = read();
    if (!cur || cur.surah !== r.surah) write(r.surah, 1);
  }
  window.addEventListener("hashchange", onRoute);
  onRoute();

  // 2) scrolling: remember the ayah that is at the top of the screen
  let raf = 0;
  function track() {
    raf = 0;
    const r = route();
    const reader = document.getElementById("qm-reader");
    const words = document.getElementById("qm-words");
    if (!r || !reader || !words || Number(reader.dataset.surah) !== r.surah) return;
    const header = document.querySelector(".site-header");
    const top = (header ? header.getBoundingClientRect().bottom : 64) + 8;
    const marks = words.querySelectorAll(".qm-marker");
    let lo = 0, hi = marks.length - 1, hit = -1;      // first ayah marker that is still below the top edge
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (marks[mid].getBoundingClientRect().bottom > top) { hit = mid; hi = mid - 1; } else lo = mid + 1;
    }
    if (hit >= 0) write(r.surah, Number(marks[hit].dataset.ayah) || 1);
  }
  window.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(track); }, { passive: true });

  // 3) the home "Quran" button opens the saved place instead of Surah 1
  function patchButton() {
    const b = document.getElementById("qm-entry-btn");
    if (!b || b.dataset.qmResume) return;
    b.dataset.qmResume = "1";
    const s = read();
    if (s) b.setAttribute("href", hashFor(s));
  }
  new MutationObserver(patchButton).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  patchButton();
})();


/* =====================================================================
   iOS-STYLE LOADING SPINNER ON THE PLAY / PAUSE BUTTON  (new)
   While a recitation is still loading (or buffering) the round play/pause
   button of the bottom player bar shows a rotating iOS-style spinner
   instead of the pause icon. When the audio can really play, the normal
   play / pause icon comes back. It only reads the audio state; no
   existing player, progress or bookmark code is changed.
   Paste directly above the BOOT comment of app.js.
   ===================================================================== */
(function qmLoadingSpinner() {
  if (window.__spinWired) return;
  window.__spinWired = true;

  // 12 rounded spokes, getting fainter one after another (turned by CSS in steps of 30deg)
  const SPIN = `<svg class="ios-spin" viewBox="0 0 24 24" aria-hidden="true">${
    Array.from({ length: 12 }, (_, i) =>
      `<line x1="12" y1="3" x2="12" y2="7.2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="${(1 - i * 0.07).toFixed(2)}" transform="rotate(${i * 30} 12 12)"/>`
    ).join("")
  }</svg>`;

  const wired = new WeakSet();

  function audios() {
    const list = [];
    try { if (typeof player !== "undefined" && player && player.audio) list.push(player.audio); } catch (e) {}
    if (window.translationAudioInstance) list.push(window.translationAudioInstance);
    if (window.translationAudio && window.translationAudio.pause) list.push(window.translationAudio);
    return [...new Set(list)];
  }
  // "playing" was asked for, but there is not yet enough data to really play
  const isLoading = (a) => !!a.src && !a.paused && !a.ended && !a.error && a.readyState < 3;
  const isPlaying = (a) => !!a.src && !a.paused && !a.ended;

  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(refresh); };

  function refresh() {
    raf = 0;
    const btn = document.getElementById("player-toggle");
    const list = audios();
    list.forEach((a) => {
      if (wired.has(a)) return;
      wired.add(a);
      ["loadstart", "waiting", "stalled", "play", "playing", "canplay", "canplaythrough", "pause", "ended", "emptied", "error", "seeking", "seeked"]
        .forEach((ev) => a.addEventListener(ev, schedule));
    });
    if (!btn) return;
    const loading = list.some(isLoading);
    const showing = !!btn.querySelector(".ios-spin");
    if (loading) {
      btn.classList.add("is-loading");
      if (!showing) { btn.innerHTML = SPIN; btn.setAttribute("aria-label", "Loading"); }
    } else {
      btn.classList.remove("is-loading");
      if (showing) {
        const playing = list.some(isPlaying);
        btn.innerHTML = playing ? ICONS.pause : ICONS.play;
        btn.setAttribute("aria-label", playing ? "Pause" : "Play");
      }
    }
  }

  // the bar redraws its button on every audio update, so re-check after each redraw
  const root = document.getElementById("app") || document.body;
  new MutationObserver(() => {
    const bar = document.getElementById("player-bar");
    if (bar && !bar.__spinWatched) {
      bar.__spinWatched = true;
      new MutationObserver(schedule).observe(bar, { childList: true, subtree: true });
    }
    schedule();
  }).observe(root, { childList: true, subtree: true });
  schedule();
})();

/* =====================================================================
   LOADING SPINNER FOR SIGN IN / CREATE ACCOUNT  (new)
   Shows the iOS-style spinner at the top-left of the login popup while the
   account is being checked or created. It disappears when the popup closes
   (success) or when an error message appears. The login code is not changed:
   this block only listens to the two forms.
   Paste directly above the BOOT comment of app.js.
   ===================================================================== */
(function authSpinner() {
  if (window.__authSpinWired) return;
  window.__authSpinWired = true;

  // reusable by other parts of the site:  window.iosSpinHtml()  ->  the 12-spoke spinner as SVG text
  const spinHtml = () => `<svg class="ios-spin" viewBox="0 0 24 24" aria-hidden="true">${
    Array.from({ length: 12 }, (_, i) =>
      `<line x1="12" y1="3" x2="12" y2="7.2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="${(1 - i * 0.07).toFixed(2)}" transform="rotate(${i * 30} 12 12)"/>`
    ).join("")
  }</svg>`;
  window.iosSpinHtml = window.iosSpinHtml || spinHtml;

  function show(modal) {
    if (!modal || modal.querySelector(".auth-spin")) return;
    const el = document.createElement("div");
    el.className = "auth-spin";
    el.setAttribute("role", "status");
    el.setAttribute("aria-label", "Loading");
    el.innerHTML = spinHtml();
    modal.appendChild(el);

    // an error message means the attempt is over
    const err = modal.querySelector("#modal-error");
    if (err) {
      const mo = new MutationObserver(() => { if (err.firstChild) { el.remove(); mo.disconnect(); } });
      mo.observe(err, { childList: true });
    }
  }

  // runs before the form's own submit code; it only adds the spinner
  document.addEventListener("submit", (e) => {
    const form = e.target;
    if (!form || (form.id !== "login-form" && form.id !== "signup-form")) return;
    const modal = form.closest(".modal");
    if (!modal) return;
    const err = modal.querySelector("#modal-error");
    if (err) err.innerHTML = "";          // a new attempt clears the old message
    show(modal);
  }, true);

  // switching between "Sign in" and "Create account" never leaves a spinner behind
  document.addEventListener("click", (e) => {
    const t = e.target.closest(".modal-tabs button");
    if (t) { const m = t.closest(".modal"); const s = m && m.querySelector(".auth-spin"); if (s) s.remove(); }
  });
})();

/* =====================================================================
   LOADING SPINNERS FOR THE REST OF THE SITE  (new)
   Uses the same iOS-style spinner. Everything here only watches the page
   and the API calls; no existing render / bookmark / progress code is changed.
     1. Bookmarks page : spinner next to the "Bookmarks" heading
     2. Ayah bookmark buttons (normal Quran + Quran with Translation)
     3. Quran with Translation page + Word-by-word page + Prayer times page
        : blank page with a spinner in the middle while loading
     4. Tafsir: spinner in front of the "Loading tafsir..." text
   Paste directly above the BOOT comment of app.js.
   ===================================================================== */
(function loadingPlaces() {
  if (window.__ldWired) return;
  window.__ldWired = true;

  const spinSvg = () => `<svg class="ld-spin" viewBox="0 0 24 24" aria-hidden="true">${
    Array.from({ length: 12 }, (_, i) =>
      `<line x1="12" y1="3" x2="12" y2="7.2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" opacity="${(1 - i * 0.07).toFixed(2)}" transform="rotate(${i * 30} 12 12)"/>`
    ).join("")
  }</svg>`;
  window.iosSpinHtml = window.iosSpinHtml || spinSvg;
  const MIN_SHOW = 450;                                   // a quick action still shows the spinner for a moment

  /* ------------------------------------------------------------------
     0. watch the bookmark / account API calls (the calls are passed on unchanged)
  ------------------------------------------------------------------ */
  let busy = 0;
  const listeners = new Set();
  const changed = () => listeners.forEach((f) => f());
  try {
    Object.keys(api).forEach((name) => {
      if (typeof api[name] !== "function" || !(/bookmark/i.test(name) || name === "me")) return;
      const orig = api[name];
      api[name] = function (...args) {
        busy++; changed();
        const done = () => { busy = Math.max(0, busy - 1); changed(); };
        let p;
        try { p = orig.apply(this, args); } catch (e) { done(); throw e; }
        return Promise.resolve(p).then((v) => { done(); return v; }, (e) => { done(); throw e; });
      };
    });
  } catch (e) { /* if api can't be watched, only the minimum-time spinner is used */ }

  /* remember whether the user had bookmarks last time (so a first-time visitor never sees a spinner) */
  const FLAG = "quran.had_bookmarks";
  const canStore = () => { try { return !!(store.consentGiven && store.consentGiven()); } catch (e) { return true; } };
  const hadBookmarks = () => { try { return canStore() && localStorage.getItem(FLAG) === "1"; } catch (e) { return false; } };
  function totalBookmarks() {
    let n = 0;
    try { n += (state.bookmarks || []).length; } catch (e) {}
    try { n += (state.translationBookmarks || []).length; } catch (e) {}
    try { n += (typeof qmGetBookmarks === "function" ? qmGetBookmarks() : (state.qmBookmarks || [])).length; } catch (e) {}
    return n;
  }
  function rememberFlag() {
    if (!state.authChecked || busy > 0 || !canStore()) return;
    try { localStorage.setItem(FLAG, totalBookmarks() > 0 ? "1" : "0"); } catch (e) {}
  }

  /* ------------------------------------------------------------------
     1. Bookmarks page heading
  ------------------------------------------------------------------ */
  let holdTitleUntil = 0;
  const onBookmarks = () => /^#\/bookmarks/.test(location.hash);
  const wantTitleSpin = () =>
    onBookmarks() && (Date.now() < holdTitleUntil || busy > 0 || (!state.authChecked && hadBookmarks()));

  function syncTitle() {
    const h = document.querySelector("#view .section__title");
    if (!h || !onBookmarks()) return;
    const has = h.querySelector(".ld-title");
    if (wantTitleSpin()) {
      if (!has) {
        const s = document.createElement("span");
        s.className = "ld-title"; s.setAttribute("role", "status"); s.setAttribute("aria-label", "Loading");
        s.innerHTML = spinSvg();
        h.appendChild(s);
      }
    } else if (has) has.remove();
  }
  // deleting a bookmark (works for guests too, where it is instant)
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-remove-quran], [data-remove-trans], [data-remove-qm]")) {
      holdTitleUntil = Date.now() + MIN_SHOW;
      syncTitle();
      setTimeout(tick, MIN_SHOW + 30);
    }
  }, true);

  /* ------------------------------------------------------------------
     2. spinner beside an ayah's bookmark button
  ------------------------------------------------------------------ */
  const pending = new Set();                              // {slot, until}
  function showSlot(row, where) {
    if (!row || row.querySelector(".ld-slot")) return;
    const slot = document.createElement("span");
    slot.className = "ld-slot ld-slot--" + where;
    slot.setAttribute("role", "status"); slot.setAttribute("aria-label", "Loading");
    slot.innerHTML = `<span class="ld-slot__box">${spinSvg()}</span>`;
    if (where === "before") {
      const copy = row.querySelector(".cp-btn");
      row.insertBefore(slot, copy || row.firstChild);
    } else {
      row.appendChild(slot);
    }
    pending.add({ slot, until: Date.now() + MIN_SHOW });
    setTimeout(tick, MIN_SHOW + 30);
  }
  document.addEventListener("click", (e) => {
    const n = e.target.closest("#ayah-list [data-action='bookmark']");
    if (n) { showSlot(n.closest(".ayah__actions"), "before"); return; }
    const t = e.target.closest("#translation-content .btn-bookmark-trans");
    if (t) showSlot(t.closest(".translation-row__actions"), "after");
  }, true);

  /* ------------------------------------------------------------------
     3. blank page + centred spinner while a whole page is loading
  ------------------------------------------------------------------ */
  function pageLoading() {
    if (document.querySelector("#translation-content > .loading-state")) return true;
    if (document.querySelector("#qm-words > .qm-loading")) return true;
    const sub = document.querySelector("#view .section__sub");
    return !!(sub && /^Detecting location/i.test(sub.textContent.trim()));
  }
  let holding = false;
  function release(view) {
    holding = false;
    view.classList.remove("ld-blank");
    document.documentElement.classList.remove("ld-lock", "ld-hold");
    const sp = view.querySelector(":scope > .ld-page");
    if (sp) sp.remove();
  }
  // page text has arrived: keep it hidden until the app's own auto-scroll has finished
  function holdUntilSettled(view) {
    holding = true;
    document.documentElement.classList.remove("ld-lock");   // let the app's own scroll run, unseen
    document.documentElement.classList.add("ld-hold");
    const t0 = Date.now();
    let last = -1, since = Date.now();
    (function poll() {
      if (!view.classList.contains("ld-blank")) { holding = false; return; }
      if (pageLoading()) { holding = false; return; }       // loading again (page changed)
      const y = Math.round(window.scrollY);
      if (y !== last) { last = y; since = Date.now(); }
      const now = Date.now();
      if ((now - t0 > 500 && now - since > 350) || now - t0 > 2500) { release(view); return; }
      setTimeout(poll, 60);
    })();
  }
  function syncPage() {
    const view = document.getElementById("view");
    if (!view || holding) return;
    const on = pageLoading();
    const spin = view.querySelector(":scope > .ld-page");
    if (on) {
      if (!view.classList.contains("ld-blank")) {
        view.classList.add("ld-blank");
        document.documentElement.classList.add("ld-lock");   // no scrolling, footer hidden
        window.scrollTo(0, 0);
      }
      if (!spin) {
        const s = document.createElement("div");
        s.className = "ld-page"; s.setAttribute("role", "status"); s.setAttribute("aria-label", "Loading");
        s.innerHTML = spinSvg();
        view.appendChild(s);
      }
    } else if (view.classList.contains("ld-blank")) {
      holdUntilSettled(view);
    }
  }

  /* ------------------------------------------------------------------
     4. tafsir "Loading..." text
  ------------------------------------------------------------------ */
  function syncTafsir() {
    let words = [];
    try { words = Object.values(TAFSIR_MESSAGES).map((m) => m.loading); } catch (e) { words = ["Loading tafsir…"]; }
    document.querySelectorAll(".tafsir-panel__status:not([data-ld]), .sv-read__tafsir:not([data-ld])").forEach((el) => {
      if (!words.includes(el.textContent.trim())) return;
      el.dataset.ld = "1";
      const s = document.createElement("span");
      s.className = "ld-inline"; s.innerHTML = spinSvg();
      el.insertBefore(s, el.firstChild);
    });
  }

  /* "Loading parahs…" -> centred spinner */
  function syncEmptyLoaders() {
    document.querySelectorAll("#surah-grid .empty-state:not([data-ld]), #view > .empty-state:not([data-ld])").forEach((el) => {
      const h = el.querySelector("h3");
      if (!h || !/^Loading parah/i.test(h.textContent.trim())) return;
      el.dataset.ld = "1";
      el.innerHTML = '<div class="ld-center" role="status" aria-label="Loading">' + spinSvg() + "</div>";
    });
  }

  /* ------------------------------------------------------------------ */
  function tick() {
    const now = Date.now();
    pending.forEach((p) => {
      if (!p.slot.isConnected) { pending.delete(p); return; }
      if (now >= p.until && busy === 0) { p.slot.remove(); pending.delete(p); }
    });
    syncTitle(); syncPage(); syncTafsir(); syncEmptyLoaders();
    rememberFlag();
  }
  listeners.add(() => setTimeout(tick, 0));
  let raf = 0;
  const schedule = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; tick(); }); };
  new MutationObserver(schedule).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  window.addEventListener("hashchange", schedule);
  schedule();
})();

/* =====================================================================
   SETTINGS TOGGLE  ("Autoplay next surah")  -  same feel as the Share Verse toggle
   Wide pill track + wide pill knob; the knob turns into a glass lens while pressed;
   tap it, or press and slide it left / right (the colour follows your finger).
   Colours stay as they were (brown when on, beige when off, white knob).
   Your existing click handler still does the saving - nothing existing is changed.
   Paste directly above the BOOT comment of app.js.
   ===================================================================== */
(function settingsSwitch() {
  if (window.__ssWired) return;
  window.__ssWired = true;

  let allowClick = false;

  function enhance(sw) {
    if (sw.dataset.ss) return;
    sw.dataset.ss = "1";
    sw.classList.add("ss-switch");
    // allow the glide animation only once the page has settled (so a freshly opened page never animates off -> on)
    requestAnimationFrame(() => requestAnimationFrame(() => sw.classList.add("ss-live")));

    let suppress = false, id = null, x0 = 0, p0 = 0, p = 0, moved = false, travel = 20;
    const isOn = () => sw.getAttribute("aria-checked") === "true";

    sw.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      id = e.pointerId; sw.setPointerCapture(id);
      travel = Math.max(10, sw.offsetWidth - 48);
      suppress = false; x0 = e.clientX; p0 = isOn() ? 1 : 0; p = p0; moved = false;
      sw.classList.add("is-press");
    });
    sw.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0;
      if (Math.abs(dx) > 3) moved = true;
      if (!moved) return;
      p = Math.min(1, Math.max(0, p0 + dx / travel));
      sw.classList.add("is-drag");
      sw.style.setProperty("--p", p);
    });
    const end = (e, cancelled) => {
      if (e.pointerId !== id) return;
      id = null;
      sw.classList.remove("is-press");
      if (moved) {
        suppress = true;                                    // the click that follows a slide is ignored
        sw.classList.remove("is-drag"); void sw.offsetWidth;
        const next = cancelled ? p0 === 1 : p > 0.5;
        if (next !== isOn()) { allowClick = true; sw.click(); allowClick = false; }  // your handler flips + saves it
        sw.style.removeProperty("--p");
      }
    };
    sw.addEventListener("pointerup", (e) => end(e, false));
    sw.addEventListener("pointercancel", (e) => end(e, true));
    // after a slide the browser also sends a click: ignore that one (we already handled it)
    sw.addEventListener("click", (e) => { if (allowClick) return; if (suppress) { suppress = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }

  const scan = () => document.querySelectorAll("#autoplay-switch:not([data-ss])").forEach(enhance);
  new MutationObserver(() => scan())   // runs before the browser paints, so the new control never flashes in its old look
    .observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  scan();
})();

/* =====================================================================
   SETTINGS SLIDERS  (Theme: Light/Dark  and  Arabic text size: Small/Medium/Large)
   Tap a side as before, or press the dark pill and slide it left / right.
   On release it settles on the nearest option and your existing click code runs,
   so saving / re-rendering is exactly what it was. Nothing existing is changed.
   Paste directly above the BOOT comment of app.js.
   ===================================================================== */
(function settingsSliders() {
  if (window.__sgWired) return;
  window.__sgWired = true;

  function enhance(seg) {
    if (seg.dataset.sg) return;
    seg.dataset.sg = "1";
    const btns = [...seg.querySelectorAll("button")];
    const first = btns.find((b) => b.classList.contains("active")) || btns[0];
    btns.forEach((x) => x.classList.toggle("sg-near", x === first));   // before anything is measured: no colour flicker
    seg.classList.add("sg");
    requestAnimationFrame(() => requestAnimationFrame(() => seg.classList.add("sg-live")));
    const thumb = document.createElement("span");
    thumb.className = "sg-thumb";
    seg.insertBefore(thumb, seg.firstChild);

    const active = () => btns.find((b) => b.classList.contains("active")) || btns[0];
    const setNear = (b) => btns.forEach((x) => x.classList.toggle("sg-near", x === b));
    const place = (b, animate) => {
      thumb.style.transition = animate ? "" : "none";
      thumb.style.left = b.offsetLeft + "px";
      thumb.style.width = b.offsetWidth + "px";
      thumb.style.top = b.offsetTop + "px";
      thumb.style.height = b.offsetHeight + "px";
      setNear(b);
      if (!animate) { void thumb.offsetWidth; thumb.style.transition = ""; }
    };
    const home = (animate) => place(active(), animate);
    home(false);
    requestAnimationFrame(() => home(false));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => home(false));
    if (window.ResizeObserver) new ResizeObserver(() => { if (id === null) home(false); }).observe(seg);

    const nearestTo = (cx) => {
      let best = btns[0], bd = Infinity;
      btns.forEach((b) => {
        const r = b.getBoundingClientRect(), d = Math.abs(cx - (r.left + r.width / 2));
        if (d < bd) { bd = d; best = b; }
      });
      return best;
    };

    let id = null, x0 = 0, left0 = 0, moved = false, suppress = false, go = false;
    seg.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      id = e.pointerId; x0 = e.clientX; moved = false; suppress = false;
      left0 = parseFloat(thumb.style.left) || 0;
    });
    seg.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0;
      if (!moved) {
        if (Math.abs(dx) < 5) return;
        moved = true; seg.setPointerCapture(id);
        seg.classList.add("is-drag");
      }
      const first = btns[0], last = btns[btns.length - 1];
      const min = first.offsetLeft, max = last.offsetLeft + last.offsetWidth - parseFloat(thumb.style.width);
      thumb.style.left = Math.min(max, Math.max(min, left0 + dx)) + "px";
      const r = thumb.getBoundingClientRect();
      setNear(nearestTo(r.left + r.width / 2));
    });
    const end = (e, cancelled) => {
      if (e.pointerId !== id) return;
      id = null;
      if (!moved) return;                       // a plain tap: the normal click does the job
      seg.classList.remove("is-drag");
      suppress = true;
      const r = thumb.getBoundingClientRect();
      const target = cancelled ? active() : nearestTo(r.left + r.width / 2);
      place(target, true);                      // glide into place
      if (target !== active()) setTimeout(() => { go = true; target.click(); go = false; }, 190);
    };
    seg.addEventListener("pointerup", (e) => end(e, false));
    seg.addEventListener("pointercancel", (e) => end(e, true));
    seg.addEventListener("click", (e) => { if (go) return; if (suppress) { suppress = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }

  const scan = () => document.querySelectorAll("#theme-segmented:not([data-sg]), #size-segmented:not([data-sg])").forEach(enhance);
  new MutationObserver(() => scan())   // runs before the browser paints, so the new control never flashes in its old look
    .observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  scan();
})();

/* =====================================================================
   HOME CARD  ("Quran Translation" card)
   Replaces the "Qur'an with Translation" button and the black "Quran" (word-by-word) button.
   - "Read Now"                 -> Quran with Translation
   - round book icon (top-left) -> word-by-word Quran
   Paste directly above the BOOT comment of app.js.
   ===================================================================== */
function homeTransCard() {
  const arrow = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
  const book = `<img src="data:image/webp;base64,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" alt="" width="18" height="15" draggable="false">`;
  const moon = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.6 3.2a9 9 0 1 0 5.2 15.4A7.6 7.6 0 0 1 15.6 3.2z"/></svg>`;
  const art = `<img src="data:image/webp;base64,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" alt="" draggable="false">`;
  return `
<div class="hero__actions-full hc-wrap">
  <div class="hc">
    <a href="#/quran/1" class="hc__icon" id="qm-entry-btn" aria-label="Open Quran word-by-word reader">${book}</a>
    <span class="hc__moon" aria-hidden="true">${moon}</span>
    <h2 class="hc__title">${t("home.transCardTitle", "Quran Translation")}</h2>
    <p class="hc__text">${t("home.transCardText", "Read the Quran in a simple and easy-to-understand text format with translation.")}</p>
    <a href="#/translation" class="hc__btn" id="cta-translation">${t("home.readNow", "Read Now")}${arrow}</a>
    <div class="hc__art" aria-hidden="true">${art}</div>
  </div>
</div>`;
}

/* =====================================================================
   VERSE / HADITH BANNER  +  RECOMMENDED-RECITATION BANNER
   Appears under the Browse / Bookmarks buttons
   on the Quran with Translation home page. Nothing existing is changed.
   Paste directly above the BOOT comment of app.js (after the other blocks is fine).
   ===================================================================== */
(function dailyBanner() {
/* ---------- HADITHS (general) ---------- */
const DB_HADITH = [
{ tags:["any"], src:"Sahih al-Bukhari 1 · Sahih Muslim 1907",
  ar:"إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ، وَإِنَّمَا لِكُلِّ امْرِئٍ مَا نَوَى",
  en:"Actions are only by intentions, and every person will have only what they intended.",
  ur:"اعمال کا دارومدار نیتوں پر ہے، اور ہر شخص کے لیے وہی ہے جس کی اس نے نیت کی۔",
  tr:"Ameller ancak niyetlere göredir ve herkes için yalnızca niyet ettiği şey vardır." },
{ tags:["any"], src:"Sahih al-Bukhari 6018 · Sahih Muslim 47",
  ar:"مَنْ كَانَ يُؤْمِنُ بِاللَّهِ وَالْيَوْمِ الْآخِرِ فَلْيَقُلْ خَيْرًا أَوْ لِيَصْمُتْ",
  en:"Whoever believes in Allah and the Last Day, let him speak good or remain silent.",
  ur:"جو شخص اللہ اور آخرت کے دن پر ایمان رکھتا ہو، وہ اچھی بات کہے یا خاموش رہے۔",
  tr:"Allah'a ve ahiret gününe iman eden kimse ya hayır söylesin ya da sussun." },
{ tags:["any"], src:"Sahih al-Bukhari 13 · Sahih Muslim 45",
  ar:"لَا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لِأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ",
  en:"None of you truly believes until he loves for his brother what he loves for himself.",
  ur:"تم میں سے کوئی شخص اس وقت تک مومن نہیں ہو سکتا جب تک وہ اپنے بھائی کے لیے وہی پسند نہ کرے جو اپنے لیے پسند کرتا ہے۔",
  tr:"Sizden biriniz, kendisi için sevdiğini kardeşi için de sevmedikçe gerçek anlamda iman etmiş olmaz." },
{ tags:["any"], src:"Sahih al-Bukhari 10 · Sahih Muslim 40",
  ar:"الْمُسْلِمُ مَنْ سَلِمَ الْمُسْلِمُونَ مِنْ لِسَانِهِ وَيَدِهِ",
  en:"A Muslim is the one from whose tongue and hand other Muslims are safe.",
  ur:"مسلمان وہ ہے جس کی زبان اور ہاتھ سے دوسرے مسلمان محفوظ رہیں۔",
  tr:"Müslüman, dilinden ve elinden diğer Müslümanların emin olduğu kimsedir." },
{ tags:["any"], src:"Sahih al-Bukhari 5027",
  ar:"خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ",
  en:"The best of you are those who learn the Qur'an and teach it.",
  ur:"تم میں سب سے بہتر وہ ہے جو قرآن سیکھے اور سکھائے۔",
  tr:"Sizin en hayırlınız, Kur'an'ı öğrenen ve onu öğretendir." },
{ tags:["any"], src:"Sahih Muslim 223",
  ar:"الطُّهُورُ شَطْرُ الْإِيمَانِ",
  en:"Purity is half of faith.",
  ur:"پاکیزگی نصف ایمان ہے۔",
  tr:"Temizlik imanın yarısıdır." },
{ tags:["any"], src:"Sahih Muslim 55",
  ar:"الدِّينُ النَّصِيحَةُ",
  en:"The religion is sincere advice (well-wishing).",
  ur:"دین خیر خواہی کا نام ہے۔",
  tr:"Din, samimi öğüt (nasihat) ve iyi niyetle hayır dilemektir." },
{ tags:["any"], src:"Sahih Muslim 2626",
  ar:"لَا تَحْقِرَنَّ مِنَ الْمَعْرُوفِ شَيْئًا وَلَوْ أَنْ تَلْقَى أَخَاكَ بِوَجْهٍ طَلْقٍ",
  en:"Do not belittle any act of kindness, even meeting your brother with a cheerful face.",
  ur:"کسی نیکی کو حقیر مت سمجھو، چاہے وہ اپنے بھائی سے خندہ پیشانی سے ملنا ہی کیوں نہ ہو۔",
  tr:"Hiçbir iyiliği küçümseme; kardeşinle güler yüzle karşılaşmak bile olsa." },
{ tags:["any"], src:"Sahih Muslim 2699",
  ar:"مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ",
  en:"Whoever follows a path seeking knowledge, Allah will make easy for him a path to Paradise.",
  ur:"جو شخص علم کی تلاش میں کسی راستے پر چلے، اللہ اس کے لیے جنت کا راستہ آسان کر دیتا ہے۔",
  tr:"Kim ilim öğrenmek için bir yola girerse, Allah onun için cennete giden yolu kolaylaştırır." },
{ tags:["any"], src:"Sahih Muslim 2564",
  ar:"إِنَّ اللَّهَ لَا يَنْظُرُ إِلَى صُوَرِكُمْ وَأَمْوَالِكُمْ وَلَكِنْ يَنْظُرُ إِلَى قُلُوبِكُمْ وَأَعْمَالِكُمْ",
  en:"Allah does not look at your appearance or your wealth, but He looks at your hearts and your deeds.",
  ur:"اللہ تمہاری صورتوں اور مالوں کو نہیں دیکھتا، بلکہ وہ تمہارے دلوں اور اعمال کو دیکھتا ہے۔",
  tr:"Allah sizin suretlerinize ve mallarınıza bakmaz; ancak kalplerinize ve amellerinize bakar." },
{ tags:["any"], src:"Sahih al-Bukhari 6406 · Sahih Muslim 2694",
  ar:"كَلِمَتَانِ خَفِيفَتَانِ عَلَى اللِّسَانِ، ثَقِيلَتَانِ فِي الْمِيزَانِ، حَبِيبَتَانِ إِلَى الرَّحْمَنِ: سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ",
  en:"Two phrases are light on the tongue, heavy on the scale, and beloved to the Most Merciful: SubhanAllahi wa bihamdihi, SubhanAllahil-Azim.",
  ur:"دو کلمے زبان پر ہلکے، میزان میں بھاری اور رحمان کو محبوب ہیں: سبحان اللہ وبحمدہ، سبحان اللہ العظیم۔",
  tr:"İki kelime vardır; dile hafif, mizanda ağır, Rahman'a sevimlidir: Sübhanallahi ve bihamdihî, Sübhanallahil-Azîm." },
{ tags:["any"], src:"Sahih al-Bukhari 6464 · Sahih Muslim 783",
  ar:"أَحَبُّ الْأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ",
  en:"The most beloved deeds to Allah are the most consistent, even if small.",
  ur:"اللہ کو سب سے پسندیدہ عمل وہ ہے جو ہمیشہ کیا جائے، چاہے تھوڑا ہی ہو۔",
  tr:"Allah'ın en sevdiği amel, az da olsa devamlı olanıdır." },
{ tags:["any"], src:"Sahih al-Bukhari 6114 · Sahih Muslim 2609",
  ar:"لَيْسَ الشَّدِيدُ بِالصُّرَعَةِ، إِنَّمَا الشَّدِيدُ الَّذِي يَمْلِكُ نَفْسَهُ عِنْدَ الْغَضَبِ",
  en:"The strong person is not the one who overpowers others; the strong person is the one who controls himself in anger.",
  ur:"طاقتور وہ نہیں جو پچھاڑ دے، طاقتور وہ ہے جو غصے کے وقت اپنے آپ پر قابو رکھے۔",
  tr:"Güçlü kimse güreşte yenen değildir; asıl güçlü, öfkelendiği zaman nefsine hâkim olandır." },
{ tags:["any"], src:"Sahih al-Bukhari 6013 · Sahih Muslim 2318",
  ar:"مَنْ لَا يَرْحَمْ لَا يُرْحَمْ",
  en:"Whoever does not show mercy will not be shown mercy.",
  ur:"جو رحم نہیں کرتا اس پر رحم نہیں کیا جاتا۔",
  tr:"Merhamet etmeyene merhamet edilmez." },
{ tags:["any"], src:"Sahih Muslim 2999",
  ar:"عَجَبًا لِأَمْرِ الْمُؤْمِنِ إِنَّ أَمْرَهُ كُلَّهُ خَيْرٌ، وَلَيْسَ ذَاكَ لِأَحَدٍ إِلَّا لِلْمُؤْمِنِ: إِنْ أَصَابَتْهُ سَرَّاءُ شَكَرَ فَكَانَ خَيْرًا لَهُ، وَإِنْ أَصَابَتْهُ ضَرَّاءُ صَبَرَ فَكَانَ خَيْرًا لَهُ",
  en:"How wonderful is the affair of the believer: all of it is good. If something good befalls him he is grateful, and that is good for him; if hardship befalls him he is patient, and that is good for him.",
  ur:"مومن کا معاملہ عجیب ہے، اس کا ہر معاملہ خیر ہے۔ اگر اسے خوشی پہنچے تو شکر کرتا ہے، یہ اس کے لیے بہتر ہے، اور اگر تکلیف پہنچے تو صبر کرتا ہے، یہ بھی اس کے لیے بہتر ہے۔",
  tr:"Mü'minin durumu ne hoştur! Her işi hayırdır. Ona bir iyilik gelirse şükreder, bu onun için hayır olur; bir sıkıntı gelirse sabreder, bu da onun için hayır olur." },
{ tags:["any"], src:"Sahih al-Bukhari 2989 · Sahih Muslim 1009",
  ar:"الْكَلِمَةُ الطَّيِّبَةُ صَدَقَةٌ",
  en:"A good word is charity.",
  ur:"اچھی بات صدقہ ہے۔",
  tr:"Güzel söz sadakadır." },
{ tags:["any"], src:"Sahih Muslim 408",
  ar:"مَنْ صَلَّى عَلَيَّ وَاحِدَةً صَلَّى اللَّهُ عَلَيْهِ بِهَا عَشْرًا",
  en:"Whoever sends blessings upon me once, Allah will send blessings upon him ten times.",
  ur:"جو مجھ پر ایک مرتبہ درود بھیجے، اللہ اس پر دس رحمتیں نازل فرماتا ہے۔",
  tr:"Kim bana bir defa salât okursa, Allah ona on defa salât eder." },
{ tags:["any"], src:"Sunan at-Tirmidhi 3371 · Sunan Abi Dawud 1479 (Sahih)",
  ar:"الدُّعَاءُ هُوَ الْعِبَادَةُ",
  en:"Supplication (du'a) is worship.",
  ur:"دعا ہی عبادت ہے۔",
  tr:"Dua ibadetin ta kendisidir." },
{ tags:["any"], src:"Sahih Muslim 2664",
  ar:"احْرِصْ عَلَى مَا يَنْفَعُكَ، وَاسْتَعِنْ بِاللَّهِ وَلَا تَعْجِزْ",
  en:"Strive for what benefits you, seek help from Allah, and do not give up.",
  ur:"اس چیز کی حرص کرو جو تمہیں فائدہ دے، اللہ سے مدد مانگو اور ہمت نہ ہارو۔",
  tr:"Sana fayda verecek şeye gayret et, Allah'tan yardım dile ve acze düşme." },
{ tags:["any"], src:"Sahih Muslim 91",
  ar:"لَا يَدْخُلُ الْجَنَّةَ مَنْ كَانَ فِي قَلْبِهِ مِثْقَالُ ذَرَّةٍ مِنْ كِبْرٍ",
  en:"No one will enter Paradise who has an atom's weight of arrogance in his heart.",
  ur:"وہ شخص جنت میں داخل نہیں ہوگا جس کے دل میں ذرہ برابر تکبر ہو۔",
  tr:"Kalbinde zerre kadar kibir bulunan kimse cennete giremez." },
{ tags:["any"], src:"Sunan at-Tirmidhi 1987 (Hasan)",
  ar:"اتَّقِ اللَّهَ حَيْثُمَا كُنْتَ، وَأَتْبِعِ السَّيِّئَةَ الْحَسَنَةَ تَمْحُهَا، وَخَالِقِ النَّاسَ بِخُلُقٍ حَسَنٍ",
  en:"Fear Allah wherever you are, follow a bad deed with a good one and it will erase it, and treat people with good character.",
  ur:"جہاں بھی ہو اللہ سے ڈرو، برائی کے بعد نیکی کرو وہ اسے مٹا دے گی، اور لوگوں سے اچھے اخلاق سے پیش آؤ۔",
  tr:"Nerede olursan ol Allah'tan sakın; kötülüğün ardından bir iyilik yap ki onu silsin; insanlara güzel ahlakla davran." },
{ tags:["any"], src:"Sahih Muslim 1893",
  ar:"مَنْ دَلَّ عَلَى خَيْرٍ فَلَهُ مِثْلُ أَجْرِ فَاعِلِهِ",
  en:"Whoever guides to something good will have a reward like the one who does it.",
  ur:"جو شخص کسی نیکی کی طرف رہنمائی کرے اسے اس نیکی کرنے والے کے برابر اجر ملتا ہے۔",
  tr:"Kim bir hayra vesile olursa, onu yapan kimsenin ecri gibi ecir alır." },
{ tags:["any"], src:"Sahih Muslim 1631",
  ar:"إِذَا مَاتَ ابْنُ آدَمَ انْقَطَعَ عَمَلُهُ إِلَّا مِنْ ثَلَاثٍ: صَدَقَةٍ جَارِيَةٍ، أَوْ عِلْمٍ يُنْتَفَعُ بِهِ، أَوْ وَلَدٍ صَالِحٍ يَدْعُو لَهُ",
  en:"When a person dies, his deeds end except three: ongoing charity, beneficial knowledge, or a righteous child who prays for him.",
  ur:"جب انسان مر جاتا ہے تو اس کے اعمال منقطع ہو جاتے ہیں سوائے تین کے: صدقہ جاریہ، ایسا علم جس سے نفع اٹھایا جائے، یا نیک اولاد جو اس کے لیے دعا کرے۔",
  tr:"İnsan ölünce ameli kesilir; ancak üç şey hariç: sürekli sadaka, faydalanılan ilim ve kendisine dua eden hayırlı evlat." },
{ tags:["any"], src:"Sunan at-Tirmidhi 3383 (Hasan)",
  ar:"أَفْضَلُ الذِّكْرِ لَا إِلَهَ إِلَّا اللَّهُ، وَأَفْضَلُ الدُّعَاءِ الْحَمْدُ لِلَّهِ",
  en:"The best remembrance is 'La ilaha illallah' and the best supplication is 'Alhamdulillah'.",
  ur:"سب سے افضل ذکر «لا الہ الا اللہ» ہے اور سب سے افضل دعا «الحمد للہ» ہے۔",
  tr:"Zikrin en faziletlisi 'Lâ ilâhe illallah', duanın en faziletlisi ise 'Elhamdülillah'tır." },
{ tags:["any"], src:"Sahih al-Bukhari 2442 · Sahih Muslim 2580",
  ar:"الْمُسْلِمُ أَخُو الْمُسْلِمِ، لَا يَظْلِمُهُ وَلَا يُسْلِمُهُ",
  en:"A Muslim is the brother of a Muslim: he does not wrong him nor abandon him.",
  ur:"مسلمان مسلمان کا بھائی ہے، نہ اس پر ظلم کرتا ہے اور نہ اسے بے یار و مددگار چھوڑتا ہے۔",
  tr:"Müslüman, Müslüman'ın kardeşidir; ona zulmetmez ve onu yalnız bırakmaz." },
{ tags:["any"], src:"Sunan at-Tirmidhi 1162 (Hasan Sahih)",
  ar:"أَكْمَلُ الْمُؤْمِنِينَ إِيمَانًا أَحْسَنُهُمْ خُلُقًا",
  en:"The believers with the most complete faith are those with the best character.",
  ur:"ایمان میں سب سے کامل مومن وہ ہیں جو اخلاق میں سب سے اچھے ہوں۔",
  tr:"Mü'minlerin imanca en olgunu, ahlakça en güzel olanıdır." },
{ tags:["any"], src:"Sunan at-Tirmidhi 2002 (Sahih)",
  ar:"مَا مِنْ شَيْءٍ أَثْقَلُ فِي مِيزَانِ الْمُؤْمِنِ يَوْمَ الْقِيَامَةِ مِنْ خُلُقٍ حَسَنٍ",
  en:"Nothing is heavier on the believer's scale on the Day of Resurrection than good character.",
  ur:"قیامت کے دن مومن کے میزان میں حسنِ اخلاق سے زیادہ بھاری کوئی چیز نہیں ہوگی۔",
  tr:"Kıyamet günü mü'minin terazisinde güzel ahlaktan daha ağır bir şey yoktur." },
{ tags:["any"], src:"Sunan at-Tirmidhi 2910 (Hasan Sahih)",
  ar:"مَنْ قَرَأَ حَرْفًا مِنْ كِتَابِ اللَّهِ فَلَهُ بِهِ حَسَنَةٌ، وَالْحَسَنَةُ بِعَشْرِ أَمْثَالِهَا",
  en:"Whoever recites a letter of the Book of Allah earns a good deed, and each good deed is multiplied by ten.",
  ur:"جو شخص کتاب اللہ کا ایک حرف پڑھے اسے ایک نیکی ملتی ہے اور ہر نیکی دس گنا ہوتی ہے۔",
  tr:"Kim Allah'ın Kitabı'ndan bir harf okursa ona bir sevap vardır; her sevap da on katıyla verilir." },
{ tags:["any"], src:"Sahih al-Bukhari 8 · Sahih Muslim 16",
  ar:"بُنِيَ الْإِسْلَامُ عَلَى خَمْسٍ: شَهَادَةِ أَنْ لَا إِلَهَ إِلَّا اللَّهُ وَأَنَّ مُحَمَّدًا رَسُولُ اللَّهِ، وَإِقَامِ الصَّلَاةِ، وَإِيتَاءِ الزَّكَاةِ، وَحَجِّ الْبَيْتِ، وَصَوْمِ رَمَضَانَ",
  en:"Islam is built on five: testifying that there is no god but Allah and Muhammad is His Messenger, establishing prayer, giving zakat, Hajj to the House, and fasting Ramadan.",
  ur:"اسلام کی بنیاد پانچ چیزوں پر ہے: اس بات کی گواہی کہ اللہ کے سوا کوئی معبود نہیں اور محمد ﷺ اللہ کے رسول ہیں، نماز قائم کرنا، زکوٰۃ دینا، بیت اللہ کا حج کرنا اور رمضان کے روزے رکھنا۔",
  tr:"İslam beş şey üzerine kurulmuştur: Allah'tan başka ilah olmadığına ve Muhammed'in O'nun elçisi olduğuna şahitlik etmek, namaz kılmak, zekât vermek, Beytullah'ı hacceylemek ve Ramazan orucunu tutmak." },
{ tags:["any"], src:"Sahih Muslim 233",
  ar:"الصَّلَوَاتُ الْخَمْسُ، وَالْجُمُعَةُ إِلَى الْجُمُعَةِ، وَرَمَضَانُ إِلَى رَمَضَانَ، مُكَفِّرَاتٌ مَا بَيْنَهُنَّ إِذَا اجْتَنَبَ الْكَبَائِرَ",
  en:"The five daily prayers, Friday to Friday, and Ramadan to Ramadan are expiation for what is between them, as long as major sins are avoided.",
  ur:"پانچ نمازیں، جمعہ سے جمعہ اور رمضان سے رمضان، ان کے درمیان ہونے والے گناہوں کا کفارہ ہیں بشرطیکہ کبیرہ گناہوں سے بچا جائے۔",
  tr:"Beş vakit namaz, cumadan cumaya, ramazandan ramazana, büyük günahlardan kaçınıldığı sürece aralarındaki günahlara kefarettir." },
{ tags:["any"], src:"Sahih al-Bukhari 574 · Sahih Muslim 635",
  ar:"مَنْ صَلَّى الْبَرْدَيْنِ دَخَلَ الْجَنَّةَ",
  en:"Whoever prays the two cool prayers (Fajr and Asr) will enter Paradise.",
  ur:"جس نے دو ٹھنڈی نمازیں (فجر اور عصر) پڑھیں وہ جنت میں داخل ہوگا۔",
  tr:"Kim iki serin vakit namazını (sabah ve ikindi) kılarsa cennete girer." },
{ tags:["any"], src:"Sahih al-Bukhari 52 · Sahih Muslim 1599",
  ar:"أَلَا وَإِنَّ فِي الْجَسَدِ مُضْغَةً إِذَا صَلَحَتْ صَلَحَ الْجَسَدُ كُلُّهُ، وَإِذَا فَسَدَتْ فَسَدَ الْجَسَدُ كُلُّهُ، أَلَا وَهِيَ الْقَلْبُ",
  en:"Indeed, in the body there is a piece of flesh: if it is sound the whole body is sound, and if it is corrupt the whole body is corrupt. Indeed, it is the heart.",
  ur:"سنو! جسم میں گوشت کا ایک لوتھڑا ہے، اگر وہ درست ہو تو سارا جسم درست رہتا ہے اور اگر وہ بگڑ جائے تو سارا جسم بگڑ جاتا ہے۔ سنو! وہ دل ہے۔",
  tr:"Dikkat edin! Vücutta bir et parçası vardır; o salih olursa bütün vücut salih olur, o bozulursa bütün vücut bozulur. İşte o, kalptir." },
{ tags:["any"], src:"Sahih al-Bukhari 6416",
  ar:"كُنْ فِي الدُّنْيَا كَأَنَّكَ غَرِيبٌ أَوْ عَابِرُ سَبِيلٍ",
  en:"Be in this world as if you were a stranger or a traveller.",
  ur:"دنیا میں ایسے رہو گویا تم اجنبی ہو یا راستہ چلنے والے مسافر۔",
  tr:"Dünyada sanki bir garip ya da yolcu gibi ol." },
{ tags:["any"], src:"Sahih al-Bukhari 6412",
  ar:"نِعْمَتَانِ مَغْبُونٌ فِيهِمَا كَثِيرٌ مِنَ النَّاسِ: الصِّحَّةُ وَالْفَرَاغُ",
  en:"There are two blessings that many people lose out on: health and free time.",
  ur:"دو نعمتیں ایسی ہیں جن میں بہت سے لوگ خسارے میں رہتے ہیں: صحت اور فراغت۔",
  tr:"İki nimet vardır ki insanların çoğu bu ikisinde aldanmıştır: sağlık ve boş vakit." },
];
/* ---------- HADITHS (special days) ---------- */
DB_HADITH.push(
{ tags:["fri"], src:"Sahih Muslim 854",
  ar:"خَيْرُ يَوْمٍ طَلَعَتْ عَلَيْهِ الشَّمْسُ يَوْمُ الْجُمُعَةِ: فِيهِ خُلِقَ آدَمُ، وَفِيهِ أُدْخِلَ الْجَنَّةَ، وَفِيهِ أُخْرِجَ مِنْهَا",
  en:"The best day on which the sun rises is Friday: on it Adam was created, on it he entered Paradise, and on it he was taken out of it.",
  ur:"سب سے بہتر دن جس پر سورج طلوع ہوتا ہے جمعہ کا دن ہے: اسی دن آدمؑ پیدا کیے گئے، اسی دن جنت میں داخل کیے گئے اور اسی دن اس سے نکالے گئے۔",
  tr:"Güneşin doğduğu günlerin en hayırlısı cuma günüdür: Âdem o gün yaratıldı, o gün cennete konuldu ve o gün oradan çıkarıldı." },
{ tags:["fri"], src:"Sahih al-Bukhari 935 · Sahih Muslim 852",
  ar:"إِنَّ فِي الْجُمُعَةِ لَسَاعَةً لَا يُوَافِقُهَا عَبْدٌ مُسْلِمٌ وَهُوَ قَائِمٌ يُصَلِّي يَسْأَلُ اللَّهَ شَيْئًا إِلَّا أَعْطَاهُ إِيَّاهُ",
  en:"On Friday there is an hour in which no Muslim servant stands praying and asks Allah for something except that He gives it to him.",
  ur:"جمعہ میں ایک ایسی گھڑی ہے کہ کوئی مسلمان بندہ اس وقت نماز میں کھڑا اللہ سے کچھ مانگے تو اللہ اسے وہ ضرور عطا فرماتا ہے۔",
  tr:"Cuma gününde öyle bir an vardır ki, bir Müslüman kul namaz kılarken o ana rastlar da Allah'tan bir şey isterse, Allah onu mutlaka verir." },
{ tags:["fri"], src:"Sahih al-Bukhari 879 · Sahih Muslim 846",
  ar:"غُسْلُ يَوْمِ الْجُمُعَةِ وَاجِبٌ عَلَى كُلِّ مُحْتَلِمٍ",
  en:"Taking a bath on Friday is a duty on every adult (who attends Jumu'ah).",
  ur:"جمعہ کے دن غسل کرنا ہر بالغ پر لازم (تاکیدی سنت) ہے۔",
  tr:"Cuma günü yıkanmak, ergenlik çağına gelmiş herkes için gereklidir (müekked sünnettir)." },
{ tags:["fri"], src:"Sunan Abi Dawud 1047 (Sahih)",
  ar:"إِنَّ مِنْ أَفْضَلِ أَيَّامِكُمْ يَوْمَ الْجُمُعَةِ، فَأَكْثِرُوا عَلَيَّ مِنَ الصَّلَاةِ فِيهِ، فَإِنَّ صَلَاتَكُمْ مَعْرُوضَةٌ عَلَيَّ",
  en:"Among the best of your days is Friday, so send many blessings upon me on it, for your blessings are presented to me.",
  ur:"تمہارے بہترین دنوں میں جمعہ کا دن ہے، اس دن مجھ پر کثرت سے درود بھیجا کرو، کیونکہ تمہارا درود مجھ پر پیش کیا جاتا ہے۔",
  tr:"Günlerinizin en faziletlilerinden biri cuma günüdür; o gün bana çokça salât getirin, çünkü salâtınız bana arz edilir." },
{ tags:["fri"], src:"Al-Hakim 2/368 (Sahih — al-Albani)",
  ar:"مَنْ قَرَأَ سُورَةَ الْكَهْفِ يَوْمَ الْجُمُعَةِ أَضَاءَ لَهُ مِنَ النُّورِ مَا بَيْنَ الْجُمُعَتَيْنِ",
  en:"Whoever recites Surah al-Kahf on Friday, a light will shine for him between the two Fridays.",
  ur:"جو شخص جمعہ کے دن سورۃ الکہف پڑھے، اس کے لیے دو جمعوں کے درمیان نور روشن ہو جاتا ہے۔",
  tr:"Kim cuma günü Kehf suresini okursa, iki cuma arasını kaplayan bir nur ona ışık verir." },
{ tags:["ram"], src:"Sahih al-Bukhari 38 · Sahih Muslim 760",
  ar:"مَنْ صَامَ رَمَضَانَ إِيمَانًا وَاحْتِسَابًا غُفِرَ لَهُ مَا تَقَدَّمَ مِنْ ذَنْبِهِ",
  en:"Whoever fasts Ramadan out of faith and seeking reward, his past sins will be forgiven.",
  ur:"جس نے ایمان اور ثواب کی نیت سے رمضان کے روزے رکھے، اس کے پچھلے گناہ معاف کر دیے جاتے ہیں۔",
  tr:"Kim iman ederek ve sevabını Allah'tan umarak Ramazan orucunu tutarsa, geçmiş günahları bağışlanır." },
{ tags:["ram"], src:"Sahih al-Bukhari 1899 · Sahih Muslim 1079",
  ar:"إِذَا دَخَلَ رَمَضَانُ فُتِّحَتْ أَبْوَابُ الْجَنَّةِ، وَغُلِّقَتْ أَبْوَابُ النَّارِ، وَصُفِّدَتِ الشَّيَاطِينُ",
  en:"When Ramadan begins, the gates of Paradise are opened, the gates of Hell are closed, and the devils are chained.",
  ur:"جب رمضان آتا ہے تو جنت کے دروازے کھول دیے جاتے ہیں، جہنم کے دروازے بند کر دیے جاتے ہیں اور شیاطین جکڑ دیے جاتے ہیں۔",
  tr:"Ramazan girdiğinde cennet kapıları açılır, cehennem kapıları kapanır ve şeytanlar zincire vurulur." },
{ tags:["ram"], src:"Sahih al-Bukhari 1904 · Sahih Muslim 1151",
  ar:"لِلصَّائِمِ فَرْحَتَانِ: فَرْحَةٌ عِنْدَ فِطْرِهِ، وَفَرْحَةٌ عِنْدَ لِقَاءِ رَبِّهِ",
  en:"The fasting person has two joys: a joy when he breaks his fast, and a joy when he meets his Lord.",
  ur:"روزہ دار کے لیے دو خوشیاں ہیں: ایک افطار کے وقت اور ایک اپنے رب سے ملاقات کے وقت۔",
  tr:"Oruçlunun iki sevinci vardır: biri orucunu açtığı zamanki sevinci, diğeri Rabbine kavuştuğu zamanki sevinci." },
{ tags:["ram"], src:"Sahih al-Bukhari 1894 · Sahih Muslim 1151",
  ar:"الصِّيَامُ جُنَّةٌ، فَإِذَا كَانَ يَوْمُ صَوْمِ أَحَدِكُمْ فَلَا يَرْفُثْ وَلَا يَصْخَبْ",
  en:"Fasting is a shield; so when one of you is fasting, let him not speak obscenely or shout.",
  ur:"روزہ ڈھال ہے، لہٰذا جب تم میں سے کسی کا روزہ ہو تو نہ فحش بات کرے اور نہ شور مچائے۔",
  tr:"Oruç bir kalkandır. Biriniz oruçlu olduğu gün kötü söz söylemesin ve bağırıp çağırmasın." },
{ tags:["ram"], src:"Sunan Abi Dawud 2357 (Hasan)",
  ar:"ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ",
  en:"The thirst has gone, the veins are moistened, and the reward is confirmed, if Allah wills. (Said when breaking the fast.)",
  ur:"پیاس بجھ گئی، رگیں تر ہو گئیں اور اجر ان شاء اللہ ثابت ہو گیا۔ (افطار کے وقت کی دعا)",
  tr:"Susuzluk gitti, damarlar ıslandı ve inşallah ecir sabit oldu. (İftar duası)" },
{ tags:["laylat"], src:"Sahih al-Bukhari 1901 · Sahih Muslim 760",
  ar:"مَنْ قَامَ لَيْلَةَ الْقَدْرِ إِيمَانًا وَاحْتِسَابًا غُفِرَ لَهُ مَا تَقَدَّمَ مِنْ ذَنْبِهِ",
  en:"Whoever stands in prayer on Laylat al-Qadr out of faith and seeking reward, his past sins will be forgiven.",
  ur:"جو شخص ایمان اور ثواب کی نیت سے شبِ قدر میں قیام کرے، اس کے پچھلے گناہ معاف کر دیے جاتے ہیں۔",
  tr:"Kim iman ederek ve sevabını umarak Kadir Gecesi'ni ibadetle geçirirse, geçmiş günahları bağışlanır." },
{ tags:["laylat"], src:"Sunan at-Tirmidhi 3513 · Sunan Ibn Majah 3850 (Sahih)",
  ar:"اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي",
  en:"O Allah, You are Most Forgiving and You love forgiveness, so forgive me. (The Prophet taught this to Aisha for Laylat al-Qadr.)",
  ur:"اے اللہ! تو بہت معاف کرنے والا ہے، معافی کو پسند کرتا ہے، پس مجھے معاف فرما دے۔ (نبی ﷺ نے شبِ قدر کے لیے عائشہؓ کو یہ دعا سکھائی)",
  tr:"Allah'ım! Sen çok affedicisin, affı seversin; beni de affet. (Peygamberimiz bunu Kadir Gecesi için Hz. Aişe'ye öğretti.)" },
{ tags:["laylat"], src:"Sahih al-Bukhari 2017",
  ar:"تَحَرَّوْا لَيْلَةَ الْقَدْرِ فِي الْوِتْرِ مِنَ الْعَشْرِ الْأَوَاخِرِ مِنْ رَمَضَانَ",
  en:"Seek Laylat al-Qadr in the odd nights of the last ten nights of Ramadan.",
  ur:"شبِ قدر کو رمضان کے آخری عشرے کی طاق راتوں میں تلاش کرو۔",
  tr:"Kadir Gecesi'ni Ramazan'ın son on gününün tek gecelerinde arayın." },
{ tags:["eidf","eida"], src:"Sahih al-Bukhari 952 · Sahih Muslim 892",
  ar:"إِنَّ لِكُلِّ قَوْمٍ عِيدًا، وَهَذَا عِيدُنَا",
  en:"Every people have a festival, and this is our festival.",
  ur:"ہر قوم کی ایک عید ہوتی ہے اور یہ ہماری عید ہے۔",
  tr:"Her milletin bir bayramı vardır; bu da bizim bayramımızdır." },
{ tags:["eidf"], src:"Sunan Abi Dawud 1609 (Hasan)",
  ar:"فَرَضَ رَسُولُ اللَّهِ ﷺ زَكَاةَ الْفِطْرِ طُهْرَةً لِلصَّائِمِ مِنَ اللَّغْوِ وَالرَّفَثِ وَطُعْمَةً لِلْمَسَاكِينِ",
  en:"The Messenger of Allah ﷺ made Zakat al-Fitr obligatory as a purification for the fasting person from idle talk and obscenity, and as food for the poor.",
  ur:"رسول اللہ ﷺ نے صدقۂ فطر کو روزے دار کے لیے لغو اور فحش باتوں سے پاکیزگی اور مساکین کے لیے خوراک کے طور پر فرض کیا۔",
  tr:"Allah'ın Resulü ﷺ fıtır sadakasını, oruçluyu boş ve kötü sözlerden temizlemek ve yoksullara yiyecek olmak üzere farz kıldı." },
{ tags:["eida"], src:"Sahih Muslim 1141",
  ar:"أَيَّامُ التَّشْرِيقِ أَيَّامُ أَكْلٍ وَشُرْبٍ وَذِكْرٍ لِلَّهِ",
  en:"The days of Tashreeq are days of eating, drinking and remembering Allah.",
  ur:"ایامِ تشریق کھانے پینے اور اللہ کے ذکر کے دن ہیں۔",
  tr:"Teşrik günleri yeme, içme ve Allah'ı zikretme günleridir." },
{ tags:["dhh"], src:"Sahih al-Bukhari 969",
  ar:"مَا الْعَمَلُ فِي أَيَّامٍ أَفْضَلَ مِنْهَا فِي هَذِهِ",
  en:"There are no days in which good deeds are better than in these (the first ten days of Dhul-Hijjah).",
  ur:"کسی دن کا نیک عمل ان دنوں (ذوالحجہ کے پہلے دس دن) کے عمل سے افضل نہیں۔",
  tr:"Hiçbir günde yapılan amel, bu günlerde (Zilhicce'nin ilk on günü) yapılandan daha faziletli değildir." },
{ tags:["arafah"], src:"Sahih Muslim 1162",
  ar:"صِيَامُ يَوْمِ عَرَفَةَ أَحْتَسِبُ عَلَى اللَّهِ أَنْ يُكَفِّرَ السَّنَةَ الَّتِي قَبْلَهُ وَالسَّنَةَ الَّتِي بَعْدَهُ",
  en:"Fasting the Day of Arafah, I hope from Allah, will expiate the sins of the year before it and the year after it.",
  ur:"عرفہ کے دن کا روزہ، مجھے اللہ سے امید ہے کہ اس سے پچھلے اور اگلے سال کے گناہوں کا کفارہ بن جائے گا۔",
  tr:"Arefe günü orucunun, ondan önceki ve sonraki yılın günahlarına kefaret olacağını Allah'tan umarım." },
{ tags:["arafah"], src:"Sunan at-Tirmidhi 3585 (Hasan)",
  ar:"خَيْرُ الدُّعَاءِ دُعَاءُ يَوْمِ عَرَفَةَ، وَخَيْرُ مَا قُلْتُ أَنَا وَالنَّبِيُّونَ مِنْ قَبْلِي: لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ",
  en:"The best supplication is the supplication of the Day of Arafah, and the best of what I and the prophets before me have said is: 'La ilaha illallahu wahdahu la sharika lah.'",
  ur:"بہترین دعا یومِ عرفہ کی دعا ہے، اور بہترین بات جو میں نے اور مجھ سے پہلے انبیاء نے کہی: «لا الہ الا اللہ وحدہ لا شریک لہ»۔",
  tr:"Duaların en hayırlısı Arefe günü duasıdır. Benim ve benden önceki peygamberlerin söylediği sözlerin en hayırlısı: 'Lâ ilâhe illallahü vahdehû lâ şerîke leh'tir." },
{ tags:["ashura"], src:"Sahih Muslim 1162",
  ar:"صِيَامُ يَوْمِ عَاشُورَاءَ أَحْتَسِبُ عَلَى اللَّهِ أَنْ يُكَفِّرَ السَّنَةَ الَّتِي قَبْلَهُ",
  en:"Fasting the Day of Ashura, I hope from Allah, will expiate the sins of the previous year.",
  ur:"عاشوراء کے دن کا روزہ، مجھے اللہ سے امید ہے کہ پچھلے سال کے گناہوں کا کفارہ بن جائے گا۔",
  tr:"Âşûrâ günü orucunun, geçen yılın günahlarına kefaret olacağını Allah'tan umarım." }
);
/* ---------- AYAHS  [surah, ayah, tags] ---------- */
const DB_AYAH = [
 [2,152],[2,153],[2,186],[2,255],[2,286],[2,45],[2,201],[3,8],[3,139],[3,159],[3,173],[3,185],
 [7,56],[13,28],[14,7],[16,97],[17,80],[20,25],[20,114],[21,87],[25,74],[29,45],[29,69],[33,41],
 [39,10],[39,53],[40,60],[41,34],[49,10],[49,13],[51,56],[59,18],[64,11],[65,2],[65,3],[93,5],[94,5],[94,6],
 [62,9,"fri"],[62,10,"fri"],[33,56,"fri"],[18,10,"fri"],[18,110,"fri"],
 [2,183,"ram"],[2,184,"ram"],[2,185,"ram eidf"],[2,186,"ram laylat"],[44,3,"ram laylat"],
 [97,1,"laylat ram"],[97,2,"laylat ram"],[97,3,"laylat ram"],
 [87,14,"eidf"],[87,15,"eidf"],[10,58,"eidf"],
 [22,37,"eida"],[108,2,"eida"],[2,203,"eida dhh"],[22,28,"eida dhh"],[22,27,"dhh arafah"],
 [5,3,"arafah"],[2,199,"arafah"],
 [20,80,"ashura"],[2,50,"ashura"]
].map((x) => ({ s: x[0], a: x[1], tags: x[2] ? x[2].split(" ") : ["any"] }));
/* ---------- RECOMMENDED RECITATIONS ---------- */
const DB_REC = {
 ikhlas:{ n:112, chip:"Sunnah", tag:{en:"Equals a third of the Qur'an", ur:"ایک تہائی قرآن کے برابر", tr:"Kur'an'ın üçte birine denktir"},
   v:{en:"Surah al-Ikhlas is equal to a third of the Qur'an. Reciting it with al-Falaq and an-Nas three times in the morning and evening will suffice you against everything.",
      ur:"سورۃ الاخلاص تہائی قرآن کے برابر ہے۔ اسے سورۃ الفلق اور سورۃ الناس کے ساتھ صبح اور شام تین تین بار پڑھنا ہر چیز سے کفایت کرتا ہے۔",
      tr:"İhlâs suresi Kur'an'ın üçte birine denktir. Felak ve Nâs sureleriyle birlikte sabah akşam üçer defa okumak, sizi her şeye karşı yeter." },
   src:"Sahih al-Bukhari 5013 · Sunan Abi Dawud 5082 (Hasan)" },
 falaq:{ n:113, chip:"Sunnah", tag:{en:"Protection morning and evening", ur:"صبح و شام حفاظت", tr:"Sabah akşam korunma"},
   v:{en:"Recite Qul Huwa Allahu Ahad and the two Mu'awwidhat (al-Falaq and an-Nas) three times when you reach the evening and the morning; they will suffice you against everything.",
      ur:"صبح اور شام تین بار «قل ھو اللہ احد» اور معوذتین (الفلق اور الناس) پڑھو، یہ ہر چیز سے تمہیں کافی ہو جائیں گی۔",
      tr:"Akşama ve sabaha erdiğinde üç defa İhlâs, Felak ve Nâs surelerini oku; bunlar seni her şeye karşı yeter." },
   src:"Sunan Abi Dawud 5082 · Sunan at-Tirmidhi 3575 (Hasan)" },
 nas:{ n:114, chip:"Sunnah", tag:{en:"Seeking refuge in Allah", ur:"اللہ کی پناہ", tr:"Allah'a sığınma"},
   v:{en:"Verses were revealed tonight the like of which has never been seen: 'Qul a'udhu bi rabbil-falaq' and 'Qul a'udhu bi rabbin-nas'.",
      ur:"آج رات ایسی آیات نازل ہوئی ہیں جن جیسی کبھی نہیں دیکھی گئیں: «قل اعوذ برب الفلق» اور «قل اعوذ برب الناس»۔",
      tr:"Bu gece benzeri görülmemiş âyetler indirildi: 'Kul eûzü bi rabbil-felak' ve 'Kul eûzü bi rabbin-nâs'." },
   src:"Sahih Muslim 814" },
 kursi:{ custom:true, ar:"آيَةُ الْكُرْسِيّ", title:"Āyat al-Kursī", count:1, chip:"Sunnah", tag:{en:"Surah al-Baqarah 2:255", ur:"سورۃ البقرہ ۲:۲۵۵", tr:"Bakara 2:255"},
   v:{en:"Whoever recites Ayat al-Kursi after every obligatory prayer, nothing prevents him from entering Paradise except death.",
      ur:"جو شخص ہر فرض نماز کے بعد آیت الکرسی پڑھے، اسے جنت میں داخل ہونے سے موت کے سوا کوئی چیز نہیں روکتی۔",
      tr:"Kim her farz namazdan sonra Âyetü'l-Kürsî'yi okursa, onu cennete girmekten ölümden başka bir şey alıkoymaz." },
   src:"An-Nasa'i, as-Sunan al-Kubra 9848 (Sahih — al-Albani)" },
 istighfar:{ custom:true, ar:"سَيِّدُ الِاسْتِغْفَار", title:"Sayyid al-Istighfār", count:1, chip:"Sunnah", tag:{en:"The master of seeking forgiveness", ur:"استغفار کا سردار", tr:"İstiğfarın efendisi"},
   v:{en:"Whoever says it during the day with firm faith and dies that day before evening is among the people of Paradise; and whoever says it at night with firm faith and dies before morning is likewise.",
      ur:"جو شخص دن میں یقین کے ساتھ اسے پڑھے اور شام سے پہلے مر جائے وہ جنتی ہے، اور جو رات میں یقین کے ساتھ پڑھے اور صبح سے پہلے مر جائے وہ بھی جنتی ہے۔",
      tr:"Kim gündüz bunu kesin bir inançla okur ve akşamdan önce ölürse cennetliktir; kim gece okur ve sabahtan önce ölürse o da cennetliktir." },
   src:"Sahih al-Bukhari 6306" },
 baqara_end:{ custom:true, ar:"خَوَاتِيمُ سُورَةِ الْبَقَرَة", title:"Last two verses of Al-Baqarah", count:2, chip:"Sunnah", tag:{en:"Āmana ar-Rasūl · 2:285–286", ur:"آمن الرسول · ۲:۲۸۵–۲۸۶", tr:"Âmener-Resûl · 2:285–286"},
   v:{en:"Whoever recites the last two verses of Surat al-Baqarah at night, they will suffice him.",
      ur:"جو شخص رات کو سورۃ البقرہ کی آخری دو آیات پڑھ لے، وہ اس کے لیے کافی ہو جاتی ہیں۔",
      tr:"Kim geceleyin Bakara suresinin son iki âyetini okursa, bu iki âyet ona yeter." },
   src:"Sahih al-Bukhari 5009 · Sahih Muslim 807" },
 mulk:{ n:67, chip:"Sunnah", tag:{en:"The protector", ur:"نجات دینے والی", tr:"Koruyucu sure"},
   v:{en:"There is a surah of thirty verses that intercedes for its reciter until he is forgiven: Tabarak alladhi bi-yadihi al-mulk.",
      ur:"قرآن میں تیس آیات کی ایک سورت ہے جو اپنے پڑھنے والے کی سفارش کرتی رہتی ہے یہاں تک کہ اسے بخش دیا جائے: «تبارک الذی بیدہ الملک»۔",
      tr:"Kur'an'da otuz âyetlik bir sure vardır; okuyanı bağışlanıncaya kadar şefaat eder: Tebârekellezî." },
   src:"Sunan Abi Dawud 1400 · Sunan at-Tirmidhi 2891 (Hasan)" },
 sajdah_sleep:{ n:32, chip:"Sunnah", tag:{en:"Before sleeping", ur:"سونے سے پہلے", tr:"Uyumadan önce"},
   v:{en:"The Prophet ﷺ would not sleep until he had recited Alif-Lam-Mim Tanzil (as-Sajdah) and Tabarak alladhi bi-yadihi al-mulk (al-Mulk).",
      ur:"نبی ﷺ اس وقت تک نہ سوتے جب تک «الم تنزیل» (السجدہ) اور «تبارک الذی بیدہ الملک» (الملک) نہ پڑھ لیتے۔",
      tr:"Peygamberimiz ﷺ, Elif-Lâm-Mîm Tenzîl (Secde) ve Tebârekellezî (Mülk) surelerini okumadan uyumazdı." },
   src:"Sunan at-Tirmidhi 3404 (Sahih — al-Albani)" },
 kahf:{ n:18, chip:"Friday", tag:{en:"A light between two Fridays", ur:"دو جمعوں کے درمیان نور", tr:"İki cuma arası nur"},
   v:{en:"Whoever recites Surah al-Kahf on Friday, a light will shine for him between the two Fridays.",
      ur:"جو شخص جمعہ کے دن سورۃ الکہف پڑھے، اس کے لیے دو جمعوں کے درمیان نور روشن ہو جاتا ہے۔",
      tr:"Kim cuma günü Kehf suresini okursa, iki cuma arasını kaplayan bir nur ona ışık verir." },
   src:"Al-Hakim 2/368 (Sahih — al-Albani)" },
 sajdah_fri:{ n:32, chip:"Sunnah", tag:{en:"Recited in Friday Fajr", ur:"جمعہ کی فجر میں", tr:"Cuma sabahında"},
   v:{en:"On Friday in the Fajr prayer the Prophet ﷺ used to recite 'Alif-Lam-Mim Tanzil' (as-Sajdah) and 'Hal ata 'alal-insan' (al-Insan).",
      ur:"نبی ﷺ جمعہ کے دن فجر میں «الم تنزیل» (السجدہ) اور «ھل اتی علی الانسان» (الانسان) پڑھا کرتے تھے۔",
      tr:"Peygamberimiz ﷺ cuma günü sabah namazında Secde ve İnsan surelerini okurdu." },
   src:"Sahih al-Bukhari 891 · Sahih Muslim 880" },
 jumuah:{ n:62, chip:"Sunnah", tag:{en:"The Friday surah", ur:"جمعہ کی سورت", tr:"Cuma suresi"},
   v:{en:"The Prophet ﷺ used to recite Surah al-Jumu'ah and Surah al-Munafiqun in the Friday prayer.",
      ur:"نبی ﷺ جمعہ کی نماز میں سورۃ الجمعہ اور سورۃ المنافقون پڑھا کرتے تھے۔",
      tr:"Peygamberimiz ﷺ cuma namazında Cuma ve Münâfikûn surelerini okurdu." },
   src:"Sahih Muslim 877" },
 salawat:{ custom:true, ar:"الصَّلَاةُ عَلَى النَّبِيِّ ﷺ", title:"Ṣalāt upon the Prophet ﷺ", count:0, chip:"Sunnah", tag:{en:"Allāhumma ṣalli 'alā Muḥammad", ur:"اللہم صل علی محمد", tr:"Allâhümme salli alâ Muhammed"},
   v:{en:"Whoever sends blessings upon me once, Allah will send blessings upon him ten times.",
      ur:"جو مجھ پر ایک مرتبہ درود بھیجے، اللہ اس پر دس رحمتیں نازل فرماتا ہے۔",
      tr:"Kim bana bir defa salât okursa, Allah ona on defa salât eder." },
   src:"Sahih Muslim 408" },
 baqarah:{ n:2, chip:"Sunnah", tag:{en:"Blessing in reciting it", ur:"اس کی تلاوت میں برکت", tr:"Okumasında bereket var"},
   v:{en:"Recite Surah al-Baqarah, for taking it up is a blessing, leaving it is a loss, and the sorcerers cannot withstand it.",
      ur:"سورۃ البقرہ پڑھا کرو، کیونکہ اسے لینا برکت ہے اور چھوڑ دینا حسرت ہے، اور باطل پرست اس کی طاقت نہیں رکھتے۔",
      tr:"Bakara suresini okuyun; çünkü onu almak bereket, terk etmek hasrettir; bâtıl ehli ona güç yetiremez." },
   src:"Sahih Muslim 804" },
 imran:{ n:3, chip:"Sunnah", tag:{en:"The two radiant surahs", ur:"دو روشن سورتیں", tr:"İki nurlu sure"},
   v:{en:"Recite the two radiant ones, al-Baqarah and Al 'Imran: on the Day of Resurrection they will come like two clouds, shading their reciters.",
      ur:"دو روشن سورتیں، البقرہ اور آل عمران پڑھا کرو، قیامت کے دن یہ دو بادلوں کی طرح آئیں گی اور اپنے پڑھنے والوں پر سایہ کریں گی۔",
      tr:"İki nurlu sureyi, Bakara ve Âl-i İmrân'ı okuyun; kıyamet günü iki bulut gibi gelip okuyanlarına gölge yapacaklar." },
   src:"Sahih Muslim 804–805" },
 quran_intercede:{ custom:true, ar:"تِلَاوَةُ الْقُرْآنِ فِي رَمَضَان", title:"Recite the Qur'an this Ramadan", count:0, chip:"Sunnah", tag:{en:"Fasting and the Qur'an intercede", ur:"روزہ اور قرآن سفارش کریں گے", tr:"Oruç ve Kur'an şefaat eder"},
   v:{en:"Fasting and the Qur'an will intercede for the servant on the Day of Resurrection. Fasting will say: 'I prevented him from food and desire, so let me intercede for him.' The Qur'an will say: 'I prevented him from sleep at night, so let me intercede for him.' And their intercession will be accepted.",
      ur:"روزہ اور قرآن قیامت کے دن بندے کی سفارش کریں گے۔ روزہ کہے گا: میں نے اسے کھانے اور خواہش سے روکا، میری سفارش قبول کر۔ قرآن کہے گا: میں نے اسے رات کو سونے سے روکا، میری سفارش قبول کر۔ پس دونوں کی سفارش قبول کی جائے گی۔",
      tr:"Oruç ve Kur'an kıyamet günü kul için şefaat eder. Oruç: 'Onu yemekten ve şehvetten alıkoydum' der; Kur'an: 'Onu geceleyin uykudan alıkoydum' der. İkisinin şefaati kabul edilir." },
   src:"Musnad Ahmad 6626 (Sahih — al-Albani)" },
 dua_iftar:{ custom:true, ar:"دُعَاءُ الْإِفْطَار", title:"Du'ā at breaking the fast", count:1, chip:"Sunnah", tag:{en:"Dhahaba aẓ-ẓama'u…", ur:"ذھب الظمأ…", tr:"Zehebe'z-zame'u…"},
   v:{en:"When the Prophet ﷺ broke his fast he would say: 'Dhahaba az-zama'u wa'btallatil-'uruqu wa thabatal-ajru in sha Allah' — The thirst has gone, the veins are moistened and the reward is confirmed, if Allah wills.",
      ur:"نبی ﷺ جب افطار فرماتے تو کہتے: «ذھب الظمأ وابتلت العروق وثبت الاجر ان شاء اللہ» — پیاس بجھ گئی، رگیں تر ہو گئیں اور ان شاء اللہ اجر ثابت ہو گیا۔",
      tr:"Peygamberimiz ﷺ orucunu açtığında şöyle derdi: 'Zehebe'z-zame'u veb'tellethil-urûku ve sebetel-ecru inşaallah' — Susuzluk gitti, damarlar ıslandı, inşallah ecir sabit oldu." },
   src:"Sunan Abi Dawud 2357 (Hasan)" },
 qiyam:{ custom:true, ar:"قِيَامُ رَمَضَان", title:"Qiyām of Ramadan (Tarāwīḥ)", count:0, chip:"Sunnah", tag:{en:"Night prayer in Ramadan", ur:"رمضان کی رات کی نماز", tr:"Ramazan gece namazı"},
   v:{en:"Whoever stands in prayer during Ramadan out of faith and seeking reward, his past sins will be forgiven.",
      ur:"جو شخص ایمان اور ثواب کی نیت سے رمضان میں قیام کرے، اس کے پچھلے گناہ معاف کر دیے جاتے ہیں۔",
      tr:"Kim iman ederek ve sevabını umarak Ramazan'da kıyam ederse, geçmiş günahları bağışlanır." },
   src:"Sahih al-Bukhari 37 · Sahih Muslim 759" },
 qadr:{ n:97, chip:"Sunnah", tag:{en:"Better than a thousand months", ur:"ہزار مہینوں سے بہتر", tr:"Bin aydan hayırlı"},
   v:{en:"The Night of Decree is better than a thousand months (97:3). Whoever stands in prayer on it out of faith and seeking reward, his past sins will be forgiven.",
      ur:"شبِ قدر ہزار مہینوں سے بہتر ہے (۹۷:۳)۔ جو شخص ایمان اور ثواب کی نیت سے اس رات قیام کرے، اس کے پچھلے گناہ معاف کر دیے جاتے ہیں۔",
      tr:"Kadir Gecesi bin aydan hayırlıdır (97:3). Kim iman ederek ve sevabını umarak o gece kıyam ederse, geçmiş günahları bağışlanır." },
   src:"Qur'an 97:3 · Sahih al-Bukhari 1901" },
 dua_qadr:{ custom:true, ar:"دُعَاءُ لَيْلَةِ الْقَدْر", title:"Du'ā of Laylat al-Qadr", count:1, chip:"Sunnah", tag:{en:"Allāhumma innaka 'afuwwun…", ur:"اللہم انک عفو…", tr:"Allâhümme inneke afüvvün…"},
   v:{en:"Aisha asked: 'If I find Laylat al-Qadr, what should I say?' He ﷺ said: 'Say: Allahumma innaka 'afuwwun tuhibbul-'afwa fa'fu 'anni — O Allah, You are Most Forgiving and love forgiveness, so forgive me.'",
      ur:"عائشہؓ نے پوچھا: اگر مجھے شبِ قدر مل جائے تو کیا کہوں؟ آپ ﷺ نے فرمایا: کہو «اللہم انک عفو تحب العفو فاعف عنی» — اے اللہ! تو معاف کرنے والا ہے، معافی کو پسند کرتا ہے، پس مجھے معاف کر دے۔",
      tr:"Hz. Âişe: 'Kadir Gecesi'ne rastlarsam ne diyeyim?' diye sordu. Peygamberimiz ﷺ: 'De ki: Allâhümme inneke afüvvün tühıbbü'l-afve fa'fu annî' buyurdu." },
   src:"Sunan at-Tirmidhi 3513 · Sunan Ibn Majah 3850 (Sahih)" },
 ala:{ n:87, chip:"Sunnah", tag:{en:"Recited in the Eid prayer", ur:"عید کی نماز میں", tr:"Bayram namazında"},
   v:{en:"In the two Eids and on Friday the Prophet ﷺ used to recite 'Sabbih isma rabbikal-A'la' and 'Hal ataka hadithul-Ghashiyah'.",
      ur:"نبی ﷺ دونوں عیدوں اور جمعہ میں «سبح اسم ربک الاعلی» اور «ھل اتاک حدیث الغاشیہ» پڑھا کرتے تھے۔",
      tr:"Peygamberimiz ﷺ iki bayramda ve cuma günü A'lâ ve Gâşiye surelerini okurdu." },
   src:"Sahih Muslim 878" },
 ghashiyah:{ n:88, chip:"Sunnah", tag:{en:"Recited in the Eid prayer", ur:"عید کی نماز میں", tr:"Bayram namazında"},
   v:{en:"In the two Eids and on Friday the Prophet ﷺ used to recite 'Sabbih isma rabbikal-A'la' and 'Hal ataka hadithul-Ghashiyah'.",
      ur:"نبی ﷺ دونوں عیدوں اور جمعہ میں «سبح اسم ربک الاعلی» اور «ھل اتاک حدیث الغاشیہ» پڑھا کرتے تھے۔",
      tr:"Peygamberimiz ﷺ iki bayramda ve cuma günü A'lâ ve Gâşiye surelerini okurdu." },
   src:"Sahih Muslim 878" },
 qaf:{ n:50, chip:"Sunnah", tag:{en:"Also recited in Eid", ur:"عید میں بھی", tr:"Bayramda da okunurdu"},
   v:{en:"The Prophet ﷺ used to recite Surah Qaf in the first rak'ah and Surah al-Qamar in the second in the Eid prayers.",
      ur:"نبی ﷺ عید کی نماز میں پہلی رکعت میں سورۃ ق اور دوسری میں سورۃ القمر پڑھا کرتے تھے۔",
      tr:"Peygamberimiz ﷺ bayram namazlarında birinci rekâtta Kâf, ikinci rekâtta Kamer suresini okurdu." },
   src:"Sahih Muslim 891" },
 takbir:{ custom:true, ar:"تَكْبِيرُ الْعِيد", title:"Takbīr of Eid", count:0, chip:"Sunnah", tag:{en:"Allāhu akbar, Allāhu akbar…", ur:"اللہ اکبر، اللہ اکبر…", tr:"Allâhü ekber, Allâhü ekber…"},
   v:{en:"'…so that you complete the period and glorify Allah for having guided you, and perhaps you will be grateful.'",
      ur:"«…تاکہ تم گنتی پوری کرو اور اللہ کی بڑائی بیان کرو کہ اس نے تمہیں ہدایت دی اور تاکہ تم شکر کرو۔»",
      tr:"'…sayıyı tamamlamanız ve size doğru yolu göstermesine karşılık Allah'ı yüceltmeniz içindir; umulur ki şükredersiniz.'" },
   src:"Qur'an 2:185" },
 dua_arafah:{ custom:true, ar:"دُعَاءُ يَوْمِ عَرَفَة", title:"Du'ā of the Day of Arafah", count:1, chip:"Sunnah", tag:{en:"The best supplication", ur:"بہترین دعا", tr:"Duaların en hayırlısı"},
   v:{en:"The best supplication is the supplication of the Day of Arafah, and the best of what I and the prophets before me said is: 'La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamdu wa huwa 'ala kulli shay'in qadir.'",
      ur:"بہترین دعا یومِ عرفہ کی دعا ہے، اور بہترین کلمہ جو میں نے اور مجھ سے پہلے انبیاء نے کہا: «لا الہ الا اللہ وحدہ لا شریک لہ، لہ الملک ولہ الحمد وھو علی کل شیء قدیر»۔",
      tr:"Duaların en hayırlısı Arefe günü duasıdır; benim ve benden önceki peygamberlerin söylediklerinin en hayırlısı: 'Lâ ilâhe illallahü vahdehû lâ şerîke leh, lehü'l-mülkü ve lehü'l-hamdü ve hüve alâ külli şey'in kadîr'." },
   src:"Sunan at-Tirmidhi 3585 (Hasan)" }
};
/* ===================================================================== LOGIC */
  if (window.__dbWired) return;
  window.__dbWired = true;

  /* Hijri dates come from the device (Umm al-Qura). Local moon-sighting can differ by a day:
     set to -1 (a day behind Saudi, e.g. Pakistan/India) or +1 if the special days come one day early/late. */
  const HIJRI_OFFSET_DAYS = 0;

  const reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lang = () => { try { return (store.getLanguage && store.getLanguage()) || "en"; } catch (e) { return "en"; } };
  const L = (o) => (o && (o[lang()] || o.en)) || "";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const surahInfo = (n) => (state.surahs || []).find((s) => Number(s.number) === Number(n)) || {};

  const IC = {
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
    hadith: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10.3 5.2 8 4.7 4.2 5v12.2c3.6-.3 5.8.2 7.8 1.6 2-1.4 4.2-1.9 7.8-1.6V5c-3.8-.3-6.1.2-7.8 1.5zM12 6.5v12.3"/></svg>',
    ayah: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3.5" width="14" height="17" rx="3"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>',
    spark: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/></svg>',
    book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6.5C10.3 5.2 8 4.7 4.2 5v12.2c3.6-.3 5.8.2 7.8 1.6 2-1.4 4.2-1.9 7.8-1.6V5c-3.8-.3-6.1.2-7.8 1.5zM12 6.5v12.3"/></svg>',
    tap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11m0-1.5a1.5 1.5 0 0 1 3 0V11m0-.5a1.5 1.5 0 0 1 3 0v4.5a6 6 0 0 1-6 6h-.5a5 5 0 0 1-4.2-2.3L4.5 14.5a1.4 1.4 0 0 1 2.2-1.7L9 15"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    sunrise: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18.5h18M7 18.5a5 5 0 0 1 10 0M12 7v3.5M4.8 11.3l1.6 1.6M19.2 11.3l-1.6 1.6M9 6.5l3-3 3 3"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/></svg>',
    sunset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18.5h18M7 18.5a5 5 0 0 1 10 0M12 4v4M4.8 11.3l1.6 1.6M19.2 11.3l-1.6 1.6M9 5.5l3 3 3-3"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5 8.7 8.7 0 1 0 20.5 14.6z"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.6 6.1 6.6.5-5 4.3 1.5 6.5L12 16.6 6.3 19.9l1.5-6.5-5-4.3 6.6-.5z"/></svg>',
  };
  const ICON_FOR = { sunrise: IC.sunrise, sun: IC.sun, sunset: IC.sunset, moon: IC.moon, star: IC.star };

  /* ------------------------------------------------------------ dates */
  const addDays = (d, n) => new Date(d.getTime() + n * 864e5);
  const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const dayIndex = (d) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  function hijri(d) {
    try {
      const dd = new Date(d.getTime() + HIJRI_OFFSET_DAYS * 864e5);
      const parts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "numeric", year: "numeric" }).formatToParts(dd);
      const g = (t) => Number(parts.find((p) => p.type === t).value);
      return { d: g("day"), m: g("month"), y: g("year") };
    } catch (e) { return null; }
  }
  function todaysTags(now) {
    const tags = new Set();
    if (now.getDay() === 5) tags.add("fri");
    const h = hijri(now);
    if (h) {
      if (h.m === 9) { tags.add("ram"); if (h.d >= 20) tags.add("laylat"); }
      if (h.m === 10 && h.d === 1) tags.add("eidf");
      if (h.m === 12 && h.d === 10) tags.add("eida");
      if (h.m === 12 && h.d === 9) tags.add("arafah");
      if (h.m === 12 && h.d <= 10) tags.add("dhh");
      if (h.m === 1 && h.d === 10) tags.add("ashura");
    }
    return tags;
  }
  function poolOf(list, tags) {
    const sp = list.filter((x) => x.tags.some((t) => t !== "any" && tags.has(t)));
    return sp.length ? sp : list.filter((x) => x.tags.includes("any"));
  }
  function todaysAyah(now) {
    const pool = poolOf(DB_AYAH, todaysTags(now)).filter((x) => state.quran && state.quran[String(x.s)] && state.quran[String(x.s)][x.a - 1]);
    if (!pool.length) return null;
    const di = dayIndex(now);
    return pool[(di * 3 + 1) % pool.length];
  }
  function todaysHadith(now) {
    const pool = poolOf(DB_HADITH, todaysTags(now));
    const di = dayIndex(now);
    return pool[(di * 5 + Math.floor(di / pool.length)) % pool.length];
  }

  /* ------------------------------------------------------------ prayer times (only if location was already allowed) */
  const TKEY = "quran.db_times";
  let times = null;
  const consent = () => { try { return !store.consentGiven || store.consentGiven(); } catch (e) { return true; } };
  async function ensureTimes() {
    const today = ymd(new Date());
    let c = null;
    try { c = JSON.parse(localStorage.getItem(TKEY) || "null"); } catch (e) {}
    if (c && c.date === today && c.t) { times = c; return; }
    let lat, lon;
    if (c && c.lat != null) { lat = c.lat; lon = c.lon; }
    else {
      let granted = false;
      try { granted = (await navigator.permissions.query({ name: "geolocation" })).state === "granted"; } catch (e) {}
      if (!granted || !navigator.geolocation) return;
      try {
        const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { maximumAge: 6 * 3600e3, timeout: 8000 }));
        lat = Math.round(pos.coords.latitude * 100) / 100; lon = Math.round(pos.coords.longitude * 100) / 100;
      } catch (e) { return; }
    }
    try {
      const n = new Date();
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const school = ["Asia/Karachi", "Asia/Kolkata", "Asia/Calcutta", "Asia/Dhaka", "Asia/Kabul"].includes(tz) ? 1 : 0;
      const ds = String(n.getDate()).padStart(2, "0") + "-" + String(n.getMonth() + 1).padStart(2, "0") + "-" + n.getFullYear();
      const r = await fetch("https://api.aladhan.com/v1/timings/" + ds + "?latitude=" + lat + "&longitude=" + lon + "&school=" + school + "&timezonestring=" + encodeURIComponent(tz));
      const j = await r.json();
      const t = j.data.timings, pick = (k) => String(t[k]).slice(0, 5);
      times = { date: today, lat, lon, t: { Fajr: pick("Fajr"), Sunrise: pick("Sunrise"), Dhuhr: pick("Dhuhr"), Asr: pick("Asr"), Maghrib: pick("Maghrib"), Isha: pick("Isha") } };
      if (consent()) { try { localStorage.setItem(TKEY, JSON.stringify(times)); } catch (e) {} }
    } catch (e) { /* offline: just keep the verse bar */ }
  }
  function T(name, base) {
    const [h, m] = times.t[name].split(":").map(Number);
    return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0);
  }

  /* ------------------------------------------------------------ which time window is running now */
  const GREET = {
    morning: "صَبَاحُ الْخَيْر", evening: "مَسَاءُ الْخَيْر", night: "لَيْلَةٌ مُبَارَكَة", friday: "جُمُعَةٌ مُبَارَكَة",
    eid: "عِيدٌ مُبَارَك", arafah: "يَوْمُ عَرَفَة", ashura: "يَوْمُ عَاشُورَاء", ramadan: "رَمَضَانُ مُبَارَك",
    iftar: "إِفْطَارٌ مُبَارَك", qadr: "لَيْلَةُ الْقَدْر",
  };
  function activeWindow(now) {
    if (!times) return null;
    let F, S, D, A, M, I;
    try { F = T("Fajr", now); S = T("Sunrise", now); D = T("Dhuhr", now); A = T("Asr", now); M = T("Maghrib", now); I = T("Isha", now); } catch (e) { return null; }
    const inR = (a, b) => now >= a && now < b;
    const win = (o) => Object.assign({ start: null, end: null }, o);

    // nights (Maghrib -> Fajr): Laylat al-Qadr candidates
    let ns = null, ne = null, nh = null;
    if (now >= M) { ns = M; ne = new Date(F.getTime() + 864e5); nh = hijri(addDays(now, 1)); }
    else if (now < F) { ns = new Date(M.getTime() - 864e5); ne = F; nh = hijri(now); }
    if (ns && nh && nh.m === 9 && [21, 23, 25, 27, 29].includes(nh.d))
      return win({ id: "qadr" + nh.d, title: "Laylat al-Qadr", ar: GREET.qadr, chip: "NIGHT " + nh.d, icon: "star", start: ns, end: ne, recs: ["qadr", "dua_qadr", "qiyam", "baqara_end", "istighfar"] });

    const h = hijri(now);
    const day = now >= F && now < M;
    if (day && h) {
      if (((h.m === 10 && h.d === 1) || (h.m === 12 && h.d === 10)) && inR(S, D))
        return win({ id: "eid" + h.m, title: h.m === 10 ? "Blessed Eid al-Fitr" : "Blessed Eid al-Adha", ar: GREET.eid, chip: "EID", icon: "star", start: S, end: D, recs: ["ala", "ghashiyah", "qaf", "takbir"] });
      if (h.m === 12 && h.d === 9)
        return win({ id: "arafah", title: "Day of Arafah", ar: GREET.arafah, chip: "ARAFAH", icon: "sun", start: F, end: M, recs: ["dua_arafah", "ikhlas", "istighfar", "salawat"] });
      if (h.m === 1 && h.d === 10)
        return win({ id: "ashura", title: "Day of Ashura", ar: GREET.ashura, chip: "ASHURA", icon: "sun", start: F, end: M, recs: ["istighfar", "ikhlas", "salawat"] });
    }
    if (now.getDay() === 5 && inR(F, D))
      return win({ id: "friday", title: "Blessed Friday", ar: GREET.friday, chip: "JUMU'AH", icon: "sun", start: F, end: D, recs: ["kahf", "sajdah_fri", "jumuah", "salawat"] });
    const ram = h && h.m === 9;
    if (ram && inR(A, M))
      return win({ id: "iftar", title: "Before Iftar", ar: GREET.iftar, chip: "RAMADAN", icon: "sunset", start: A, end: M, recs: ["dua_iftar", "istighfar", "kursi"] });
    if (ram && inR(S, A))
      return win({ id: "ramday", title: "Blessed Ramadan", ar: GREET.ramadan, chip: "RAMADAN", icon: "sun", start: S, end: A, recs: ["quran_intercede", "baqarah", "imran", "salawat"] });
    if (inR(F, S))
      return win({ id: "morning", title: "Blessed Morning", ar: GREET.morning, chip: "FAJR", icon: "sunrise", start: F, end: S, recs: ["ikhlas", "falaq", "nas", "kursi", "istighfar"] });
    if (inR(A, M))
      return win({ id: "evening", title: "Blessed Evening", ar: GREET.evening, chip: "ASR", icon: "sunset", start: A, end: M, recs: ["ikhlas", "falaq", "nas", "istighfar", "kursi"] });
    const mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
    if (inR(I, mid))
      return ram
        ? win({ id: "ramnight", title: "Ramadan Night", ar: GREET.night, chip: "ISHA", icon: "moon", start: I, end: mid, recs: ["qiyam", "baqara_end", "mulk", "dua_qadr"] })
        : win({ id: "night", title: "Blessed Night", ar: GREET.night, chip: "ISHA", icon: "moon", start: I, end: mid, recs: ["mulk", "sajdah_sleep", "baqara_end", "ikhlas"] });
    return null;
  }

  /* ------------------------------------------------------------ translations of ayahs (from the site's own translation service) */
  const trCache = new Map();
  const trDone = new Map(); // translations already received (so switching back to the verse needs no wait)
  async function ayahTranslation(s, a, lg) {
    const k = s + ":" + lg + ":" + api.translationEdition(lg);
    if (!trCache.has(k)) trCache.set(k, Promise.resolve().then(() => api.getSurahTranslation(s, lg)).then((d) => (d && d.ayahs) || []).catch(() => []));
    const arr = await trCache.get(k);
    if (!arr.length) trCache.delete(k);
    const it = arr.find((x) => Number(x.ayahNumber) === Number(a));
    const text = it ? it.translationText || it.translation || it.text || "" : "";
         if (text) trDone.set(k + ":" + a, text);
         return text;
  }

  /* ------------------------------------------------------------ UI state */
  const ui = { mode: "ayah", open: false, rec: -1 };
  let curWindow = null;
  let timer = 0;

  function morph(el, fn) {
    const h0 = el.offsetHeight;
    fn();
    const h1 = el.offsetHeight;
    if (reduced || h0 === h1) return;
    el.style.height = h0 + "px"; el.style.overflow = "hidden";
    void el.offsetHeight;
    el.style.transition = "height .38s cubic-bezier(.3,.9,.3,1)";
    el.style.height = h1 + "px";
    let done = false;
    const end = () => { if (done) return; done = true; el.style.transition = el.style.height = el.style.overflow = ""; };
    el.addEventListener("transitionend", end, { once: true });
    setTimeout(end, 480);
  }

  /* ---- verse / hadith bar ---- */
  function verseInner(now) {
    let ar, refShort, refFull, trHtml = "", dir = isRtlLang(lang()) ? "rtl" : "ltr";
    if (ui.mode === "hadith") {
      const h = todaysHadith(now);
      ar = h.ar; refFull = h.src; refShort = h.src.split("·")[0].trim();
      trHtml = esc(h[lang()] || h.en);
    } else {
      const a = todaysAyah(now);
      if (!a) return null;
      const inf = surahInfo(a.s);
      ar = state.quran[String(a.s)][a.a - 1].text;
      refShort = (inf.englishMeaning || inf.englishName || inf.name || "Surah " + a.s) + " • " + a.s + ":" + a.a;
      refFull = refShort;
      const got = trDone.get(a.s + ":" + lang() + ":" + api.translationEdition(lang()) + ":" + a.a);
         trHtml = got ? esc(got) : '<span class="db__wait">…</span>';
    }
    return `
      <div class="db__body" data-db="text">
        <p class="db__ar" dir="rtl" lang="ar">${esc(ar)}</p>
        <div class="db__more"><div class="db__moreinner">
          <div class="db__tr" dir="${dir}">${trHtml}</div>
          ${ui.mode === "hadith" ? `<div class="db__src">${esc(refFull)}</div>` : ""}
        </div></div>
      </div>
      <div class="db__rule"></div>
      <div class="db__foot">
        <div class="db__switch">
          <button type="button" class="db__sw ${ui.mode === "hadith" ? "is-on" : ""}" data-db="hadith" aria-label="Show a hadith" aria-pressed="${ui.mode === "hadith"}">${IC.hadith}</button>
          <button type="button" class="db__sw ${ui.mode === "ayah" ? "is-on" : ""}" data-db="ayah" aria-label="Show a verse of the Qur'an" aria-pressed="${ui.mode === "ayah"}">${IC.ayah}</button>
        </div>
        <span class="db__ref">${esc(refShort)}</span>
        <button type="button" class="db__chev" data-db="toggle" aria-expanded="${ui.open}" aria-label="${ui.open ? "Close" : "Read in full"}">${IC.chev}</button>
      </div>`;
  }
  function fillAyahTranslation(root) {
    if (ui.mode !== "ayah") return;
    const now = new Date(), a = todaysAyah(now);
    if (!a) return;
    const lg = lang();
    ayahTranslation(a.s, a.a, lg).then((txt) => {
      const el = root.querySelector(".db__tr");
      if (!el || ui.mode !== "ayah") return;
      if (!el.querySelector(".db__wait")) return; // already showing the text: nothing to change, no second resize
      const bar = root.querySelector(".db");
      const set = () => { el.innerHTML = txt ? esc(txt) : '<span class="db__wait">Translation unavailable right now.</span>'; };
      ui.open && bar ? morph(bar, set) : set();
    });
  }
  function renderVerse(root, animate) {
    const now = new Date();
    const inner = verseInner(now);
    if (inner == null) { root.innerHTML = ""; return; }
    let bar = root.querySelector(".db");
    const make = () => { if (!bar) { root.innerHTML = '<div class="db"><div class="db__bg" aria-hidden="true"></div><div class="db__content"></div></div>'; bar = root.querySelector(".db"); } };
    make();
    const content = bar.querySelector(".db__content");
    // the soft fade only plays when the visitor switches Ayah <-> Hadith, never when the page itself (re)draws
    const apply = () => { content.innerHTML = inner; bar.classList.toggle("is-open", ui.open); content.classList.remove("is-fresh"); if (animate) { void content.offsetWidth; content.classList.add("is-fresh"); } };
    animate ? morph(bar, apply) : apply();
    if (ui.mode === "ayah") fillAyahTranslation(root);
  }

  /* ---- recommended-recitation bar ---- */
  function leftText(w, now) {
    const m = Math.max(0, Math.round((w.end - now) / 60000));
    if (m < 1) return "Ending soon";
    const h = Math.floor(m / 60), mm = m % 60;
    return (h ? h + "h " : "") + mm + "m left";
  }
  function ringHtml(w, now) {
    const C = 2 * Math.PI * 27, frac = Math.min(1, Math.max(0, (now - w.start) / (w.end - w.start)));
    return `<svg class="dt__ringsvg" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="27" class="dt__track"/><circle cx="32" cy="32" r="27" class="dt__prog" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - frac)).toFixed(2)}" transform="rotate(-90 32 32)"/></svg>
      <span class="dt__ico">${ICON_FOR[w.icon] || IC.sun}</span>`;
  }
  function recRow(key, i) {
    const r = DB_REC[key];
    let ar, title, verses;
    if (r.custom) { ar = r.ar; title = r.title; verses = r.count; }
    else { const inf = surahInfo(r.n); ar = inf.arabicName || ("سورة " + r.n); title = "Surah " + (inf.name || r.n); verses = inf.ayahCount || inf.numberOfAyahs || 0; }
    const open = ui.rec === i;
    return `
      <div class="dt__row ${open ? "is-open" : ""}" data-i="${i}">
        <button type="button" class="dt__rowhead" data-db="rec" data-i="${i}" aria-expanded="${open}">
          <span class="dt__num">${i + 1}</span>
          <span class="dt__names">
            <span class="dt__ar2" dir="rtl" lang="ar">${esc(ar)}</span>
            <span class="dt__en"><b>${esc(title)}</b><i>&nbsp;· </i>${esc(L(r.tag))}</span>
          </span>
          <span class="dt__rchev">${IC.chev}</span>
        </button>
        <div class="dt__chips">
          ${verses ? `<span class="dt__chip2">${IC.list}${verses} ${verses === 1 ? "verse" : "verses"}</span>` : ""}
          ${r.chip ? `<span class="dt__chip2 dt__chip2--gold">${IC.heart}${esc(r.chip)}</span>` : ""}
        </div>
        <div class="dt__virtue" data-db="vclose"><div class="dt__virtueinner">
          <div class="dt__vh">${IC.spark}<span>VIRTUE &amp; BENEFIT</span></div>
          <p class="dt__vp" dir="${isRtlLang(lang()) ? "rtl" : "ltr"}">${esc(L(r.v))}</p>
          <div class="dt__vsrc">${IC.book}<span>${esc(r.src)}</span></div>
        </div></div>
      </div>`;
  }
  function timeInner(w, now) {
    return `
      <div class="dt__head">
        <div class="dt__ring">${ringHtml(w, now)}</div>
        <div class="dt__mid"><span class="dt__chip">${esc(w.chip)}</span><h3 class="dt__title">${esc(w.title)}</h3></div>
        <span class="dt__left">${IC.clock}<span class="dt__lefttxt">${esc(leftText(w, now))}</span></span>
        <div class="dt__greet" dir="rtl" lang="ar">${esc(w.ar)}</div>
      </div>
      <div class="dt__panel">
        <div class="dt__label"><span>${IC.book}RECOMMENDED RECITATION</span><b>${w.recs.length}</b></div>
        ${w.recs.map(recRow).join("")}
        <div class="dt__hint">${IC.tap}<span>Tap an item to reveal its virtue and source</span></div>
      </div>`;
  }
  function renderTime(root, w, animate) {
    const now = new Date();
    let bar = root.querySelector(".dt");
    if (!bar) { root.innerHTML = '<div class="dt"></div>'; bar = root.querySelector(".dt"); animate = false; }
    const apply = () => { bar.innerHTML = timeInner(w, now); };
    animate ? morph(bar, apply) : apply();
  }

  /* ---- decide which bar shows ---- */
  function render(root, animate) {
    const w = activeWindow(new Date());
    if (w) {
      if (!curWindow || curWindow.id !== w.id) ui.rec = -1;
      curWindow = w;
      if (!root.querySelector(".dt")) root.innerHTML = "";
      renderTime(root, w, animate && !!root.querySelector(".dt"));
    } else {
      curWindow = null;
      if (!root.querySelector(".db")) root.innerHTML = "";
      renderVerse(root, animate && !!root.querySelector(".db"));
    }
  }
  function tick() {
    const root = document.getElementById("db-root");
    if (!root) { clearInterval(timer); timer = 0; return; }
    const w = activeWindow(new Date());
    const had = curWindow ? curWindow.id : null, has = w ? w.id : null;
    if (had !== has) { render(root, false); return; }
    if (w) {
      const now = new Date();
      curWindow = w;
      const r = root.querySelector(".dt__ring"); if (r) r.innerHTML = ringHtml(w, now);
      const t = root.querySelector(".dt__lefttxt"); if (t) t.textContent = leftText(w, now);
    }
  }

  /* ---- events ---- */
  function onClick(e) {
    const root = e.currentTarget;
    const hit = e.target.closest("[data-db]");
    if (!hit || !root.contains(hit)) return;
    const k = hit.getAttribute("data-db");
    if (k === "hadith" || k === "ayah") {
      if (ui.mode !== k) { ui.mode = k; renderVerse(root, true); }
    } else if (k === "toggle") {
      const bar = root.querySelector(".db");
      morph(bar, () => { ui.open = !ui.open; bar.classList.toggle("is-open", ui.open); const c = bar.querySelector(".db__chev"); if (c) { c.setAttribute("aria-expanded", ui.open); c.setAttribute("aria-label", ui.open ? "Close" : "Read in full"); } });
    } else if (k === "text") {
      if (ui.open) { const bar = root.querySelector(".db"); morph(bar, () => { ui.open = false; bar.classList.remove("is-open"); const c = bar.querySelector(".db__chev"); if (c) { c.setAttribute("aria-expanded", "false"); c.setAttribute("aria-label", "Read in full"); } }); }
    } else if (k === "rec" || k === "vclose") {
      const i = Number((hit.closest(".dt__row") || hit).getAttribute("data-i"));
      const bar = root.querySelector(".dt");
      morph(bar, () => {
        ui.rec = k === "vclose" || ui.rec === i ? -1 : i;
        bar.querySelectorAll(".dt__row").forEach((row) => {
          const on = Number(row.getAttribute("data-i")) === ui.rec;
          row.classList.toggle("is-open", on);
          const hd = row.querySelector(".dt__rowhead"); if (hd) hd.setAttribute("aria-expanded", on);
        });
      });
    }
  }

  /* ---- put the bar under the Browse / Bookmarks buttons on the Quran-with-Translation home page ---- */
  function mount() {
    const sub = document.querySelector("#view .hero__subtitle");
    if (!sub || !/translated Qur/i.test(sub.textContent)) return;
    const anchor = (sub.parentElement && sub.parentElement.querySelector(".hero__actions")) || sub;   // under the Browse / Bookmarks buttons
    const nx = anchor.nextElementSibling;
    if (nx && nx.id === "db-root") return;
    const root = document.createElement("div");
    root.id = "db-root";
    root.addEventListener("click", onClick);
    anchor.insertAdjacentElement("afterend", root);
    try { render(root, false); } catch (e) { root.innerHTML = ""; }
    // prayer times arrive a moment later: only redraw if that actually switches to the recitation banner
    ensureTimes().then(() => { if (root.isConnected && activeWindow(new Date())) { try { render(root, false); } catch (e) {} } }).catch(() => {});
    if (!timer) timer = setInterval(tick, 20000);
  }
  new MutationObserver(mount).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  mount();
})();

/* =====================================================================
   AYAH NUMBER STYLE PICKER  (new)
   - A "Number style" option inside the little menu that opens when an
     ayah number is tapped: 2nd place in Normal Quran + Quran with
     Translation, last place in Word-by-Word.
   - Opens a glass wheel picker (25 styles, tick sound while it turns).
   - "Select" applies the style to the ayah numbers of all three
     sections and remembers it (localStorage "quran.ayahFrame").
   Defaults: Normal / Translation = their own look ("Classic"),
             Word-by-Word = style 7 (Hexagon).
   Self-contained: every class / id starts with "afp" or "af-".
   Paste this block directly above the BOOT comment of app.js.
   ===================================================================== */
(function ayahFrames() {
  if (window.__afWired) return;
  window.__afWired = true;

  const KEY = "quran.ayahFrame";
  const ITEM = 64;                       // height of one wheel row (px)
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  /* ------------------------------------------------------------------
     the 24 frames (+ "Classic").  Frame only, the number is real text.
  ------------------------------------------------------------------ */
  const G = "#c9971c", R = "#b5452e", N = "#9a8f7c", TINT = "rgba(201,151,28,.12)", GR = "#2f6b57", GL = "#e6c46a";
  const P = (a) => a.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  const star = (n, ro, ri, rot) => P(Array.from({ length: n * 2 }, (_, i) => {
    const r = i % 2 ? ri : ro, a = Math.PI * i / n + (rot || 0);
    return [40 + r * Math.cos(a), 40 + r * Math.sin(a)];
  }));
  const dots = (n, r, rad, col, rot) => Array.from({ length: n }, (_, i) => {
    const a = 2 * Math.PI * i / n + (rot || 0);
    return `<circle cx="${(40 + r * Math.cos(a)).toFixed(1)}" cy="${(40 + r * Math.sin(a)).toFixed(1)}" r="${rad}" fill="${col}"/>`;
  }).join("");
  const petals = (n, r, pr) => Array.from({ length: n }, (_, i) => {
    const a = 2 * Math.PI * i / n, x = (40 + r * Math.cos(a)).toFixed(1), y = (40 + r * Math.sin(a)).toFixed(1);
    return `<ellipse cx="${x}" cy="${y}" rx="${pr}" ry="${(pr * 0.55).toFixed(1)}" transform="rotate(${(360 * i / n).toFixed(0)} ${x} ${y})" fill="${TINT}" stroke="${G}" stroke-width="1.5"/>`;
  }).join("");
  const wavy = (() => {
    let d = "";
    for (let k = 0; k <= 160; k++) {
      const a = 2 * Math.PI * k / 160, r = 28 + 2.2 * Math.sin(16 * a);
      d += (k ? "L" : "M") + (40 + r * Math.cos(a)).toFixed(1) + "," + (40 + r * Math.sin(a)).toFixed(1) + " ";
    }
    return d + "Z";
  })();
  const scallop = Array.from({ length: 10 }, (_, i) => {
    const a = 2 * Math.PI * i / 10;
    return `<circle cx="${(40 + 22 * Math.cos(a)).toFixed(1)}" cy="${(40 + 22 * Math.sin(a)).toFixed(1)}" r="9" fill="${TINT}" stroke="${G}" stroke-width="2"/>`;
  }).join("");

  const OPTS = [
    { n: "Classic" },
    { n: "Gold ring", s: `<g fill="none" stroke="${G}"><circle cx="40" cy="40" r="31.7" stroke-width="3.3"/><circle cx="40" cy="40" r="24" stroke-width="2" stroke-dasharray="3.3 4"/></g>${dots(8, 37, 3.6, R, 0.39)}` },
    { n: "Plain circle", s: `<circle cx="40" cy="40" r="27" fill="none" stroke="${N}" stroke-width="2.2"/>` },
    { n: "Double ring", s: `<circle cx="40" cy="40" r="29" fill="none" stroke="${G}" stroke-width="2.5"/><circle cx="40" cy="40" r="23" fill="none" stroke="${G}" stroke-width="1"/>` },
    { n: "Eight-point star", s: `<polygon points="${star(8, 33, 26, 0.39)}" fill="${TINT}" stroke="${G}" stroke-width="2.5" stroke-linejoin="round"/><polygon points="${star(8, 33, 26, 0)}" fill="none" stroke="${G}" stroke-width="1.5" stroke-linejoin="round"/>` },
    { n: "Scalloped", s: `${scallop}<circle cx="40" cy="40" r="22" fill="${TINT}"/>` },
    { n: "Gold badge", c: "#fff", s: `<circle cx="40" cy="40" r="28" fill="${G}"/><circle cx="40" cy="40" r="23" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.2"/>` },
    { n: "Hexagon", s: `<polygon points="${star(6, 31, 31, 0.52)}" fill="${TINT}" stroke="${G}" stroke-width="3" stroke-linejoin="round"/>` },
    { n: "Brackets", s: `<g fill="none" stroke="${G}" stroke-width="3" stroke-linecap="round"><path d="M26 10Q6 40 26 70"/><path d="M54 10Q74 40 54 70"/></g><circle cx="26" cy="10" r="3" fill="${G}"/><circle cx="26" cy="70" r="3" fill="${G}"/><circle cx="54" cy="10" r="3" fill="${G}"/><circle cx="54" cy="70" r="3" fill="${G}"/>` },
    { n: "Soft pill", s: `<rect x="10" y="20" width="60" height="40" rx="20" fill="${TINT}" stroke="${G}" stroke-width="2.5"/>` },
    { n: "Diamond", s: `<polygon points="40,8 72,40 40,72 8,40" fill="${TINT}" stroke="${G}" stroke-width="2.5" stroke-linejoin="round"/>` },
    { n: "Glass dot", s: `<circle cx="40" cy="40" r="28" fill="rgba(201,151,28,.2)"/>` },
    { n: "Number only", c: G, s: "" },
    { n: "Khatam star", s: `<polygon points="${star(8, 34, 24, 0.39)}" fill="none" stroke="${G}" stroke-width="2"/><rect x="16" y="16" width="48" height="48" fill="none" stroke="${G}" stroke-width="2"/><rect x="16" y="16" width="48" height="48" transform="rotate(45 40 40)" fill="${TINT}" stroke="${G}" stroke-width="2"/>` },
    { n: "Petal rosette", s: `${petals(12, 25, 9)}<circle cx="40" cy="40" r="19" fill="${TINT}" stroke="${G}" stroke-width="1.5"/>` },
    { n: "Green seal", c: "#fff", s: `<circle cx="40" cy="40" r="29" fill="${GR}"/><circle cx="40" cy="40" r="25" fill="none" stroke="${GL}" stroke-width="1.5"/><circle cx="40" cy="40" r="22" fill="none" stroke="${GL}" stroke-width=".8" stroke-dasharray="1.5 2"/>` },
    { n: "Sunburst", s: `<polygon points="${star(16, 35, 28, 0)}" fill="${TINT}" stroke="${G}" stroke-width="2" stroke-linejoin="round"/><circle cx="40" cy="40" r="20" fill="none" stroke="${G}" stroke-width="1"/>` },
    { n: "Dotted halo", s: `<circle cx="40" cy="40" r="26" fill="${TINT}" stroke="${G}" stroke-width="2"/>${dots(24, 33, 1.7, G)}` },
    { n: "Mihrab arch", s: `<path d="M17 70V40Q17 10 40 8Q63 10 63 40V70Z" fill="${TINT}" stroke="${G}" stroke-width="2.5"/><path d="M23 65V40Q23 18 40 15Q57 18 57 40V65Z" fill="none" stroke="${G}" stroke-width="1"/>` },
    { n: "Octagon star", s: `<polygon points="${star(8, 33, 33, 0.39)}" fill="${TINT}" stroke="${G}" stroke-width="2.5" stroke-linejoin="round"/><polygon points="${star(8, 25, 15, 0)}" fill="none" stroke="${G}" stroke-width="1" stroke-linejoin="round"/>` },
    { n: "Teal glass", c: GR, s: `<circle cx="40" cy="40" r="28" fill="rgba(47,107,87,.14)" stroke="${GR}" stroke-width="2.5"/><circle cx="40" cy="40" r="22" fill="none" stroke="${GR}" stroke-width="1" opacity=".6"/>` },
    { n: "Ribbon", c: "#fff", s: `<path d="M4 26H76L68 40L76 54H4L12 40Z" fill="${G}"/>` },
    { n: "Orbit dots", s: `<circle cx="40" cy="40" r="30" fill="none" stroke="${G}" stroke-width="1"/><circle cx="40" cy="40" r="25" fill="${TINT}" stroke="${G}" stroke-width="2.5"/>${dots(8, 30, 3, R, 0.39)}` },
    { n: "Night badge", c: "#f1dc9a", s: `<circle cx="40" cy="40" r="28" fill="#1e1c18"/><circle cx="40" cy="40" r="24" fill="none" stroke="#d9b45a" stroke-width="1.5"/><polygon points="${star(8, 27, 24, 0.39)}" fill="none" stroke="#d9b45a" stroke-width=".8"/>` },
    { n: "Wavy edge", s: `<path d="${wavy}" fill="${TINT}" stroke="${G}" stroke-width="2.2"/><circle cx="40" cy="40" r="21" fill="none" stroke="${G}" stroke-width="1"/>` },
  ];
  const DEF_PLAIN = 0, DEF_WBW = 7;

  const uri = (s) => "data:image/svg+xml," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'>${s}</svg>`).replace(/'/g, "%27");

  /* ------------------------------------------------------------------
     CSS for the 3 sections (generated once)
  ------------------------------------------------------------------ */
  (function injectRules() {
    const sel = (suffix) => OPTS.slice(1).map((_, i) => `html[data-af-n="${i + 1}"] ${suffix}`).join(",");
    let css = `${sel("#ayah-list .ayah__number")},${sel("#translation-content .translation-row .ayah-badge")}{
      width:42px !important; height:42px !important; border:0 !important; border-radius:0 !important;
      background-color:transparent !important; background-size:contain !important;
      background-position:center !important; background-repeat:no-repeat !important;
      font-size:.8rem !important; color:var(--ink) !important; padding:0 !important; flex-shrink:0;
    }`;
    OPTS.forEach((o, i) => {
      if (!i) return;
      const u = `url("${uri(o.s)}")`;
      css += `html[data-af-w="${i}"] .qm-marker{background-image:${u};${o.c ? `color:${o.c};` : ""}}`;
      css += `html[data-af-n="${i}"] #ayah-list .ayah__number,html[data-af-n="${i}"] #translation-content .translation-row .ayah-badge{background-image:${u} !important;${o.c ? `color:${o.c} !important;` : ""}}`;
    });
    const st = document.createElement("style");
    st.id = "af-rules";
    st.textContent = css;
    document.head.appendChild(st);
  })();

  function saved() { const v = lsGet(KEY); const n = v === null ? NaN : Number(v); return Number.isInteger(n) && n >= 0 && n < OPTS.length ? n : null; }
  function apply() {
    const v = saved(), root = document.documentElement;
    root.setAttribute("data-af-n", String(v === null ? DEF_PLAIN : v));
    root.setAttribute("data-af-w", String(v === null ? DEF_WBW : v));
  }
  apply();

  /* ------------------------------------------------------------------
     tick sound (short, like the iOS clock picker)
  ------------------------------------------------------------------ */
  let ac = null;
  function audio() {
    try {
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); }
      if (ac && ac.state === "suspended") ac.resume();
    } catch (e) {}
    return ac;
  }
  function tick() {
    const a = audio(); if (!a) return;
    try {
      const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(2600, t);
      o.frequency.exponentialRampToValueAtTime(1000, t + 0.03);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      o.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + 0.06);
    } catch (e) {}
    try { if (navigator.vibrate) navigator.vibrate(5); } catch (e) {}
  }

  /* ------------------------------------------------------------------
     the picker
  ------------------------------------------------------------------ */
  const ARDIG = "٠١٢٣٤٥٦٧٨٩";
  const arDigits = (n) => String(n).replace(/\d/g, (d) => ARDIG[d]);
  let open = null;

  function closePicker() {
    if (!open) return;
    const o = open; open = null;
    o.el.classList.add("is-out");
    document.documentElement.classList.remove("afp-lock");
    document.removeEventListener("keydown", o.onKey, true);
    window.removeEventListener("hashchange", o.onHash);
    setTimeout(() => o.el.remove(), 190);
  }

  function openPicker(fromWbw, ayah) {
    closePicker();
    audio();                                           // unlock the sound inside the tap
    const app = document.getElementById("app") || document.body;
    const cur = saved() === null ? (fromWbw ? DEF_WBW : DEF_PLAIN) : saved();
    const label = fromWbw ? arDigits(ayah) : String(ayah);

    const NO = OPTS.length, COPIES = 7, MID = 3;          // endless loop: 7 copies, always parked in the middle one
    const one = OPTS.map((o, i) => {
      const style = i ? `background-image:url('${uri(o.s)}');${o.c ? `color:${o.c};` : ""}` : "";
      return `<div class="afp__item" data-i="@@"><span class="afp__badge${i ? "" : " is-classic"}" style="${style}">${label}</span></div>`;
    });
    let items = "";
    for (let c = 0; c < COPIES; c++) one.forEach((h, i) => { items += h.replace("@@", String(c * NO + i)); });

    const el = document.createElement("div");
    el.id = "afp";
    el.className = "afp";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "Ayah number style");
    el.innerHTML = `
      <div class="afp__scrim"></div>
      <div class="afp__card">
        <div class="afp__head">
          <span class="afp__title">Ayah Number Style</span>
          <button type="button" class="afp__select">Select</button>
        </div>
        <div class="afp__body">
          <span></span>
          <div class="afp__wheelwrap">
            <div class="afp__lines"></div>
            <div class="afp__wheel" tabindex="0" role="listbox" aria-label="Styles">
              <div class="afp__pad"></div>${items}<div class="afp__pad"></div>
            </div>
          </div>
          <span class="afp__label" aria-live="polite"></span>
        </div>
      </div>`;
    app.appendChild(el);
    document.documentElement.classList.add("afp-lock");

    const wheel = el.querySelector(".afp__wheel");
    const nodes = [...wheel.querySelectorAll(".afp__item")];
    const lab = el.querySelector(".afp__label");
    let idx = cur, abs = MID * NO + cur, raf = 0, ready = false, idle = 0;

    const paint = () => {
      raf = 0;
      const pos = wheel.scrollTop / ITEM;
      const lo = Math.max(0, Math.floor(pos) - 3), hi = Math.min(nodes.length - 1, Math.ceil(pos) + 3);
      for (let i = lo; i <= hi; i++) {
        const n = nodes[i], k = Math.min(Math.abs(i - pos), 2);
        n.style.transform = `scale(${(1 - 0.24 * Math.min(k, 1.4)).toFixed(3)})`;
        n.style.opacity = (1 - 0.42 * k).toFixed(3);
      }
      const na = Math.max(0, Math.min(nodes.length - 1, Math.round(pos)));
      if (na !== abs) { abs = na; if (ready) tick(); }
      idx = abs % NO;
      lab.textContent = OPTS[idx].n + (idx === (fromWbw ? DEF_WBW : DEF_PLAIN) && saved() === null ? " · default" : "");
    };
    // when scrolling stops outside the middle copy, jump back into it (looks identical)
    const recentre = () => {
      const a = Math.round(wheel.scrollTop / ITEM);
      if (a < 2 * NO || a >= 5 * NO) { wheel.style.scrollSnapType = "none"; wheel.scrollTop = (MID * NO + (a % NO)) * ITEM; requestAnimationFrame(() => { wheel.style.scrollSnapType = ""; }); }
    };
    wheel.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(paint); clearTimeout(idle); idle = setTimeout(recentre, 140); }, { passive: true });
    wheel.scrollTop = abs * ITEM;
    paint();
    setTimeout(() => { ready = true; }, 120);

    nodes.forEach((n) => n.addEventListener("click", () => wheel.scrollTo({ top: Number(n.dataset.i) * ITEM, behavior: "smooth" })));

    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); closePicker(); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const t = Math.max(0, Math.min(nodes.length - 1, abs + (e.key === "ArrowDown" ? 1 : -1)));
        wheel.scrollTo({ top: t * ITEM, behavior: "smooth" });
      } else if (e.key === "Enter") { e.preventDefault(); choose(); }
    };
    const onHash = () => closePicker();
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("hashchange", onHash);

    function choose() { lsSet(KEY, String(idx)); apply(); closePicker(); }
    el.querySelector(".afp__select").addEventListener("click", choose);
    el.querySelector(".afp__scrim").addEventListener("click", closePicker);
    // keep the page behind from moving (iOS): only the wheel may scroll
    el.addEventListener("touchmove", (e) => { if (!e.target.closest(".afp__wheel")) e.preventDefault(); }, { passive: false });

    open = { el, onKey, onHash };
    wheel.focus({ preventScroll: true });
  }

  /* ------------------------------------------------------------------
     the new option inside the ayah-number menus
  ------------------------------------------------------------------ */
  const ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><polygon points="12,2.5 20.2,7.25 20.2,16.75 12,21.5 3.8,16.75 3.8,7.25"/><circle cx="12" cy="12" r="2.6"/></svg>`;

  function addOption(pop) {
    if (pop.querySelector("[data-af-open]")) return;
    const wbw = pop.id === "qm-popover";
    const m = /(\d+)/.exec((pop.querySelector(".qm-popover__title") || {}).textContent || "");
    const ayah = m ? m[1] : "1";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "qm-popover__btn";
    btn.setAttribute("role", "menuitem");
    btn.setAttribute("data-af-open", "");
    btn.innerHTML = `${ICON}<span>Number style</span>`;
    if (wbw) pop.appendChild(btn);                              // last place
    else {                                                      // second place
      const first = pop.querySelector(".qm-popover__btn");
      if (first) first.after(btn); else pop.appendChild(btn);
    }
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (wbw) { try { qmClosePopover(); } catch (err) { pop.remove(); } }
      else { try { rlClosePopover(); } catch (err) { pop.remove(); } }
      openPicker(wbw, ayah);
    });
    // the menu grew by one row: keep it on screen
    const r = pop.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 8) pop.style.top = `${Math.max(8, r.top - (r.bottom - (window.innerHeight - 8)))}px`;
  }

  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n instanceof HTMLElement && (n.id === "rl-popover" || n.id === "qm-popover")) addOption(n);
    }
  }).observe(document.getElementById("app") || document.body, { childList: true });
})();

/* =====================================================================
   SIGN-IN POPUP WHILE THE SAVED LOGIN IS STILL BEING CHECKED  (new)
   When the site has just opened and the person taps the account button
   before the website has finished checking their saved login, the Sign in
   popup opens. This block then:
     - shows the same loading circle (top-left of the popup) until the check ends
     - if the person turns out to be signed in: closes the popup and opens
       their Account page (what the button would have done)
     - if not signed in: just removes the circle, the popup stays as it is
   Nothing else is changed. Paste directly above the BOOT comment of app.js.
   ===================================================================== */
(function authWait() {
  if (window.__authWaitWired) return;
  window.__authWaitWired = true;

  const spinHtml = () => (window.iosSpinHtml ? window.iosSpinHtml() : "");

  function watch(overlay) {
    if (overlay.__aw || state.authChecked) return;
    overlay.__aw = true;
    const modal = overlay.querySelector(".modal");
    if (!modal) return;
    let el = modal.querySelector(".auth-spin");
    if (!el) {
      el = document.createElement("div");
      el.className = "auth-spin aw-spin";
      el.setAttribute("role", "status");
      el.setAttribute("aria-label", "Checking your account");
      el.innerHTML = spinHtml();
      modal.appendChild(el);
    }
    const timer = setInterval(() => {
      if (!overlay.isConnected) { clearInterval(timer); return; }   // popup was closed
      if (!state.authChecked) return;
      clearInterval(timer);
      if (el.classList.contains("aw-spin")) el.remove();
      if (state.user) {
        overlay.remove();
        try { navigate("/account"); } catch (e) { location.hash = "#/account"; }
      }
    }, 120);
  }

  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n instanceof HTMLElement && n.classList.contains("modal-overlay") && n.querySelector("#login-form")) watch(n);
    }
  }).observe(document.body, { childList: true });
})();

/* =====================================================================
   ARABIC TEXT SIZE PREVIEW  (new)
   Shows a small dashed box with the Bismillah above the "Arabic text size"
   row in Settings > Appearance. The text gets bigger / smaller together
   with the Small / Medium / Large choice (works in both themes and with
   the Arabic font you picked). Nothing else in Settings is changed.
   Paste directly above the BOOT comment of app.js.
   ===================================================================== */
(function arabicPreview() {
  if (window.__apvWired) return;
  window.__apvWired = true;

  const fallback = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";
  const text = () => { try { return QM_BISMILLAH || fallback; } catch (e) { return fallback; } };
  const size = () => { try { return store.getTextSize() || "md"; } catch (e) { return "md"; } };

  function enhance() {
    const seg = document.getElementById("size-segmented");
    if (!seg) return;
    const row = seg.closest(".settings-row");
    if (!row || !row.parentNode) return;
    const prev = row.previousElementSibling;
    if (prev && prev.classList.contains("ap-preview")) return;
    const box = document.createElement("div");
    box.className = "ap-preview";
    box.dir = "rtl";
    box.lang = "ar";
    box.dataset.size = size();
    box.textContent = text();
    row.parentNode.insertBefore(box, row);
  }

  // instant change while the choice is being made (the page then redraws with the same size)
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#size-segmented button");
    if (!b) return;
    const box = document.querySelector(".ap-preview");
    if (box && b.dataset.v) box.dataset.size = b.dataset.v;
  }, true);

  new MutationObserver(enhance).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  enhance();
})();

/* =====================================================================
   ASCENDING / DESCENDING BUTTON  (new)
   A round sort button to the left of the Surah / Parah switch button on
   the Normal Quran home and the Quran with Translation page. It reverses
   the surah / parah list (114 -> 1, 30 -> 1) and back. The choice is
   remembered (localStorage "quran.sortDesc") and also applies after
   searching or switching Surah <-> Parah. The icon always shows what the
   next tap will do. No existing render code is changed.
   Paste directly above the BOOT comment of app.js.
   ===================================================================== */
(function sortToggle() {
  if (window.__stWired) return;
  window.__stWired = true;

  const KEY = "quran.sortDesc";
  const root = document.documentElement;
  const get = () => { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } };
  const put = (v) => { try { localStorage.setItem(KEY, v ? "1" : "0"); } catch (e) {} };

  const ICON = `
    <svg class="st-ico st-to-desc" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h10M3 12h7M3 18h4"/><path d="M17.5 5v14M14 15.5l3.5 3.5 3.5-3.5"/></svg>
    <svg class="st-ico st-to-asc" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h4M3 12h7M3 18h10"/><path d="M17.5 19V5M14 8.5 17.5 5 21 8.5"/></svg>`;

  function label() {
    const t = get() ? "Sort ascending" : "Sort descending";
    document.querySelectorAll(".st-btn").forEach((b) => { b.setAttribute("aria-label", t); b.title = t; });
  }
  function sync() { root.toggleAttribute("data-st-desc", get()); label(); }

  function makeBtn() {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "st-btn";
    b.innerHTML = ICON;
    return b;
  }

  const isCards = (kids) => kids.length > 0 && kids.every((k) => k.classList && k.classList.contains("surah-card"));
  function flip(grid) {
    const kids = [...grid.children];
    if (!isCards(kids)) return;
    kids.forEach((k) => { k.dataset.stDone = "1"; });
    grid.append(...kids.reverse());
  }
  // a freshly drawn list (first draw, search, Surah <-> Parah) follows the saved order
  function fix(grid) {
    const kids = [...grid.children];
    if (!isCards(kids) || kids.every((k) => k.dataset.stDone)) return;
    kids.forEach((k) => { k.dataset.stDone = "1"; });
    if (get()) grid.append(...kids.reverse());
  }

  function scan() {
    document.querySelectorAll(".qm-toggle-row:not([data-st])").forEach((row) => {
      const t = row.querySelector("#browse-mode-toggle");
      if (!t) return;
      row.dataset.st = "1";
      row.insertBefore(makeBtn(), t);
      label();
    });
    const sec = document.getElementById("btn-toggle-mode-secondary");
    if (sec && !sec.dataset.st && sec.parentNode) {
      sec.dataset.st = "1";
      const row = document.createElement("div");
      row.className = "st-row";
      sec.parentNode.insertBefore(row, sec);
      row.appendChild(makeBtn());
      row.appendChild(sec);                 // same button, only moved, so its click still works
      label();
    }
    ["surah-grid", "trans-grid"].forEach((id) => { const g = document.getElementById(id); if (g) fix(g); });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest(".st-btn");
    if (!b) return;
    put(!get());
    sync();
    ["surah-grid", "trans-grid"].forEach((id) => { const g = document.getElementById(id); if (g) flip(g); });
  });

  sync();
  new MutationObserver(scan).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  scan();
})();

/* =====================================================================
   DOWNLOAD QURAN FOR OFFLINE USE  (new)
   A bar under the "Audio" card in Settings. "Download Quran" saves the
   website itself (pages, styles, scripts) and the Arabic Quran data
   (quran.json, surahs.json, paras.json, rukus.json, audio.json ...) on
   this device (Cache Storage), so the Arabic Quran opens without internet.
   Translations / tafsir / audio still need internet (they come from APIs).
   States: Download -> Downloading (cancel with X, % + MB) -> Downloaded
   (with Delete). Works in light + dark theme.
   Needs https (or localhost). Paste directly above the BOOT comment.
   ===================================================================== */
(function offlineQuran() {
  if (window.__odWired) return;
  window.__odWired = true;

  const CACHE = "quran-offline-v1";
  const FLAG = "quran.offlineSaved";
  const EMBLEM = `<img class="od__emb" style="filter:none" alt="" src="data:image/webp;base64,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">`;

  const REQUIRED = ["./", "css/styles.css", "js/app.js", "js/api.js", "js/editions.js", "js/storage.js", "js/player.js", "js/i18n.js",
    "js/data/surahs.json", "js/data/quran.json", "js/data/paras.json", "js/data/audio.json"];
  const OPTIONAL = ["manifest.json", "favicon.ico", "icons/favicon-192x192.png", "icons/favicon-512x512.png", "icons/apple-touch-icon.png", "js/data/rukus.json", "js/data/reciters.json",
    "js/data/lang/en.json", "js/data/lang/ur.json", "js/data/lang/tr.json"];

  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) {} };
  const say = (m, kind) => { try { if (typeof toast === "function") toast(m, kind || "info"); } catch (e) {} };
  const mb = (n) => (n / 1048576).toFixed(1);

  const ICON = {
    dl: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5v10.5"/><path d="M7.2 9.8 12 14.6l4.8-4.8"/><path d="M5 19.5h14" stroke-width="2.8"/></svg>`,
    x: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`,
    ok: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2L18.5 8"/></svg>`,
    trash: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M9.5 7V4.8h5V7M7 7l.8 12.2h8.4L17 7"/></svg>`,
  };

  /* state: "idle" | "busy" | "done" */
  const S = { mode: lsGet(FLAG) ? "done" : "idle", loaded: 0, total: null, prep: true, ctrl: null };
  const supported = () => typeof window.caches !== "undefined" && window.isSecureContext !== false;

  /* ------------------------------------------------------------------
     the download
  ------------------------------------------------------------------ */
  const abs = (p) => new URL(p, new URL("./", location.href)).href;

  async function head(url, signal) {
    try {
      const r = await fetch(url, { method: "HEAD", cache: "no-store", signal });
      if (!r.ok) return { ok: false };
      const len = Number(r.headers.get("content-length"));
      const enc = r.headers.get("content-encoding");
      return { ok: true, size: len > 0 && !enc ? len : null };
    } catch (e) { if (e && e.name === "AbortError") throw e; return { ok: false }; }
  }

  async function grab(url, signal, onBytes) {
    const r = await fetch(url, { cache: "no-store", signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const parts = [];
    if (r.body && r.body.getReader) {
      const rd = r.body.getReader();
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); onBytes(value.length); }
    } else { const b = await r.arrayBuffer(); parts.push(new Uint8Array(b)); onBytes(b.byteLength); }
    return new Response(new Blob(parts), { status: 200, headers: { "content-type": r.headers.get("content-type") || "application/octet-stream" } });
  }

  // fonts: fetched through the service worker so they are kept for offline (best effort, not counted)
  async function warmFonts(signal) {
    try {
      const links = [...document.querySelectorAll('link[rel="stylesheet"][href*="fonts.googleapis.com"]')].map((l) => l.href);
      for (const href of links) {
        const css = await (await fetch(href, { signal })).text();
        const blocks = css.split("/*").slice(1);
        for (const b of blocks) {
          const tag = (b.split("*/")[0] || "").trim();
          if (tag !== "latin" && tag !== "arabic") continue;
          const m = /url\((https:\/\/fonts\.gstatic\.com[^)]+)\)/.exec(b);
          if (m) { try { await (await fetch(m[1], { signal })).arrayBuffer(); } catch (e) { if (e && e.name === "AbortError") throw e; } }
        }
      }
    } catch (e) { if (e && e.name === "AbortError") throw e; }
  }

  async function start() {
    if (S.mode === "busy") return;
    if (!supported()) { say("Offline saving needs a secure (https) connection.", "error"); return; }
    S.mode = "busy"; S.loaded = 0; S.total = null; S.prep = true;
    S.ctrl = new AbortController();
    const { signal } = S.ctrl;
    paint();
    try {
      // 1) sizes (so we can show % and MB)
      const all = REQUIRED.concat(OPTIONAL);
      const heads = await Promise.all(all.map((p) => head(abs(p), signal)));
      const files = [];
      let total = 0, known = true;
      heads.forEach((h, i) => {
        const req = i < REQUIRED.length;
        if (!h.ok && req) throw new Error("missing " + all[i]);
        if (!h.ok) return;
        files.push(all[i]);
        if (h.size == null) known = false; else total += h.size;
      });
      S.total = known ? total : null; S.prep = false; paint();

      // 2) fetch + store
      await caches.delete(CACHE);
      const cache = await caches.open(CACHE);
      for (const p of files) {
        const url = abs(p);
        const res = await grab(url, signal, (n) => { S.loaded += n; tickPaint(); });
        await cache.put(url, res.clone());
        if (p === "./") await cache.put(abs("index.html"), res.clone());
      }
      await warmFonts(signal);
      S.loaded = S.total || S.loaded; tickPaint(true);
      lsSet(FLAG, String(Date.now()));
      S.mode = "done";
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
      paint();
    } catch (e) {
      try { await caches.delete(CACHE); } catch (x) {}
      S.mode = "idle"; S.ctrl = null; paint();
      if (!(e && e.name === "AbortError")) say("Download failed. Please check your connection and try again.", "error");
    }
  }

  function cancel() { if (S.ctrl) S.ctrl.abort(); }

  async function remove() {
    try { await caches.delete(CACHE); } catch (e) {}
    lsDel(FLAG);
    S.mode = "idle"; paint();
  }

  /* ------------------------------------------------------------------
     the bar
  ------------------------------------------------------------------ */
  function html() {
    let side = "", under = "";
    if (S.mode === "idle") {
      side = `<button type="button" class="od__round" data-od="start" aria-label="Download Quran">${ICON.dl}</button><span class="od__cap">Download Quran</span>`;
    } else if (S.mode === "busy") {
      side = `<button type="button" class="od__round od__round--x" data-od="cancel" aria-label="Cancel download">${ICON.x}</button><span class="od__cap" id="od-cap"></span>`;
      under = `<div class="od__bar" id="od-bar"><i id="od-fill"></i></div><div class="od__meta" id="od-meta"></div>`;
    } else {
      side = `<span class="od__ok">${ICON.ok}</span><span class="od__cap od__cap--ok">Quran Downloaded</span><button type="button" class="od__del" data-od="delete">${ICON.trash}<span>Delete</span></button>`;
    }
    return `
      <div class="od__row">
        <div class="od__thumb">${EMBLEM}<span class="od__pill">QURAN</span></div>
        <div class="od__text">
          <div class="od__title">Quran</div>
          <div class="od__sub">Download the Quran for offline reading.</div>
        </div>
        <div class="od__side">${side}</div>
      </div>${under}`;
  }

  let raf = 0;
  function tickPaint(now) {
    if (now) { cancelAnimationFrame(raf); raf = 0; return fill(); }
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; fill(); });
  }
  function fill() {
    const cap = document.getElementById("od-cap"), meta = document.getElementById("od-meta"),
      bar = document.getElementById("od-bar"), f = document.getElementById("od-fill");
    if (!cap || !meta || !bar || !f) return;
    if (S.prep) {
      cap.innerHTML = `Downloading<span class="od__spin"></span>`;
      meta.textContent = "0 MB downloaded";
      bar.classList.add("is-indet"); f.style.width = "";
    } else if (S.total) {
      const pct = Math.min(99, Math.floor((S.loaded / S.total) * 100));
      cap.textContent = pct + "%";
      meta.textContent = `${pct}% \u2022 ${mb(S.loaded)} MB / ${mb(S.total)} MB`;
      bar.classList.remove("is-indet"); f.style.width = Math.max(1, (S.loaded / S.total) * 100) + "%";
    } else {
      cap.innerHTML = `Downloading<span class="od__spin"></span>`;
      meta.textContent = `${mb(S.loaded)} MB downloaded`;
      bar.classList.add("is-indet"); f.style.width = "";
    }
  }

  function paint() {
    const card = document.getElementById("od-card");
    if (!card) return;
    card.className = "od od--" + S.mode;
    card.innerHTML = html();
    if (S.mode === "busy") fill();
  }

  function mount() {
    const sw = document.getElementById("autoplay-switch");
    if (!sw) return;
    const audioCard = sw.closest(".settings-card");
    if (!audioCard || !audioCard.parentNode) return;
    const nx = audioCard.nextElementSibling;
    if (nx && nx.classList.contains("od-wrap")) return;
    const wrap = document.createElement("div");
    wrap.className = "od-wrap";
    wrap.innerHTML = `<div id="od-card" class="od od--${S.mode}"></div>`;
    audioCard.after(wrap);
    paint();
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-od]");
    if (!b) return;
    const a = b.dataset.od;
    if (a === "start") start();
    else if (a === "cancel") cancel();
    else if (a === "delete") remove();
  });

  // if the saved copy was wiped by the browser, show "Download" again
  if (S.mode === "done") {
    if (!supported()) { /* keep the flag; nothing to check */ }
    else caches.has(CACHE).then((has) => { if (!has && S.mode === "done") { lsDel(FLAG); S.mode = "idle"; paint(); } }).catch(() => {});
  }

  new MutationObserver(mount).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  mount();
})();

/* =====================================================================
   PRIVACY STATUS UPDATES INSTANTLY  (new)
   In Settings > Privacy, the "Your current choice: Accepted / Rejected"
   text now changes the moment you press Accept or Reject in the cookie
   banner (after tapping "Change"), without refreshing the page.
   Paste directly above the BOOT comment of app.js. Nothing else changes.
   ===================================================================== */
(function privacyStatus() {
  if (window.__psWired) return;
  window.__psWired = true;

  const label = () => {
    let c = null;
    try { c = store.getCookieConsent(); } catch (e) {}
    return c === "accepted" ? "Accepted" : c === "rejected" ? "Rejected" : "Not set";
  };
  const sync = () => {
    const b = document.getElementById("reopen-cookie");
    const card = b && b.closest(".settings-card");
    const s = card && card.querySelector("p strong");
    if (s) s.textContent = label();
  };

  // runs after the banner's own Accept / Reject handler has saved the choice
  document.addEventListener("click", (e) => {
    if (e.target.closest("#cookie-accept, #cookie-reject")) sync();
  });
  // same choice changed in another tab
  window.addEventListener("storage", (e) => { if (e.key === "quran.cookieConsent") sync(); });
})();

/* =====================================================
   LANGUAGE POPUP  (Quran with Translation + Word by Word)
   One popup, opened from any button that has  data-lang-open.
   Saves with store.setLanguage(), then renderView() so BOTH
   sections show the new language.
   Paste directly above the BOOT comment.
   ===================================================== */
const LANG_OPTIONS = [
  { code: "en", name: "English" },
  { code: "ur", name: "اردو" },
  { code: "tr", name: "Türkçe" },
  { code: "ar", name: "العربية" },
  { code: "fa", name: "فارسی" },
  { code: "ps", name: "پښتو" },
  { code: "sd", name: "سنڌي" },
  { code: "hi", name: "हिन्दी" },
  { code: "bn", name: "বাংলা" },
  { code: "id", name: "Bahasa Indonesia" },
  { code: "ms", name: "Bahasa Melayu" },
  { code: "zh", name: "中文" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
  { code: "ru", name: "Русский" },
  { code: "uz", name: "Oʻzbekcha" },
  { code: "fr", name: "Français" },
  { code: "es", name: "Español" },
  { code: "de", name: "Deutsch" },
  { code: "sw", name: "Kiswahili" },
];

// Languages written right to left
function isRtlLang(code) {
  return ["ur", "ar", "fa", "ps", "sd"].includes(code);
}

function langFlagSvg(code) {
  const star = (cx, cy, r, f) => {
    let d = "";
    for (let i = 0; i < 10; i++) {
      const a = (-90 + i * 36) * Math.PI / 180, rr = i % 2 ? r * 0.4 : r;
      d += (i ? "L" : "M") + (cx + rr * Math.cos(a)).toFixed(1) + " " + (cy + rr * Math.sin(a)).toFixed(1);
    }
    return `<path d="${d}Z" fill="${f}"/>`;
  };
  const pk = `<rect width="60" height="40" fill="#01411C"/><rect width="15" height="40" fill="#fff"/><circle cx="37" cy="20" r="10" fill="#fff"/><circle cx="40" cy="17.5" r="8.4" fill="#01411C"/>${star(44.5, 15.5, 3.6, "#fff")}`;
  const stripes3h = (a, b, c) => `<rect width="60" height="13.4" fill="${a}"/><rect y="13.3" width="60" height="13.4" fill="${b}"/><rect y="26.6" width="60" height="13.4" fill="${c}"/>`;
  const stripes3v = (a, b, c) => `<rect width="20.1" height="40" fill="${a}"/><rect x="20" width="20.1" height="40" fill="${b}"/><rect x="40" width="20" height="40" fill="${c}"/>`;
  const flags = {
    en: `<rect width="60" height="40" fill="#012169"/><path d="M0 0L60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0L60 40M60 0L0 40" stroke="#C8102E" stroke-width="3"/><path d="M30 0V40M0 20H60" stroke="#fff" stroke-width="13"/><path d="M30 0V40M0 20H60" stroke="#C8102E" stroke-width="8"/>`,
    ur: pk,
    sd: pk,
    tr: `<rect width="60" height="40" fill="#E30A17"/><circle cx="22.5" cy="20" r="10" fill="#fff"/><circle cx="25.5" cy="20" r="8" fill="#E30A17"/>${star(35, 20, 4.6, "#fff")}`,
    ar: `<rect width="60" height="40" fill="#006C35"/><rect x="14" y="12" width="32" height="3.2" rx="1.6" fill="#fff"/><rect x="16" y="27" width="28" height="2.2" fill="#fff"/><path d="M16 27h28" stroke="#fff" stroke-width="1"/>`,
    fa: `${stripes3h("#239F40", "#fff", "#DA0000")}<circle cx="30" cy="20" r="4.2" fill="none" stroke="#DA0000" stroke-width="1.8"/>`,
    ps: `${stripes3v("#000", "#D32011", "#007A36")}<circle cx="30" cy="20" r="6" fill="none" stroke="#fff" stroke-width="1.6"/>`,
    hi: `${stripes3h("#FF9933", "#fff", "#138808")}<circle cx="30" cy="20" r="4.6" fill="none" stroke="#000080" stroke-width="1.1"/><circle cx="30" cy="20" r="0.9" fill="#000080"/>`,
    bn: `<rect width="60" height="40" fill="#006A4E"/><circle cx="27" cy="20" r="11" fill="#F42A41"/>`,
    id: `<rect width="60" height="20" fill="#CE1126"/><rect y="20" width="60" height="20" fill="#fff"/>`,
    ms: `<rect width="60" height="40" fill="#fff"/>${[0, 1, 2, 3].map((i) => `<rect y="${i * 11.4}" width="60" height="5.7" fill="#CC0001"/>`).join("")}<rect width="30" height="22.8" fill="#010066"/><circle cx="12" cy="11.4" r="6.4" fill="#FC0"/><circle cx="14" cy="11.4" r="5.4" fill="#010066"/>${star(21, 11.4, 4.4, "#FC0")}`,
    zh: `<rect width="60" height="40" fill="#DE2910"/>${star(11, 11, 6.4, "#FFDE00")}${star(22, 5, 2, "#FFDE00")}${star(26, 10, 2, "#FFDE00")}${star(26, 16, 2, "#FFDE00")}${star(22, 21, 2, "#FFDE00")}`,
    ja: `<rect width="60" height="40" fill="#fff"/><circle cx="30" cy="20" r="11" fill="#BC002D"/>`,
    ko: `<rect width="60" height="40" fill="#fff"/><path d="M20 20a10 10 0 0 1 20 0z" fill="#CD2E3A"/><path d="M20 20a10 10 0 0 0 20 0z" fill="#0047A0"/><circle cx="25" cy="20" r="5" fill="#CD2E3A"/><circle cx="35" cy="20" r="5" fill="#0047A0"/><g stroke="#000" stroke-width="1.6"><path d="M7 8l5 3M8.5 5.5l5 3M5.5 10.5l5 3"/><path d="M48 29l5 3M46.5 31.5l5 3M49.5 26.5l5 3"/><path d="M53 8l-5 3M51.5 5.5l-5 3M54.5 10.5l-5 3"/><path d="M12 29l-5 3M13.5 31.5l-5 3M10.5 26.5l-5 3"/></g>`,
    ru: stripes3h("#fff", "#0039A6", "#D52B1E"),
    uz: `${stripes3h("#0099B5", "#fff", "#1EB53A")}<rect y="12.4" width="60" height="1.4" fill="#CE1126"/><rect y="26.2" width="60" height="1.4" fill="#CE1126"/><circle cx="9" cy="6.6" r="4" fill="#fff"/><circle cx="10.6" cy="6.6" r="3.4" fill="#0099B5"/>`,
    fr: stripes3v("#0055A4", "#fff", "#EF4135"),
    es: `<rect width="60" height="40" fill="#AA151B"/><rect y="10" width="60" height="20" fill="#F1BF00"/>`,
    de: stripes3h("#000", "#DD0000", "#FFCE00"),
    sw: `<rect width="60" height="40" fill="#1EB53A"/><path d="M0 40L60 0V40z" fill="#00A3DD"/><path d="M0 40L60 0" stroke="#FCD116" stroke-width="13"/><path d="M0 40L60 0" stroke="#000" stroke-width="8"/>`,
  };
  return `<span class="lang-flag"><svg viewBox="0 0 60 40" aria-hidden="true">${flags[code] || flags.en}</svg></span>`;
}

function langNativeName(code) {
  return (LANG_OPTIONS.find((l) => l.code === code) || LANG_OPTIONS[0]).name;
}

function openLanguageModal() {
  document.querySelectorAll(".lang-overlay").forEach((el) => el.remove());
  const active = store.getLanguage();

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay reciter-overlay lang-overlay";
  overlay.innerHTML = `
    <div class="modal reciter-modal" role="dialog" aria-label="Choose language">
      <button class="icon-btn modal-close" id="lang-close" aria-label="Close">${ICONS.close}</button>
      <h2>Choose Language</h2>
      <p class="modal-sub">Applies to Quran with Translation.</p>
      <div class="reciter-list">
        ${LANG_OPTIONS.map((l) => `
          <button type="button" class="reciter-option lang-option ${l.code === active ? "is-active" : ""}" data-code="${l.code}" aria-pressed="${l.code === active}">
            ${langFlagSvg(l.code)}
            <span class="reciter-option__text"><span class="reciter-option__name" lang="${l.code}">${l.name}</span></span>
            <span class="reciter-option__tick" aria-hidden="true">${TICK_ICON}</span>
          </button>`).join("")}
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const onKey = (e) => { if (e.key === "Escape") close(); };
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
  document.addEventListener("keydown", onKey);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  overlay.querySelector("#lang-close").addEventListener("click", close);

  overlay.querySelectorAll(".lang-option").forEach((btn) => {
    btn.addEventListener("click", () => {
      const code = btn.dataset.code;
      overlay.querySelectorAll(".lang-option").forEach((b) => {
        const on = b === btn;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", String(on));
      });
      const changed = code !== store.getLanguage();
      if (changed) {
        store.setLanguage(code);
        toast(`Language: ${langNativeName(code)}`, "success");
      }
      // close first (same 250 ms as the other popups), then rebuild the page in the new language
      setTimeout(() => { close(); if (changed) renderView(); }, 250);
    });
  });
}

(function wireLanguagePopup() {
  if (window.__langPopupWired) return;
  window.__langPopupWired = true;

  // Any button with data-lang-open opens the popup (works after every re-render)
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-lang-open]");
    if (!b) return;
    e.preventDefault();
    openLanguageModal();
  });

  // Add the language button to the Word by Word top bar
  const addToWordByWord = () => {
    const actions = document.querySelector("#qm-reader .reader-topbar__actions");
    if (!actions || actions.querySelector("[data-lang-open]")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "icon-btn lang-icon-btn";
    btn.setAttribute("data-lang-open", "");
    btn.setAttribute("aria-label", "Choose language");
    btn.title = "Choose language";
    btn.innerHTML = langFlagSvg(store.getLanguage());
    actions.insertBefore(btn, actions.firstChild);
  };
  const root = document.getElementById("app") || document.body;
  new MutationObserver(addToWordByWord).observe(root, { childList: true, subtree: true });
  addToWordByWord();
})();

/* =====================================================
   TRANSLATION + TAFSIR CHOOSER  (Settings, under "Download Quran")
   Two rows: Translation [Change]  and  Tafsir [Change].
   Each Change opens a popup: language (flag + own name), then its choices.
   Paste directly above the BOOT comment.
   ===================================================== */
(function wireEditionPicker() {
  if (window.__edPickerWired) return;
  window.__edPickerWired = true;

  const curLang = () => (store.getLanguage ? store.getLanguage() : "en") || "en";

  function currentName(kind, lang) {
    if (kind === "translation") {
      const id = api.selectedTranslation(lang);
      const o = api.translationOptions(lang).find((x) => x.id === id);
      return o ? o.name : "";
    }
    const slug = api.selectedTafsir(lang);
    const o = api.tafsirOptions(lang).find((x) => x.slug === slug);
    return o ? o.name : "";
  }

  function subHtml(kind) {
    const lang = curLang();
    if (kind === "tafsir" && !api.hasTafsir(lang)) {
      return `No tafsir online for ${langNativeName(lang)}`;
    }
    return `${langNativeName(lang)} · ${currentName(kind, lang)}`;
  }

  function paintBar() {
    const t = document.getElementById("ed-sub-translation");
    const f = document.getElementById("ed-sub-tafsir");
    if (t) t.textContent = subHtml("translation");
    if (f) f.textContent = subHtml("tafsir");
  }

  function openPicker(kind) {
    document.querySelectorAll(".ed-overlay").forEach((el) => el.remove());
    const isTr = kind === "translation";
    const here = curLang();
    const groups = LANG_OPTIONS
      .map((l) => ({ l, opts: isTr ? api.translationOptions(l.code) : api.tafsirOptions(l.code) }))
      .filter((g) => g.opts.length); // languages with no tafsir are not listed

    const overlay = document.createElement("div");
    overlay.className = "modal-overlay reciter-overlay lang-overlay ed-overlay";
    overlay.innerHTML = `
      <div class="modal reciter-modal" role="dialog" aria-label="${isTr ? "Choose translation" : "Choose tafsir"}">
        <button class="icon-btn modal-close" id="ed-close" aria-label="Close">${ICONS.close}</button>
        <h2>${isTr ? "Choose Translation" : "Choose Tafsir"}</h2>
        <p class="modal-sub">${isTr ? "Pick the translation for each language." : "Pick the tafsir for each language."}</p>
        <div class="reciter-list ed-list">
          ${groups.map((g) => {
            const sel = isTr ? api.selectedTranslation(g.l.code) : api.selectedTafsir(g.l.code);
            return `<div class="ed-group" data-lang="${g.l.code}">
              <div class="ed-group__head">${langFlagSvg(g.l.code)}<span lang="${g.l.code}">${g.l.name}</span></div>
              ${g.opts.map((o) => {
                const id = isTr ? o.id : o.slug;
                return `<button type="button" class="reciter-option ed-option ${id === sel ? "is-active" : ""}" data-lang="${g.l.code}" data-id="${id}" aria-pressed="${id === sel}">
                  <span class="reciter-option__text"><span class="reciter-option__name">${o.name}</span></span>
                  <span class="reciter-option__tick" aria-hidden="true">${TICK_ICON}</span>
                </button>`;
              }).join("")}
            </div>`;
          }).join("")}
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const onKey = (e) => { if (e.key === "Escape") close(); };
    const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey); };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
    overlay.querySelector("#ed-close").addEventListener("click", close);

    // open at the language the reader is using now
    const list = overlay.querySelector(".ed-list");
    const mine = list.querySelector(`.ed-group[data-lang="${here}"]`);
    if (mine) list.scrollTop = mine.offsetTop - list.offsetTop;

    overlay.querySelectorAll(".ed-option").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lang = btn.dataset.lang, id = btn.dataset.id;
        api.setEdition(kind, lang, id);
        overlay.querySelectorAll(`.ed-option[data-lang="${lang}"]`).forEach((b) => {
          const on = b === btn;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-pressed", String(on));
        });
        toast(`${isTr ? "Translation" : "Tafsir"} saved`, "success");
        paintBar();
        setTimeout(close, 250);
      });
    });
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ed-open]");
    if (!b) return;
    e.preventDefault();
    openPicker(b.dataset.edOpen);
  });

  function mount() {
    const anchor = document.querySelector(".od-wrap");
    if (!anchor || !anchor.parentNode) return;
    const nx = anchor.nextElementSibling;
    if (nx && nx.classList.contains("ed-wrap")) return;
    const wrap = document.createElement("div");
    wrap.className = "od-wrap ed-wrap";
    wrap.innerHTML = `
      <div class="ed-card">
        <div class="ed-row">
          <div class="ed-text"><div class="ed-title">Translation</div><div class="ed-sub" id="ed-sub-translation"></div></div>
          <button type="button" class="btn btn--ghost btn--sm" data-ed-open="translation">Change</button>
        </div>
        <div class="ed-sep"></div>
        <div class="ed-row">
          <div class="ed-text"><div class="ed-title">Tafsir</div><div class="ed-sub" id="ed-sub-tafsir"></div></div>
          <button type="button" class="btn btn--ghost btn--sm" data-ed-open="tafsir">Change</button>
        </div>
      </div>`;
    anchor.after(wrap);
    paintBar();
  }

  new MutationObserver(mount).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  mount();
})();

/* =====================================================================
   NET GUARD  (new)
   Paste this block directly above the BOOT comment of app.js.
   - No internet: outside requests fail at once, so the Translation and
     Word-by-Word pages show Arabic instead of a circle that never ends.
   - Weak internet: an outside request that takes too long is stopped.
   - When the internet comes back, a page that failed loads again by itself.
   - Frees the page scroll if a lock class is left behind by mistake.
   ===================================================================== */
(function netGuard() {
  if (window.__netGuardWired) return;
  window.__netGuardWired = true;

  const realFetch = window.fetch.bind(window);
  let failed = false;

  window.fetch = function (input, init) {
    let url = "";
    try { url = typeof input === "string" ? input : (input && input.url) || String(input); } catch (e) { url = ""; }
    let outside = false;
    try { outside = new URL(url, location.href).origin !== location.origin; } catch (e) { outside = false; }
    const hasSignal = !!((init && init.signal) || (input && typeof input === "object" && input.signal && input.url && input.signal.aborted));
    if (!outside || hasSignal) return realFetch(input, init);

    if (navigator.onLine === false) {
      failed = true;
      return Promise.reject(new TypeError("Offline"));
    }
    const ctrl = new AbortController();
    const wait = /onrender\.com/.test(url) ? 45000 : 9000;
    const timer = setTimeout(() => { failed = true; ctrl.abort(); }, wait);
    return realFetch(input, Object.assign({}, init || {}, { signal: ctrl.signal })).then(
      (res) => { clearTimeout(timer); return res; },
      (err) => { clearTimeout(timer); failed = true; throw err; }
    );
  };

  // internet is back: load the stuck page again, once
  window.addEventListener("online", () => {
    if (!failed) return;
    failed = false;
    setTimeout(() => {
      if (document.querySelector(".modal-overlay")) return;
      try { renderView(); } catch (e) { /* ignore */ }
    }, 600);
  });

  // a leftover scroll lock must never freeze the page
  const root = document.documentElement;
  const free = () => {
    if (root.classList.contains("modal-scroll-lock") && !document.querySelector(".modal-overlay")) {
      root.classList.remove("modal-scroll-lock");
    }
    if (root.classList.contains("afp-lock") && !document.querySelector(".afp, .afp-overlay, [class*='afp-sheet']")) {
      root.classList.remove("afp-lock");
    }
  };
  ["touchstart", "wheel", "pointerdown"].forEach((ev) =>
    document.addEventListener(ev, free, { capture: true, passive: true })
  );

  // the "page is loading" lock must never outlive the loading itself
  let idle = 0;
  setInterval(() => {
    const view = document.getElementById("view");
    const locked = root.classList.contains("ld-lock") || root.classList.contains("ld-hold");
    const blank = !!(view && view.classList.contains("ld-blank"));
    if (locked && !blank) { root.classList.remove("ld-lock", "ld-hold"); idle = 0; return; }
    if (!blank) { idle = 0; return; }
    const subLoading = /^Detecting location/i.test(((document.querySelector("#view .section__sub") || {}).textContent || "").trim());
    const realLoading = document.querySelector("#translation-content > .loading-state, #qm-words > .qm-loading") || subLoading;
    if (realLoading) { idle = 0; return; }
    if (++idle >= 4) {
      idle = 0;
      view.classList.remove("ld-blank");
      root.classList.remove("ld-lock", "ld-hold");
      const sp = view.querySelector(":scope > .ld-page");
      if (sp) sp.remove();
    }
  }, 1000);
})();

/* =====================================================================
   PRAYER TIMES PAGE  (new)  -  Direction & Prayers page only
   Paste this block directly above the BOOT comment of app.js.
   It adds the banner, the sky prayer card, the city sheet and the prayer list
   (Shafi/Hanafi, bells, azan reciter, alarm wheel, notifications).
   It only touches the old prayer-times card (it hides that one). The Qibla
   card and every other page are not touched.
   ===================================================================== */
(function prayerX() {
  if (window.__pxWired) return;
  window.__pxWired = true;

  /* ---------------- settings: saved on this device (only after "Accept" on the cookie bar) ---------------- */
  const PREF_KEY = "quran.prayerPrefs";
  const CACHE_KEY = "quran.prayerCache";
  const FIRED_KEY = "quran.prayerFired";
  const memory = {};
  const consent = () => { try { return localStorage.getItem("quran.cookieConsent") === "accepted"; } catch (e) { return false; } };
  function rd(key, fallback) {
    try {
      if (consent()) { const v = localStorage.getItem(key); if (v) return JSON.parse(v); }
    } catch (e) { /* ignore */ }
    return memory[key] !== undefined ? memory[key] : fallback;
  }
  function wr(key, val) {
    memory[key] = val;
    try { if (consent()) localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* ignore */ }
  }
  const prefs = (function () {
    const p = rd(PREF_KEY, {}) || {};
    p.school = p.school === 1 ? 1 : 0;
    p.azan = p.azan || "makkah-1";
    p.alarms = p.alarms || {};
    p.log = p.log || {};
    return p;
  })();
  const savePrefs = () => wr(PREF_KEY, prefs);

  /* ---------------- constants ---------------- */
  const ORDER = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const AR = { Fajr: "الفَجْر", Dhuhr: "الظُّهْر", Asr: "العَصْر", Maghrib: "المَغْرِب", Isha: "العِشَاء", Jumuah: "الجُمُعَة" };
  const CLIP_SECONDS = 30;           // how long the azan plays when an alert fires
  const DEFAULT_BEFORE = 15 * 60;    // default alert: 15 minutes before the prayer
  const AZANS = [
    ["makkah-1", "Makkah 1", "Masjid al-Haram"], ["makkah-2", "Makkah 2", "Masjid al-Haram"],
    ["madinah-1", "Madinah 1", "Masjid an-Nabawi"], ["madinah-2", "Madinah 2", "Masjid an-Nabawi"],
    ["alafasy", "Mishary Alafasy", "Kuwait"], ["al-qatami", "Nasser Al-Qatami", "Saudi Arabia"],
    ["al-nafees", "Ahmad Al-Nafees", "Kuwait"], ["aqsa", "Al-Aqsa", "Jerusalem"],
    ["cairo", "Cairo", "Egypt"], ["pakistan", "Pakistan", "Azan-e-Pak"],
    ["istanbul", "Istanbul", "Turkey"], ["kuwait", "Kuwait", "Grand Mosque"],
    ["dubai", "Dubai", "UAE"], ["qatar", "Doha", "Qatar"],
    ["morocco", "Morocco", "Maghrebi style"], ["algeria", "Algeria", "Maghrebi style"],
    ["indonesia", "Indonesia", "Adzan"], ["malaysia", "Malaysia", "Azan"],
    ["bosnia", "Sarajevo", "Bosnia"], ["yemen", "Yemen", "Sana'a"],
    ["oman", "Oman", "Muscat"], ["sudan", "Sudan", "Khartoum"],
    ["bahrain", "Bahrain", "Manama"], ["iraq", "Iraq", "Baghdad"],
  ].map((a) => ({ id: a[0], name: a[1], place: a[2], url: "audio/azan/" + a[0] + ".mp3" }));

  /* ---------------- small helpers ---------------- */
  const pad = (n) => String(n).padStart(2, "0");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toSec = (str) => { const m = /(\d{1,2}):(\d{2})/.exec(String(str || "")); return m ? (+m[1]) * 3600 + (+m[2]) * 60 : 0; };
  const hm = (sec) => { sec = ((Math.round(sec) % 86400) + 86400) % 86400; return pad(Math.floor(sec / 3600)) + ":" + pad(Math.floor((sec % 3600) / 60)); };
  function clock12(sec) {
    sec = ((sec % 86400) + 86400) % 86400;
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    return { t: (h % 12 || 12) + ":" + pad(m), ap: h >= 12 ? "pm" : "am" };
  }
  function rem(sec, long) {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    if (h > 0) return h + "h " + m + "m";
    if (m > 0) return m + "m";
    return sec + "s";
  }
  function partsIn(tz) {
    let f;
    try {
      f = new Intl.DateTimeFormat("en-GB", { timeZone: tz || undefined, hourCycle: "h23", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    } catch (e) {
      f = new Intl.DateTimeFormat("en-GB", { hourCycle: "h23", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
    }
    const o = {};
    f.formatToParts(new Date()).forEach((p) => { o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day, wd: o.weekday, sec: (+o.hour % 24) * 3600 + (+o.minute) * 60 + (+o.second) };
  }
  function addDays(ymd, n) {
    const d = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d + n));
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
  }
  const dayLabel = (ymd) => new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  function methodFor(lat, lon) {
    if (lat >= 5 && lat <= 38 && lon >= 60 && lon <= 92) return 1;     // Karachi
    if (lat >= 12 && lat <= 32 && lon >= 34 && lon <= 56) return 4;    // Umm al-Qura
    if (lat >= 24 && lat <= 50 && lon >= -125 && lon <= -65) return 2; // North America
    return 3;                                                          // Muslim World League
  }

  const vib = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms || 30); } catch (e) { /* ignore */ } };
  const ymdKey = (y) => y.y + "-" + pad(y.m) + "-" + pad(y.d);
  const dowOf = (y) => new Date(Date.UTC(y.y, y.m - 1, y.d)).getUTCDay();
  const diffDays = (a, b) => Math.round((Date.UTC(b.y, b.m - 1, b.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  const parseKey = (k) => { const m = /^(\d+)-(\d+)-(\d+)$/.exec(k); return { y: +m[1], m: +m[2], d: +m[3] }; };

  /* ---------------- icons ---------------- */
  const P = {
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.800 12 21 12 21z" fill="currentColor" stroke="none"/><circle cx="12" cy="9.500" r="2.600" fill="#fff" stroke="none"/>',
    nav: '<path d="M4 11.500 20 4l-7.500 16-1.800-6.700z" fill="currentColor" stroke="none"/>',
    down: '<path d="m6 9 6 6 6-6"/>', up: '<path d="m6 15 6-6 6 6"/>', left: '<path d="m15 6-6 6 6 6"/>', right: '<path d="m9 6 6 6-6 6"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15z"/><path d="M10 21a2 2 0 0 0 4 0"/>',
    bellOn: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15z" fill="currentColor"/><path d="M10 21a2 2 0 0 0 4 0"/>',
    menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
    speaker: '<path d="M4 10v4h4l5 4V6l-5 4z" fill="currentColor"/><path d="M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>',
    alarm: '<circle cx="12" cy="13" r="7.500"/><path d="M12 9v4.500l3 1.500M4 5.500 7 3M20 5.500 17 3"/>',
    check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', play: '<path d="M8 5.500v13l11-6.500z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M8 5h3v14H8zM13 5h3v14h-3z" fill="currentColor" stroke="none"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>',
    target: '<circle cx="12" cy="12" r="6.500"/><circle cx="12" cy="12" r="2.200" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    search: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.500l3.500 2"/>',
    sunrise: '<path d="M3 17h18M7 17a5 5 0 0 1 10 0M12 6v3M5.200 10.200l1.800 1.800M18.800 10.200 17 12M4 20.500h16"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>',
    sunlow: '<path d="M6.500 17a5.500 5.500 0 0 1 11 0M12 6v2.500M4.500 10.500l1.700 1.700M19.500 10.500l-1.700 1.700M2.500 17h19M6 20.500h12"/>',
    moonm: '<path d="M16 4.500a8 8 0 1 0 3.500 12.800A8.500 8.500 0 0 1 16 4.500z" fill="currentColor"/><circle cx="6.500" cy="16.500" r="1.500" fill="currentColor" stroke="none"/>',
    moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z" fill="currentColor"/>',
    swap: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>',
    man: '<circle cx="12" cy="5.500" r="3"/><path d="M7.500 21v-8.500a4.500 4.500 0 0 1 9 0V21M12 13v8"/>',
    group: '<circle cx="12" cy="6" r="2.400"/><circle cx="5" cy="8" r="2"/><circle cx="19" cy="8" r="2"/><path d="M8.500 20v-6a3.500 3.500 0 0 1 7 0v6M2.500 18v-4a2.500 2.500 0 0 1 4-2M21.500 18v-4a2.500 2.500 0 0 0-4-2"/>',
    star: '<path d="m12 2.500 2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.300 6.100 20.500l1.200-6.500L2.500 9.400l6.600-.9z" fill="currentColor"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    cal: '<rect x="3.500" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.500 10h17"/>',
  };
  const ic = (n, s) => '<svg class="px-ic" viewBox="0 0 24 24" width="' + (s || 20) + '" height="' + (s || 20) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[n] || "") + "</svg>";
  const PRAYER_ICON = { Fajr: "sunrise", Dhuhr: "sun", Asr: "sunlow", Maghrib: "moonm", Isha: "moon" };
  const MOSQUE_SKY = '<svg viewBox="0 0 320 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g fill="currentColor"><rect x="196" y="20" width="9" height="100"/><path d="M200.500 4l5 16h-10z"/><rect x="270" y="34" width="8" height="86"/><path d="M274 18l4.500 16h-9z"/><path d="M206 120V86c0-20 19-34 38-34s38 14 38 34v34z"/><rect x="241" y="30" width="6" height="22"/><path d="M244 20l3.500 10h-7z"/><rect x="120" y="50" width="8" height="70"/><path d="M124 36l4 14h-8z"/></g></svg>';
  const MOSQUE_ART = '<svg viewBox="0 0 170 190" aria-hidden="true"><defs><linearGradient id="pxm1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6d7190"/><stop offset="1" stop-color="#3b3e57"/></linearGradient><linearGradient id="pxm2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a8fb0"/><stop offset="1" stop-color="#4a4d6a"/></linearGradient></defs>'
    + '<rect x="14" y="42" width="11" height="140" fill="url(#pxm1)"/><path d="M19.500 12l7 30h-14z" fill="#7a7f9f"/><rect x="11" y="68" width="17" height="5" fill="#d9a23c"/><rect x="11" y="96" width="17" height="5" fill="#d9a23c"/>'
    + '<rect x="145" y="30" width="11" height="152" fill="url(#pxm1)"/><path d="M150.500 4l7 26h-14z" fill="#7a7f9f"/><rect x="142" y="60" width="17" height="5" fill="#d9a23c"/><rect x="142" y="92" width="17" height="5" fill="#d9a23c"/>'
    + '<path d="M44 182v-52c0-30 18-52 41-52s41 22 41 52v52z" fill="url(#pxm2)"/><rect x="82" y="56" width="6" height="22" fill="#9094b4"/><path d="M85 40l4 16h-8z" fill="#d9a23c"/>'
    + '<path d="M40 182v-32h90v32z" fill="#454863"/><g fill="#ffcf6b"><path d="M52 182v-20a7 7 0 0 1 14 0v20z"/><path d="M78 182v-24a7 7 0 0 1 14 0v24z"/><path d="M104 182v-20a7 7 0 0 1 14 0v20z"/></g><rect x="0" y="182" width="170" height="4" fill="#2f3148"/></svg>';

  /* ---------------- prayer data (aladhan) ---------------- */
  const memo = new Map();
  function diskGet(key) { const c = rd(CACHE_KEY, {}); return c && c[key]; }
  function diskPut(key, val) {
    const c = rd(CACHE_KEY, {}) || {};
    c[key] = val;
    const keys = Object.keys(c);
    while (keys.length > 14) delete c[keys.shift()];
    wr(CACHE_KEY, c);
  }
  function getDay(loc, ymd, school) {
    const key = [loc.lat.toFixed(2), loc.lon.toFixed(2), ymd.y, ymd.m, ymd.d, school].join("|");
    if (memo.has(key)) return memo.get(key);
    const p = (async () => {
      const ds = pad(ymd.d) + "-" + pad(ymd.m) + "-" + ymd.y;
      const url = "https://api.aladhan.com/v1/timings/" + ds + "?latitude=" + loc.lat + "&longitude=" + loc.lon +
        "&method=" + methodFor(loc.lat, loc.lon) + "&school=" + school + (loc.tz ? "&timezonestring=" + encodeURIComponent(loc.tz) : "");
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error("bad");
        const j = await r.json();
        const t = j.data.timings, h = j.data.date.hijri;
        const out = {
          t: { Fajr: t.Fajr, Sunrise: t.Sunrise, Dhuhr: t.Dhuhr, Asr: t.Asr, Maghrib: t.Maghrib, Isha: t.Isha },
          hijri: { d: +h.day, m: h.month.number, mn: h.month.en, y: +h.year },
        };
        diskPut(key, out);
        return out;
      } catch (e) {
        const d = diskGet(key);
        if (d) return d;
        throw e;
      }
    })();
    memo.set(key, p);
    p.catch(() => memo.delete(key));
    return p;
  }

  /* ---------------- places ---------------- */
  async function reverseName(lat, lon) {
    try {
      const r = await fetch("https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + lat + "&longitude=" + lon + "&localityLanguage=en");
      const j = await r.json();
      return { name: j.city || j.locality || j.principalSubdivision || "Your location", region: j.principalSubdivision || "", country: j.countryName || "" };
    } catch (e) { return { name: "Your location", region: "", country: "" }; }
  }
  async function searchCity(q) {
    const r = await fetch("https://geocoding-api.open-meteo.com/v1/search?name=" + encodeURIComponent(q) + "&count=8&language=en&format=json");
    const j = await r.json();
    return (j.results || []).map((x) => ({ name: x.name, region: x.admin1 || "", country: x.country || "", lat: x.latitude, lon: x.longitude, tz: x.timezone || "" }));
  }
  function gps() {
    return new Promise((res, rej) => {
      if (!navigator.geolocation) return rej(new Error("none"));
      navigator.geolocation.getCurrentPosition((p) => res(p.coords), rej, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 });
    });
  }
  async function locFromGps() {
    const c = await gps();
    const n = await reverseName(c.latitude, c.longitude);
    let tz = ""; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* ignore */ }
    return { lat: c.latitude, lon: c.longitude, name: n.name, region: n.region, country: n.country, tz: tz, auto: true };
  }
  const uniq = (arr) => arr.filter((v, i) => v && arr.indexOf(v) === i);
  const locLine = (l) => uniq([l.name, l.country]).join(", ");

  /* ---------------- sound: tick, chime, azan ---------------- */
  let ac = null;
  function audioCtx() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === "suspended") ac.resume();
    } catch (e) { ac = null; }
    return ac;
  }
  let lastTick = 0;
  function tick() {
    const now = Date.now();
    if (now - lastTick < 28) return;
    lastTick = now;
    const c = audioCtx();
    if (!c) return;
    const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(2600, t); o.frequency.exponentialRampToValueAtTime(1300, t + 0.02);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.04);
    try { if (navigator.vibrate) navigator.vibrate(4); } catch (e) { /* ignore */ }
  }
  function chime() {
    const c = audioCtx();
    if (!c) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const t = c.currentTime + i * 0.45, o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 1.7);
    });
  }
  const azanEl = new Audio();
  azanEl.preload = "none";
  let stopTimer = 0, fadeTimer = 0;
  function stopAzan() {
    clearTimeout(stopTimer); clearInterval(fadeTimer);
    try { azanEl.pause(); azanEl.currentTime = 0; azanEl.volume = 1; } catch (e) { /* ignore */ }
  }
  function unlockAudio() {
    audioCtx();
    try { azanEl.volume = 0; const pr = azanEl.play(); if (pr && pr.then) pr.then(() => { azanEl.pause(); azanEl.volume = 1; }).catch(() => { azanEl.volume = 1; }); } catch (e) { /* ignore */ }
  }
  const avail = {};
  async function isThere(a) {
    if (avail[a.id] !== undefined) return avail[a.id];
    try { const r = await fetch(a.url, { method: "HEAD", cache: "no-store" }); avail[a.id] = r.ok; } catch (e) { avail[a.id] = false; }
    return avail[a.id];
  }
  const azanById = (id) => AZANS.find((a) => a.id === id) || AZANS[0];

  /* ---------------- state ---------------- */
  const S = { loc: null, ymd: null, day: null, tom: null, wd: "", listOff: 0, open: false, err: "", loading: false };

  async function loadToday() {
    if (!S.loc) return;
    const n = partsIn(S.loc.tz);
    const ymd = { y: n.y, m: n.m, d: n.d };
    try {
      const day = await getDay(S.loc, ymd, prefs.school);
      let tom = null;
      try { tom = await getDay(S.loc, addDays(ymd, 1), prefs.school); } catch (e) { tom = null; }
      S.ymd = ymd; S.wd = n.wd; S.day = day; S.tom = tom; S.err = "";
    } catch (e) { S.ymd = S.ymd || ymd; S.wd = n.wd; S.err = "Could not load prayer times. Check your internet and try again."; }
  }

  /* ---------------- period / next prayer ---------------- */
  function calc(day, tom, now) {
    const T = (k) => toSec(day.t[k]);
    const f = T("Fajr"), sr = T("Sunrise"), dh = T("Dhuhr"), as = T("Asr"), mg = T("Maghrib"), is = T("Isha");
    const tf = (tom ? toSec(tom.t.Fajr) : f) + 86400;
    if (now < f) return { next: "Fajr", nextSec: f, prevSec: is - 86400, sky: "night", status: "Isha ends at " + hm(f), dot: "green", a: 4, b: -1, cur: 4 };
    if (now < sr) return { next: "Dhuhr", nextSec: dh, prevSec: f, sky: "dawn", status: "Fajr ends at " + hm(sr) + " (sunrise)", dot: "green", a: 0, b: 1, cur: 0 };
    if (now < dh) return { next: "Dhuhr", nextSec: dh, prevSec: f, sky: "morning", status: "Sunrise was at " + hm(sr) + (now >= sr + 1200 ? " · Duha time" : ""), dot: "sun", a: 0, b: 1, cur: -1 };
    if (now < as) return { next: "Asr", nextSec: as, prevSec: dh, sky: "noon", status: "Dhuhr ends at " + hm(as), dot: "green", a: 1, b: 2, cur: 1 };
    if (now < mg) return { next: "Maghrib", nextSec: mg, prevSec: as, sky: "afternoon", status: "Asr ends at " + hm(mg), dot: "green", a: 2, b: 3, cur: 2 };
    if (now < is) return { next: "Isha", nextSec: is, prevSec: mg, sky: "sunset", status: "Maghrib ends at " + hm(is), dot: "green", a: 3, b: 4, cur: 3 };
    return { next: "Fajr", nextSec: tf, prevSec: is, sky: "night", status: "Isha ends at " + hm(tf), dot: "green", a: 4, b: -1, cur: 4, tomorrow: true };
  }
  const prayerName = (k) => (k === "Dhuhr" && S.wd === "Fri" ? "Jumu'ah" : k);
  const prayerAr = (k) => (k === "Dhuhr" && S.wd === "Fri" ? AR.Jumuah : AR[k]);

  /* ---------------- render: banner + sky card ---------------- */
  function bannerHtml() {
    return '<div class="px-hello"><div class="px-hello__loc" data-px="open-loc">' + ic("pin", 22) + '<span data-px="locname">' + esc(S.loc ? locLine(S.loc) : "Choose a location") + '</span></div><div class="px-hello__hi">Assalamu Alaikum!</div></div>'
      + '<div class="px-banner"><div class="px-banner__date" data-px="hijri">--</div>'
      + '<div class="px-banner__clock" data-px="clock">--:--</div>'
      + '<div class="px-banner__next">' + ic("clock", 34) + '<div><div class="px-banner__n1" data-px="bn1">Next Prayer</div><div class="px-banner__n2" data-px="bn2"></div></div></div>'
      + '<div class="px-banner__art">' + MOSQUE_ART + "</div></div>";
  }
  function cardHtml() {
    const C = 2 * Math.PI * 47;
    return '<section class="px-card px-sky--night" data-px="card">'
      + '<div class="px-card__stars"></div><div class="px-card__mosque">' + MOSQUE_SKY + "</div>"
      + '<div class="px-card__top"><button type="button" class="px-pill" data-px="open-loc">' + ic("nav", 17) + '<span data-px="pillname">' + esc(S.loc ? S.loc.name : "Location") + "</span>" + ic("down", 15) + '</button><div class="px-card__hijri"><span data-px="moonico">' + ic("moon", 16) + '</span><span data-px="hijri2"></span></div></div>'
      + '<div class="px-card__mid"><div class="px-card__txt"><div class="px-card__name"><span data-px="pname">--</span><span class="px-card__ar" data-px="par"></span></div><div class="px-card__time" data-px="ptime">--:--</div></div>'
      + '<div class="px-ring"><svg viewBox="0 0 110 110"><defs><linearGradient id="px-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe29a"/><stop offset="1" stop-color="#ffb938"/></linearGradient></defs><circle cx="55" cy="55" r="47" class="px-ring__t"/><circle cx="55" cy="55" r="47" class="px-ring__p" data-px="ringp" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '" transform="rotate(-90 55 55)"/></svg><div class="px-ring__in"><span data-px="ringico"></span><b data-px="ringtxt">--</b><small>left</small></div></div></div>'
      + '<div class="px-card__status"><i class="px-dot" data-px="dot"></i><span data-px="status"></span></div>'
      + '<div class="px-line" data-px="line"></div>'
      + '<div class="px-card__more"><button type="button" class="px-more" data-px="more" aria-expanded="' + S.open + '" aria-label="Show all prayer times">' + ic(S.open ? "up" : "down", 18) + "</button></div>"
      + "</section>";
  }
  function lineHtml(day, info) {
    return '<div class="px-line__track"><i data-px="fill" style="width:0%"></i></div>' + ORDER.map((k, i) => {
      let cls = "";
      if (info) {
        if (i <= info.a) cls += " is-past";
        if (i === info.cur) cls += " is-cur";
        if (i === info.b) cls += " is-next";
      }
      return '<div class="px-node' + cls + '" style="left:' + (i * 25) + '%"><span class="px-node__ic">' + ic(PRAYER_ICON[k], 20) + '</span><i class="px-node__dot"></i><b>' + prayerName(k) + "</b><small>" + (day ? hm(toSec(day.t[k])) : "--:--") + "</small></div>";
    }).join("");
  }

  let root = null;
  const q = (k) => root && root.querySelector('[data-px="' + k + '"]');
  const setT = (k, v) => { const e = q(k); if (e && e.textContent !== v) e.textContent = v; };
  let lastSig = "";
  function paintLive() {
    if (!root || !root.isConnected) return;
    const n = S.loc ? partsIn(S.loc.tz) : partsIn();
    const c = clock12(n.sec);
    const clk = q("clock");
    if (clk) { const h = '<span>' + c.t + "</span><small>" + c.ap + "</small>"; if (clk.dataset.v !== h) { clk.dataset.v = h; clk.innerHTML = h; } }
    if (!S.day) return;
    const info = calc(S.day, S.tom, n.sec);
    const left = info.nextSec - n.sec;
    const sig = info.sky + "|" + info.next + "|" + S.ymd.d + "|" + prefs.school + "|" + S.wd;
    const card = q("card");
    if (sig !== lastSig && card) {
      lastSig = sig;
      card.className = "px-card px-sky--" + info.sky;
      setT("pname", prayerName(info.next));
      setT("par", prayerAr(info.next));
      const pt = hm(info.nextSec);
      setT("ptime", pt);
      q("ringico").innerHTML = ic(info.sky === "night" || info.sky === "sunset" ? "moon" : PRAYER_ICON[info.next] === "sunrise" ? "sunrise" : "sun", 22);
      q("moonico").innerHTML = ic(info.sky === "night" || info.sky === "sunset" || info.sky === "dawn" ? "moon" : "sun", 16);
      q("line").innerHTML = lineHtml(S.day, info);
      q("dot").className = "px-dot px-dot--" + info.dot;
      const h = S.day.hijri;
      setT("hijri2", h.d + " " + h.mn + " " + h.y);
      setT("hijri", pad(h.d) + "-" + pad(h.m) + "-" + h.y);
      renderList();
      renderTrack();
    }
    setT("status", info.status);
    setT("ringtxt", rem(left));
    setT("bn1", "Next Prayer - " + prayerName(info.next));
    setT("bn2", rem(left) + " remaining");
    const span = Math.max(60, info.nextSec - info.prevSec);
    const p = Math.min(1, Math.max(0, (n.sec - info.prevSec) / span));
    const fill = q("fill");
    if (fill) fill.style.width = (info.b >= 0 ? ((info.a + p) / 4) * 100 : 100).toFixed(2) + "%";
    const C = 2 * Math.PI * 47, ring = q("ringp");
    if (ring) ring.setAttribute("stroke-dashoffset", (C * (1 - p)).toFixed(1));
  }

  /* ---------------- list (Today ‹ ›, Shafi/Hanafi, bells, menu) ---------------- */
  function alarmCaption(k) {
    const a = prefs.alarms[k];
    if (!a || !a.on) return "";
    return a.time ? "Alert at " + a.time : "Alert 15 min before";
  }
  let listSeq = 0;
  const gender = () => (prefs.gender === "f" ? "f" : "m");
  function chkHtml(k, val, dis) {
    const f = gender() === "f";
    const one = '<button type="button" class="px-chk ' + (f ? (val ? "is-gold" : "") : val === 2 ? "is-gold" : val === 1 ? "is-one" : "") + '" data-act="chk" data-kind="one" data-prayer="' + k + '"' + (dis ? " disabled" : "") + ' aria-label="Prayed alone"><i class="px-circ"></i>' + ic("man", 16) + "</button>";
    if (f) return '<div class="px-chks">' + one + "</div>";
    const jam = '<button type="button" class="px-chk ' + (val === 2 ? "is-gold" : "") + '" data-act="chk" data-kind="jam" data-prayer="' + k + '"' + (dis ? " disabled" : "") + ' aria-label="Prayed in jamaat"><i class="px-circ"></i>' + ic("group", 20) + "</button>";
    return '<div class="px-chks">' + jam + one + "</div>";
  }
  const eidName = (h) => (h && h.m === 10 && h.d === 1 ? "Eid al-Fitr" : h && h.m === 12 && h.d === 10 ? "Eid al-Adha" : "");
  async function renderList() {
    const box = q("list");
    if (!box) return;
    box.hidden = !S.open;
    if (!S.open || !S.loc) return;
    const mySeq = ++listSeq;
    const off = S.listOff, ymd = addDays(S.ymd, off), dkey = ymdKey(ymd);
    let day = null, nextDay = null;
    try { day = off === 0 ? S.day : await getDay(S.loc, ymd, prefs.school); nextDay = off === 0 ? S.tom : await getDay(S.loc, addDays(ymd, 1), prefs.school).catch(() => null); } catch (e) { day = null; }
    if (!box.isConnected || mySeq !== listSeq) return;
    const title = off === 0 ? "Today" : off === 1 ? "Tomorrow" : off === -1 ? "Yesterday" : dayLabel(ymd).split(",")[0];
    const hj = day ? day.hijri : null;
    const sub = dayLabel(ymd) + (hj ? " · " + hj.d + " " + hj.mn + " " + hj.y + " AH" : "");
    const fri = dowOf(ymd) === 5, eid = eidName(hj), mode = gender();
    S.selMeta = { fri: fri, eid: eid };
    const lg = prefs.log[dkey] || {};
    const nowSec = off === 0 ? partsIn(S.loc.tz).sec : 0;
    let rows = "";
    if (day) {
      const T = (k) => toSec(day.t[k]);
      const ends = { Fajr: T("Sunrise"), Dhuhr: T("Asr"), Asr: T("Maghrib"), Maghrib: T("Isha"), Isha: nextDay ? toSec(nextDay.t.Fajr) : T("Fajr") };
      const info = off === 0 ? calc(S.day, S.tom, nowSec) : null;
      const started = (k) => off < 0 || (off === 0 && nowSec >= T(k));
      rows = ORDER.map((k) => {
        const on = prefs.alarms[k] && prefs.alarms[k].on;
        const cap = alarmCaption(k);
        const eidRow = (k === "Dhuhr" && eid && mode === "m") ? '<div class="px-row" data-prayer="Eid"><span class="px-tile px-tile--Eid">' + ic("star", 24) + '</span><div class="px-row__txt">' + chkHtml("Eid", lg.Eid || 0, !(off < 0 || (off === 0 && nowSec >= T("Sunrise")))) + "<b>" + eid + " prayer</b><small>after sunrise</small></div></div>" : "";
        const sunrise = k === "Dhuhr" ? '<div class="px-row px-row--sun"><span class="px-row__sun">' + ic("sun", 22) + '</span><span class="px-row__sn">Sunrise</span><span class="px-row__st">' + hm(T("Sunrise")) + "</span></div>" : "";
        const nm = (k === "Dhuhr" && fri) ? "Jumu'ah" : k;
        return sunrise + eidRow + '<div class="px-row' + (info && info.cur === ORDER.indexOf(k) ? " is-now" : "") + '" data-prayer="' + k + '">'
          + '<span class="px-tile px-tile--' + k + '">' + ic(PRAYER_ICON[k], 26) + "</span>"
          + '<div class="px-row__txt">' + chkHtml(k, lg[k] || 0, !started(k)) + "<b>" + nm + (info && info.cur === ORDER.indexOf(k) ? '<span class="px-now">Now</span>' : "") + "</b><small>" + hm(T(k)) + " – " + hm(ends[k]) + "</small>" + (cap ? '<em class="px-row__al">' + ic("bellOn", 11) + " " + cap + "</em>" : "") + "</div>"
          + '<button type="button" class="px-mini" data-act="menu" data-prayer="' + k + '" aria-label="' + k + ' options">' + ic("menu", 18) + "</button>"
          + '<b class="px-row__time">' + hm(T(k)) + "</b>"
          + '<button type="button" class="px-bell' + (on ? " is-on" : "") + '" data-act="bell" data-prayer="' + k + '" aria-pressed="' + (!!on) + '" aria-label="Alert for ' + k + '">' + ic(on ? "bellOn" : "bell", 20) + "</button></div>";
      }).join("");
    } else rows = '<p class="px-empty">Could not load this day. Check your internet.</p>';
    if (!box.querySelector(".px-list__rows")) {
      box.innerHTML = '<div class="px-list__head"><button type="button" class="px-round" data-act="prev" aria-label="Previous day">' + ic("left", 18) + '</button><div><b data-px="ltitle"></b><small data-px="lsub"></small></div><button type="button" class="px-round" data-act="next" aria-label="Next day">' + ic("right", 18) + "</button></div>"
        + '<div class="px-list__tool"><span>Asr timing</span><button type="button" class="px-school" data-act="school" aria-label="Switch between Shafi and Hanafi"><span data-px="lschool"></span>' + ic("swap", 14) + "</button></div>"
        + '<div class="px-list__rows" data-px="lrows"></div>';
    }
    const setTxt = (sel, v) => { const e = box.querySelector(sel); if (e && e.textContent !== v) e.textContent = v; };
    setTxt('[data-px="ltitle"]', title); setTxt('[data-px="lsub"]', sub); setTxt('[data-px="lschool"]', prefs.school ? "Hanafi" : "Shafi");
    const rowsEl = box.querySelector('[data-px="lrows"]');
    if (rowsEl._h !== rows) {
      rowsEl._h = rows;
      const tpl = document.createElement("template");
      tpl.innerHTML = rows;
      const fresh = Array.from(tpl.content.children), old = Array.from(rowsEl.children);
      const keyOf = (el) => el.getAttribute("data-prayer") || ("x" + (el.className || ""));
      if (fresh.length !== old.length || fresh.some((f, i) => keyOf(f) !== keyOf(old[i]))) { rowsEl.innerHTML = rows; }
      else fresh.forEach((f, i) => { if (old[i].outerHTML !== f.outerHTML) old[i].replaceWith(f); });
    }
    renderTrack();
  }

  /* ---------------- prayer record: check circles, ring, week row, insights ---------------- */
  const GOLD = "#e0a526", BLACK = "#0d0d0d", RED = "#e5484d";
  function dayVals(off) {
    // 2 = jamaat (gold), 1 = alone (black), -1 = missed (red), 0 = not yet / not tracked
    const key = ymdKey(addDays(S.ymd, off)), lg = prefs.log[key] || {};
    let ends = null;
    if (off === 0 && S.day) {
      const T = (k) => toSec(S.day.t[k]);
      ends = { Fajr: T("Sunrise"), Dhuhr: T("Asr"), Asr: T("Maghrib"), Maghrib: T("Isha"), Isha: (S.tom ? toSec(S.tom.t.Fajr) : T("Fajr")) + 86400 };
    }
    const now = off === 0 && S.loc ? partsIn(S.loc.tz).sec : 0;
    const tracked = true;
    return ORDER.map((k) => {
      const v = lg[k] || 0;
      if (v > 0) return gender() === "f" ? 2 : v;
      if (off > 0 || !tracked) return 0;
      if (off < 0) return -1;
      return ends && now >= ends[k] ? -1 : 0;
    });
  }
  function ringSvg(vals, size, thick, cls) {
    const r = 40, C = 2 * Math.PI * r, seg = C / 5;
    let out = '<svg viewBox="0 0 100 100" width="' + size + '" height="' + size + '" class="' + (cls || "") + '" aria-hidden="true">';
    vals.forEach((v, i) => {
      const col = v === 2 ? GOLD : v === 1 ? BLACK : v === -1 ? RED : "";
      out += '<circle cx="50" cy="50" r="' + r + '" fill="none" stroke-width="' + thick + '" stroke-dasharray="' + seg.toFixed(1) + " " + (C - seg).toFixed(1) + '" stroke-dashoffset="' + (-(i * C / 5)).toFixed(1) + '" transform="rotate(-90 50 50)" class="px-seg' + (col ? "" : " is-empty") + (v === 1 ? " is-one" : "") + '"' + (col ? ' stroke="' + col + '"' : "") + "/>";
    });
    return out + "</svg>";
  }
  function renderTrack() {
    const box = q("track");
    if (!box || !S.ymd) return;
    if (!prefs.logStart) { prefs.logStart = ymdKey(S.ymd); savePrefs(); }
    const off = Math.min(0, S.listOff), vals = dayVals(off), mode = gender();
    const prayed = vals.filter((v) => v > 0).length, jam = vals.filter((v) => v === 2).length, missed = vals.filter((v) => v === -1).length;
    const label = off === 0 ? "Today" : dayLabel(addDays(S.ymd, off));
    const sum = mode === "f" ? prayed + " of 5 prayed" : prayed + " of 5 prayed · " + jam + " in jamaat";
    const dow = dowOf(S.ymd), mon = -((dow + 6) % 7);
    let week = "";
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach((nm, i) => {
      const o = mon + i, v = dayVals(o), allRed = v.every((x) => x === -1), none = v.every((x) => x === 0);
      week += '<button type="button" class="px-day' + (o === 0 ? " is-today" : "") + (o === off ? " is-sel" : "") + (o > 0 ? " is-future" : "") + '" data-act="day" data-off="' + o + '" aria-label="' + nm + '">'
        + (allRed ? '<span class="px-day__x">' + ic("x", 16) + "</span>" : ringSvg(v, 34, 11, "px-day__r" + (none ? " is-none" : ""))) + "<small>" + nm + "</small></button>";
    });
    const html = '<div class="px-track__top"><div class="px-track__l"><b>Prayer record</b><small>' + label + '</small><span class="px-track__sum">' + sum + (missed ? " · " + missed + " missed" : "") + "</span>"
      + '<div class="px-who" role="radiogroup" aria-label="Who is praying">'
      + '<button type="button" class="px-who__b' + (mode === "m" && prefs.gender ? " is-on" : "") + '" data-act="gender" data-g="m" role="radio"><i class="px-circ"></i>Male</button>'
      + '<button type="button" class="px-who__b' + (mode === "f" ? " is-on" : "") + '" data-act="gender" data-g="f" role="radio"><i class="px-circ"></i>Female</button></div></div>'
      + '<div class="px-tring">' + ringSvg(vals, 104, 11, "px-tring__svg") + '<div class="px-tring__c"><b>' + prayed + "/5</b><small>prayed</small></div></div></div>"
      + '<div class="px-week">' + week + "</div>"
      + '<div class="px-track__btns"><button type="button" class="px-btn" data-act="pickdate">' + ic("cal", 16) + 'Other date</button><button type="button" class="px-btn" data-act="insights">' + ic("chart", 16) + "Insights</button></div>";
    if (box._h !== html) { box._h = html; box.innerHTML = html; }
  }
  function goDay(off) {
    S.listOff = Math.min(0, off); S.open = true;
    const mb = q("more"); if (mb) { mb.setAttribute("aria-expanded", "true"); mb.innerHTML = ic("up", 18); }
    renderList();
    const l = q("list"); if (l && l.scrollIntoView) setTimeout(() => l.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }
  function starBurst(el) {
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const wrap = document.createElement("div");
    wrap.className = "px-star";
    wrap.style.left = cx + "px"; wrap.style.top = cy + "px";
    wrap.innerHTML = '<span class="px-star__m">' + ic("star", 40) + "</span>" + [0, 1, 2, 3, 4].map((i) => '<span class="px-star__s" style="--a:' + (i * 72) + "deg;--d:" + (34 + (i % 2) * 14) + 'px">' + ic("star", 12) + "</span>").join("");
    host().appendChild(wrap);
    vib([20, 40, 20, 40, 60]);
    setTimeout(() => wrap.remove(), 1800);
  }
  function setCheck(k, kind, btn) {
    const key = ymdKey(addDays(S.ymd, S.listOff));
    const lg = prefs.log[key] || (prefs.log[key] = {});
    const old = lg[k] || 0, mode = gender();
    let v;
    if (mode === "f") v = old ? 0 : 2;
    else if (kind === "jam") v = old === 2 ? 0 : 2;
    else v = old === 1 ? 0 : 1;
    if (v) lg[k] = v; else delete lg[k];
    if (!Object.keys(lg).length) delete prefs.log[key];
    const keys = Object.keys(prefs.log).sort(); while (keys.length > 400) delete prefs.log[keys.shift()];
    savePrefs();
    const m = S.selMeta || {};
    const star = v === 2 && old !== 2 && ((k === "Dhuhr" && m.fri) || (k === "Eid" && mode === "m") || (k === "Fajr" && mode === "f" && m.eid));
    renderList();
    if (star) setTimeout(() => { const nb = q("list") && q("list").querySelector('.px-row[data-prayer="' + k + '"] .px-chk.is-gold'); starBurst(nb || btn); }, 40);
  }
  function openInsights() {
    const today = S.ymd, start = prefs.logStart ? parseKey(prefs.logStart) : today;
    const span = Math.max(1, Math.min(30, diffDays(start, today) + 1));
    const per = {}; ORDER.forEach((k) => { per[k] = { p: 0, j: 0, m: 0 }; });
    let prayedAll = 0, best = 0, run = 0;
    const tot = { p: 0, j: 0, m: 0 }, f = gender() === "f";
    for (let i = span - 1; i >= 0; i--) {
      const o = -i, vals = dayVals(o);
      if (vals.every((v) => v === 0)) continue;
      vals.forEach((v, idx) => { const k = ORDER[idx]; if (v > 0) { per[k].p++; tot.p++; if (v === 2) { per[k].j++; tot.j++; } } else if (v === -1) { per[k].m++; tot.m++; } });
      if (vals.every((v) => v > 0)) { prayedAll++; run++; best = Math.max(best, run); } else if (o !== 0 || vals.some((v) => v === -1)) run = 0;
    }
    const all = tot.p + tot.m, pct = all ? Math.round((tot.p / all) * 100) : 0, jp = tot.p ? Math.round((tot.j / tot.p) * 100) : 0;
    const bars = ORDER.map((k) => { const t = per[k].p + per[k].m || 1; return '<div class="px-ins__row"><span>' + k + '</span><div class="px-ins__bar"><i style="width:' + (per[k].j / t) * 100 + "%;background:" + GOLD + '"></i><i style="width:' + ((per[k].p - per[k].j) / t) * 100 + "%;background:" + BLACK + '"></i><i style="width:' + (per[k].m / t) * 100 + "%;background:" + RED + '"></i></div></div>'; }).join("");
    openSheet('<div class="px-grab"></div><div class="px-sheet__bar"><b class="px-sheet__t2">Insights</b><button type="button" class="px-done" data-x>Done</button></div>'
      + '<p class="px-sheet__s">Last ' + span + " day" + (span === 1 ? "" : "s") + " (from the day you started the record)</p>"
      + '<div class="px-ins__grid"><div><b>' + pct + "%</b><small>prayed</small></div>" + (f ? "" : "<div><b>" + jp + "%</b><small>in jamaat</small></div>") + "<div><b>" + run + "</b><small>day streak</small></div><div><b>" + best + "</b><small>best streak</small></div><div><b>" + tot.m + "</b><small>missed</small></div><div><b>" + prayedAll + "</b><small>full days</small></div></div>"
      + '<div class="px-ins__bars">' + bars + '</div><p class="px-ins__key"><i style="background:' + GOLD + '"></i>' + (f ? "Prayed" : "Jamaat") + (f ? "" : '<i style="background:' + BLACK + '"></i>Alone') + '<i style="background:' + RED + '"></i>Missed</p>', "px-ov--tall");
  }
  function openDatePick() {
    const todayKey = ymdKey(S.ymd);
    const ov = openSheet('<div class="px-sheet__bar"><b class="px-sheet__t2">Pick a date</b><button type="button" class="px-done" data-x>Cancel</button></div><p class="px-sheet__s">See or edit your prayers on an earlier day.</p><input class="px-date" type="date" max="' + todayKey + '" value="' + ymdKey(addDays(S.ymd, Math.min(0, S.listOff))) + '"><button type="button" class="px-use px-use--go" data-act="godate"><span>Show this day</span>' + ic("right", 18) + "</button>", "px-ov--alarm");
    ov.querySelector('[data-act="godate"]').addEventListener("click", () => {
      const v = ov.querySelector("input").value;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
      const off = diffDays(S.ymd, parseKey(v));
      ov.close();
      setTimeout(() => goDay(Math.min(0, off)), 240);
    });
  }

  /* ---------------- overlays / sheets ---------------- */
  const host = () => document.getElementById("app") || document.body;
  function openSheet(inner, cls) {
    const ov = document.createElement("div");
    ov.className = "px-ov " + (cls || "");
    ov.innerHTML = '<div class="px-ov__bg"></div><div class="px-sheet" role="dialog" aria-modal="true">' + inner + "</div>";
    host().appendChild(ov);
    document.documentElement.classList.add("px-lock");
    requestAnimationFrame(() => ov.classList.add("is-in"));
    ov.close = function () {
      if (ov.dataset.closing) return;
      ov.dataset.closing = "1";
      ov.classList.remove("is-in");
      if (typeof ov.onClose === "function") { try { ov.onClose(); } catch (e) { /* ignore */ } }
      setTimeout(() => { ov.remove(); unlockIfNone(); }, 230);
    };
    ov.querySelector(".px-ov__bg").addEventListener("click", () => ov.close());
    // swipe down to close
    const sheet = ov.querySelector(".px-sheet");
    let y0 = 0, dy = 0, drag = false;
    sheet.addEventListener("touchstart", (e) => {
      drag = false; dy = 0;
      if (e.touches.length !== 1 || e.target.closest(".px-col, input")) return;
      if (sheet.scrollTop > 0) return;
      y0 = e.touches[0].clientY; drag = true;
    }, { passive: true });
    sheet.addEventListener("touchmove", (e) => {
      if (!drag) return;
      dy = e.touches[0].clientY - y0;
      if (dy <= 0) { dy = 0; sheet.style.transform = ""; return; }
      if (e.cancelable) e.preventDefault();
      sheet.style.transition = "none";
      sheet.style.transform = "translateY(" + dy + "px)";
    }, { passive: false });
    const endDrag = () => {
      if (!drag) return;
      drag = false;
      sheet.style.transition = "transform .2s ease, opacity .2s ease";
      if (dy > 90) { sheet.style.transform = "translateY(110vh)"; ov.close(); }
      else sheet.style.transform = "";
    };
    sheet.addEventListener("touchend", endDrag);
    sheet.addEventListener("touchcancel", endDrag);
    ov.addEventListener("click", (e) => { if (e.target.closest("[data-x]")) ov.close(); });
    return ov;
  }
  function unlockIfNone() { if (!document.querySelector(".px-ov")) document.documentElement.classList.remove("px-lock"); }
  function toast(msg) {
    const t = document.createElement("div");
    t.className = "px-toast"; t.textContent = msg;
    host().appendChild(t);
    requestAnimationFrame(() => t.classList.add("is-in"));
    setTimeout(() => { t.classList.remove("is-in"); setTimeout(() => t.remove(), 250); }, 2600);
  }

  /* city sheet */
  function openLocation() {
    const ov = openSheet(
      '<div class="px-grab"></div><button type="button" class="px-x" data-x aria-label="Close">' + ic("x", 22) + "</button>"
      + '<h3 class="px-sheet__t">Location</h3><p class="px-sheet__s">' + esc(S.loc ? uniq([S.loc.name, S.loc.region, S.loc.country]).join(" · ") : "Pick where you are") + "</p>"
      + '<button type="button" class="px-use" data-act="gps">' + ic("target", 24) + "<span>Use my location</span>" + ic("right", 18) + "</button>"
      + '<label class="px-search">' + ic("search", 22) + '<input type="search" placeholder="Search a city" autocomplete="off" aria-label="Search a city"></label>'
      + '<div class="px-results" aria-live="polite"></div>', "px-ov--loc");
    const input = ov.querySelector("input"), out = ov.querySelector(".px-results");
    let timer = 0, seq = 0;
    input.addEventListener("input", () => {
      clearTimeout(timer);
      const v = input.value.trim();
      if (v.length < 2) { out.innerHTML = ""; return; }
      timer = setTimeout(async () => {
        const my = ++seq;
        out.innerHTML = '<p class="px-empty">Searching…</p>';
        try {
          const list = await searchCity(v);
          if (my !== seq) return;
          out.innerHTML = list.length ? list.map((c, i) => '<button type="button" class="px-res" data-i="' + i + '"><b>' + esc(c.name) + "</b><small>" + esc([c.region, c.country].filter(Boolean).join(", ")) + "</small></button>").join("") : '<p class="px-empty">No city found.</p>';
          out._list = list;
        } catch (e) { if (my === seq) out.innerHTML = '<p class="px-empty">Could not search. Check your internet.</p>'; }
      }, 350);
    });
    out.addEventListener("click", (e) => {
      const b = e.target.closest(".px-res");
      if (!b || !out._list) return;
      const c = out._list[+b.dataset.i];
      useLocation({ lat: c.lat, lon: c.lon, name: c.name, region: c.region, country: c.country, tz: c.tz, auto: false });
      ov.close();
    });
    ov.querySelector('[data-act="gps"]').addEventListener("click", async () => {
      const btn = ov.querySelector('[data-act="gps"]');
      btn.classList.add("is-busy");
      try { const l = await locFromGps(); useLocation(l); ov.close(); }
      catch (e) { btn.classList.remove("is-busy"); toast("Location is blocked. Allow it in your browser, or search a city."); }
    });
  }
  async function useLocation(l) {
    S.loc = l; prefs.loc = l; savePrefs();
    S.listOff = 0; lastSig = "";
    paintAll(true);
    await loadToday();
    paintAll(false);
  }

  /* three-dash menu */
  function openMenu(prayer) {
    const ov = openSheet('<div class="px-pop__t">' + prayer + "</div>"
      + '<button type="button" class="px-opt" data-o="azan"><span class="px-opt__i">' + ic("speaker", 22) + "</span><span>Choose azan reciter</span>" + ic("right", 16) + "</button>"
      + '<button type="button" class="px-opt" data-o="alarm"><span class="px-opt__i">' + ic("alarm", 22) + "</span><span>Set alarm</span>" + ic("right", 16) + "</button>", "px-ov--pop");
    ov.addEventListener("click", (e) => {
      const b = e.target.closest("[data-o]");
      if (!b) return;
      ov.close();
      setTimeout(() => (b.dataset.o === "azan" ? openReciters() : openAlarm(prayer)), 240);
    });
  }

  /* reciter list */
  function openReciters() {
    unlockAudio();
    const ov = openSheet('<div class="px-grab"></div><div class="px-sheet__bar"><b class="px-sheet__t2">Azan reciter</b><button type="button" class="px-done" data-x>Done</button></div>'
      + '<p class="px-sheet__s">Tap a name to choose it for all prayers. Tap the play button to listen.</p><div class="px-recs"></div>', "px-ov--tall");
    const list = ov.querySelector(".px-recs");
    list.innerHTML = AZANS.map((a) => '<div class="px-rec" data-id="' + a.id + '"><button type="button" class="px-rec__pick"><span class="px-radio"></span><span class="px-rec__n"><b>' + esc(a.name) + "</b><small>" + esc(a.place) + '</small></span></button><button type="button" class="px-rec__play" aria-label="Listen to ' + esc(a.name) + '">' + ic("play", 18) + "</button></div>").join("");
    const mark = () => list.querySelectorAll(".px-rec").forEach((r) => r.classList.toggle("is-sel", r.dataset.id === prefs.azan));
    mark();
    AZANS.forEach((a) => isThere(a).then((ok) => { const r = list.querySelector('[data-id="' + a.id + '"]'); if (r && !ok) { r.classList.add("is-missing"); r.querySelector("small").textContent = a.place + " · not added yet"; } }));
    let playing = "";
    const resetBtns = () => list.querySelectorAll(".px-rec__play").forEach((b) => { b.innerHTML = ic("play", 18); b.parentNode.classList.remove("is-playing"); });
    azanEl.onended = () => { playing = ""; resetBtns(); };
    list.addEventListener("click", (e) => {
      const row = e.target.closest(".px-rec");
      if (!row) return;
      const a = azanById(row.dataset.id);
      if (e.target.closest(".px-rec__play")) {
        if (playing === a.id) { stopAzan(); playing = ""; resetBtns(); return; }
        stopAzan(); resetBtns();
        if (avail[a.id] === false) { toast("This azan file is not added yet."); return; }
        azanEl.src = a.url;
        azanEl.play().then(() => { playing = a.id; row.classList.add("is-playing"); row.querySelector(".px-rec__play").innerHTML = ic("pause", 18); }).catch(() => toast("Could not play this azan."));
        return;
      }
      prefs.azan = a.id; savePrefs(); mark(); toast("Azan reciter saved: " + a.name);
    });
    ov.onClose = () => { stopAzan(); azanEl.onended = null; };
  }

  /* alarm wheel */
  function openAlarm(prayer) {
    audioCtx();
    const base = S.day ? toSec(S.day.t[prayer]) : 12 * 3600;
    const a = prefs.alarms[prayer];
    const startSec = a && a.time ? toSec(a.time) : base - DEFAULT_BEFORE;
    const sh = ((startSec % 86400) + 86400) % 86400, H = Math.floor(sh / 3600), M = Math.floor((sh % 3600) / 60);
    const hours = Array.from({ length: 12 }, (_, i) => i + 1), mins = Array.from({ length: 60 }, (_, i) => i), aps = ["AM", "PM"];
    const REP = 9; // hours and minutes are repeated so the wheel goes round (59 -> 00, 12 -> 1)
    const col = (arr, f, loop) => '<div class="px-col" data-n="' + arr.length + '" data-loop="' + (loop ? 1 : 0) + '">' + Array.from({ length: loop ? REP : 1 }, () => arr.map((v) => "<div>" + f(v) + "</div>").join("")).join("") + "</div>";
    const ov = openSheet('<div class="px-sheet__bar"><b class="px-sheet__t2">Alarm · ' + prayer + '</b><button type="button" class="px-done" data-act="save">Done</button></div>'
      + '<p class="px-sheet__s">' + prayer + " is at " + (S.day ? hm(base) : "--:--") + ". Default is 15 minutes before.</p>"
      + '<div class="px-wheel"><i class="px-wheel__l1"></i><i class="px-wheel__l2"></i>' + col(hours, (v) => v, true) + '<span class="px-wheel__c">:</span>' + col(mins, (v) => pad(v), true) + col(aps, (v) => v, false) + "</div>"
      + '<button type="button" class="px-link" data-act="reset">Use 15 minutes before (default)</button>', "px-ov--alarm");
    const cols = ov.querySelectorAll(".px-col");
    const IH = 44, idx = [((H % 12) || 12) - 1, M, H >= 12 ? 1 : 0], cur = idx.slice();
    cols.forEach((c, i) => {
      const len = +c.dataset.n, loop = c.dataset.loop === "1", mid = loop ? Math.floor(REP / 2) : 0;
      let shown = null;
      const mk = (n) => {
        if (shown) shown.classList.remove("on");
        shown = c.children[n]; if (shown) shown.classList.add("on");
      };
      c.scrollTop = (mid * len + idx[i]) * IH;
      mk(mid * len + idx[i]);
      let raf = 0, endT = 0;
      c.addEventListener("scroll", () => {
        if (!raf) raf = requestAnimationFrame(() => {
          raf = 0;
          const n = Math.max(0, Math.min(c.children.length - 1, Math.round(c.scrollTop / IH)));
          const v = n % len;
          if (v !== cur[i] || shown !== c.children[n]) { const changed = v !== cur[i]; cur[i] = v; mk(n); if (changed) tick(); }
        });
        if (loop) {
          clearTimeout(endT);
          endT = setTimeout(() => {
            const n = Math.round(c.scrollTop / IH);
            if (n < len * 2 || n >= len * (REP - 2)) { c.style.scrollSnapType = "none"; c.scrollTop = (mid * len + (n % len)) * IH; mk(mid * len + (n % len)); requestAnimationFrame(() => { c.style.scrollSnapType = ""; }); }
          }, 140);
        }
      }, { passive: true });
    });
    const value = () => { let h = (cur[0] + 1) % 12; if (cur[2] === 1) h += 12; return pad(h) + ":" + pad(cur[1]); };
    ov.querySelector('[data-act="save"]').addEventListener("click", () => {
      prefs.alarms[prayer] = { on: true, time: value() }; savePrefs();
      askPermission(); ov.close(); renderList(); toast(prayer + " alert set for " + value());
    });
    ov.querySelector('[data-act="reset"]').addEventListener("click", () => {
      prefs.alarms[prayer] = { on: true, time: null }; savePrefs();
      askPermission(); ov.close(); renderList(); toast(prayer + " alert: 15 minutes before");
    });
  }

  /* ---------------- alerts ---------------- */
  function askPermission() {
    unlockAudio();
    try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch (e) { /* ignore */ }
  }
  function toggleBell(prayer) {
    const a = prefs.alarms[prayer] || { on: false, time: null };
    a.on = !a.on;
    prefs.alarms[prayer] = a; savePrefs();
    if (a.on) {
      askPermission();
      try { if ("Notification" in window && Notification.permission === "denied") toast("Browser notifications are blocked. You will still get the alert while this page is open."); else toast(prayer + " alert on"); } catch (e) { /* ignore */ }
      if (!S.loc || !S.day) startScheduler();
    }
    renderList();
  }
  async function sysNotify(title, body, tag) {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      const opts = { body: body, icon: "favicon.png", badge: "favicon.png", vibrate: [300, 150, 300, 150, 600], tag: tag, renotify: true, requireInteraction: true, data: { url: "#/direction" } };
      const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
      if (reg && reg.showNotification) { await reg.showNotification(title, opts); return; }
      new Notification(title, opts);
    } catch (e) { /* ignore */ }
  }
  let vibTimer = 0;
  function ring(prayer, msg) {
    const old = document.querySelector(".px-call");
    if (old) old.remove();
    const el = document.createElement("div");
    el.className = "px-call";
    el.setAttribute("role", "alert");
    el.innerHTML = '<div class="px-call__card"><span class="px-call__logo"><img src="favicon.png" alt=""></span><div class="px-call__txt"><div class="px-call__top"><span>Quran</span><span>now</span></div><b class="px-call__h">Allah is calling you</b><p class="px-call__p">' + esc(msg) + '</p></div><button type="button" class="px-call__stop" aria-label="Stop the azan">Stop</button></div>';
    host().appendChild(el);
    requestAnimationFrame(() => el.classList.add("is-in"));
    const buzz = () => { try { if (navigator.vibrate) navigator.vibrate([400, 200, 400, 200, 800]); } catch (e) { /* ignore */ } };
    buzz(); clearInterval(vibTimer); vibTimer = setInterval(buzz, 3000);
    let gone = false;
    const end = (openPage) => {
      if (gone) return; gone = true;
      clearInterval(vibTimer); try { if (navigator.vibrate) navigator.vibrate(0); } catch (e) { /* ignore */ }
      stopAzan(); el.classList.remove("is-in"); el.classList.add("is-out"); setTimeout(() => el.remove(), 280);
      if (openPage === true && !/^#\/direction/.test(location.hash)) location.hash = "#/direction";
    };
    el.querySelector(".px-call__stop").addEventListener("click", (e) => { e.stopPropagation(); end(false); });
    el.addEventListener("click", () => end(true));
    // swipe up (or sideways) to dismiss and stop the azan
    const card = el.querySelector(".px-call__card");
    let x0 = 0, y0 = 0, dx = 0, dy = 0, drag = false;
    card.addEventListener("touchstart", (e) => { if (e.touches.length !== 1) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = dy = 0; drag = true; card.style.transition = "none"; }, { passive: true });
    card.addEventListener("touchmove", (e) => { if (!drag) return; dx = e.touches[0].clientX - x0; dy = e.touches[0].clientY - y0; if (dy > 0) dy = 0; if (e.cancelable) e.preventDefault(); card.style.transform = "translate(" + dx + "px," + dy + "px)"; card.style.opacity = String(Math.max(0.2, 1 - Math.max(-dy, Math.abs(dx)) / 220)); }, { passive: false });
    const up = () => {
      if (!drag) return; drag = false;
      card.style.transition = "transform .2s ease, opacity .2s ease";
      if (dy < -40 || Math.abs(dx) > 90) { card.style.transform = "translate(" + dx + "px,-120px)"; card.style.opacity = "0"; end(false); }
      else { card.style.transform = ""; card.style.opacity = ""; }
    };
    card.addEventListener("touchend", (e) => { const moved = Math.abs(dx) > 8 || Math.abs(dy) > 8; up(); if (moved && e.cancelable) e.preventDefault(); });
    card.addEventListener("touchcancel", up);
    el._end = end;
    const a = azanById(prefs.azan);
    isThere(a).then((ok) => {
      if (!ok) { chime(); setTimeout(() => clearInterval(vibTimer), 4000); setTimeout(() => end(false), 9000); return; }
      azanEl.src = a.url; azanEl.volume = 1; azanEl.currentTime = 0;
      azanEl.onended = () => { clearInterval(vibTimer); setTimeout(() => end(false), 6000); };
      azanEl.play().catch(() => chime());
      clearTimeout(stopTimer);
      stopTimer = setTimeout(() => {
        let v = 1;
        clearInterval(fadeTimer);
        fadeTimer = setInterval(() => { v -= 0.1; if (v <= 0) { clearInterval(fadeTimer); stopAzan(); clearInterval(vibTimer); setTimeout(() => end(false), 6000); } else azanEl.volume = Math.max(0, v); }, 200);
      }, CLIP_SECONDS * 1000);
    });
  }
  window.__pxRing = ring; // used for testing only

  const fired = rd(FIRED_KEY, {}) || {};
  function checkAlarms() {
    if (!S.loc || !S.day) return;
    const n = partsIn(S.loc.tz);
    ORDER.forEach((k) => {
      const a = prefs.alarms[k];
      if (!a || !a.on) return;
      const pSec = toSec(S.day.t[k]);
      const at = a.time ? toSec(a.time) : pSec - DEFAULT_BEFORE;
      const key = S.ymd.y + "-" + S.ymd.m + "-" + S.ymd.d + ":" + k;
      if (n.sec >= at && n.sec - at < 120 && !fired[key]) {
        fired[key] = 1;
        const keys = Object.keys(fired); while (keys.length > 20) delete fired[keys.shift()];
        wr(FIRED_KEY, fired);
        const diff = pSec - n.sec, nm = prayerName(k);
        const msg = diff > 90 ? nm + " prayer at " + hm(pSec) + " · " + rem(diff) + " left" : "It is time for " + nm + " prayer";
        ring(nm, msg);
        sysNotify("Allah is calling you", msg, "px-" + k);
      }
    });
  }
  let sched = 0;
  async function startScheduler() {
    if (!S.loc) { if (prefs.loc) S.loc = prefs.loc; else return; }
    if (!S.day && !S.loading) { S.loading = true; await loadToday(); S.loading = false; }
  }
  setInterval(() => {
    try {
      if (S.loc && S.ymd) {
        const n = partsIn(S.loc.tz);
        if (n.d !== S.ymd.d && !S.loading) { S.loading = true; lastSig = ""; loadToday().then(() => { S.loading = false; }); }
      }
      checkAlarms();
      if (root && root.isConnected) paintLive();
    } catch (e) { /* ignore */ }
  }, 1000);

  /* ---------------- mount on the Direction page ---------------- */
  function paintAll(loading) {
    if (!root || !root.isConnected) return;
    window.__pxLoc = S.loc; window.dispatchEvent(new Event("px:loc"));   // tell the Qibla card
    root.querySelectorAll('[data-px="locname"], [data-px="pillname"]').forEach((e) => { e.textContent = e.dataset.px === "pillname" ? (S.loc ? S.loc.name : "Location") : (S.loc ? locLine(S.loc) : "Choose a location"); });
    const err = root.querySelector('[data-px="err"]');
    if (err) { err.hidden = !S.err; err.textContent = S.err; }
    lastSig = "";
    paintLive();
    if (S.open) renderList();
    renderTrack();
  }
  function build() {
    const r = document.createElement("div");
    r.className = "px-root";
    r.innerHTML = bannerHtml() + cardHtml() + '<p class="px-err" data-px="err" hidden></p><div class="px-list" data-px="list" hidden></div><section class="px-track" data-px="track"></section>';
    r.addEventListener("click", (e) => {
      const t = e.target.closest("[data-px='open-loc'], [data-px='more'], [data-act]");
      if (!t) return;
      if (t.dataset.px === "open-loc") return openLocation();
      if (t.dataset.px === "more") {
        S.open = !S.open;
        t.setAttribute("aria-expanded", String(S.open));
        t.innerHTML = ic(S.open ? "up" : "down", 18);
        renderList();
        return;
      }
      const act = t.dataset.act, k = t.dataset.prayer;
      if (act === "prev") { S.listOff -= 1; renderList(); }
      else if (act === "next") { S.listOff += 1; renderList(); }
      else if (act === "school") {
        prefs.school = prefs.school ? 0 : 1; savePrefs(); S.listOff = S.listOff;
        (async () => { await loadToday(); lastSig = ""; paintLive(); renderList(); })();
      } else if (act === "chk") { if (!t.disabled) setCheck(k, t.dataset.kind, t); else toast("This prayer has not started yet."); }
      else if (act === "gender") { prefs.gender = t.dataset.g; savePrefs(); renderList(); renderTrack(); }
      else if (act === "day") { if (+t.dataset.off <= 0) goDay(+t.dataset.off); }
      else if (act === "pickdate") openDatePick();
      else if (act === "insights") openInsights();
      else if (act === "bell") toggleBell(k);
      else if (act === "menu") openMenu(k);
    });
    return r;
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest(".px-root button, .px-ov button, .px-call button")) vib(30);
  }, true);
  let mounting = false;
  async function mount() {
    if (!/^#\/direction/.test(location.hash)) { return; }
    const view = document.getElementById("view");
    if (!view || view.querySelector(".px-root")) return;
    const grid = view.querySelector(".settings-grid");
    const denied = !grid && /Location permission denied|Failed to load prayer timings/i.test(view.textContent || "");
    if (!grid && !denied) return;
    const oldCard = grid && grid.querySelector("#next-prayer-countdown") && grid.querySelector("#next-prayer-countdown").closest(".settings-card");
    if (grid && !oldCard) return;
    if (denied) { view.innerHTML = '<div class="settings-grid" style="padding-top:20px"></div>'; }
    const g = grid || view.querySelector(".settings-grid");
    root = build();
    g.insertBefore(root, oldCard || g.firstChild);
    if (oldCard) oldCard.remove();
    lastSig = "";
    if (S.day) { paintAll(false); }
    if (mounting) return;
    mounting = true;
    try {
      if (!S.loc && prefs.loc) S.loc = prefs.loc;
      if (!S.loc || (S.loc && S.loc.auto)) {
        try { const l = await locFromGps(); S.loc = l; prefs.loc = l; savePrefs(); } catch (e) { /* keep the saved place */ }
      }
      if (!S.loc) { S.err = "Allow location, or tap the city button to pick a city."; paintAll(false); openLocation(); return; }
      paintAll(true);
      if (!S.day || S.loc !== S.lastLoc) { S.lastLoc = S.loc; await loadToday(); }
      paintAll(false);
    } finally { mounting = false; }
  }
  new MutationObserver(() => { mount(); }).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  window.addEventListener("hashchange", () => {
    document.querySelectorAll(".px-ov").forEach((o) => o.remove());
    unlockIfNone();
    stopAzan();
    setTimeout(mount, 50);
  });
  mount();
  // alerts must work on every page, so load today's times in the background if any bell is on
  if (prefs.loc && Object.keys(prefs.alarms).some((k) => prefs.alarms[k] && prefs.alarms[k].on)) { S.loc = prefs.loc; loadToday(); }
})();

/* =====================================================================
   QIBLA CARD (new)  -  Direction & Prayers page only
   Paste this block directly above the BOOT comment of app.js.
   It replaces only the old Qibla card. Every name starts with qb.
   ===================================================================== */
(function qiblaX() {
  if (window.__qbWired) return;
  window.__qbWired = true;

  const KAABA = { lat: 21.4225, lon: 39.8262 };
  const SAVE_KEY = "quran.qiblaPrefs";
  const rad = (d) => d * Math.PI / 180, deg = (r) => r * 180 / Math.PI;
  const norm = (a) => ((a % 360) + 360) % 360;
  const delta = (to, from) => ((to - from + 540) % 360) - 180;
  const cardinal = (a) => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(norm(a) / 45) % 8];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const consent = () => { try { return localStorage.getItem("quran.cookieConsent") === "accepted"; } catch (e) { return false; } };

  const prefs = (function () {
    let p = {};
    try { if (consent()) p = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}") || {}; } catch (e) { /* ignore */ }
    return { vibrate: p.vibrate !== false, style: p.style || "" };
  })();
  const save = () => { try { if (consent()) localStorage.setItem(SAVE_KEY, JSON.stringify(prefs)); } catch (e) { /* ignore */ } };
  if (prefs.style) currentCompassStyle = prefs.style;

  /* ---------------- direction maths (great circle to the Kaaba) ---------------- */
  function bearing(a, b) {
    const p1 = rad(a.lat), p2 = rad(b.lat), dl = rad(b.lon - a.lon);
    return norm(deg(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl))));
  }
  function angularDist(a, b) {
    const p1 = rad(a.lat), p2 = rad(b.lat), dp = p2 - p1, dl = rad(b.lon - a.lon);
    const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  /* ---------------- state ---------------- */
  let loc = window.__pxLoc || null;
  let card = null, map = null;
  let target = 0, shown = 0, hasSensor = false, aligned = false, raf = 0, listening = false, noSensorTimer = 0;
  const qibla = () => (loc ? bearing(loc, KAABA) : 0);
  const km = () => (loc ? Math.round(angularDist(loc, KAABA) * 6371) : 0);

  /* ---------------- drawings ---------------- */
  const polar = (a, r) => [(100 + r * Math.sin(rad(a))).toFixed(2), (100 - r * Math.cos(rad(a))).toFixed(2)];
  function ticks(step, r1, r2, big, rBig, cls) {
    let d = "", D = "";
    for (let a = 0; a < 360; a += step) {
      const isBig = a % big === 0, s = polar(a, isBig ? rBig : r1), e = polar(a, r2);
      const seg = "M" + s + "L" + e;
      if (isBig) D += seg; else d += seg;
    }
    return '<path class="' + cls + '" d="' + d + '"/><path class="' + cls + ' is-big" d="' + D + '"/>';
  }
  const GOLD = '<linearGradient id="qbGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b8"/><stop offset=".35" stop-color="#e3b33c"/><stop offset=".65" stop-color="#9a7116"/><stop offset="1" stop-color="#f6d670"/></linearGradient>';
  const miniKaaba = (s) => '<g transform="scale(' + s + ')"><path d="M-8 -5 0 -8 8 -5 0 -2z" fill="#4a4a4e"/><path d="M-8 -5 0 -2V9L-8 5.500z" fill="#141416"/><path d="M8 -5 0 -2V9L8 5.500z" fill="#050506"/><path d="M-8 -2 0 1 8 -2V0L0 3-8 0z" fill="#e9b93a"/><path d="M2.500 4 5.500 3V6.500L2.500 7.800z" fill="#f3cd5c"/></g>';
  const badge = () => '<g class="qb-badge"><circle r="11.500" fill="#fbf0d2" stroke="url(#qbGold)" stroke-width="2.600"/>' + miniKaaba(0.95) + "</g>";

  function star(n, rOut, rIn, turn, cls) {
    let pts = [];
    for (let i = 0; i < n * 2; i++) pts.push(polar(turn + i * 180 / n, i % 2 ? rIn : rOut).join(","));
    return '<polygon class="' + cls + '" points="' + pts.join(" ") + '"/>';
  }
  const letters = (r, size) => [["N", 0], ["E", 90], ["S", 180], ["W", 270]].map((l) => {
    const p = polar(l[1], r);
    return '<text class="qb-card-letter' + (l[0] === "N" ? " is-n" : "") + '" x="' + p[0] + '" y="' + p[1] + '" font-size="' + size + '" transform="rotate(' + l[1] + " " + p[0] + " " + p[1] + ')">' + l[0] + "</text>";
  }).join("");

  /* compass 1: ornate dial */
  function dialSvg() {
    let orn = "", dots = "";
    for (let a = 45; a < 360; a += 45) if (a % 90) { const p = polar(a, 57); orn += '<g class="qb-orn" transform="translate(' + p + ') rotate(' + a + ')"><circle r="3.600"/><ellipse rx="6" ry="1.700" transform="rotate(-30)"/></g>'; }
    for (let a = 0; a < 360; a += 15) { const p = polar(a, 82.500); dots += '<circle class="qb-gdot" cx="' + p[0] + '" cy="' + p[1] + '" r=".8"/>'; }
    for (let a = 22.500; a < 360; a += 45) { const p = polar(a, 41); dots += '<circle class="qb-gdot" cx="' + p[0] + '" cy="' + p[1] + '" r="1.500"/>'; }
    return '<svg viewBox="0 0 200 200" class="qb-svg"><defs>' + GOLD + "</defs>"
      + '<circle class="qb-face" cx="100" cy="100" r="92"/><circle class="qb-rim" cx="100" cy="100" r="93" stroke-width="7.500"/>'
      + '<g class="qb-rot">'
      + '<circle class="qb-line" cx="100" cy="100" r="85"/><circle class="qb-line" cx="100" cy="100" r="79"/><circle class="qb-line" cx="100" cy="100" r="66"/><circle class="qb-line" cx="100" cy="100" r="57"/><circle class="qb-line" cx="100" cy="100" r="28"/>'
      + ticks(7.5, 79.5, 85, 30, 77, "qb-tick") + dots + orn
      + star(8, 50, 14, 22.500, "qb-star2") + star(8, 55, 13, 0, "qb-star") + star(16, 34, 16, 11.250, "qb-star2")
      + letters(70, 13)
      + '<path class="qb-goldline" d="M100 15V27M185 100H173M100 185V173M15 100H27"/>'
      + '<g data-qb="needle"><path d="M100 24 106.500 100H100z" fill="#ffb066"/><path d="M100 24 93.500 100H100z" fill="#f2761f"/><g data-qb="mark" data-r="62">' + badge() + "</g></g>"
      + "</g>"
      + '<circle cx="100" cy="100" r="12" fill="url(#qbGold)"/><circle cx="100" cy="100" r="4.500" fill="#fff6d0"/>'
      + '<path class="qb-index" d="M100 1 93 -9h14z"/></svg>';
  }
  /* compass 2: faceted arrow */
  function arrowSvg() {
    return '<svg viewBox="0 0 200 200" class="qb-svg"><defs>' + GOLD + "</defs>"
      + '<circle class="qb-halo" cx="100" cy="100" r="94"/>'
      + '<g class="qb-rot">' + ticks(6, 87, 92, 30, 84, "qb-atick") + letters(73, 12) + "</g>"
      + '<circle class="qb-inner" cx="100" cy="100" r="60"/>'
      + '<g data-qb="needle"><path class="qb-arrow-l" d="M100 24 56 140 100 116z"/><path class="qb-arrow-r" d="M100 24 144 140 100 116z"/><path class="qb-arrow-e" d="M100 24 144 140 100 116 56 140z"/>'
      + '<g data-qb="mark" data-r="92">' + badge() + "</g></g>"
      + '<circle cx="100" cy="100" r="7" fill="url(#qbGold)"/>'
      + '<path class="qb-index" d="M100 1 93 -9h14z"/></svg>';
  }
  /* compass 3: navigator with the turn angle in the middle */
  function classicSvg() {
    let nums = "";
    for (let a = 30; a < 360; a += 30) if (a % 90) { const p = polar(a, 68); nums += '<text class="qb-num" x="' + p[0] + '" y="' + p[1] + '" transform="rotate(' + a + " " + p + ')">' + a + "</text>"; }
    let pts = [], web = "";
    for (let i = 0; i < 12; i++) pts.push(polar(i * 30 + 15, 56));
    for (let i = 0; i < 12; i++) web += "M" + pts[i] + "L" + pts[(i + 4) % 12] + "M" + pts[i] + "L" + pts[(i + 3) % 12];
    return '<svg viewBox="0 0 200 200" class="qb-svg"><defs>' + GOLD + "</defs>"
      + '<circle class="qb-face" cx="100" cy="100" r="92"/><circle class="qb-rim" cx="100" cy="100" r="94" stroke-width="6.500"/><circle class="qb-rim2" cx="100" cy="100" r="88"/>'
      + '<g class="qb-rot">' + ticks(3, 82, 86, 30, 78, "qb-tick") + nums + letters(69, 15)
      + '<circle class="qb-web" cx="100" cy="100" r="56"/><path class="qb-web" d="' + web + '"/>'
      + pts.map((p) => '<circle class="qb-gdot" cx="' + p[0] + '" cy="' + p[1] + '" r="1.600"/>').join("") + "</g>"
      + '<g data-qb="needle"><path d="M100 30 107 66H100z" fill="#f4d98a"/><path d="M100 30 93 66H100z" fill="#b98a2c"/><g data-qb="mark" data-r="81">' + badge() + "</g></g>"
      + '<circle class="qb-hub" cx="100" cy="100" r="36"/>'
      + '<g class="qb-turn"><text class="qb-big" data-qb="turndeg" x="100" y="99">--</text><text class="qb-small" data-qb="turntxt" x="100" y="116"></text></g>'
      + '<g class="qb-there" transform="translate(100 99)">' + miniKaaba(2.6) + "</g>"
      + '<path class="qb-index" d="M100 16 92 -8h16z"/></svg>';
  }
  const svgFor = (s) => (s === "arrow" ? arrowSvg() : s === "classic" ? classicSvg() : dialSvg());

  function kaabaArt() {
    let folds = "";
    for (let x = 58; x < 122; x += 8) folds += '<path d="M' + x + " " + (50 + (x - 52) * 0.27).toFixed(1) + 'v92" stroke="#fff" stroke-opacity=".045" stroke-width="3"/>';
    for (let x = 130; x < 190; x += 8) folds += '<path d="M' + x + " " + (70 - (x - 124) * 0.27).toFixed(1) + 'v92" stroke="#000" stroke-opacity=".5" stroke-width="3"/>';
    let panels = "";
    for (let i = 0; i < 3; i++) panels += '<g transform="matrix(1 .27 0 1 ' + (60 + i * 21) + " " + (83 + i * 5.700) + ')"><rect width="13" height="9" rx="1.500" fill="none" stroke="#d9ab45" stroke-width=".9"/><text class="qb-cal qb-cal--gold" x="6.500" y="6.800">ٱللَّٰه</text></g>';
    return '<svg class="qb-kaaba" viewBox="0 0 240 190" role="img" aria-label="The Kaaba">'
      + '<defs><linearGradient id="qbK1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34343a"/><stop offset="1" stop-color="#121214"/></linearGradient>'
      + '<linearGradient id="qbK2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141417"/><stop offset="1" stop-color="#020203"/></linearGradient>'
      + '<linearGradient id="qbKg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8a6312"/><stop offset=".3" stop-color="#f6d67a"/><stop offset=".6" stop-color="#c3922b"/><stop offset="1" stop-color="#f1cd66"/></linearGradient>'
      + '<radialGradient id="qbKs"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>'
      + '<ellipse cx="122" cy="166" rx="112" ry="22" fill="url(#qbKs)"/>'
      /* marble base */
      + '<path d="M45 144 124 165.500 196 146v7l-72 20-79-22z" fill="#cfc8ba"/><path d="M45 144 124 165.500v7.500L45 151z" fill="#e9e4d8"/>'
      /* roof and two walls */
      + '<path d="M52 50 118 33 190 52 124 70z" fill="#3a3a40" stroke="#c9a24a" stroke-width=".8"/><path d="M64 50.500 118 37 177 52 124 66z" fill="#2a2a2f"/>'
      + '<path d="M52 50 124 70V163L52 143.500z" fill="url(#qbK1)"/><path d="M124 70 190 52V145L124 163z" fill="url(#qbK2)"/>' + folds
      /* golden band with calligraphy */
      + '<path d="M52 68 124 88v14L52 82z" fill="url(#qbKg)"/><path d="M124 88 190 70v14l-66 18z" fill="url(#qbKg)" opacity=".8"/>'
      + '<path d="M52 70.500 124 90.500 190 72.500M52 79.500 124 99.500 190 81.500" fill="none" stroke="#3b2a05" stroke-width=".7"/>'
      + '<text class="qb-cal" transform="matrix(1 .278 0 1 88 87.500)">لَا إِلٰهَ إِلَّا ٱللَّٰهُ</text>'
      + '<text class="qb-cal" transform="matrix(1 -.273 0 1 157 89)">مُحَمَّدٌ رَسُولُ ٱللَّٰهِ</text>'
      + '<g transform="translate(0 25)">' + panels + "</g>"
      /* door */
      + '<g transform="matrix(1 -.273 0 1 147 106)"><rect x="0" y="0" width="22" height="43" fill="url(#qbKg)"/><rect x="2" y="2" width="18" height="39" fill="#a97c1d"/><path d="M4 39V15q0-6 7-9 7 3 7 9v24M11 8v31M4 22h14" fill="none" stroke="#fbe39b" stroke-width="1"/><circle cx="9" cy="27" r="1" fill="#fff3c4"/><circle cx="13" cy="27" r="1" fill="#fff3c4"/></g>'
      /* black stone in its silver frame, and edge light */
      + '<ellipse cx="124" cy="141" rx="4.800" ry="6.400" fill="#cfd5dc" stroke="#8b929b" stroke-width="1"/><ellipse cx="124" cy="141" rx="2.400" ry="3.700" fill="#24100a"/>'
      + '<path d="M52 50 124 70 190 52M124 70v93" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width=".8"/></svg>';
  }

  /* ---------------- the card ---------------- */
  const VIB_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4 9v6M1 11v2M20 9v6M23 11v2"/></svg>';
  const MAP_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6 9 4l6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/></svg>';
  const THUMBS = [["dial", "Classic"], ["arrow", "Arrow"], ["classic", "Navigator"]];
  function thumb(k) {
    if (k === "dial") return '<svg viewBox="0 0 40 40" width="30" height="30"><circle class="qb-th-face" cx="20" cy="20" r="17"/>' + '<path d="M20 4 23 17 36 20 23 23 20 36 17 23 4 20 17 17z" fill="#d9a93a"/><path d="M20 7 22.500 20h-5z" fill="#f2761f"/></svg>';
    if (k === "arrow") return '<svg viewBox="0 0 40 40" width="30" height="30"><path class="qb-th-ink" d="M20 4 33 34 20 27 7 34z"/></svg>';
    return '<svg viewBox="0 0 40 40" width="30" height="30"><circle class="qb-th-face" cx="20" cy="20" r="17" style="stroke:#c99b34"/><circle cx="20" cy="20" r="7" fill="none" stroke="#c99b34" stroke-width="2"/><path d="M20 4 24 11h-8z" fill="#e3b33c"/></svg>';
  }
  function buildCard() {
    const el = document.createElement("section");
    el.className = "qb-card";
    el.innerHTML = '<header class="qb-head"><div class="qb-head__l"><h3>Qibla Direction</h3><button type="button" class="qb-place" data-act="place"></button><p data-qb="info"></p></div>'
      + '<button type="button" class="qb-glass qb-vib" data-act="vib"></button></header>'
      + kaabaArt()
      + '<div class="qb-stage" data-qb="stage"></div>'
      + '<div class="qb-heading" data-qb="heading"></div>'
      + '<div class="qb-status" data-qb="status" aria-live="polite"></div>'
      + '<button type="button" class="qb-glass qb-enable" data-act="enable" hidden>Turn on compass</button>'
      + '<div class="qb-thumbs">' + THUMBS.map((t) => '<button type="button" class="qb-thumb" data-style="' + t[0] + '" aria-label="' + t[1] + ' compass" title="' + t[1] + '">' + thumb(t[0]) + "</button>").join("") + "</div>"
      + '<footer class="qb-foot"><button type="button" class="qb-glass qb-mapbtn" data-act="map">' + MAP_SVG + "<span>Map Direction</span></button></footer>";
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.style) { currentCompassStyle = prefs.style = b.dataset.style; save(); drawCompass(); return; }
      const act = b.dataset.act;
      if (act === "vib") {
        prefs.vibrate = !prefs.vibrate; save(); paintVib();
        if (prefs.vibrate) buzz([60]); else if (navigator.vibrate) navigator.vibrate(0);
      } else if (act === "place") {
        const open = document.querySelector('.px-root [data-px="open-loc"]');
        if (open) open.click();
      } else if (act === "enable") askSensor();
      else if (act === "map") { askSensor(); openMap(); }
    });
    return el;
  }
  const q = (k) => card && card.querySelector('[data-qb="' + k + '"]');
  function paintVib() {
    const b = card && card.querySelector(".qb-vib");
    if (!b) return;
    b.setAttribute("aria-pressed", String(prefs.vibrate));
    b.innerHTML = VIB_SVG + "<span>Vibration " + (prefs.vibrate ? "On" : "Off") + "</span>";
  }
  function paintPlace() {
    if (!card) return;
    const name = loc ? [loc.name, loc.country].filter((v, i, a) => v && a.indexOf(v) === i).join(", ") : "";
    card.querySelector(".qb-place").innerHTML = '<svg viewBox="0 0 24 24" width="17" height="17"><path d="M12 22s-7.500-6.500-7.500-12a7.500 7.500 0 0 1 15 0c0 5.500-7.500 12-7.500 12z" fill="#c9962e"/><circle cx="12" cy="10" r="2.800" fill="#fff"/></svg><span>' + esc(name || "Choose a location") + "</span>";
    q("info").textContent = loc ? "Qibla " + qibla().toFixed(1) + "° (" + cardinal(qibla()) + ") from True North · " + km().toLocaleString("en-US") + " km to the Kaaba" : "";
    if (map) buildMap();
  }
  function drawCompass() {
    const stage = q("stage");
    if (!stage) return;
    const s = currentCompassStyle;
    stage.className = "qb-stage qb-stage--" + s;
    stage.innerHTML = svgFor(s);
    card.querySelectorAll(".qb-thumb").forEach((t) => t.classList.toggle("is-sel", t.dataset.style === s));
    render();
  }

  /* ---------------- painting the needle ---------------- */
  function render() {
    const h = hasSensor ? norm(shown) : 0, Q = qibla();
    const turn = delta(Q, h);
    const now = !!loc && hasSensor && Math.abs(turn) <= (aligned ? 7 : 4);   // 4 deg to lock on, 7 to let go
    if (now && !aligned) buzz([250, 80, 250, 80, 400]);
    aligned = now;
    if (card) {
      card.classList.toggle("is-on", aligned);
      card.classList.toggle("has-loc", !!loc);
      const svg = card.querySelector(".qb-stage svg");
      if (svg) {
        const rot = svg.querySelector(".qb-rot"), needle = svg.querySelector('[data-qb="needle"]'), mark = svg.querySelector('[data-qb="mark"]');
        rot.setAttribute("transform", "rotate(" + (-h) + " 100 100)");
        /* compass 1 keeps the needle inside the turning dial; 2 and 3 turn it on its own */
        const na = needle.parentNode === rot ? Q : Q - h;
        needle.setAttribute("transform", "rotate(" + na + " 100 100)");
        needle.style.display = loc ? "" : "none";
        mark.setAttribute("transform", "translate(100 " + (100 - mark.dataset.r) + ") rotate(" + (h - Q) + ")");
        const td = svg.querySelector('[data-qb="turndeg"]');
        if (td) {
          td.textContent = loc ? Math.round(Math.abs(hasSensor ? turn : Q)) + "°" : "--";
          svg.querySelector('[data-qb="turntxt"]').textContent = !loc ? "" : !hasSensor ? "from North" : turn > 0 ? "Turn right" : "Turn left";
        }
      }
      const hd = hasSensor ? Math.round(h) % 360 + "° " + cardinal(h) : "";
       if (q("heading").textContent !== hd) q("heading").textContent = hd;
      const st = q("status");
       const stx = !loc ? "Waiting for your location…" : aligned ? "✓ You're facing the Qibla"
         : hasSensor ? "Turn " + (turn > 0 ? "right " : "left ") + Math.round(Math.abs(turn)) + "°" : st.dataset.note || "Hold your phone flat and turn slowly";
       if (st.textContent !== stx) st.textContent = stx;
    }
    renderMap(h, turn);
  }
  function buzz(pattern) {
    if (!prefs.vibrate) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignore */ }
  }
  function loop() {
    raf = 0;
    const d = delta(target, shown);
    shown += Math.abs(d) < 0.3 ? d : d * 0.2;
    render();
    if (Math.abs(delta(target, shown)) > 0.01) raf = requestAnimationFrame(loop);
  }

  /* ---------------- phone sensor ---------------- */
  function onOrient(e) {
    let h = null;
    if (typeof e.webkitCompassHeading === "number") h = e.webkitCompassHeading;          // iPhone
    else if ((e.type === "deviceorientationabsolute" || e.absolute === true) && e.alpha !== null && e.alpha !== undefined) h = 360 - e.alpha;   // Android
    if (h === null) return;                                                               // ignore readings not tied to North
    const screenTurn = (window.screen && screen.orientation && screen.orientation.angle) || 0;
    target = norm(h + screenTurn);
    if (hasSensor && !raf && Math.abs(delta(target, shown)) < 0.7) return;
    if (!hasSensor) { hasSensor = true; shown = target; clearTimeout(noSensorTimer); const en = card && card.querySelector(".qb-enable"); if (en) en.hidden = true; }
    if (!raf) raf = requestAnimationFrame(loop);
  }
  const needsPermission = () => !!(window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === "function");
  function listen() {
    if (listening) return;
    listening = true;
    window.addEventListener("deviceorientationabsolute", onOrient, true);
    window.addEventListener("deviceorientation", onOrient, true);
    clearTimeout(noSensorTimer);
    noSensorTimer = setTimeout(() => {
      if (hasSensor || !card) return;
      const st = q("status");
      st.dataset.note = needsPermission() ? "Tap the button to turn on the compass." : "No compass sensor detected. The needle shows the direction with North at the top.";
      card.querySelector(".qb-enable").hidden = !needsPermission();
      render();
    }, 2000);
  }
  function askSensor() {                                        // must run from a tap
    if (hasSensor || !needsPermission()) return;
    DeviceOrientationEvent.requestPermission().then((r) => {
      if (r !== "granted" || !card) return;
      card.querySelector(".qb-enable").hidden = true;
      q("status").dataset.note = "";
      stopSensor(); listen(); render();
    }).catch(() => {});
  }
  function stopSensor() {
    window.removeEventListener("deviceorientationabsolute", onOrient, true);
    window.removeEventListener("deviceorientation", onOrient, true);
    clearTimeout(noSensorTimer); cancelAnimationFrame(raf);
    raf = 0; listening = false; hasSensor = false; aligned = false;
  }

  /* ---------------- map direction (OpenStreetMap tiles) ---------------- */
  const worldPx = (lat, lon, z) => {
    const s = 256 * Math.pow(2, z), y = Math.sin(rad(Math.max(-85, Math.min(85, lat))));
    return [(lon + 180) / 360 * s, (0.5 - Math.log((1 + y) / (1 - y)) / (4 * Math.PI)) * s];
  };
  function route(a, b) {                       // points along the shortest path on the globe
    const d = angularDist(a, b), out = [];
    let prev = a.lon;
    for (let i = 0; i <= 120; i++) {
      const f = i / 120;
      let lat = a.lat, lon = a.lon;
      if (d > 1e-6) {
        const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
        const x = A * Math.cos(rad(a.lat)) * Math.cos(rad(a.lon)) + B * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon));
        const y = A * Math.cos(rad(a.lat)) * Math.sin(rad(a.lon)) + B * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon));
        const z = A * Math.sin(rad(a.lat)) + B * Math.sin(rad(b.lat));
        lat = deg(Math.atan2(z, Math.hypot(x, y))); lon = deg(Math.atan2(y, x));
      }
      prev = prev + delta(lon, prev);          // no jump at the date line
      out.push({ lat: lat, lon: prev });
    }
    return out;
  }
  function openMap() {
    if (!loc) { const st = q("status"); if (st) st.textContent = "Choose a location first."; return; }
    closeMap();
    map = document.createElement("div");
    map.className = "qb-map";
    map.innerHTML = '<div class="qb-map__world"></div>'
      + '<button type="button" class="qb-map__x" aria-label="Close map">✕</button>'
      + '<div class="qb-map__panel"><div class="qb-map__deg"><b></b><svg viewBox="0 0 24 24" width="34" height="34"><path d="M12 2 20 21l-8-4.500L4 21z"/></svg></div><div class="qb-map__txt"></div></div>'
      + '<a class="qb-map__by" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
    map.querySelector(".qb-map__x").addEventListener("click", closeMap);
    document.body.appendChild(map);
    document.documentElement.classList.add("qb-lock");
    buildMap();
  }
  function closeMap() {
    if (map) map.remove();
    map = null;
    document.documentElement.classList.remove("qb-lock");
  }
  function buildMap() {
    if (!map || !loc) return;
    const W = map.clientWidth, H = map.clientHeight, pts = route(loc, KAABA);
    const end = pts[pts.length - 1];
    const a0 = worldPx(loc.lat, loc.lon, 0), b0 = worldPx(end.lat, end.lon, 0);
    const room = Math.min(W * 0.4, H * 0.3);                        // the Kaaba stays on screen at any heading
    const zf = Math.max(0.6, Math.min(16, Math.log2(room / Math.max(1e-9, Math.hypot(b0[0] - a0[0], b0[1] - a0[1])))));
    const z = Math.max(0, Math.floor(zf)), k = Math.pow(2, zf - z), n = Math.pow(2, z);
    const me = worldPx(loc.lat, loc.lon, z);
    const R = Math.hypot(W, H) / 2 / k;
    let tiles = "";
    for (let ty = Math.max(0, Math.floor((me[1] - R) / 256)); ty <= Math.min(n - 1, Math.floor((me[1] + R) / 256)); ty++) {
      for (let tx = Math.floor((me[0] - R) / 256); tx <= Math.floor((me[0] + R) / 256); tx++) {
        const wx = ((tx % n) + n) % n;
        tiles += '<img alt="" draggable="false" src="https://tile.openstreetmap.org/' + z + "/" + wx + "/" + ty + '.png" style="left:' + ((tx * 256 - me[0]) * k).toFixed(1) + "px;top:" + ((ty * 256 - me[1]) * k).toFixed(1) + "px;width:" + (256 * k + 0.6).toFixed(1) + "px;height:" + (256 * k + 0.6).toFixed(1) + 'px">';
      }
    }
    const line = pts.map((p) => { const w = worldPx(p.lat, p.lon, z); return ((w[0] - me[0]) * k).toFixed(1) + "," + ((w[1] - me[1]) * k).toFixed(1); });
    const last = line[line.length - 1];
    map.querySelector(".qb-map__world").innerHTML = '<div class="qb-map__tiles">' + tiles + "</div>"
      + '<svg class="qb-map__over" width="1" height="1"><polyline class="qb-map__dots" points="' + line.join(" ") + '"/>'
      + '<g transform="translate(' + last + ')"><g class="qb-map__up"><path d="M0 0C-12-14-20-22-20-33a20 20 0 0 1 40 0C20-22 12-14 0 0z" fill="#9fdc8c" stroke="#2f7a3a" stroke-width="1.500"/><circle cy="-33" r="13" fill="#fff"/><g transform="translate(0 -33)">' + miniKaaba(1.05) + "</g></g></g>"
      + '<g class="qb-map__me"><g class="qb-map__up"><ellipse rx="22" ry="8" fill="none" stroke-width="3"/><ellipse rx="12" ry="4" fill="none" stroke-width="2.500"/><path class="qb-map__pin" d="M0 0C-9-12-15-18-15-27a15 15 0 0 1 30 0C15-18 9-12 0 0z"/><circle cy="-27" r="5.500" fill="#c9c9c9"/></g></g></svg>';
    render();
  }
  function renderMap(h, turn) {
    if (!map) return;
    map.classList.toggle("is-on", aligned);
    map.querySelector(".qb-map__world").style.transform = "rotate(" + (-h) + "deg)";
    map.querySelectorAll(".qb-map__up").forEach((g) => g.setAttribute("transform", "rotate(" + h + ")"));
    map.querySelector(".qb-map__deg b").textContent = (hasSensor ? h : qibla()).toFixed(1) + "°";
    map.querySelector(".qb-map__deg svg").style.transform = "rotate(" + (hasSensor ? turn : qibla()) + "deg)";
    const side = turn > 0 ? "Right" : "Left";
    map.querySelector(".qb-map__txt").textContent = !hasSensor ? "Qibla direction from North" : aligned ? "You're facing the Qibla" : Math.abs(turn) < 25 ? "Turn Slightly " + side : "Turn " + side;
  }

  /* ---------------- mount on the Direction page ---------------- */
  function unmount() { stopSensor(); closeMap(); card = null; }
  function mount() {
    if (!/^#\/direction/.test(location.hash)) return;
    const view = document.getElementById("view");
    const grid = view && view.querySelector(".settings-grid");
    if (!grid || !grid.querySelector(".px-root") || grid.querySelector(".qb-card")) return;
    const old = grid.querySelector("#compass-display-container");
    unmount();
    card = buildCard();
    const oldCard = old && old.closest(".settings-card");
    if (oldCard) oldCard.replaceWith(card); else grid.appendChild(card);
    loc = window.__pxLoc || loc;
    paintVib(); paintPlace(); drawCompass();
    listen();
  }
  window.addEventListener("px:loc", () => {
    const l = window.__pxLoc;
    const same = l && loc && l.lat === loc.lat && l.lon === loc.lon && l.name === loc.name && l.country === loc.country;
    if (same || (!l && !loc)) return;
    loc = l;
    paintPlace(); render();
  });
  new MutationObserver(() => { mount(); }).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  window.addEventListener("hashchange", () => {
    if (!/^#\/direction/.test(location.hash)) unmount(); else setTimeout(mount, 80);
  });
  mount();
})();

/* =====================================================================
   RECITATION BAR LOOK (new)  -  reciter photo + tap / swipe to enlarge
   Paste this block directly above the BOOT comment of app.js.
   It never touches Play, Next, Previous or Seek: their code stays as it is.
   ===================================================================== */
(function playerLook() {
  if (window.__qpWired) return;
  window.__qpWired = true;

  // The reciter that belongs to the page: translation pages use their own list
  const current = () => (/^#\/translation/.test(location.hash) ? getActiveReciter() : getNormalReciter());
  const initials = (name) => name.replace(/^Sheikh\s+/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const setText = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };

  function paint() {
    const bar = document.getElementById("player-bar");
    const meta = bar && bar.querySelector(".player__meta");
    if (!meta) return;

    let pic = bar.querySelector(".qp-photo");
    if (!pic) {
      pic = document.createElement("span");
      pic.className = "qp-photo";
      bar.insertBefore(pic, bar.firstChild);
    }
    let name = meta.querySelector(".qp-name");
    if (!name) {
      name = document.createElement("div");
      name.className = "qp-name";
      meta.appendChild(name);
    }
    const r = current();
    setText(name, r.name);
    const file = r.translationFolder ? "alafasy" : (RECITER_PIC[r.id] || r.id);   // same picture names as the popup
    const key = r.id + "|" + file;
    if (pic.dataset.key !== key) {
      pic.dataset.key = key;
      const img = new Image();
      img.alt = "";
      img.onload = () => { if (pic.dataset.key === key) pic.replaceChildren(img); };
      img.onerror = () => { if (!img.dataset.f) { img.dataset.f = 1; img.src = "assets/reciters/default.jpg"; } else if (pic.dataset.key === key) pic.textContent = initials(r.name); };
      img.src = "assets/reciters/" + file + ".jpg";
    }
    // colour the line behind the dot
    const seek = bar.querySelector("#player-seek");
    if (seek) seek.style.setProperty("--qp", (Number(seek.value) || 0) + "%");

    if (!bar.classList.contains("is-visible") && bar.classList.contains("qp-open")) bar.classList.remove("qp-open");
  }

  const setOpen = (bar, open) => { if (bar.classList.contains("qp-open") !== open) bar.classList.toggle("qp-open", open); };

  function wire(bar) {
    if (bar.__qpTouch) return;
    bar.__qpTouch = true;
    let y0 = 0, x0 = 0, tracking = false, swiped = 0;
    const isControl = (t) => t.closest("button, input");
    bar.addEventListener("touchstart", (e) => {
      tracking = e.touches.length === 1 && !isControl(e.target);
      if (tracking) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }
    }, { passive: true });
    bar.addEventListener("touchmove", (e) => { if (tracking && e.cancelable) e.preventDefault(); }, { passive: false });
    bar.addEventListener("touchend", (e) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dy) < 30 || Math.abs(dy) < Math.abs(dx)) return;
      swiped = Date.now();
      setOpen(bar, dy < 0);                          // up = bigger, down = small
    });
    bar.addEventListener("click", (e) => {
      if (isControl(e.target) || Date.now() - swiped < 400) return;
      setOpen(bar, !bar.classList.contains("qp-open"));
    });
    bar.addEventListener("input", paint);
    // the bar redraws its texts while audio plays, so repaint after each redraw
    new MutationObserver(paint).observe(bar, { childList: true, subtree: true });
    new MutationObserver(paint).observe(bar, { attributes: true, attributeFilter: ["class"] });
  }

  function find() {
    const bar = document.getElementById("player-bar");
    if (bar && !bar.__qpTouch) { wire(bar); paint(); }
  }
  new MutationObserver(find).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
  document.addEventListener("click", (e) => {
    if (e.target.closest && e.target.closest(".reciter-option")) setTimeout(paint, 0);
  });
  window.addEventListener("hashchange", () => setTimeout(paint, 60));
  find();
})();

/* =====================================================================
   COPY BUTTONS + AYAH POPUP SHAPES  (new, self-contained, prefix "qc")
   - Word by word ayah popup: "Copy" in third place (hold it to choose
     Ayah / Transliteration / Translation), and two circles to switch
     between the toolbar shape and the list shape.
   - Tafsir sheet: copy button on the ayah card (hold to choose
     Arabic / Translation) and on the tafsir card.
   Choices are saved. No existing code is changed.
   Paste this block directly above the BOOT comment of app.js.
   ===================================================================== */
(function initQcCopy() {
  if (window.__qcWired) return;
  window.__qcWired = true;

  const ICON = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="12" height="12" rx="3.2" fill="currentColor" opacity=".45"/><rect x="9" y="9" width="12" height="12" rx="3.2" fill="currentColor"/></svg>`;
  const HOLD_MS = 450;
  const SHAPE_KEY = "quran.qc_shape2";

  /* ---------- saved choices ---------- */
  const read = (key) => { try { return localStorage.getItem(key); } catch (e) { return null; } };
  const write = (key, val) => { try { localStorage.setItem(key, val); } catch (e) { /* private mode */ } };

  function ticks(key, names) {
    let saved = {};
    try { saved = JSON.parse(read(key)) || {}; } catch (e) { saved = {}; }
    const out = {};
    names.forEach((n) => { out[n] = saved[n] !== false; });          // ticked unless you unticked it
    if (!names.some((n) => out[n])) names.forEach((n) => { out[n] = true; });
    return out;
  }

  const WBW = { key: "quran.qc_wbw", options: [["arabic", "Ayah"], ["translit", "Transliteration"], ["translation", "Translation"]] };
  const TAF = { key: "quran.qc_tafsir_ayah", options: [["arabic", "Arabic"], ["translation", "Translation"]] };
  const ticksOf = (set) => ticks(set.key, set.options.map((o) => o[0]));

  /* ---------- copying ---------- */
  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) { /* use the older way below */ }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  const say = (message, type) => { if (typeof toast === "function") toast(message, type || "success"); };

  async function deliver(text, okMsg) {
    if (!text) { say("Nothing to copy", "info"); return false; }
    if (await copyText(text)) { say(okMsg, "success"); return true; }
    say("Couldn't copy. Please select the text manually.", "error");
    return false;
  }

  /* ---------- the small "what to copy" popup (same look as Quran with Translation) ---------- */
  let small = null;

  function closeSmall() {
    if (!small) return;
    small.off();
    small.el.remove();
    small = null;
  }

  function openSmall(anchor, set) {
    closeSmall();
    const state_ = ticksOf(set);
    const el = document.createElement("div");
    el.className = "cp-pop glass qc-pop";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "Choose what to copy");
    el.innerHTML = set.options.map(([k, label]) => `
      <button type="button" class="cp-opt" role="checkbox" aria-checked="${state_[k]}" data-part="${k}">
        <span class="cp-opt__box" aria-hidden="true"></span><span>${label}</span>
      </button>`).join("");
    document.body.appendChild(el);

    const r = anchor.getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + "px";
    const above = r.top - h - 8;
    el.style.top = (above >= 8 ? above : Math.min(r.bottom + 8, window.innerHeight - h - 8)) + "px";

    el.addEventListener("click", (e) => {
      e.stopPropagation();                       // keeps the ayah popup open behind it
      const o = e.target.closest(".cp-opt");
      if (!o) return;
      const k = o.dataset.part;
      if (state_[k] && Object.values(state_).filter(Boolean).length === 1) return; // keep at least one ticked
      state_[k] = !state_[k];
      o.setAttribute("aria-checked", String(state_[k]));
      write(set.key, JSON.stringify(state_));
    });

    const opened = Date.now();
    const outside = (e) => {
      if (el.contains(e.target)) return;
      if (anchor.contains(e.target) && (held || Date.now() - opened < 700)) return; // release of the long press
      closeSmall();
    };
    const key = (e) => { if (e.key === "Escape") closeSmall(); };
    const scroll = (e) => { if (!el.contains(e.target)) closeSmall(); };
    document.addEventListener("click", outside, true);
    document.addEventListener("keydown", key);
    document.addEventListener("scroll", scroll, true);
    small = {
      el, anchor,
      off() {
        document.removeEventListener("click", outside, true);
        document.removeEventListener("keydown", key);
        document.removeEventListener("scroll", scroll, true);
      },
    };
  }

  /* ---------- tap = copy, hold = options ---------- */
  let timer = 0, held = false, px = 0, py = 0;
  const cancel = () => { clearTimeout(timer); timer = 0; };

  function press(btn, set, onTap) {
    btn.addEventListener("pointerdown", (e) => {
      held = false; px = e.clientX; py = e.clientY;
      cancel();
      if (set) timer = setTimeout(() => { held = true; timer = 0; openSmall(btn, set); }, HOLD_MS);
    });
    btn.addEventListener("pointermove", (e) => { if (timer && Math.hypot(e.clientX - px, e.clientY - py) > 10) cancel(); });
    ["pointerup", "pointercancel", "pointerleave"].forEach((t) => btn.addEventListener(t, cancel));
    btn.addEventListener("contextmenu", (e) => e.preventDefault());
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      if (held) { held = false; return; }        // that press opened the options
      cancel();
      closeSmall();
      onTap();
    });
  }

  /* ---------- word by word: what gets copied ---------- */
  function wordsOf(ayah, cls) {
    return Array.from(document.querySelectorAll(`#qm-words .qm-word[data-ayah="${ayah}"] .${cls}`))
      .map((n) => n.textContent.trim()).filter(Boolean).join(" ");
  }

  function translationOnPage(ayah) {
    let n = document.querySelector(`#qm-words .qm-marker[data-ayah="${ayah}"]`);
    while (n && (n = n.nextElementSibling)) {
      if (n.classList.contains("qm-trans")) return n.textContent.trim();
      if (n.classList.contains("qm-word")) break;
    }
    return "";
  }

  async function copyAyah(surah, ayah) {
    const t = ticksOf(WBW);
    const arabic = t.arabic ? wordsOf(ayah, "qm-word__ar") : "";
    const translit = t.translit ? wordsOf(ayah, "qm-word__tr") : "";
    let translation = t.translation ? translationOnPage(ayah) : "";
    if (t.translation && !translation) {
      const map = await qmLoadTranslation(Number(surah), qmLang());
      translation = (map && map.get(Number(ayah))) || "";
    }
    const got = [[arabic, "Ayah"], [translit, "Transliteration"], [translation, "Translation"]].filter((x) => x[0]);
    const msg = got.length === 3 ? "Ayah copied" : got.map((x) => x[1]).join(" + ") + " copied";
    await deliver(got.map((x) => x[0]).join("\n\n"), msg);
  }

  /* ---------- word by word popup: Copy + the two shape circles ---------- */
  function place(pop) {
    const marker = document.querySelector("#qm-words .qm-marker.is-open");
    if (!marker) return;
    const r = marker.getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8) + "px";
    const below = r.bottom + 8;
    pop.style.top = (below + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 8) : below) + "px";
  }

  function setShape(pop, shape) {
    pop.classList.toggle("qc-row", shape === "row");
    pop.querySelectorAll("[data-qc-shape]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.qcShape === shape)));
    place(pop);
  }

  function enhancePopup(pop) {
    if (pop.querySelector("[data-qc-copy]")) return;
    const marker = document.querySelector("#qm-words .qm-marker.is-open");
    const title = pop.querySelector(".qm-popover__title");
    if (!marker || !title) return;
    const surah = marker.dataset.surah, ayah = marker.dataset.ayah;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "qm-popover__btn";
    btn.setAttribute("role", "menuitem");
    btn.setAttribute("data-qc-copy", "");
    btn.title = "Copy (press and hold for options)";
    btn.innerHTML = `${ICON}<span>Copy</span>`;
    const third = pop.querySelectorAll(".qm-popover__btn")[2];
    if (third) third.before(btn); else pop.appendChild(btn);
    press(btn, WBW, async () => { await copyAyah(surah, ayah); try { qmClosePopover(); } catch (e) { pop.remove(); } });

    const head = document.createElement("div");
    head.className = "qc-head";
    title.before(head);
    head.appendChild(title);
    const shapes = document.createElement("div");
    shapes.className = "qc-shapes";
    shapes.setAttribute("role", "radiogroup");
    shapes.setAttribute("aria-label", "Popup shape");
    shapes.innerHTML = [["row", "Toolbar shape"], ["list", "List shape"]].map(([v, label]) =>
      `<button type="button" class="qc-shape" role="radio" data-qc-shape="${v}" aria-label="${label}" title="${label}"><i></i></button>`).join("");
    head.appendChild(shapes);
    shapes.addEventListener("click", (e) => {
      const b = e.target.closest("[data-qc-shape]");
      if (!b) return;
      closeSmall();
      write(SHAPE_KEY, b.dataset.qcShape);
      setShape(pop, b.dataset.qcShape);
    });
    setShape(pop, read(SHAPE_KEY) === "list" ? "list" : "row");   // left circle (toolbar) by default
  }

  /* ---------- Tafsir sheet: two copy buttons ---------- */
  function cardButton(card, label) {
    const host = document.createElement("div");
    host.className = "qc-host";
    card.before(host);
    host.appendChild(card);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "qc-cardbtn";
    btn.setAttribute("aria-label", label);
    btn.title = label;
    btn.innerHTML = ICON;
    host.appendChild(btn);
    return btn;
  }

  function flash(btn) {
    btn.classList.add("is-copied");
    setTimeout(() => btn.classList.remove("is-copied"), 1200);
  }

  function enhanceSheet(sheet) {
    const tafsir = sheet.querySelector(".sv-read__tafsir");
    if (!tafsir || sheet.querySelector(".qc-cardbtn")) return;
    const ayahCard = sheet.querySelector(".sv-read:not(.sv-read__tafsir)");
    if (!ayahCard) return;

    const a = cardButton(ayahCard, "Copy ayah (press and hold for options)");
    press(a, TAF, async () => {
      const t = ticksOf(TAF);
      const arabic = t.arabic ? ayahCard.querySelector(".sv-read__ar").textContent.trim() : "";
      let translation = t.translation ? ayahCard.querySelector(".sv-read__tr").textContent.trim() : "";
      if (translation === "…" || translation.startsWith("Translation isn't available")) translation = "";
      if (t.translation && !translation && !arabic) { say("Translation isn't loaded yet", "info"); return; }
      const msg = arabic && translation ? "Arabic + translation copied" : arabic ? "Arabic copied" : "Translation copied";
      if (await deliver([arabic, translation].filter(Boolean).join("\n\n"), msg)) flash(a);
    });

    const b = cardButton(tafsir, "Copy tafsir");
    press(b, null, async () => {
      const src = tafsir.querySelector(".sv-read__src");      // only there once the tafsir has loaded
      if (!src) { say("Tafsir isn't loaded yet", "info"); return; }
      let text = String(tafsir.innerText || tafsir.textContent || "");
      const cut = text.lastIndexOf(src.innerText);
      if (cut > 0) text = text.slice(0, cut);
      if (await deliver(text.trim(), "Tafsir copied")) flash(b);
    });
  }

  /* ---------- watch for the two popups appearing ---------- */
  new MutationObserver((muts) => {
    for (const m of muts) {
      for (const n of m.addedNodes) {
        if (!(n instanceof HTMLElement)) continue;
        if (n.id === "qm-popover") enhancePopup(n);
        else if (n.classList.contains("sv-overlay")) enhanceSheet(n);
      }
    }
    if (small && !small.anchor.isConnected) closeSmall();     // its popup or sheet was closed
  }).observe(document.getElementById("app") || document.body, { childList: true, subtree: true });
})();

/* =====================================================
   BOOT
   ===================================================== */

async function boot() {
  try {
    await loadData();
  } catch (e) {
    const viewEl = document.getElementById("view");
    if (viewEl) {
      viewEl.innerHTML = `<div class="empty-state"><h3>Couldn't load the Qur'an data</h3><p>Please refresh</p></div>`;
    }
    return;
  }

  player = new Player({
    surahs: state.surahs,
    audioMap: state.audio,
    reciter: getNormalReciter(),
    onSurahChange: () => renderView(),
  });

  state.route = parseHash();
  render();
  wireCookieBanner();

  await loadUserState();
  renderView(); // re-render with real bookmarks/progress/user once known
}

boot();
