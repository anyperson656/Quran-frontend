// js/editions.js  (NEW FILE)
// Lists of translations and tafsirs the user can pick from, plus the saved choice.
// The FIRST item of every list is the default (same as before this feature).

export const TRANSLATION_CATALOG = {
  en: [
    { id: "en.sahih", name: "Saheeh International" },
    { id: "en.yusufali", name: "Abdullah Yusuf Ali" },
    { id: "en.pickthall", name: "Marmaduke Pickthall" },
    { id: "en.asad", name: "Muhammad Asad" },
    { id: "en.hilali", name: "Hilali & Muhsin Khan" },
    { id: "en.shakir", name: "Mohammad Habib Shakir" },
    { id: "en.arberry", name: "A. J. Arberry" },
    { id: "en.maududi", name: "Abul Ala Maududi" },
    { id: "en.daryabadi", name: "Abdul Majid Daryabadi" },
    { id: "en.qaribullah", name: "Qaribullah & Darwish" },
    { id: "en.ahmedali", name: "Ahmed Ali" },
    { id: "en.ahmedraza", name: "Ahmed Raza Khan" },
  ],
  ur: [
    { id: "ur.jalandhry", name: "Fateh Muhammad Jalandhry" },
    { id: "ur.junagarhi", name: "Muhammad Junagarhi" },
    { id: "ur.maududi", name: "Abul A'ala Maududi" },
    { id: "ur.qadri", name: "Tahir ul Qadri" },
    { id: "ur.kanzuliman", name: "Ahmed Raza Khan (Kanz ul Iman)" },
    { id: "ur.ahmedali", name: "Ahmed Ali" },
  ],
  tr: [
    { id: "tr.vakfi", name: "Diyanet Vakfı" },
    { id: "tr.diyanet", name: "Diyanet İşleri" },
    { id: "tr.yazir", name: "Elmalılı Hamdi Yazır" },
    { id: "tr.ates", name: "Süleyman Ateş" },
    { id: "tr.ozturk", name: "Yaşar Nuri Öztürk" },
    { id: "tr.bulac", name: "Ali Bulaç" },
    { id: "tr.yildirim", name: "Suat Yıldırım" },
    { id: "tr.golpinarli", name: "Abdulbaki Gölpınarlı" },
  ],
  ar: [
    { id: "ar.muyassar", name: "التفسير الميسر" },
    { id: "ar.jalalayn", name: "تفسير الجلالين" },
  ],
  fa: [
    { id: "fa.makarem", name: "Naser Makarem Shirazi" },
    { id: "fa.ansarian", name: "Hussain Ansarian" },
    { id: "fa.ayati", name: "AbdolMohammad Ayati" },
    { id: "fa.fooladvand", name: "Mohammad Mahdi Fooladvand" },
    { id: "fa.ghomshei", name: "Mahdi Elahi Ghomshei" },
    { id: "fa.khorramdel", name: "Mostafa Khorramdel" },
    { id: "fa.khorramshahi", name: "Baha'oddin Khorramshahi" },
    { id: "fa.bahrampour", name: "Abolfazl Bahrampour" },
    { id: "fa.moezzi", name: "Mohammad Kazem Moezzi" },
    { id: "fa.mojtabavi", name: "Sayyed Jalaloddin Mojtabavi" },
  ],
  ps: [{ id: "ps.abdulwali", name: "Abdul Wali" }],
  sd: [{ id: "sd.amroti", name: "Taj Mehmood Amroti" }],
  hi: [
    { id: "hi.hindi", name: "Suhel Farooq Khan & Saifur Rahman Nadwi" },
    { id: "hi.farooq", name: "Muhammad Farooq Khan & Muhammad Ahmed" },
  ],
  bn: [{ id: "bn.bengali", name: "Muhiuddin Khan" }],
  id: [
    { id: "id.indonesian", name: "Bahasa Indonesia (Kemenag)" },
    { id: "id.muntakhab", name: "Quraish Shihab et al. (Muntakhab)" },
  ],
  ms: [{ id: "ms.basmeih", name: "Abdullah Muhammad Basmeih" }],
  zh: [
    { id: "zh.jian", name: "Ma Jian (简体)" },
    { id: "zh.majian", name: "Ma Jian (繁體)" },
  ],
  ja: [{ id: "ja.japanese", name: "日本語" }],
  ko: [{ id: "ko.korean", name: "한국어" }],
  ru: [
    { id: "ru.kuliev", name: "Elmir Kuliev" },
    { id: "ru.osmanov", name: "Magomed-Nuri Osmanov" },
    { id: "ru.porokhova", name: "V. Porokhova" },
    { id: "ru.krachkovsky", name: "Ignaty Krachkovsky" },
    { id: "ru.muntahab", name: "Al-Muntakhab (Ministry of Awqaf, Egypt)" },
    { id: "ru.abuadel", name: "Abu Adel" },
    { id: "ru.sablukov", name: "Gordy Sablukov" },
  ],
  uz: [{ id: "uz.sodik", name: "Muhammad Sodiq Muhammad Yusuf" }],
  fr: [{ id: "fr.hamidullah", name: "Muhammad Hamidullah" }],
  es: [
    { id: "es.cortes", name: "Julio Cortes" },
    { id: "es.asad", name: "Muhammad Asad (Abdurrasak Pérez)" },
  ],
  de: [
    { id: "de.bubenheim", name: "Bubenheim & Elyas" },
    { id: "de.aburida", name: "Abu Rida" },
    { id: "de.khoury", name: "Adel Theodor Khoury" },
    { id: "de.zaidan", name: "Amir Zaidan" },
  ],
  sw: [{ id: "sw.barwani", name: "Ali Muhsin Al-Barwani" }],
};

