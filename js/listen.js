/* =====================================================================
   LISTEN page (full-surah recitation player)
   Stand-alone: it does not use or change any other part of the site.
   - adds a "Listen" link to the menu (before Settings)
   - opens a full-height popup; swipe down = small bar at the top
   - reciters come live from mp3quran.net (cached on the device)
   - Arabic text comes from js/data/quran.json (same file the site uses)
   ===================================================================== */
(function () {
  "use strict";
  if (window.__listenLoaded) return;
  window.__listenLoaded = true;

  /* ------------------------------ helpers ------------------------------ */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const pad3 = (n) => String(n).padStart(3, "0");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const API = "https://www.mp3quran.net/api/v3/reciters?language=eng";
  const TIMING_API = "https://www.mp3quran.net/api/v3/ayat_timing";
  const BISM = ["بِسْمِ", "ٱللَّهِ", "ٱلرَّحْمَٰنِ", "ٱلرَّحِيمِ"];
  const plain = (w) => w.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "").replace(/ٱ/g, "ا");
  const BISM_PLAIN = BISM.map(plain);

  function fmt(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const mm = h ? String(m).padStart(2, "0") : String(m).padStart(2, "0");
    return (h ? h + ":" : "") + mm + ":" + String(s).padStart(2, "0");
  }
  function fmtLong(sec) {
    sec = Math.floor(sec || 0);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    return h ? h + " h " + m + " min" : m + " min";
  }

  /* ------------------------------ saved settings ------------------------------ */
  const KEY = "quran.listen", RKEY = "quran.listenRecs";
  const mem = {};
  function consent() { try { return localStorage.getItem("quran.cookieConsent") === "accepted"; } catch (e) { return false; } }
  function lsGet(k) { if (!consent()) return mem[k] || null; try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function lsSet(k, v) { mem[k] = v; if (!consent()) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full */ } }
  const S = Object.assign(
    { rec: "maher", surah: 1, t: 0, speed: 1, bg: "none", show: true, mode: "default", size: 32, fav: {}, ins: { day: "", sec: 0, total: 0 }, shuffle: false, repeat: "off" },
    lsGet(KEY) || {}
  );
  function save() { lsSet(KEY, S); }

  /* ------------------------------ data ------------------------------ */
  let SURAHS = null, QURAN = null, dataP = null;
  function loadData() {
    if (!dataP) {
      dataP = Promise.all([
        fetch("js/data/surahs.json").then((r) => r.json()),
        fetch("js/data/quran.json").then((r) => r.json()),
      ]).then(([a, b]) => { SURAHS = a; QURAN = b; });
      dataP.catch(() => { dataP = null; });
    }
    return dataP;
  }
  const sname = (n) => (SURAHS && SURAHS[n - 1]) || { name: "Surah " + n, arabicName: "", englishMeaning: "" };
  const shortAr = (n) => sname(n).arabicName.replace(/^سُورَةُ\s*/, "").replace(/^سورة\s*/, "");

  function buildVerses(n) {
    const src = (QURAN && QURAN[n]) || [];
    const texts = src.map((x) => x.text);
    if (n === 1 || n === 9) return { list: texts, hasBism: false };
    const out = texts.slice();
    if (out.length) {
      const words = out[0].split(/\s+/);
      if (words.length >= 4 && BISM_PLAIN.every((w, i) => plain(words[i]) === w)) out[0] = words.slice(4).join(" ");
    }
    out.unshift(BISM.join(" "));
    return { list: out, hasBism: true };
  }
  const letters = (t) => t.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\s]/g, "").length;

  /* ------------------------------ reciters ------------------------------ */
  const FALLBACK = [
    { key: "maher", name: "Maher Al-Muaiqly", sub: "Hafs", server: "https://server12.mp3quran.net/maher/" },
    { key: "yasser", name: "Yasser Al-Dosari", sub: "Hafs", server: "https://server11.mp3quran.net/yasser/" },
  ];
  /* Order at the top of the list (first match of each pattern, in this order). */
  const TOP = [
    /maher|mueaqly|muaiqly|moaiqly|maaher/i,
    /(yasser|yaser|yasir).*(dosari|dossari|dawsari|dusari)|(dosari|dossari|dawsari|dusari).*(yasser|yaser|yasir)/i,
    /saud.*(juma|jum'a|jumah|jummah)/i,
    /omar.*slid|slidinsk/i,
    /luhaidan|luhaydan|lohaidan|luhayd/i,
    /siratullah|sirat.*raupov|raupov/i,
    /afasy|alafasy|afassy/i,
    /sudais|sudays|sudaes|sodais/i,
    /saad.*gh?amdi|s[ae]ad.*gamdi|gh?amdi.*saad/i,
    /shatri|shatree|shaatree/i,
    /qatami|qitami|katami/i,
    /hani.*(rifai|rifa.i|refai)|(rifai|refai).*hani/i,
    /(ahmad|ahmed).*(ajmi|ajamy|ajamii)|ajmi/i,
    /minshawi|menshawi|minshawy/i,
    /husary|hussary|hosary|hussari|alhusary/i,
    /abdul ?basit|abdulbasit|abdelbasset|abdul ?baset/i,
    /shur[ae]im|shuraym|shuraiym|shuraym|shuraim/i,
  ];
  /* Photos: name pattern -> file in assets/reciters/<id>.jpg (others get default.jpg) */
  const PHOTO = [
    ["maher_almuaiqly", /maher|mueaqly|muaiqly|moaiqly/i], ["yasser_aldosari", /(yasser|yaser|yasir).*(dosari|dossari|dawsari|dusari)|(dosari|dossari|dawsari|dusari).*(yasser|yaser|yasir)/i],
    ["sudais", /sudais|sudays|sudaes|sodais/i], ["saud_alshuraim", /shur[ae]im|shuraym|shuraiym/i],
    ["saad_alghamdi", /saad.*gh?amdi|s[ae]ad.*gamdi/i], ["abubakr_alshatri", /shatri|shatree|shaatree/i],
    ["nasser_alqatami", /qatami|qitami|katami/i], ["hani_rifai", /hani/i], ["ahmed_alajmi", /(ahmad|ahmed).*(ajmi|ajamy)/i],
    ["nabil_rifai", /nabil/i], ["alafasy", /afasy|afassy/i], ["minshawi", /minshawi|menshawi|minshawy/i], ["husary", /husary|hussary|hosary|hussari/i],
    ["abdul_basit", /abdul ?basit|abdulbasit|abdelbasset|abdul ?baset/i],
    ["aziz_alili", /alili/i], ["karim_mansoori", /mansoori|mansouri/i], ["parhizgar", /parhizgar/i],
    ["abdullah_matrood", /matrood|matroud/i], ["abdullah_juhany", /juhany|juhani|johani/i], ["fares_abbad", /fares/i],
    ["ayman_suwaid", /suwaid|sowaid|swaid/i], ["muhammad_ayub", /ayub|ayyub/i], ["muhammad_abdulkareem", /abdulkareem|abdulkarim/i],
    ["ali_jaber", /ali.*jaber|jaber/i], ["ali_hudhaify", /hudhaif|huthayf|hodhif/i], ["khaled_qahtani", /khalid.*qahtani|khaled.*qahtani/i],
    ["mahmoud_banna", /banna/i], ["salah_bukhatir", /bukhatir|bu khatir/i], ["khalifa_tunaiji", /tunaiji|tunaiji|tunaigi/i],
    ["abdullah_basfar", /basfar/i], ["ali_hajjaj", /hajjaj/i], ["tablawy", /tablawy|tablawi/i], ["muhammad_jibreel", /jibreel|jibril/i],
    ["yaser_salamah", /salamah|salama/i], ["sahl_yassin", /sahl/i], ["salah_budair", /budair|budair/i], ["muhsin_qasim", /qasim|qassim/i],
    ["ibrahim_akhdar", /akhdar|akdar|akdr/i], ["akram_alaqimy", /alaqimy|alaqimi/i], ["ahmad_nuaina", /nuaina|nueina/i],
  ];
  function photoId(name) {
    for (const [id, re] of PHOTO) if (re.test(name)) return id;
    return "default";
  }

  let RECS = null, recsP = null;
  function buildRecs(json) {
    const out = [];
    (json.reciters || []).forEach((r) => {
      (r.moshaf || []).forEach((m) => {
        if (!m.server || (m.surah_total || 0) < 114) return;
        const sub = String(m.name || "").replace(/^Rewayat\s*/i, "").replace(/\s*-\s*Murattal$/i, "").trim();
        out.push({ key: r.id + "_" + m.id, rid: r.id, name: String(r.name || "").trim(), sub: sub || "Hafs", server: m.server.replace(/\/?$/, "/") });
      });
    });
    return out;
  }
  function orderRecs(list) {
    const seen = new Set(), top = [];
    TOP.forEach((re) => {
      const all = list.filter((x) => !seen.has(x.key) && re.test(x.name));
      const hit = all.find((x) => /hafs/i.test(x.sub)) || all[0];
      if (hit) { seen.add(hit.key); top.push(hit); }
    });
    const rest = list.filter((x) => !seen.has(x.key)).sort((a, b) => a.name.localeCompare(b.name));
    return top.concat(rest);
  }
  function loadRecs() {
    if (recsP) return recsP;
    const cached = lsGet(RKEY);
    const fresh = fetch(API).then((r) => r.json()).then((j) => {
      const list = buildRecs(j);
      if (!list.length) throw new Error("empty");
      lsSet(RKEY, list); return list;
    });
    recsP = (cached && cached.length ? Promise.resolve(cached) : fresh.catch(() => FALLBACK))
      .then((list) => { RECS = orderRecs(list); return RECS; });
    if (cached && cached.length) fresh.then((list) => { RECS = orderRecs(list); if (ui.recPage) drawRecs(); }).catch(() => {});
    recsP.catch(() => { recsP = null; });
    return recsP;
  }
  const curRec = () => (RECS && (RECS.find((r) => r.key === S.rec) || RECS[0])) || FALLBACK[0];

  /* ------------------------------ icons ------------------------------ */
  const I = {
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="6" y="4.5" width="4.2" height="15" rx="1.3" fill="currentColor"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.3" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M11 6.2v11.6a.8.8 0 0 1-1.25.66L2.2 12.66a.8.8 0 0 1 0-1.32l7.55-5.8A.8.8 0 0 1 11 6.2zM21.5 6.2v11.6a.8.8 0 0 1-1.25.66l-7.55-5.8a.8.8 0 0 1 0-1.32l7.55-5.8a.8.8 0 0 1 1.25.66z" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M13 6.2v11.6a.8.8 0 0 0 1.25.66l7.55-5.8a.8.8 0 0 0 0-1.32l-7.55-5.8A.8.8 0 0 0 13 6.2zM2.5 6.2v11.6a.8.8 0 0 0 1.25.66l7.55-5.8a.8.8 0 0 0 0-1.32L3.75 5.54A.8.8 0 0 0 2.5 6.2z" fill="currentColor"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.3l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.6l6-.8z"/></svg>',
    starOn: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3.3l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.6l6-.8z"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M14.2 4.3l7 6.4a.8.8 0 0 1 0 1.2l-7 6.4a.8.8 0 0 1-1.3-.6v-3.6c-5 0-8.2 1.4-10.6 4.7-.3.4-.9.2-.8-.3C2.6 12.3 6.3 8.4 12.9 8V4.9a.8.8 0 0 1 1.3-.6z" fill="currentColor"/></svg>',
    dots: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.9" fill="currentColor"/><circle cx="12" cy="12" r="1.9" fill="currentColor"/><circle cx="19" cy="12" r="1.9" fill="currentColor"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r=".6"/><circle cx="4" cy="12" r=".6"/><circle cx="4" cy="18" r=".6"/></svg>',
    cast: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 16.1A5 5 0 0 1 5.9 20M2 12.05A9 9 0 0 1 9.95 20M2 8V6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/><path d="M2 20h.01"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9.5l6 6 6-6"/></svg>',
    gear: '<svg viewBox="0 0 24 24"><path fill-rule="evenodd" fill="currentColor" d="M10.3 2.5h3.4l.5 2.3 1.5.6 2-1.3 2.4 2.4-1.3 2 .6 1.5 2.3.5v3.4l-2.3.5-.6 1.5 1.3 2-2.4 2.4-2-1.3-1.5.6-.5 2.3h-3.4l-.5-2.3-1.5-.6-2 1.3-2.4-2.4 1.3-2-.6-1.5-2.3-.5v-3.4l2.3-.5.6-1.5-1.3-2 2.4-2.4 2 1.3 1.5-.6zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>',
    speed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 17a8.5 8.5 0 1 1 15 0"/><path d="M12 13l3.5-4"/></svg>',
    tsize: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4.5 6.5v-2h15v2M12 4.5v15M9 19.5h6"/></svg>',
    head: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 16v-4a8 8 0 0 1 16 0v4"/><rect x="3" y="14" width="4.5" height="7" rx="1.6"/><rect x="16.5" y="14" width="4.5" height="7" rx="1.6"/></svg>',
  };
  /* sound / background tiles */
  const SOUNDS = [
    { id: "none", name: "No sounds", svg: '<circle cx="12" cy="12" r="9" fill="currentColor"/><rect x="7" y="10.8" width="10" height="2.4" rx="1.2" fill="#0b0c14"/>' },
    { id: "rain", name: "Rain", svg: '<path d="M7 15.5A4.5 4.5 0 0 1 7.6 6.6a6 6 0 0 1 11.2 1.7A3.7 3.7 0 0 1 18 15.5z" fill="currentColor"/><path d="M9 18l-1.2 3M13 18l-1.2 3M17 18l-1.2 3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
    { id: "birds", name: "Birds", svg: '<path d="M21 4c-5 0-8.5 2.6-10 6.2L3 16.5l5.3-.6L6.5 20c6.7 0 13-3 14.5-9.5z" fill="currentColor"/><circle cx="17" cy="7.4" r=".9" fill="#0b0c14"/>' },
    { id: "fire", name: "Fire", svg: '<path d="M12.8 2c.6 3.5-1.2 4.8-2.7 6.7C8.3 11 7 12.7 7 15a5.5 5.5 0 0 0 11 0c0-2.4-1-3.9-2-5.2-.3 1.4-1 2.2-1.9 2.6.6-3.4-.6-7.6-1.3-10.4z" fill="currentColor"/>' },
    { id: "waves", name: "Waves", svg: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 8c2.2-2 4.3-2 6 0s3.8 2 6 0 3.8-2 6 0"/><path d="M3 12.5c2.2-2 4.3-2 6 0s3.8 2 6 0 3.8-2 6 0"/><path d="M3 17c2.2-2 4.3-2 6 0s3.8 2 6 0 3.8-2 6 0"/></g>' },
    { id: "wind", name: "Wind", svg: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9h11a3 3 0 1 0-3-3"/><path d="M3 13h16a3 3 0 1 1-3 3"/><path d="M3 17h7"/></g>' },
    { id: "cat", name: "Cat", svg: '<path d="M4 3l4.5 3h7L20 3v9.5c0 4.2-3.6 8-8 8s-8-3.8-8-8z" fill="currentColor"/><path d="M8.5 11v2M15.5 11v2M10.6 15.4h2.8M12 15.4v1.6" stroke="#0b0c14" stroke-width="1.7" stroke-linecap="round"/>' },
    { id: "owl", name: "Owl", svg: '<path d="M5 3c2.5 0 4.2.8 5.2 2h3.6c1-1.2 2.7-2 5.2-2v10c0 4-3 7-7 7s-7-3-7-7z" fill="currentColor"/><circle cx="9" cy="10" r="2.3" fill="#0b0c14"/><circle cx="15" cy="10" r="2.3" fill="#0b0c14"/><path d="M12 12.5l-1 2h2z" fill="#0b0c14"/>' },
    { id: "river", name: "River", svg: '<path d="M12 2.5c3.6 4.3 6 7.4 6 10.8a6 6 0 0 1-12 0c0-3.4 2.4-6.5 6-10.8z" fill="currentColor"/><path d="M9 14.2a3.2 3.2 0 0 0 2.6 2.5" stroke="#0b0c14" stroke-width="1.7" fill="none" stroke-linecap="round"/>' },
    { id: "whale", name: "Whale", svg: '<path d="M2 11c0 5 4 8 9 8 5.5 0 9-3 10-8l-3 1.5c-.6-2.3-2.4-3.6-5-3.6-1.3 0-2 0-3-.6C9 7 8 6 6.5 5.5c.2 1.3 0 2.3-.5 3.2C4 8.7 2 9.3 2 11z" fill="currentColor"/>' },
    { id: "crickets", name: "Crickets", svg: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" fill="currentColor"/>' },
    { id: "thunder_storm", name: "Thunder Storm", svg: '<path d="M7 15A4.5 4.5 0 0 1 7.6 6.2a6 6 0 0 1 11.2 1.7A3.7 3.7 0 0 1 18 15h-2.5l-2 3.2h2.3L11 22l1.2-4.3H9.5L11 15z" fill="currentColor"/>' },
    { id: "thunder", name: "Thunder", svg: '<path d="M13.5 2L5 13.5h5.2L8.8 22 19 9.8h-5.6z" fill="currentColor"/>' },
    { id: "train", name: "Train", svg: '<rect x="4.5" y="3" width="15" height="14.5" rx="3.5" fill="currentColor"/><rect x="7" y="6" width="10" height="4.5" rx="1" fill="#0b0c14"/><circle cx="8.6" cy="14" r="1.2" fill="#0b0c14"/><circle cx="15.4" cy="14" r="1.2" fill="#0b0c14"/><path d="M8 17.5l-2 3.5M16 17.5l2 3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' },
  ];
  const svgIcon = (inner) => '<svg viewBox="0 0 24 24">' + inner + "</svg>";

  /* ------------------------------ audio engine ------------------------------ */
  const A = new Audio();
  A.preload = "auto";
  try { A.preservesPitch = true; A.webkitPreservesPitch = true; } catch (e) { /* ignore */ }
  const AMB = new Audio();
  AMB.loop = true; AMB.volume = 0.4; AMB.preload = "auto";
  const mine = new WeakSet([A, AMB]);
  let others = [];

  /* When something else on the site starts playing, we pause; when we start, we pause it.
     (The original play() still runs exactly as before.) */
  const _play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    try {
      if (!mine.has(this)) {
        if (!others.some((w) => w.deref && w.deref() === this)) others.push(new WeakRef(this));
        if (this.volume > 0 && !this.muted && !A.paused) pauseListen();
      }
    } catch (e) { /* never block the site's own audio */ }
    return _play.apply(this, arguments);
  };
  function pauseOthers() {
    others = others.filter((w) => w.deref());
    others.forEach((w) => { const o = w.deref(); try { if (o && !o.paused) o.pause(); } catch (e) { /* ignore */ } });
  }
  function pauseListen() { try { A.pause(); } catch (e) { /* ignore */ } }

  let V = { list: [], hasBism: false };   // verses of the current surah
  let starts = [];                        // start second of every verse
  let pendingT = 0, started = false, activeIdx = -1, loadTok = 0;

  function trackUrl() { const r = curRec(); return r.server + pad3(S.surah) + ".mp3"; }

  function estimate() {
    const D = A.duration;
    if (!isFinite(D) || !V.list.length) { starts = []; return; }
    const lead = Math.min(1.2, D * 0.02), tail = Math.min(0.6, D * 0.01);
    const w = V.list.map((t) => Math.max(8, letters(t)));
    const tot = w.reduce((a, b) => a + b, 0);
    let acc = lead; starts = [];
    w.forEach((x) => { starts.push(acc); acc += (x / tot) * (D - lead - tail); });
  }
  function fetchTimings() {
    const tok = loadTok, r = curRec(), n = S.surah;
    if (!r.rid) return;
    fetch(TIMING_API + "?surah=" + n + "&read=" + r.rid).then((x) => x.json()).then((j) => {
      if (tok !== loadTok || !Array.isArray(j) || !j.length) return;
      const out = new Array(V.list.length).fill(null);
      j.forEach((it) => {
        const a = Number(it.ayah), t = Number(it.start_time);
        if (!isFinite(a) || !isFinite(t)) return;
        const idx = V.hasBism ? a : a - 1;
        if (idx >= 0 && idx < out.length) out[idx] = t / 1000;
      });
      const last = j[j.length - 1], D = A.duration;
      const filled = out.filter((x) => x !== null).length;
      const needed = V.list.length - (V.hasBism ? 1 : 0);
      if (filled < needed || !isFinite(D) || Math.abs(Number(last.end_time) / 1000 - D) > 4) return;   // not trustworthy: keep the estimate
      if (out[0] === null) out[0] = 0;
      for (let i = 1; i < out.length; i++) if (out[i] === null || out[i] < out[i - 1]) return;
      starts = out; paintActive(true);
    }).catch(() => { /* keep the estimate */ });
  }

  function setTrack(n, opts) {
    opts = opts || {};
    loadTok++;
    S.surah = n; S.t = opts.t || 0; pendingT = S.t; activeIdx = -1; starts = [];
    V = QURAN ? buildVerses(n) : { list: [], hasBism: false };
    A.src = trackUrl();
    A.playbackRate = S.speed;
    save();
    drawVerses(); paintInfo(); paintProgress();
    if (opts.play) play();
  }
  function play() {
    pauseOthers();
    const p = A.play();
    if (p && p.catch) p.catch(() => { toast("Could not play this recitation"); });
    started = true;
  }
  function togglePlay() { if (A.paused) play(); else pauseListen(); }
  function nextSurah(dir, auto) {
    let n;
    if (S.shuffle && dir > 0) { do { n = 1 + Math.floor(Math.random() * 114); } while (n === S.surah); }
    else { n = S.surah + dir; if (n > 114) n = 1; if (n < 1) n = 114; }
    setTrack(n, { play: true });
  }
  A.addEventListener("loadedmetadata", () => {
    if (pendingT) { try { A.currentTime = Math.min(pendingT, A.duration - 1); } catch (e) { /* ignore */ } pendingT = 0; }
    estimate(); fetchTimings(); paintProgress(); paintActive(true);
  });
  A.addEventListener("play", () => { paintPlay(); if (S.bg !== "none") ambient(true); startTick(); setMedia(); });
  A.addEventListener("pause", () => { paintPlay(); ambient(false); stopTick(); save(); });
  A.addEventListener("ended", () => {
    if (S.repeat === "one") { A.currentTime = 0; play(); return; }
    if (S.surah === 114 && S.repeat === "off" && !S.shuffle) { paintPlay(); return; }
    nextSurah(1, true);
  });
  A.addEventListener("error", () => { if (A.src) toast("This surah could not be loaded"); });
  A.addEventListener("waiting", () => ui.root && ui.root.classList.add("is-wait"));
  A.addEventListener("playing", () => ui.root && ui.root.classList.remove("is-wait"));
  A.addEventListener("canplay", () => ui.root && ui.root.classList.remove("is-wait"));

  /* tick: progress, active verse, insights, saving */
  let tickId = 0, lastT = 0, lastSave = 0;
  function startTick() { if (!tickId) { lastT = A.currentTime; tickId = setInterval(tick, 200); } }
  function stopTick() { clearInterval(tickId); tickId = 0; }
  function today() { const d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function tick() {
    const ct = A.currentTime, d = ct - lastT; lastT = ct;
    if (d > 0 && d < 1.5 && !A.paused) {
      const day = today();
      if (S.ins.day !== day) { S.ins.day = day; S.ins.sec = 0; }
      S.ins.sec += d / (A.playbackRate || 1); S.ins.total += d / (A.playbackRate || 1);
    }
    S.t = ct;
    if (Date.now() - lastSave > 3000) { lastSave = Date.now(); save(); }
    paintProgress(); paintActive(false);
  }
  A.addEventListener("seeked", () => { lastT = A.currentTime; paintProgress(); paintActive(false); });

  /* ambient sound (plays together with the recitation) */
  function ambient(on, force) {
    if (on && S.bg !== "none" && (force || !A.paused)) {
      const src = "assets/bg/" + S.bg + ".mp3";
      if (!AMB.src || AMB.src.indexOf(src) < 0) AMB.src = src;
      const p = AMB.play(); if (p && p.catch) p.catch(() => {});
    } else { try { AMB.pause(); } catch (e) { /* ignore */ } }
  }

  /* lock-screen controls */
  function setMedia() {
    if (!("mediaSession" in navigator)) return;
    try {
      const r = curRec(), sn = sname(S.surah);
      navigator.mediaSession.metadata = new MediaMetadata({ title: S.surah + ". " + sn.name, artist: r.name, album: "Quran", artwork: [{ src: photoUrl(r), sizes: "160x160", type: "image/jpeg" }] });
      navigator.mediaSession.setActionHandler("play", () => play());
      navigator.mediaSession.setActionHandler("pause", () => pauseListen());
      navigator.mediaSession.setActionHandler("previoustrack", () => nextSurah(-1));
      navigator.mediaSession.setActionHandler("nexttrack", () => nextSurah(1));
      navigator.mediaSession.setActionHandler("seekto", (d) => { if (d.seekTime != null) A.currentTime = d.seekTime; });
    } catch (e) { /* ignore */ }
  }

  /* ------------------------------ ui state ------------------------------ */
  const ui = { root: null, sheet: null, open: false, page: null, recPage: false, card: false };
  const photoUrl = (r) => "assets/reciters/" + photoId(r.name) + ".jpg";
  function imgTag(r, cls) {
    return '<img class="' + cls + '" alt="" src="' + photoUrl(r) + '" onerror="if(this.dataset.f){this.style.visibility=\'hidden\'}else{this.dataset.f=1;this.src=\'assets/reciters/default.jpg\'}">';
  }
  let toastEl = null, toastT = 0;
  function toast(msg) {
    if (!ui.root) return;
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "ls-toast"; ui.sheet.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("is-on");
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("is-on"), 2200);
  }

  /* ------------------------------ build the popup ------------------------------ */
  function build() {
    if (ui.root) return;
    const root = document.createElement("div");
    root.className = "ls-root"; root.hidden = true;
    root.innerHTML =
      '<div class="ls-sheet" role="dialog" aria-modal="true" aria-label="Listen">' +
        '<div class="ls-bgwrap"><div class="ls-glow"></div><video class="ls-video" muted loop playsinline></video><canvas class="ls-canvas"></canvas><div class="ls-shade"></div></div>' +
        '<div class="ls-grab"></div>' +
        '<div class="ls-top">' +
          '<button type="button" class="ls-glass ls-round" data-a="close" aria-label="Close">' + I.x + "</button>" +
          '<button type="button" class="ls-glass ls-pill" data-a="bg">' + I.chev + '<span data-k="bgname">Background sound</span></button>' +
          '<span class="ls-sp"></span>' +
          '<button type="button" class="ls-glass ls-round" data-a="settings" aria-label="Settings">' + I.gear + "</button>" +
        "</div>" +
        '<div class="ls-stage" data-k="stage"></div>' +
        '<div class="ls-info">' +
          '<span class="ls-ava" data-k="ava"></span>' +
          '<div class="ls-titles"><b data-k="title"></b><span data-k="reciter"></span></div>' +
          '<button type="button" class="ls-glass ls-round ls-lg" data-a="star" aria-label="Favourite">' + I.star + "</button>" +
          '<button type="button" class="ls-glass ls-round ls-lg" data-a="share" aria-label="Share">' + I.share + "</button>" +
        "</div>" +
        '<div class="ls-ctrl">' +
          '<button type="button" class="ls-speedbtn" data-a="speed">1×</button>' +
          '<button type="button" class="ls-cb" data-a="prev" aria-label="Previous surah">' + I.prev + "</button>" +
          '<button type="button" class="ls-cb ls-playbtn" data-a="play" aria-label="Play">' + I.play + "</button>" +
          '<button type="button" class="ls-cb" data-a="next" aria-label="Next surah">' + I.next + "</button>" +
          '<button type="button" class="ls-dotsbtn" data-a="more" aria-label="More">' + I.dots + "</button>" +
        "</div>" +
        '<div class="ls-prog"><div class="ls-bar"><i data-k="fill"></i></div><div class="ls-times"><span data-k="cur">00:00</span><span data-k="left">-00:00</span></div></div>' +
        '<div class="ls-bottom">' +
          '<button type="button" class="ls-recbtn" data-a="reciters" aria-label="Reciters"><span data-k="recpic"></span><em>' + I.chev + "</em></button>" +
          '<button type="button" class="ls-bb ls-arbtn" data-a="mode" aria-label="Display mode">ق</button>' +
          '<button type="button" class="ls-bb" data-a="cast" aria-label="Cast">' + I.cast + "</button>" +
          '<button type="button" class="ls-bb" data-a="surahs" aria-label="Surahs">' + I.list + "</button>" +
        "</div>" +
        '<div class="ls-pop ls-speedpop" data-k="speedpop" hidden><div class="ls-pop__t">' + I.speed + '<b>Surah Speed</b></div><div class="ls-speeds">' +
          [0.5, 0.8, 1, 1.5, 1.8, 2].map((v) => '<button type="button" data-speed="' + v + '">' + v + "×</button>").join("") +
        '</div><small>Adjust Playback Speed</small></div>' +
        '<div class="ls-pop ls-morepop" data-k="morepop" hidden></div>' +
        '<div class="ls-card" data-k="card" hidden>' +
          '<div class="ls-card__h"><b>Continue playing</b><button type="button" class="ls-glass ls-round" data-a="shuffle" aria-label="Shuffle">' + I.shuffle + '</button><button type="button" class="ls-glass ls-round" data-a="repeat" aria-label="Repeat">' + I.repeat + "<sup></sup></button></div>" +
          '<label class="ls-search">' + I.search + '<input type="search" data-k="ssearch" placeholder="Search" autocomplete="off"></label>' +
          '<div class="ls-list" data-k="slist"></div>' +
        "</div>" +
      "</div>";
    document.body.appendChild(root);
    ui.root = root; ui.sheet = $(".ls-sheet", root);
    root.addEventListener("click", onClick);
    wireSpeed(); wireProgress(); wireSwipe(); wireSearch();
    ui.canvas = $(".ls-canvas", root); ui.video = $(".ls-video", root);
  }
  const K = (k) => $('[data-k="' + k + '"]', ui.root);

  function onClick(e) {
    const sp = e.target.closest("[data-speed]");
    if (sp) { S.speed = parseFloat(sp.dataset.speed); A.playbackRate = S.speed; save(); paintSpeed(); closePops(); return; }
    const b = e.target.closest("[data-a]");
    if (!b) {
      if (ui.card && !e.target.closest(".ls-card")) closeCard();
      if (!e.target.closest(".ls-pop")) closePops();
      return;
    }
    const a = b.dataset.a;
    if (a !== "speed" && a !== "more") closePops();
    if (ui.card && a !== "surahs" && !e.target.closest(".ls-card")) closeCard();
    switch (a) {
      case "close": closeFeature(); break;
      case "play": togglePlay(); break;
      case "prev": nextSurah(-1); break;
      case "next": nextSurah(1); break;
      case "speed": togglePop("speedpop"); break;
      case "more": togglePop("morepop"); break;
      case "star": S.fav[S.rec] = !S.fav[S.rec]; if (!S.fav[S.rec]) delete S.fav[S.rec]; save(); paintInfo(); break;
      case "share": shareIt(); break;
      case "cast": castIt(); break;
      case "mode": if (S.show) { S.mode = S.mode === "cine" ? "default" : "cine"; save(); drawVerses(); paintInfo(); } break;
      case "surahs": ui.card ? closeCard() : openCard(); break;
      case "shuffle": S.shuffle = !S.shuffle; save(); paintCardBtns(); break;
      case "repeat": S.repeat = S.repeat === "off" ? "all" : S.repeat === "all" ? "one" : "off"; save(); paintCardBtns(); break;
      case "bg": openBgPage(); break;
      case "settings": openSettings(); break;
      case "reciters": openRecPage(); break;
    }
  }

  /* ------------------------------ painting ------------------------------ */
  function paintPlay() {
    if (!ui.root) return;
    const b = $('[data-a="play"]', ui.root); b.innerHTML = A.paused ? I.play : I.pause; b.setAttribute("aria-label", A.paused ? "Play" : "Pause");
    paintMini();
  }
  function paintSpeed() {
    if (!ui.root) return;
    $('[data-a="speed"]', ui.root).textContent = S.speed + "×";
    $$("[data-speed]", ui.root).forEach((b) => b.classList.toggle("is-on", parseFloat(b.dataset.speed) === S.speed));
  }
  function paintInfo() {
    if (!ui.root) return;
    const r = curRec(), sn = sname(S.surah);
    K("title").textContent = sn.name; K("reciter").textContent = r.name;
    K("ava").innerHTML = imgTag(r, "ls-img"); K("recpic").innerHTML = imgTag(r, "ls-img");
    const st = $('[data-a="star"]', ui.root); st.innerHTML = S.fav[S.rec] ? I.starOn : I.star; st.classList.toggle("is-on", !!S.fav[S.rec]);
    const ar = $('[data-a="mode"]', ui.root); ar.classList.toggle("is-off", !S.show); ar.classList.toggle("is-cine", S.show && S.mode === "cine");
    paintSpeed(); paintPlay(); paintCardBtns(); paintMini();
  }
  function paintProgress() {
    if (!ui.root) return;
    const D = A.duration, ct = (pendingT || A.currentTime) || S.t || 0;
    const ok = isFinite(D) && D > 0;
    if (!dragging) K("fill").style.width = (ok ? clamp(ct / D, 0, 1) * 100 : 0) + "%";
    K("cur").textContent = fmt(dragging ? dragT : ct);
    K("left").textContent = ok ? "-" + fmt(D - (dragging ? dragT : ct)) : "-00:00";
  }

  /* verses */
  let userScrollT = 0;
  function drawVerses() {
    if (!ui.root) return;
    const st = K("stage"); st.innerHTML = ""; activeIdx = -1;
    st.className = "ls-stage" + (S.show ? "" : " is-hidden");
    if (!S.show || !V.list.length) return;
    st.style.setProperty("--ls-size", S.size + "px");
    if (S.mode === "cine") {
      st.classList.add("is-cine");
      st.innerHTML = '<div class="ls-cine"><p class="ls-ar"></p></div>';
    } else {
      const box = document.createElement("div"); box.className = "ls-verses";
      box.innerHTML = '<div class="ls-vpad"></div>' + V.list.map((t, i) => '<p class="ls-ar ls-v" data-i="' + i + '" dir="rtl">' + esc(t) + "</p>").join("") + '<div class="ls-vpad"></div>';
      box.addEventListener("scroll", () => { if (!box._auto) userScrollT = Date.now(); }, { passive: true });
      box.addEventListener("click", (e) => {
        const p = e.target.closest(".ls-v"); if (!p || !starts.length) return;
        A.currentTime = starts[+p.dataset.i] + 0.01; userScrollT = 0; if (A.paused) play();
      });
      st.appendChild(box);
    }
    paintActive(true);
  }
  function curIndex() {
    if (!starts.length) return 0;
    const ct = A.currentTime + 0.05; let i = 0;
    for (let k = 0; k < starts.length; k++) { if (starts[k] <= ct) i = k; else break; }
    return i;
  }
  function paintActive(force) {
    if (!ui.root || !S.show || !V.list.length) return;
    const i = curIndex();
    if (i === activeIdx && !force) return;
    const prev = activeIdx; activeIdx = i;
    const st = K("stage");
    if (S.mode === "cine") {
      const p = $(".ls-cine .ls-ar", st); if (!p) return;
      const cine = p.parentElement;
      if (force || prev < 0) { p.textContent = V.list[i]; fitCine(cine, p); cine.classList.add("is-in"); return; }
      cine.classList.remove("is-in");
      setTimeout(() => { if (activeIdx !== i) return; p.textContent = V.list[i]; fitCine(cine, p); cine.classList.add("is-in"); }, 170);
    } else {
      const box = $(".ls-verses", st); if (!box) return;
      $$(".ls-v", box).forEach((p) => p.classList.toggle("is-on", +p.dataset.i === i));
      if (Date.now() - userScrollT > 3500) {
        const el = $('.ls-v[data-i="' + i + '"]', box); if (!el) return;
        box._auto = true;
        box.scrollTo({ top: el.offsetTop - box.clientHeight / 2 + el.offsetHeight / 2, behavior: force ? "auto" : "smooth" });
        setTimeout(() => { box._auto = false; }, 700);
      }
    }
  }
  function fitCine(cine, p) {
    let s = S.size * 1.18; p.style.fontSize = s + "px";
    for (let k = 0; k < 14 && p.scrollHeight > cine.clientHeight && s > 16; k++) { s *= 0.92; p.style.fontSize = s + "px"; }
  }

  /* ------------------------------ popups on the main page ------------------------------ */
  function closePops() { ["speedpop", "morepop"].forEach((k) => { const el = K(k); if (el) el.hidden = true; }); }
  function togglePop(k) {
    const el = K(k), was = !el.hidden; closePops();
    if (was) return;
    if (k === "morepop") paintMore();
    el.hidden = false;
  }
  function paintMore() {
    const el = K("morepop"), day = today();
    const sec = S.ins.day === day ? S.ins.sec : 0;
    const n = V.list.length - (V.hasBism ? 1 : 0);
    const ayahNo = V.hasBism ? activeIdx : activeIdx + 1;
    el.innerHTML =
      '<div class="ls-pop__t"><b>Your listening</b></div>' +
      '<div class="ls-stat"><span>Today</span><b>' + fmtLong(sec) + '</b></div>' +
      '<div class="ls-stat"><span>All time</span><b>' + fmtLong(S.ins.total) + '</b></div>' +
      '<div class="ls-stat"><span>Now at</span><b>Ayah ' + Math.max(0, ayahNo) + " of " + n + '</b></div>' +
      '<div class="ls-jump"><button type="button" data-jump="-10">−10</button><button type="button" data-jump="-1">−1</button><button type="button" data-jump="1">+1</button><button type="button" data-jump="10">+10</button></div><small>Move by ayah</small>';
    $$("[data-jump]", el).forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!starts.length) return;
      const d = +b.dataset.jump, idx = clamp(curIndex() + d, 0, starts.length - 1);
      A.currentTime = starts[idx] + 0.01; userScrollT = 0; paintMore();
    }));
  }
  function wireSpeed() { /* speed buttons are handled in onClick */ }

  /* "Continue playing" card */
  function openCard() {
    ui.card = true; K("card").hidden = false; drawSurahs(); paintCardBtns();
    const box = K("slist"), on = $(".ls-srow.is-on", box); if (on) box.scrollTop = on.offsetTop - box.clientHeight / 2 + on.offsetHeight / 2;
  }
  function closeCard() { ui.card = false; if (ui.root) K("card").hidden = true; }
  function paintCardBtns() {
    if (!ui.root) return;
    $('[data-a="shuffle"]', ui.root).classList.toggle("is-on", S.shuffle);
    const rp = $('[data-a="repeat"]', ui.root); rp.classList.toggle("is-on", S.repeat !== "off"); $("sup", rp).textContent = S.repeat === "one" ? "1" : "";
  }
  function drawSurahs() {
    const q = (K("ssearch").value || "").trim().toLowerCase(), box = K("slist");
    const rows = (SURAHS || []).filter((s) => !q || (s.number + " " + s.name + " " + s.englishMeaning + " " + s.arabicName).toLowerCase().indexOf(q) >= 0);
    box.innerHTML = rows.map((s) =>
      '<button type="button" class="ls-srow' + (s.number === S.surah ? " is-on" : "") + '" data-s="' + s.number + '"><i>' + s.number + "</i><span><b>" + esc(s.name) + ' <bdi dir="rtl">(' + esc(s.arabicName.replace(/^سُورَةُ\s*/, "")) + ")</bdi></b><small>" + esc(s.englishMeaning) + "</small></span>" + (s.number === S.surah ? '<em>' + I.play + "</em>" : "") + "</button>").join("");
  }
  function wireSearch() {
    K("ssearch").addEventListener("input", drawSurahs);
    K("slist").addEventListener("click", (e) => {
      const b = e.target.closest("[data-s]"); if (!b) return;
      e.stopPropagation();
      setTrack(+b.dataset.s, { play: true }); drawSurahs();
    });
  }

  /* progress bar: tap or drag */
  let dragging = false, dragT = 0;
  function wireProgress() {
    const bar = $(".ls-prog", ui.root);
    const pos = (e) => { const r = $(".ls-bar", bar).getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
    bar.addEventListener("pointerdown", (e) => {
      if (!isFinite(A.duration)) return;
      dragging = true; bar.classList.add("is-drag"); bar.setPointerCapture(e.pointerId);
      dragT = pos(e) * A.duration; K("fill").style.width = (pos(e) * 100) + "%"; paintProgress();
    });
    bar.addEventListener("pointermove", (e) => { if (!dragging) return; const p = pos(e); dragT = p * A.duration; K("fill").style.width = (p * 100) + "%"; paintProgress(); });
    const end = () => { if (!dragging) return; dragging = false; bar.classList.remove("is-drag"); A.currentTime = dragT; userScrollT = 0; paintProgress(); };
    bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);
  }

  /* share & cast */
  function shareIt() {
    const url = location.origin + location.pathname + "?listen=1&s=" + S.surah + "&r=" + encodeURIComponent(S.rec);
    const data = { title: "Listen to the Quran", text: sname(S.surah).name + " — " + curRec().name, url };
    if (navigator.share) { navigator.share(data).catch(() => {}); return; }
    try { navigator.clipboard.writeText(url).then(() => toast("Link copied")); } catch (e) { toast(url); }
  }
  function castIt() {
    try { if (A.remote && A.remote.prompt) { A.remote.prompt().catch(() => toast("No cast device found")); return; } } catch (e) { /* ignore */ }
    toast("Casting is not supported on this browser");
  }

  /* ------------------------------ open / minimize ------------------------------ */
  function lockPage(on) { document.documentElement.classList.toggle("ls-lock", on); }
  async function openPopup() {
    build();
    ui.root.hidden = false; lockPage(true);
    ui.root.classList.add("is-min"); void ui.sheet.offsetWidth;
    hideMini(true);
    requestAnimationFrame(() => { ui.sheet.style.transform = ""; ui.root.classList.remove("is-min"); ui.root.classList.add("is-open"); ui.open = true; });
    try { await Promise.all([loadData(), loadRecs()]); } catch (e) { toast("Could not load data. Check your internet."); return; }
    if (!S.rec || !RECS.some((r) => r.key === S.rec)) S.rec = RECS[0].key;
    applyBg(S.bg, true);
    if (!A.src || V.list.length === 0 || ui.needsSet) { setTrack(S.surah, { t: S.t }); ui.needsSet = false; }
    else { drawVerses(); paintInfo(); paintProgress(); }
    paintInfo();
  }
  function minimize() {
    if (!ui.open) return;
    closeCard(); closePops(); closePage(true);
    ui.open = false; ui.root.classList.add("is-min"); ui.root.classList.remove("is-open");
    ui.sheet.style.transform = "";
    showMini();
    setTimeout(() => { if (!ui.open) { ui.root.hidden = true; ui.root.classList.remove("is-min"); lockPage(false); stopScene(); } }, 400);
  }
  /* cross button: close Listen completely (stops the recitation, no bar) */
  function closeFeature() {
    if (!ui.open) return;
    closeCard(); closePops(); closePage(true);
    pauseListen(); started = false; save(); ambient(false);
    ui.open = false; ui.root.classList.remove("is-open");
    hideMini(false);
    setTimeout(() => { if (!ui.open) { ui.root.hidden = true; lockPage(false); stopScene(); } }, 380);
  }

  /* swipe down to minimize (follows the finger, smooth release) */
  function wireSwipe() {
    const sh = ui.sheet; let y0 = 0, x0 = 0, dy = 0, on = false, dec = false, lastY = 0, lastTm = 0, vel = 0, scroller = null;
    sh.addEventListener("touchstart", (e) => {
      if (ui.page || e.touches.length !== 1) { on = false; return; }
      const t = e.touches[0]; y0 = lastY = t.clientY; x0 = t.clientX; lastTm = Date.now(); dy = 0; vel = 0; on = true; dec = false;
      scroller = e.target.closest(".ls-verses, .ls-list, .ls-cine");
      if (e.target.closest(".ls-prog, .ls-pop, input")) on = false;
    }, { passive: true });
    sh.addEventListener("touchmove", (e) => {
      if (!on) return;
      const t = e.touches[0], ddy = t.clientY - y0, ddx = t.clientX - x0;
      if (!dec) {
        if (Math.abs(ddy) < 8 && Math.abs(ddx) < 8) return;
        dec = true;
        if (!(ddy > 0 && Math.abs(ddy) > Math.abs(ddx) && (!scroller || scroller.scrollTop <= 0))) { on = false; return; }
        sh.classList.add("is-drag");
      }
      const now = Date.now(); vel = (t.clientY - lastY) / Math.max(1, now - lastTm); lastY = t.clientY; lastTm = now;
      dy = Math.max(0, ddy);
      sh.style.transform = "translate3d(0," + dy + "px,0)";
      ui.root.style.setProperty("--ls-dim", String(0.55 * (1 - Math.min(1, dy / sh.offsetHeight))));
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    const fin = (cancel) => {
      if (!on || !dec) { on = false; return; }
      on = false; sh.classList.remove("is-drag");
      ui.root.style.removeProperty("--ls-dim");
      const go = !cancel && (dy > Math.min(150, sh.offsetHeight * 0.22) || (vel > 0.6 && dy > 30));
      if (go) { ui.open = true; minimize(); }
      else { void sh.offsetWidth; sh.style.transform = ""; }
    };
    sh.addEventListener("touchend", () => fin(false));
    sh.addEventListener("touchcancel", () => fin(true));
  }

  /* ------------------------------ mini bar ------------------------------ */
  let mini = null;
  function buildMini() {
    if (mini) return;
    mini = document.createElement("div"); mini.className = "ls-mini"; mini.hidden = true;
    mini.innerHTML = '<span class="ls-mini__pic"></span><div class="ls-mini__t"><b></b><span></span></div><button type="button" class="ls-mini__b" data-m="play" aria-label="Play"></button><button type="button" class="ls-mini__b" data-m="next" aria-label="Next surah">' + I.next + "</button>";
    document.body.appendChild(mini);
    let my = 0, mx = 0;
    mini.addEventListener("touchstart", (e) => { my = e.touches[0].clientY; mx = e.touches[0].clientX; }, { passive: true });
    mini.addEventListener("touchend", (e) => {
      const t = e.changedTouches[0], dy = t.clientY - my, dx = t.clientX - mx;
      if (dy < -24 && Math.abs(dy) > Math.abs(dx) && !e.target.closest("[data-m]")) { e.preventDefault(); openPopup(); }
    });
    mini.addEventListener("click", (e) => {
      const b = e.target.closest("[data-m]");
      if (b) { e.stopPropagation(); if (b.dataset.m === "play") togglePlay(); else nextSurah(1); return; }
      openPopup();
    });
  }
  function showMini() { if (!A.src) return; buildMini(); mini.classList.remove("is-out"); mini.hidden = false; paintMini(); document.body.classList.add("ls-mini-on"); }
  function hideMini(soft) {
    document.body.classList.remove("ls-mini-on");
    if (!mini || mini.hidden) return;
    if (!soft) { mini.hidden = true; return; }
    mini.classList.add("is-out");
    setTimeout(() => { if (mini.classList.contains("is-out")) { mini.hidden = true; mini.classList.remove("is-out"); } }, 240);
  }
  function paintMini() {
    if (!mini || mini.hidden) return;
    const r = curRec(), sn = sname(S.surah);
    $(".ls-mini__pic", mini).innerHTML = imgTag(r, "ls-img");
    $(".ls-mini__t b", mini).innerHTML = esc(S.surah + ". " + sn.name) + ' <bdi dir="rtl">(' + esc(shortAr(S.surah)) + ")</bdi>";
    $(".ls-mini__t span", mini).textContent = r.name;
    $('[data-m="play"]', mini).innerHTML = A.paused ? I.play : I.pause;
  }
  /* Opening a normal / translation / word-by-word surah stops Listen and hides the bar. */
  function stopAll() {
    pauseListen(); started = false; save();
    hideMini();
    if (ui.open) { ui.open = false; ui.root.classList.remove("is-open"); ui.root.hidden = true; lockPage(false); stopScene(); }
  }
  const onReader = () => /(surah|para|quran)\/\d+/.test(location.hash);
  const syncReader = () => document.body.classList.toggle("ls-on-reader", onReader());
  window.addEventListener("hashchange", () => { syncReader(); if (onReader()) stopAll(); });
  syncReader();

  /* ------------------------------ pages inside the popup ------------------------------ */
  function openPage(name, html, cls) {
    closePage(true);
    const p = document.createElement("div"); p.className = "ls-page " + (cls || ""); p.innerHTML = html;
    ui.sheet.appendChild(p); ui.page = { name, el: p };
    void p.offsetWidth; p.classList.add("is-in");
    return p;
  }
  function closePage(now) {
    if (!ui.page) return;
    const p = ui.page.el, was = ui.page.name; ui.page = null; ui.recPage = false;
    if (was === "bg" && A.paused) ambient(false);
    if (now) { p.remove(); return; }
    p.classList.remove("is-in"); setTimeout(() => p.remove(), 300);
  }

  /* ---- background / sound page ---- */
  function openBgPage() {
    const before = S.bg;
    const p = openPage("bg",
      '<div class="ls-ph"><button type="button" class="ls-glass ls-round" data-x aria-label="Close">' + I.x + '</button><b>Background sound</b><button type="button" class="ls-glass ls-round ls-ok" data-ok aria-label="Done">' + I.check + "</button></div>" +
      '<label class="ls-search">' + I.search + '<input type="search" placeholder="Thunder..." autocomplete="off"></label>' +
      '<div class="ls-grid" data-grid></div>');
    const grid = $("[data-grid]", p), inp = $("input", p);
    const draw = () => {
      const q = inp.value.trim().toLowerCase();
      grid.innerHTML = SOUNDS.filter((s) => !q || s.name.toLowerCase().indexOf(q) >= 0).map((s) =>
        '<button type="button" class="ls-tile' + (s.id === S.bg ? " is-on" : "") + '" data-id="' + s.id + '">' + (s.id === S.bg ? '<u>' + I.check + "</u>" : "") + svgIcon(s.svg) + "<span>" + s.name + "</span></button>").join("");
    };
    draw(); inp.addEventListener("input", draw);
    grid.addEventListener("click", (e) => { const t = e.target.closest("[data-id]"); if (!t) return; applyBg(t.dataset.id); draw(); });
    $("[data-x]", p).addEventListener("click", () => { applyBg(before); closePage(); });
    $("[data-ok]", p).addEventListener("click", () => { save(); closePage(); });
  }

  /* ---- settings page ---- */
  function openSettings() {
    const p = openPage("set",
      '<div class="ls-ph ls-ph--l"><button type="button" class="ls-glass ls-round" data-x aria-label="Close">' + I.x + "</button><b>Settings</b><span class=\"ls-sp2\"></span></div>" +
      '<div class="ls-sc">' +
        '<h4>Display Quran settings</h4>' +
        '<div class="ls-box"><div class="ls-row"><span class="ls-ico ls-arico">ق</span><b>Display Verses (Ayat)</b>' + switchHtml(S.show) + '</div><div class="ls-chips"><span class="is-on">Arabic</span></div></div>' +
        '<h4>How to display</h4>' +
        '<div class="ls-box ls-how">' +
          '<button type="button" data-mode="default"><div class="ls-phone"><p>نص الشرائح</p><p>العرض</p><p>نص العرض</p></div><b>Default</b><small>Shows all verses that fit your screen</small><i></i></button>' +
          '<button type="button" data-mode="cine"><div class="ls-phone ls-phone--c"><p>نص الشرائح</p></div><b>Cinematic</b><small>One verse at a time for focused reading</small><i></i></button>' +
        "</div>" +
        '<div class="ls-box ls-tsz"><div class="ls-row"><span class="ls-ico">' + I.tsize + "</span><b>Text size</b></div>" +
          '<div class="ls-prev"><span class="ls-ar" dir="rtl">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</span></div>' +
          '<div class="ls-range"><input type="range" min="22" max="50" step="1" value="' + S.size + '"><div class="ls-ticks"><i></i><i></i><i></i></div></div></div>' +
      "</div>");
    const sw = $(".ls-switch", p), prev = $(".ls-prev .ls-ar", p), rng = $("input[type=range]", p);
    const paintMode = () => $$("[data-mode]", p).forEach((b) => b.classList.toggle("is-on", b.dataset.mode === S.mode));
    const paintSize = () => { prev.style.fontSize = Math.round(S.size * 0.8) + "px"; const pc = (S.size - 22) / 28; rng.style.setProperty("--pc", (pc * 100) + "%"); };
    wireSwitch(sw, (v) => { S.show = v; save(); drawVerses(); paintInfo(); $(".ls-how", p).classList.toggle("is-dis", !v); });
    $(".ls-how", p).classList.toggle("is-dis", !S.show);
    paintMode(); paintSize();
    $$("[data-mode]", p).forEach((b) => b.addEventListener("click", () => { S.mode = b.dataset.mode; save(); paintMode(); drawVerses(); paintInfo(); }));
    let raf = 0;
    rng.addEventListener("input", () => { S.size = +rng.value; if (!raf) raf = requestAnimationFrame(() => { raf = 0; paintSize(); }); });
    rng.addEventListener("change", () => {
      S.size = +rng.value; paintSize(); save();
      const st = K("stage"); st.style.setProperty("--ls-size", S.size + "px");
      if (S.mode === "cine") { const c = $(".ls-cine", st), a = $(".ls-cine .ls-ar", st); if (c && a) fitCine(c, a); }
    });
    $("[data-x]", p).addEventListener("click", () => closePage());
  }

  /* switch: same look and slide behaviour as the Share popup's switch (dark colours) */
  function switchHtml(on) { return '<button type="button" class="ls-switch" role="switch" aria-checked="' + (on ? "true" : "false") + '"><span class="ls-knob"></span></button>'; }
  function wireSwitch(sw, onChange) {
    let down = false, moved = false, startX = 0, startP = 0, id = 0;
    const set = (v) => { sw.setAttribute("aria-checked", v ? "true" : "false"); sw.style.removeProperty("--p"); onChange(v); };
    sw.addEventListener("pointerdown", (e) => { down = true; moved = false; startX = e.clientX; startP = sw.getAttribute("aria-checked") === "true" ? 1 : 0; id = e.pointerId; try { sw.setPointerCapture(id); } catch (x) { /* ignore */ } sw.classList.add("is-press"); });
    sw.addEventListener("pointermove", (e) => {
      if (!down) return; const dx = e.clientX - startX;
      if (Math.abs(dx) > 4) { moved = true; sw.classList.add("is-drag"); }
      if (moved) sw.style.setProperty("--p", String(clamp(startP + dx / 24, 0, 1)));
    });
    const up = () => {
      if (!down) return; down = false; sw.classList.remove("is-press", "is-drag");
      if (moved) { const p = parseFloat(getComputedStyle(sw).getPropertyValue("--p")) || 0; set(p > 0.5); } else set(startP === 0);
    };
    sw.addEventListener("pointerup", up); sw.addEventListener("pointercancel", () => { down = false; sw.classList.remove("is-press", "is-drag"); sw.style.removeProperty("--p"); });
  }

  /* ---- reciters page ---- */
  function openRecPage() {
    ui.recPage = true;
    const p = openPage("rec",
      '<div class="ls-ph ls-ph--l"><button type="button" class="ls-glass ls-round" data-x aria-label="Close">' + I.x + "</button><b>Reciters</b><span class=\"ls-sp2\"></span></div>" +
      '<label class="ls-search">' + I.search + '<input type="search" placeholder="Search reciter" autocomplete="off"></label>' +
      '<div class="ls-rlist" data-rl></div>');
    $("[data-x]", p).addEventListener("click", () => closePage());
    $("input", p).addEventListener("input", drawRecs);
    $("[data-rl]", p).addEventListener("click", (e) => {
      const b = e.target.closest("[data-k2]"); if (!b) return;
      S.rec = b.dataset.k2; save();
      closePage(); setTrack(1, { play: true }); paintInfo();
    });
    drawRecs();
    const lst = $("[data-rl]", p), on = $(".ls-rrow.is-on", p); if (on) lst.scrollTop = on.offsetTop - lst.clientHeight / 2 + on.offsetHeight / 2;
  }
  function drawRecs() {
    const p = ui.page && ui.page.name === "rec" ? ui.page.el : null; if (!p) return;
    const q = $("input", p).value.trim().toLowerCase(), box = $("[data-rl]", p);
    if (!RECS) { box.innerHTML = '<div class="ls-empty">Loading…</div>'; return; }
    const rows = RECS.filter((r) => !q || (r.name + " " + r.sub).toLowerCase().indexOf(q) >= 0);
    box.innerHTML = rows.length ? rows.map((r) =>
      '<button type="button" class="ls-rrow' + (r.key === S.rec ? " is-on" : "") + '" data-k2="' + esc(r.key) + '"><span class="ls-ava">' + imgTag(r, "ls-img") + "</span><span><b>" + esc(r.name) + "</b><small>" + esc(r.sub) + "</small></span>" + (r.key === S.rec ? "<em>" + I.check + "</em>" : "") + "</button>").join("")
      : '<div class="ls-empty">No reciter found</div>';
  }

  /* ------------------------------ backgrounds (live scenes) ------------------------------ */
  function applyBg(id, quiet) {
    if (!SOUNDS.some((s) => s.id === id)) id = "none";
    S.bg = id;
    if (!quiet) save();
    if (!ui.root) return;
    const sn = SOUNDS.find((s) => s.id === id);
    K("bgname").textContent = id === "none" ? "Background sound" : sn.name;
    ui.root.dataset.bg = id;
    ui.video.classList.remove("is-on"); ui.video.removeAttribute("src");
    if (id !== "none") {
      ui.video.src = "assets/bg/" + id + ".mp4";
      ui.video.oncanplay = () => { ui.video.classList.add("is-on"); const pr = ui.video.play(); if (pr && pr.catch) pr.catch(() => {}); };
      ui.video.onerror = () => ui.video.classList.remove("is-on");
    }
    ambient(true, !!(ui.page && ui.page.name === "bg"));
    startScene(id);
  }

  const Sc = { raf: 0, id: "", t0: 0, last: 0, w: 0, h: 0, ctx: null, st: {} };
  function stopScene() { cancelAnimationFrame(Sc.raf); Sc.raf = 0; }
  function startScene(id) {
    stopScene(); Sc.id = id;
    const cv = ui.canvas; if (!cv) return;
    const scale = 0.5;
    Sc.w = cv.width = Math.max(120, Math.round(innerWidth * scale)); Sc.h = cv.height = Math.max(200, Math.round(innerHeight * scale));
    Sc.ctx = cv.getContext("2d"); Sc.st = {}; Sc.t0 = performance.now(); Sc.last = 0;
    cv.style.display = id === "none" ? "none" : "block";
    if (id === "none" || !SCENES[id]) return;
    if (SCENES[id].init) SCENES[id].init(Sc.st, Sc.w, Sc.h);
    const loop = (now) => {
      Sc.raf = requestAnimationFrame(loop);
      if (now - Sc.last < 33) return;
      const dt = Math.min(0.1, (now - Sc.last) / 1000); Sc.last = now;
      SCENES[id].draw(Sc.ctx, Sc.w, Sc.h, (now - Sc.t0) / 1000, dt, Sc.st);
    };
    Sc.raf = requestAnimationFrame(loop);
  }
  const R = Math.random;
  function vgrad(c, w, h, stops) { const g = c.createLinearGradient(0, 0, 0, h); stops.forEach((s) => g.addColorStop(s[0], s[1])); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  function glowAt(c, x, y, r, col) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  function clouds(c, w, h, t, col, n, speed, y0, y1) {
    for (let i = 0; i < n; i++) {
      const sp = speed * (0.6 + (i % 3) * 0.3), x = ((i * 977 + t * sp * 20) % (w * 1.6)) - w * 0.3, y = y0 + ((i * 331) % 100) / 100 * (y1 - y0), r = w * (0.35 + ((i * 53) % 30) / 100);
      glowAt(c, x, y, r, col);
    }
  }
  function rainDrops(c, w, h, st, n, speed, alpha, slant) {
    if (!st.drops) st.drops = Array.from({ length: n }, () => ({ x: R() * (w + 60), y: R() * h, l: 8 + R() * 14, v: 0.7 + R() * 0.6 }));
    c.strokeStyle = "rgba(200,220,225," + alpha + ")"; c.lineWidth = 1; c.beginPath();
    st.drops.forEach((d) => { d.y += d.v * speed; d.x -= d.v * speed * slant; if (d.y > h) { d.y = -20; d.x = R() * (w + 60); } c.moveTo(d.x, d.y); c.lineTo(d.x + d.l * slant, d.y - d.l); });
    c.stroke();
  }
  function stars(c, w, h, t, st, n) {
    if (!st.stars) st.stars = Array.from({ length: n }, () => ({ x: R() * w, y: R() * h * 0.7, r: 0.4 + R() * 1.1, p: R() * 6 }));
    st.stars.forEach((s) => { c.fillStyle = "rgba(255,255,255," + (0.35 + 0.5 * Math.abs(Math.sin(t * 0.8 + s.p))) + ")"; c.fillRect(s.x, s.y, s.r, s.r); });
  }
  function bubbles(c, w, h, dt, st, n, col) {
    if (!st.b) st.b = Array.from({ length: n }, () => ({ x: R() * w, y: R() * h, r: 1 + R() * 3, v: 8 + R() * 20 }));
    c.fillStyle = col; st.b.forEach((b) => { b.y -= b.v * dt; b.x += Math.sin(b.y * 0.05) * 0.3; if (b.y < -5) { b.y = h + 5; b.x = R() * w; } c.beginPath(); c.arc(b.x, b.y, b.r, 0, 6.3); c.fill(); });
  }
  const SCENES = {
    rain: { draw(c, w, h, t, dt, st) { vgrad(c, w, h, [[0, "#3b4a47"], [0.5, "#25322f"], [1, "#101814"]]); clouds(c, w, h, t, "rgba(170,185,170,.22)", 7, 0.6, h * 0.05, h * 0.5); rainDrops(c, w, h, st, 110, 620 * dt, 0.28, 0.18); } },
    thunder_storm: { draw(c, w, h, t, dt, st) {
      vgrad(c, w, h, [[0, "#1f2a33"], [0.6, "#121a20"], [1, "#070b0e"]]); clouds(c, w, h, t, "rgba(120,140,155,.2)", 7, 0.9, h * 0.04, h * 0.45);
      rainDrops(c, w, h, st, 170, 820 * dt, 0.32, 0.25); flash(c, w, h, t, dt, st, 5); } },
    thunder: { draw(c, w, h, t, dt, st) { vgrad(c, w, h, [[0, "#1a1f2e"], [0.6, "#0d1018"], [1, "#05060a"]]); clouds(c, w, h, t, "rgba(110,120,150,.22)", 6, 0.5, h * 0.05, h * 0.5); flash(c, w, h, t, dt, st, 4); } },
    birds: { draw(c, w, h, t, dt, st) {
      vgrad(c, w, h, [[0, "#3f74a8"], [0.55, "#e7a877"], [1, "#f6d29a"]]); glowAt(c, w * 0.72, h * 0.62, w * 0.6, "rgba(255,225,170,.55)"); clouds(c, w, h, t, "rgba(255,240,225,.16)", 5, 0.4, h * 0.1, h * 0.55);
      if (!st.bd) st.bd = Array.from({ length: 7 }, (_, i) => ({ x: R() * w, y: h * (0.12 + R() * 0.4), s: 0.7 + R() * 0.8, v: 18 + R() * 18, p: R() * 6 }));
      c.strokeStyle = "rgba(25,20,30,.85)"; c.lineWidth = 1.6; c.lineCap = "round";
      st.bd.forEach((b) => { b.x += b.v * dt; b.y += Math.sin(t + b.p) * 0.2; if (b.x > w + 20) { b.x = -20; b.y = h * (0.12 + R() * 0.4); } const f = Math.sin(t * 7 + b.p) * 5 * b.s; c.beginPath(); c.moveTo(b.x - 9 * b.s, b.y - f); c.quadraticCurveTo(b.x - 4 * b.s, b.y - 3 * b.s, b.x, b.y); c.quadraticCurveTo(b.x + 4 * b.s, b.y - 3 * b.s, b.x + 9 * b.s, b.y - f); c.stroke(); });
    } },
    fire: { draw(c, w, h, t, dt, st) {
      vgrad(c, w, h, [[0, "#060302"], [0.6, "#1a0903"], [1, "#3a1405"]]);
      const fl = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 5.3);
      glowAt(c, w * 0.5, h * 1.02, w * 0.9 * fl, "rgba(255,120,30,.55)"); glowAt(c, w * 0.5, h * 0.95, w * 0.5 * fl, "rgba(255,190,80,.5)");
      if (!st.e) st.e = Array.from({ length: 60 }, () => ({ x: w * (0.15 + R() * 0.7), y: h * (0.6 + R() * 0.4), v: 15 + R() * 40, p: R() * 6, r: 0.6 + R() * 1.6 }));
      st.e.forEach((e) => { e.y -= e.v * dt; e.x += Math.sin(t * 2 + e.p) * 0.5; if (e.y < h * 0.15) { e.y = h * (0.95 + R() * 0.08); e.x = w * (0.2 + R() * 0.6); } const a = clamp((e.y - h * 0.15) / (h * 0.8), 0, 1); c.fillStyle = "rgba(255," + Math.round(120 + 110 * a) + ",40," + (0.85 * a) + ")"; c.beginPath(); c.arc(e.x, e.y, e.r, 0, 6.3); c.fill(); });
    } },
    waves: { draw(c, w, h, t) {
      vgrad(c, w, h, [[0, "#04233f"], [0.5, "#0a4f7c"], [1, "#0f7aa6"]]); glowAt(c, w * 0.5, 0, w, "rgba(120,200,255,.18)");
      for (let k = 0; k < 6; k++) { const y0 = h * (0.3 + k * 0.12); c.fillStyle = "rgba(" + (90 + k * 20) + "," + (170 + k * 12) + ",235," + (0.1 + k * 0.03) + ")"; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 6) c.lineTo(x, y0 + Math.sin(x * 0.02 + t * (0.6 + k * 0.15) + k) * (6 + k * 2)); c.lineTo(w, h); c.fill(); }
    } },
    wind: { draw(c, w, h, t, dt, st) {
      vgrad(c, w, h, [[0, "#1f2b45"], [0.5, "#5b5478"], [1, "#b98a86"]]); clouds(c, w, h, t, "rgba(255,225,220,.13)", 6, 1.6, h * 0.1, h * 0.7);
      if (!st.l) st.l = Array.from({ length: 16 }, () => ({ x: R() * w, y: R() * h, len: 30 + R() * 70, v: 80 + R() * 120, p: R() * 6 }));
      c.strokeStyle = "rgba(255,255,255,.18)"; c.lineWidth = 1.2; st.l.forEach((l) => { l.x += l.v * dt; if (l.x - l.len > w) { l.x = -10; l.y = R() * h; } c.beginPath(); c.moveTo(l.x - l.len, l.y + Math.sin(t + l.p) * 6); c.quadraticCurveTo(l.x - l.len / 2, l.y + Math.sin(t * 1.3 + l.p) * 10 - 4, l.x, l.y); c.stroke(); });
    } },
    river: { draw(c, w, h, t, dt, st) {
      vgrad(c, w, h, [[0, "#0d2b2a"], [0.5, "#17524c"], [1, "#0a2b2b"]]);
      c.lineWidth = 1.4; for (let k = 0; k < 16; k++) { const x0 = (k / 16) * w + Math.sin(k) * 10; c.strokeStyle = "rgba(170,235,225," + (0.06 + (k % 4) * 0.03) + ")"; c.beginPath(); for (let y = 0; y <= h; y += 10) { const x = x0 + Math.sin(y * 0.03 - t * (1 + (k % 3) * 0.4) + k) * 12; y === 0 ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); }
      glowAt(c, w * 0.3, h * 0.25, w * 0.6, "rgba(190,255,240,.08)");
    } },
    whale: { draw(c, w, h, t, dt, st) {
      vgrad(c, w, h, [[0, "#0b4a6b"], [0.5, "#062f4a"], [1, "#010b14"]]);
      for (let k = 0; k < 5; k++) { const x = w * (0.15 + k * 0.2) + Math.sin(t * 0.3 + k) * 20; c.fillStyle = "rgba(150,220,255," + (0.05 + 0.02 * Math.sin(t + k)) + ")"; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 24, 0); c.lineTo(x + 70 + k * 6, h); c.lineTo(x - 50, h); c.fill(); }
      const wx = ((t * 14) % (w + 260)) - 130, wy = h * 0.45 + Math.sin(t * 0.4) * 14;
      c.fillStyle = "rgba(4,18,30,.75)"; c.beginPath(); c.ellipse(wx, wy, 80, 24, 0, 0, 6.3); c.fill(); c.beginPath(); c.moveTo(wx - 70, wy); c.lineTo(wx - 110, wy - 22 + Math.sin(t * 1.5) * 8); c.lineTo(wx - 100, wy + 6); c.lineTo(wx - 110, wy + 24 + Math.sin(t * 1.5) * 8); c.fill();
      bubbles(c, w, h, dt, st, 30, "rgba(200,240,255,.35)");
    } },
    crickets: { draw(c, w, h, t, dt, st) {
      vgrad(c, w, h, [[0, "#02040a"], [0.7, "#0a1c26"], [1, "#0d2a1f"]]); stars(c, w, h, t, st, 60);
      if (!st.f) st.f = Array.from({ length: 26 }, () => ({ x: R() * w, y: h * (0.4 + R() * 0.55), p: R() * 6, v: 0.3 + R() * 0.6 }));
      st.f.forEach((f) => { f.x += Math.sin(t * f.v + f.p) * 0.4; f.y += Math.cos(t * f.v * 0.8 + f.p) * 0.3; const a = Math.max(0, Math.sin(t * f.v * 1.6 + f.p)); if (a > 0.05) glowAt(c, f.x, f.y, 9, "rgba(230,255,140," + a * 0.9 + ")"); });
      c.fillStyle = "#03100a"; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 5) c.lineTo(x, h - 14 - Math.abs(Math.sin(x * 0.4)) * 12); c.lineTo(w, h); c.fill();
    } },
    owl: { draw(c, w, h, t, dt, st) {
      vgrad(c, w, h, [[0, "#04061a"], [0.7, "#0b1233"], [1, "#172044"]]); stars(c, w, h, t, st, 80);
      glowAt(c, w * 0.72, h * 0.2, w * 0.5, "rgba(190,210,255,.22)"); c.fillStyle = "#e9efff"; c.beginPath(); c.arc(w * 0.72, h * 0.2, w * 0.09, 0, 6.3); c.fill();
      clouds(c, w, h, t, "rgba(120,140,200,.08)", 4, 0.3, h * 0.1, h * 0.5);
      c.strokeStyle = "#04050c"; c.lineWidth = 5; c.beginPath(); c.moveTo(0, h * 0.86); c.quadraticCurveTo(w * 0.4, h * 0.82, w, h * 0.9); c.stroke();
    } },
    cat: { draw(c, w, h, t, dt, st) {
      vgrad(c, w, h, [[0, "#170d08"], [0.6, "#2b1a10"], [1, "#4a2c18"]]);
      const fl = 0.85 + 0.15 * Math.sin(t * 0.7); glowAt(c, w * 0.25, h * 0.3, w * 0.7 * fl, "rgba(255,190,110,.28)");
      if (!st.m) st.m = Array.from({ length: 34 }, () => ({ x: R() * w, y: R() * h, v: 4 + R() * 8, r: 0.5 + R() * 1.2, p: R() * 6 }));
      st.m.forEach((m) => { m.y -= m.v * dt; m.x += Math.sin(t * 0.6 + m.p) * 0.2; if (m.y < -4) { m.y = h + 4; m.x = R() * w; } c.fillStyle = "rgba(255,225,170," + (0.2 + 0.2 * Math.sin(t + m.p)) + ")"; c.beginPath(); c.arc(m.x, m.y, m.r, 0, 6.3); c.fill(); });
    } },
    train: { draw(c, w, h, t, dt, st) {
      vgrad(c, w, h, [[0, "#070912"], [0.6, "#121a2c"], [1, "#05060b"]]); stars(c, w, h, t, st, 40);
      c.fillStyle = "#0b1120"; for (let i = 0; i < 9; i++) { const bw = 40 + (i * 37) % 50, x = ((i * 90 - t * 25) % (w + 100) + (w + 100)) % (w + 100) - 50, bh = h * (0.12 + ((i * 53) % 20) / 100); c.fillRect(x, h * 0.62 - bh, bw, bh); }
      c.fillStyle = "rgba(255,210,120,.55)"; for (let i = 0; i < 24; i++) { const x = ((i * 40 - t * 25) % (w + 100) + (w + 100)) % (w + 100) - 50; c.fillRect(x, h * 0.62 - 10 - (i * 17) % 30, 2, 3); }
      c.fillStyle = "#03040a"; c.fillRect(0, h * 0.62, w, h * 0.38);
      c.fillStyle = "rgba(255,230,170,.9)"; for (let i = 0; i < 5; i++) { const x = ((i * w / 4 - t * 260) % (w + 60) + (w + 60)) % (w + 60) - 30; c.fillRect(x, h * 0.66, 3, h * 0.12); glowAt(c, x, h * 0.66, 18, "rgba(255,220,150,.5)"); }
      c.fillStyle = "rgba(255,255,255,.08)"; for (let k = 0; k < 6; k++) { const y = h * 0.66 + k * 9; const x = ((k * 60 - t * 500) % (w + 80) + (w + 80)) % (w + 80) - 40; c.fillRect(x, y, 60, 1.2); }
    } },
  };
  function flash(c, w, h, t, dt, st, gap) {
    if (st.nf === undefined) { st.nf = 1 + R() * gap; st.fa = 0; st.bolt = null; }
    st.nf -= dt;
    if (st.nf <= 0) {
      st.fa = 0.55 + R() * 0.35; st.nf = gap * (0.6 + R() * 1.3);
      let x = w * (0.2 + R() * 0.6), y = 0; const pts = [[x, y]];
      while (y < h * 0.62) { x += (R() - 0.5) * 26; y += 10 + R() * 16; pts.push([x, y]); }
      st.bolt = pts;
    }
    if (st.fa > 0.01) {
      c.fillStyle = "rgba(210,225,255," + st.fa * 0.5 + ")"; c.fillRect(0, 0, w, h);
      if (st.bolt && st.fa > 0.25) { c.strokeStyle = "rgba(255,255,255," + Math.min(1, st.fa * 1.6) + ")"; c.lineWidth = 2; c.beginPath(); st.bolt.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); }
      st.fa *= Math.pow(0.04, dt);
    }
  }

  /* ------------------------------ menu link ------------------------------ */
  function ensureLink() {
    const nav = document.getElementById("main-nav");
    if (!nav || nav.querySelector("[data-route=\"listen\"]")) return;
    const a = document.createElement("a");
    a.href = "#"; a.setAttribute("data-route", "listen"); a.className = "ls-navlink";
    a.innerHTML = I.head + "<span>Listen</span>";
    a.addEventListener("click", (e) => { e.preventDefault(); nav.classList.remove("is-open"); openPopup(); });
    const settings = nav.querySelector('[data-route="settings"]');
    if (settings) nav.insertBefore(a, settings); else nav.appendChild(a);
  }
  function watchApp() {
    const app = document.getElementById("app");
    if (!app) { document.addEventListener("DOMContentLoaded", watchApp, { once: true }); return; }
    ensureLink();
    new MutationObserver(ensureLink).observe(app, { childList: true });
  }

  /* shared link: ?listen=1&s=2&r=... opens the popup */
  function fromUrl() {
    const q = new URLSearchParams(location.search);
    if (q.get("listen") !== "1") return;
    const s = parseInt(q.get("s"), 10), r = q.get("r");
    if (s >= 1 && s <= 114) { S.surah = s; S.t = 0; ui.needsSet = true; }
    if (r) S.rec = r;
    try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* ignore */ }
    setTimeout(openPopup, 600);
  }

  /* start a reciter / surah from outside (handy for later) */
  window.Listen = { open: openPopup, stop: stopAll };

  watchApp();
  fromUrl();
  // a saved session: show the small bar again only after the user plays something in this visit
})();
