import { CATEGORIES, CATEGORY_KEYS } from "./catalog.js";

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9+\- ]+/g, " ");

/**
 * Keyword classifier. It reads the words the person typed (and the photo's file name), NOT the pixels of the photo.
 * The result is a suggestion the person confirms, and the response says so (`source: "keyword-rules"`).
 * To plug in a vision model later, replace this function and keep the return shape.
 */
export function classify({ title = "", description = "", fileNames = [] } = {}) {
  const text = ` ${norm(title)} ${norm(description)} ${fileNames.map(norm).join(" ")} `;
  const scores = [];
  for (const key of CATEGORY_KEYS) {
    const hits = CATEGORIES[key].keywords.filter((k) => {
      const kw = norm(k).trim();
      return kw.length <= 3 ? text.includes(` ${kw} `) : text.includes(kw);
    });
    if (hits.length) scores.push({ key, hits, score: hits.reduce((n, h) => n + Math.min(h.length, 8), 0) });
  }
  scores.sort((a, b) => b.score - a.score);

  if (!scores.length) {
    return { category: "other_ewaste", confidence: 0, matched: [], alternatives: [], source: "keyword-rules" };
  }
  const [top, ...rest] = scores;
  const total = scores.reduce((n, s) => n + s.score, 0);
  return {
    category: top.key,
    confidence: Math.round((top.score / total) * 100) / 100,
    matched: top.hits,
    alternatives: rest.slice(0, 2).map((s) => s.key),
    source: "keyword-rules",
  };
}