// Languages that are NOT in this list have no tafsir online (the Tafsir button is hidden for them).
export const TAFSIR_CATALOG = {
  en: [
    { slug: "en-tafsir-maarif-ul-quran", name: "Ma'arif al-Qur'an — Mufti Muhammad Shafi" },
    { slug: "en-tafisr-ibn-kathir", name: "Tafsir Ibn Kathir" },
    { slug: "en-al-jalalayn", name: "Tafsir al-Jalalayn" },
    { slug: "en-tafsir-al-mukhtasar", name: "Al-Mukhtasar (Tafsir Centre)" },
    { slug: "en-tazkirul-quran", name: "Tazkirul Quran — Maulana Wahiduddin Khan" },
  ],
  ur: [
    { slug: "ur-tafsir-bayan-ul-quran", name: "Bayan ul Quran — Dr. Israr Ahmad" },
    { slug: "ur-tafseer-ibn-e-kaseer", name: "Tafsir Ibn Kathir" },
    { slug: "ur-tafsir-as-saadi-urdu", name: "Tafsir As-Saadi" },
    { slug: "ur-tazkirul-quran", name: "Tazkirul Quran — Maulana Wahiduddin Khan" },
  ],
  tr: [
    { slug: "turkish-tafsir-as-saadi-turkish", name: "Tefsir es-Sa'dî (Türkçe)" },
    { slug: "tr-tafsir-ibne-kathir", name: "İbn Kesîr Tefsiri" },
    { slug: "turkish-mokhtasar", name: "El-Muhtasar (Türkçe)" },
  ],
  ar: [
    { slug: "ar-tafsir-muyassar", name: "التفسير الميسر" },
    { slug: "ar-tafsir-ibn-kathir", name: "تفسير ابن كثير" },
    { slug: "ar-tafsir-al-jalalayn", name: "تفسير الجلالين" },
    { slug: "ar-tafseer-al-saddi", name: "تفسير السعدي" },
    { slug: "ar-tafsir-al-tabari", name: "تفسير الطبري" },
    { slug: "ar-tafseer-al-qurtubi", name: "تفسير القرطبي" },
    { slug: "ar-tafsir-al-baghawi", name: "تفسير البغوي" },
    { slug: "ar-tafsir-al-wasit", name: "التفسير الوسيط" },
    { slug: "ar-tafsir-al-mukhtasar", name: "المختصر في تفسير القرآن" },
  ],
  fa: [
    { slug: "persian-mokhtasar", name: "Al-Mukhtasar (فارسی)" },
    { slug: "fr-tafsir-as-saadi", name: "Tafsir As-Saadi (فارسی)" },
  ],
  ps: [{ slug: "pashto-mokhtasar", name: "Al-Mukhtasar (پښتو)" }],
  hi: [{ slug: "hindi-mokhtasar", name: "Al-Mukhtasar (हिन्दी)" }],
  bn: [
    { slug: "bn-tafsir-ahsanul-bayaan", name: "Tafsir Ahsanul Bayaan" },
    { slug: "bn-tafseer-ibn-e-kaseer", name: "Tafsir Ibn Kathir" },
    { slug: "bn-tafsir-abu-bakr-zakaria", name: "Tafsir Abu Bakr Zakaria" },
    { slug: "bn-tafisr-fathul-majid", name: "Tafsir Fathul Majid" },
    { slug: "bengali-mokhtasar", name: "Al-Mukhtasar (বাংলা)" },
  ],
  id: [
    { slug: "id-tafsir-as-saadi", name: "Tafsir As-Sa'di" },
    { slug: "indonesian-mokhtasar", name: "Al-Mukhtasar (Indonesia)" },
    { slug: "in-tafsir-jalalayn", name: "Tafsir Jalalayn" },
  ],
  zh: [{ slug: "chinese-mokhtasar", name: "Al-Mukhtasar (中文)" }],
  ja: [{ slug: "japanese-mokhtasar", name: "Al-Mukhtasar (日本語)" }],
  ru: [
    { slug: "ru-tafseer-al-saddi", name: "Тафсир ас-Саади" },
    { slug: "ru-tafsir-ibne-kahtir", name: "Тафсир Ибн Касира" },
    { slug: "russian-mokhtasar", name: "Аль-Мухтасар" },
  ],
  uz: [{ slug: "uzbek-mokhtasar", name: "Al-Mukhtasar (Oʻzbekcha)" }],
  fr: [{ slug: "french-mokhtasar", name: "Al-Mukhtasar (Français)" }],
  es: [{ slug: "spanish-mokhtasar", name: "Al-Mukhtasar (Español)" }],
};

