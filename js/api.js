import { TRANSLATION_CATALOG, TAFSIR_CATALOG, setEditionPref, chosenTranslation, chosenTafsir } from "./editions.js";
const BASE_URL = (function () {
  const RENDER_API = "https://quran-backend-8k4b.onrender.com/api";
  if (window.QURAN_API_BASE) return window.QURAN_API_BASE;

  const isLocal = location.hostname === "localhost" || location.hostname === "127.0.0.1";
  return isLocal ? "http://localhost:4000/api" : RENDER_API;
})();

const TOKEN_KEY = "quran.authToken";
function getToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; }
}
function setToken(t) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch (e) { /* ignore */ }
}

async function request(path, options = {}) {
  let res;
  const token = getToken();
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers["Authorization"] = "Bearer " + token;
  try {
    res = await fetch(BASE_URL + path, {
      credentials: "include",
      headers,
      ...options,
    });
  } catch (err) {
    throw new Error("NETWORK");
  }
  let body = null;
  try {
    body = await res.json();
  } catch (e) { /* no body */ }
  if (!res.ok) {
    const message = (body && body.error) || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return body;
}

/* ---------- Tafsir (commentary) sources, one per app language ---------- */
const TAFSIR_BASES = [
  "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir",
  "https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir",
  "https://cdn.statically.io/gh/spa5k/tafsir_api/main/tafsir",
];
const TAFSIR_SOURCES = {
  ur: { slug: "ur-tafsir-bayan-ul-quran", name: "Bayan ul Quran — Dr. Israr Ahmad" },
  tr: { slug: "turkish-tafsir-as-saadi-turkish", name: "Tefsir es-Sa'dî (Türkçe)" },
  en: { slug: "en-tafsir-maarif-ul-quran", name: "Ma'arif al-Qur'an — Mufti Muhammad Shafi" },
  // Languages with NO tafsir online are simply left out: the Tafsir button is hidden for them.
  bn: { slug: "bn-tafsir-ahsanul-bayaan", name: "Tafsir Ahsanul Bayaan (বাংলা)" },
  uz: { slug: "uzbek-mokhtasar", name: "Al-Mukhtasar (Oʻzbekcha)" },
  zh: { slug: "chinese-mokhtasar", name: "Al-Mukhtasar (中文)" },
  fr: { slug: "french-mokhtasar", name: "Al-Mukhtasar (Français)" },
  es: { slug: "spanish-mokhtasar", name: "Al-Mukhtasar (Español)" },
  ru: { slug: "ru-tafseer-al-saddi", name: "Тафсир ас-Саади (Русский)" },
  id: { slug: "id-tafsir-as-saadi", name: "Tafsir As-Sa'di (Indonesia)" },
  ja: { slug: "japanese-mokhtasar", name: "Al-Mukhtasar (日本語)" },
  fa: { slug: "persian-mokhtasar", name: "Al-Mukhtasar (فارسی)" },
  ar: { slug: "ar-tafsir-muyassar", name: "التفسير الميسر" },
  hi: { slug: "hindi-mokhtasar", name: "Al-Mukhtasar (हिन्दी)" },
  ps: { slug: "pashto-mokhtasar", name: "Al-Mukhtasar (پښتو)" },
};
// Verse translations (AlQuran Cloud edition ids), one per app language
const TRANSLATION_EDITIONS = {
  en: "en.sahih",
  ur: "ur.jalandhry",
  tr: "tr.vakfi",
  bn: "bn.bengali",
  uz: "uz.sodik",
  zh: "zh.jian",
  fr: "fr.hamidullah",
  es: "es.cortes",
  ru: "ru.kuliev",
  id: "id.indonesian",
  de: "de.bubenheim",
  ja: "ja.japanese",
  ko: "ko.korean",
  fa: "fa.makarem",
  sw: "sw.barwani",
  ar: "ar.muyassar",
  hi: "hi.hindi",
  ms: "ms.basmeih",
  ps: "ps.abdulwali",
  sd: "sd.amroti",
};
const tafsirCache = new Map();

export const api = {
  // true when this language has a tafsir online (the Tafsir button is hidden when false)
  hasTafsir(lang) {
    return Boolean(TAFSIR_SOURCES[lang]);
  },
  // the translation edition in use for a language (the user's choice, else the default)
  translationEdition(lang) {
    return chosenTranslation(lang) || TRANSLATION_EDITIONS[lang] || "en.sahih";
  },
  translationOptions(lang) { return TRANSLATION_CATALOG[lang] || []; },
  tafsirOptions(lang) { return TAFSIR_CATALOG[lang] || []; },
  selectedTranslation(lang) { return chosenTranslation(lang) || TRANSLATION_EDITIONS[lang] || "en.sahih"; },
  selectedTafsir(lang) {
    const c = chosenTafsir(lang);
    return c ? c.slug : (TAFSIR_SOURCES[lang] || {}).slug || "";
  },
  setEdition(kind, lang, id) { setEditionPref(kind, lang, id); },
  hasToken() {
    return Boolean(getToken());
  },
  async signup(name, email, password) {
    const body = await request("/auth/signup", { method: "POST", body: JSON.stringify({ name, email, password }) });
    if (body && body.token) setToken(body.token);
    return body;
  },
  async login(email, password) {
    const body = await request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
    if (body && body.token) setToken(body.token);
    return body;
  },
  async logout() {
    const body = await request("/auth/logout", { method: "POST" });
    setToken(null);
    return body;
  },
  async me() {
    return request("/auth/me");
  },
  async getBookmarks() {
    return request("/bookmarks");
  },
  async addBookmark(surahNumber, surahName, ayahNumber, mode = "surah", source = "plain") {
    return request("/bookmarks", {
      method: "POST",
      body: JSON.stringify({
        bookmarkType: "normal_surah",
        surahNumber,
        surahName,
        ayahNumber,
        mode,
        source,
      }),
    });
  },
  async addExtraBookmark({
    bookmarkType,
    surahNumber = null,
    surahName = null,
    parahNumber = null,
    ayahNumber = null,
  }) {
    return request("/bookmarks", {
      method: "POST",
      body: JSON.stringify({
        bookmarkType,
        surahNumber,
        surahName,
        parahNumber,
        ayahNumber,
      }),
    });
  },
  async removeBookmark(id, options = {}) {
    const isExtra =
      typeof options === "string"
        ? options === "extra"
        : Boolean(options && options.extra);
    const query = isExtra ? "?table=extra" : "";
    return request(`/bookmarks/${id}${query}`, { method: "DELETE" });
  },
  async getProgress() {
    return request("/progress");
  },
  async setProgress(surahNumber, ayahNumber) {
    return request("/progress", { method: "PUT", body: JSON.stringify({ surahNumber, ayahNumber }) });
  },

  // Tafsir for ONE ayah in the given app language (ur | tr | en). Cached per ayah.
  // NEVER throws: returns { text, name, lang, status }
  async getTafsir(surahNumber, ayahNumber, lang = "en") {
    const source = chosenTafsir(lang) || TAFSIR_SOURCES[lang] || TAFSIR_SOURCES.en;
    const key = `${source.slug}:${surahNumber}:${ayahNumber}`;
    if (tafsirCache.has(key)) return tafsirCache.get(key);

    const make = (text, status) => ({ text, name: source.name, lang, status });

    for (const base of TAFSIR_BASES) {
      try {
        const res = await fetch(`${base}/${source.slug}/${surahNumber}/${ayahNumber}.json`);
        if (res.status === 404) {
          const empty = make("", "empty");
          tafsirCache.set(key, empty);
          return empty;
        }
        if (!res.ok) continue; // Try next mirror if 403, 5xx, etc.
        const data = await res.json();
        const raw = typeof data === "string" ? data : (data.text ?? data.tafsir ?? data.content ?? "");
        const text = String(raw || "").trim();
        const result = make(text, text ? "ok" : "empty");
        tafsirCache.set(key, result);
        return result;
      } catch (e) {
        /* Network error -> try next mirror */
      }
    }
    return make("", "unavailable");
  },

  async getSurahTranslation(surahNumber, lang = "en") {
    const translationEdition = api.translationEdition(lang);

    // Fetch Arabic text and translation text simultaneously in one request
    const response = await fetch(
      `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,${translationEdition}`
    );

    if (!response.ok) throw new Error("Failed to fetch translation from API");

    const result = await response.json();
    const arabicAyahs = result.data[0].ayahs;
    const translationAyahs = result.data[1].ayahs;

    return {
      ayahs: arabicAyahs.map((arabicAyah, index) => ({
        surahNumber: parseInt(surahNumber, 10),
        ayahNumber: arabicAyah.numberInSurah,
        arabicText: arabicAyah.text,
        translationText: translationAyahs[index].text,
      })),
    };
  },
};