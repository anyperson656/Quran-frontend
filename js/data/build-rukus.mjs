// build-rukus.mjs
// Makes rukus.json: for each surah, the ayah numbers where a ruku ENDS (where the "ع" sign goes).
// It does not touch quran.json. Run:  node build-rukus.mjs     (Node 18 or newer)

import fs from "node:fs";

const API = process.env.QURAN_API || "https://api.quran.com/api/v4";

async function getJson(url, tries = 4) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.json();
    } catch (e) {
      if (i === tries) throw new Error(url + " -> " + e.message);
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

async function getChapter(n) {
  const verses = [];
  let page = 1;
  while (page) {
    const j = await getJson(`${API}/verses/by_chapter/${n}?language=en&per_page=50&page=${page}`);
    verses.push(...(j.verses || []));
    page = j.pagination && j.pagination.next_page ? j.pagination.next_page : null;
  }
  verses.sort((a, b) => a.verse_number - b.verse_number);
  return verses;
}

const out = {};
let total = 0, ayahs = 0;
for (let s = 1; s <= 114; s++) {
  const verses = await getChapter(s);
  ayahs += verses.length;
  out[String(s)] = verses
    .filter((v, i) => {
      if (v.ruku_number === undefined || v.ruku_number === null) throw new Error(`No ruku_number at ${s}:${v.verse_number}`);
      const next = verses[i + 1];
      return !next || next.ruku_number !== v.ruku_number; // a ruku ends on this ayah
    })
    .map((v) => v.verse_number);
  total += out[String(s)].length;
  console.log(`Surah ${s}: ${out[String(s)].length} ruku end(s)`);
}

if (ayahs !== 6236) throw new Error("Expected 6236 ayahs but got " + ayahs + ". Do not use this file.");
if (total !== 558) throw new Error("Expected 558 rukus but got " + total + ". Do not use this file.");
fs.writeFileSync("rukus.json", JSON.stringify(out));
console.log(`\nDone. ${total} ruku signs written to rukus.json (should be 558). Surah 2 starts with: ${out["2"].slice(0, 3).join(", ")} (should be 7, 20, 29)`);