/* ---- the saved choice: { tr: { en: "en.yusufali" }, tf: { en: "en-al-jalalayn" } } ----
   Saved in this browser for everyone (guests and signed-in users).
   Like the other settings it is only kept after "Accept" on the cookie banner. */
const KEY = "quran.editionPrefs";
let memory = {};

function consentGiven() {
  try { return localStorage.getItem("quran.cookieConsent") === "accepted"; } catch (e) { return false; }
}
function load() {
  if (!consentGiven()) return memory;
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
}
function save(obj) {
  memory = obj;
  if (!consentGiven()) return;
  try { localStorage.setItem(KEY, JSON.stringify(obj)); } catch (e) { /* storage full / private mode */ }
}

export function setEditionPref(kind, lang, id) {
  const p = load();
  const k = kind === "tafsir" ? "tf" : "tr";
  p[k] = Object.assign({}, p[k], { [lang]: id });
  save(p);
}
// the chosen translation id for a language (only if it is a real option), else null
export function chosenTranslation(lang) {
  const id = (load().tr || {})[lang];
  return (TRANSLATION_CATALOG[lang] || []).some((o) => o.id === id) ? id : null;
}
// the chosen tafsir { slug, name } for a language, else null
export function chosenTafsir(lang) {
  const slug = (load().tf || {})[lang];
  return (TAFSIR_CATALOG[lang] || []).find((o) => o.slug === slug) || null;
}